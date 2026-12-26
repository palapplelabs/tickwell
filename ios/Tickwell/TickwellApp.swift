import SwiftUI
import UserNotifications

@main
struct TickwellApp: App {
    @State private var store = AppStore()

    init() {
        applyTypography()
        UNUserNotificationCenter.current().delegate = notificationDelegate
    }

    private let notificationDelegate = NotificationDelegate()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .tint(Palette.accent)
                .task { await store.start() }
        }
    }
}

enum Route: Hashable {
    case list(String)
    case task(String)
    case settings
}

struct RootView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage("appearance") private var appearance = "system"

    var body: some View {
        Group {
            switch store.phase {
            case .checking:
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            case .signedOut:
                SignInView()
            case .signedIn:
                NavigationStack {
                    ListsView()
                }
            }
        }
        // Pick up changes made on other devices whenever the app comes back to the front.
        .font(.tw(.body))
        .preferredColorScheme(appearance == "light" ? .light : appearance == "dark" ? .dark : nil)
        .tint(Palette.accent)
        .onChange(of: scenePhase) { _, phase in
            if phase == .active, store.phase == .signedIn { Task { await store.refresh() } }
        }
        .alert("Tickwell", isPresented: Binding(
            get: { store.phase == .signedIn && store.errorMessage != nil },
            set: { if !$0 { store.errorMessage = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(store.errorMessage ?? "")
        }
    }
}
