import SwiftUI
import UserNotifications

/// Settings that sync with the web app, plus this phone's own appearance choice.
struct SettingsView: View {
    @Environment(AppStore.self) private var store
    @AppStorage("appearance") private var appearance = "system"
    @State private var permission: UNAuthorizationStatus = .notDetermined

    private var settings: Settings { store.state?.settings ?? .defaults }

    var body: some View {
        Form {
            Section("General") {
                toggle("Confirm before deleting", \.confirmDelete)
                toggle("Add new tasks on top", \.addOnTop)
                toggle("Move important tasks to top", \.starredToTop)
            }
            Section {
                Toggle("Reminder notifications", isOn: Binding(
                    get: { settings.notifications },
                    set: { on in Task { await store.setReminderNotifications(on); await refreshPermission() } }
                ))
            } footer: {
                Text(reminderFooter)
            }
            Section("Smart lists") {
                toggle("Important", \.showImportant)
                toggle("Planned", \.showPlanned)
                toggle("All", \.showAll)
                toggle("Completed", \.showCompleted)
                toggle("Auto-hide empty smart lists", \.autoHideEmpty)
                toggle("Show tasks due today in My Day", \.dueTodayInMyDay)
            }
            Section {
                Picker("Appearance", selection: $appearance) {
                    Text("System").tag("system")
                    Text("Light").tag("light")
                    Text("Dark").tag("dark")
                }
            } footer: {
                Text("Applies to this iPhone only.")
            }
            Section("Account") {
                LabeledContent("Server", value: Server.origin.replacingOccurrences(of: "https://", with: ""))
                LabeledContent("Version", value: Self.version)
                Button("Sign out", role: .destructive) { Task { await store.signOut() } }
            }
        }
        .navigationTitle("Settings")
        .navigationBarTitleDisplayMode(.inline)
        .task { await refreshPermission() }
    }

    private func toggle(_ title: String, _ key: WritableKeyPath<Settings, Bool>) -> some View {
        Toggle(title, isOn: Binding(
            get: { settings[keyPath: key] },
            set: { value in store.updateSettings { $0[keyPath: key] = value } }
        ))
    }

    private var reminderFooter: String {
        if permission == .denied { return "Notifications are blocked for Tickwell. Allow them in iOS Settings to get reminders." }
        return "Alerts you at the time of each task's reminder, even when the app is closed."
    }

    private func refreshPermission() async { permission = await store.reminders.authorizationStatus() }

    private static var version: String {
        let info = Bundle.main.infoDictionary
        return "\(info?["CFBundleShortVersionString"] as? String ?? "") (\(info?["CFBundleVersion"] as? String ?? ""))"
    }
}
