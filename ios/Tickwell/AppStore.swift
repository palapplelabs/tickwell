import AuthenticationServices
import Foundation
import Observation

@MainActor
@Observable
final class AppStore {
    enum Phase { case checking, signedOut, signedIn }

    private(set) var phase: Phase = .checking
    private(set) var state: AppState? {
        didSet { if let state { reminders.sync(tasks: state.tasks, enabled: state.settings.notifications) } }
    }
    private(set) var isOffline = false
    private(set) var isWorking = false
    var errorMessage: String?

    private let api: APIClient
    private let cache: StateCache
    private let passkeys = PasskeyAuthorizer()
    let reminders = ReminderScheduler()
    /// Counts local edits, so a sync that started before an edit never overwrites it.
    private var editCount = 0
    /// Edits are sent one after another, in the order they were made.
    private var saveTail: Task<Void, Never>?

    init(api: APIClient = APIClient(), cache: StateCache = StateCache()) {
        self.api = api
        self.cache = cache
    }

    /// Shows the cached tasks straight away, then checks the session and syncs.
    func start() async {
        state = cache.load()
        do {
            let status = try await api.authStatus()
            guard status.authenticated else { return endSession() }
            phase = .signedIn
            await refresh()
        } catch {
            // No connection: stay usable if there is something cached to show.
            phase = state == nil ? .signedOut : .signedIn
            isOffline = state != nil
            if state == nil { errorMessage = error.localizedDescription }
        }
    }

    /// Syncs after any pending edits have been saved.
    func refresh() async {
        await saveTail?.value
        _ = await loadState()
    }

    /// Fetches the server's state. Returns false when it could not.
    @discardableResult
    private func loadState() async -> Bool {
        let before = editCount
        do {
            let fresh = try await api.state()
            // An edit made while this request was running is newer than its answer.
            if editCount == before {
                state = fresh
                cache.save(fresh)
            }
            isOffline = false
            phase = .signedIn
            return true
        } catch APIError.unauthorized {
            endSession()
        } catch {
            isOffline = true
        }
        return false
    }

    /// Applies edits on screen at once, then saves them to the server.
    func commit(_ changes: [Change]) {
        guard let current = state, !changes.isEmpty else { return }
        guard !isOffline else {
            errorMessage = offlineMessage
            return
        }
        editCount += 1
        state = current.applying(changes)
        persist { [api] in try await api.postChanges(changes) }
    }

    /// Changes a setting on screen at once, then saves all settings to the server.
    func updateSettings(_ change: (inout Settings) -> Void) {
        guard var current = state, !isOffline else {
            if isOffline { errorMessage = offlineMessage }
            return
        }
        change(&current.settings)
        editCount += 1
        state = current
        let settings = current.settings
        persist { [api] in try await api.putSettings(settings) }
    }

    private let offlineMessage = "You're offline. Pull down on the lists to reconnect, then try again."

    /// Sends an edit after the ones before it. If the server refuses, shows why and reloads.
    private func persist(_ send: @escaping () async throws -> Void) {
        enqueue { [self] in
            do {
                try await send()
            } catch APIError.unauthorized {
                endSession()
            } catch {
                errorMessage = "Your last change was not saved: \(error.localizedDescription)"
                if await !loadState() { state = cache.load() ?? state }
            }
        }
    }

    func enqueue(_ work: @escaping @MainActor () async -> Void) {
        let previous = saveTail
        saveTail = Task {
            await previous?.value
            await work()
        }
    }

    func deleteAttachments(_ files: [FileRef]) {
        guard !files.isEmpty else { return }
        enqueue { [self] in
            for file in files { try? await api.deleteFile(id: file.id) }
        }
    }

    func signIn() async {
        isWorking = true
        errorMessage = nil
        defer { isWorking = false }
        do {
            let challenge = try await api.loginChallenge()
            let assertion = try await passkeys.assert(rpID: challenge.rpID, challenge: challenge.challenge)
            try await api.loginVerify(ceremony: challenge.ceremony, credential: assertion)
            phase = .signedIn
            await refresh()
        } catch let error as ASAuthorizationError where error.code == .canceled {
            // The user closed the passkey sheet.
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func signOut() async {
        await saveTail?.value
        await api.logout()
        endSession()
    }

    /// Turns reminder alerts on or off. Turning them on asks iOS for permission first.
    func setReminderNotifications(_ on: Bool) async {
        if on, await !reminders.requestAuthorization() {
            errorMessage = "Notifications are turned off for Tickwell in iOS Settings. Allow them there to get reminders."
            return
        }
        updateSettings { $0.notifications = on }
    }

    private func endSession() {
        reminders.sync(tasks: [], enabled: false)
        cache.clear()
        state = nil
        isOffline = false
        phase = .signedOut
    }
}
