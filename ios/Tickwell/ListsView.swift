import SwiftUI

/// The home screen: smart lists, then custom lists and groups, like To Do's Lists screen.
struct ListsView: View {
    @Environment(AppStore.self) private var store

    var body: some View {
        let today = Dates.today()
        List {
            if store.isOffline {
                Label("Offline. Showing your last synced tasks.", systemImage: "wifi.slash")
                    .font(.tw(.footnote))
                    .foregroundStyle(Palette.muted)
                    .listRowBackground(Color.clear)
            }
            if let state = store.state {
                Section {
                    ForEach(ViewLogic.visibleSmartLists(state, today: today)) { smart in
                        NavigationLink(value: Route.list(smart.id)) {
                            row(title: smart.title, symbol: smart.symbol, tint: Palette.tint(forSmartList: smart.id),
                                count: smart.id == "completed" ? 0 : ViewLogic.openCount(state, viewID: smart.id, today: today))
                        }
                    }
                }
                let loose = ViewLogic.orderedLists(state, in: nil)
                if !loose.isEmpty {
                    Section { ForEach(loose) { listRow($0, state: state, today: today) } }
                }
                ForEach(state.groups.sorted { $0.position < $1.position }) { group in
                    Section(group.name) {
                        ForEach(ViewLogic.orderedLists(state, in: group.id)) { listRow($0, state: state, today: today) }
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Lists")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await store.refresh() }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                NavigationLink(value: Route.settings) { Image(systemName: "gearshape") }
                    .accessibilityLabel("Settings")
            }
        }
        .navigationDestination(for: Route.self) { route in
            switch route {
            case .list(let id): TaskListView(viewID: id)
            case .task(let id): TaskDetailView(taskID: id)
            case .settings: SettingsView()
            }
        }
    }

    private func listRow(_ list: TaskList, state: AppState, today: String) -> some View {
        NavigationLink(value: Route.list(list.id)) {
            row(title: list.name, symbol: "list.bullet", tint: Palette.accent,
                count: ViewLogic.openCount(state, viewID: list.id, today: today))
        }
    }

    private func row(title: String, symbol: String, tint: Color, count: Int) -> some View {
        HStack(spacing: 14) {
            Image(systemName: symbol).foregroundStyle(tint).frame(width: 24)
            Text(title).foregroundStyle(Palette.ink)
            Spacer()
            if count > 0 { Text("\(count)").font(.tw(.subheadline)).foregroundStyle(Palette.muted) }
        }
    }
}
