import SwiftUI

/// One list of tasks: a smart list or a custom list, with sorting, Planned sections and a Completed section.
struct TaskListView: View {
    @Environment(AppStore.self) private var store
    let viewID: String
    @State private var showCompleted = false

    var body: some View {
        let today = Dates.today()
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 10) {
                if viewID == "myday" {
                    Text(Dates.longDay(today)).font(.tw(.subheadline)).foregroundStyle(Palette.muted).padding(.bottom, 4)
                }
                if let state = store.state {
                    content(state: state, today: today)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .refreshable { await store.refresh() }
        .background(Palette.wash(theme: theme))
        .safeAreaInset(edge: .bottom) {
            if viewID != "completed" { AddTaskBar(viewID: viewID) }
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.large)
    }

    private var theme: String {
        store.state.map { ViewLogic.prefs($0.settings, viewID: viewID).theme } ?? "plain"
    }

    private var title: String {
        ViewLogic.smartList(viewID)?.title ?? store.state?.lists.first { $0.id == viewID }?.name ?? "List"
    }

    @ViewBuilder
    private func content(state: AppState, today: String) -> some View {
        let settings = state.settings
        let prefs = ViewLogic.prefs(settings, viewID: viewID)
        let inList = state.tasks.filter { ViewLogic.inView($0, viewID: viewID, today: today, settings: settings) }
        let open = ViewLogic.sortTasks(inList.filter { !$0.completed }, sort: prefs.sort, starredToTop: settings.starredToTop)
        let done = inList.filter(\.completed).sorted { ($0.completedAt ?? "") > ($1.completedAt ?? "") }
        let showsListName = state.lists.contains { $0.id != viewID } && ViewLogic.smartList(viewID) != nil

        if viewID == "completed" {
            rows(done, state: state, today: today, showsListName: showsListName)
        } else if viewID == "planned" {
            ForEach(ViewLogic.plannedSections(open, today: today).filter { !$0.tasks.isEmpty }) { section in
                Text(section.label).font(.tw(.footnote, .medium)).foregroundStyle(Palette.muted).padding(.top, 10)
                rows(section.tasks, state: state, today: today, showsListName: showsListName)
            }
        } else {
            rows(open, state: state, today: today, showsListName: showsListName)
        }
        if inList.isEmpty {
            Text("No tasks here").foregroundStyle(Palette.muted).padding(.top, 24).frame(maxWidth: .infinity)
        }
        if viewID != "completed", viewID != "all", !done.isEmpty {
            Button {
                showCompleted.toggle()
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: showCompleted ? "chevron.down" : "chevron.right").font(.tw(.caption, .semibold))
                    Text("Completed \(done.count)").font(.tw(.footnote, .medium))
                }
                .foregroundStyle(Palette.accent)
                .padding(.vertical, 8)
            }
            .padding(.top, 8)
            if showCompleted { rows(done, state: state, today: today, showsListName: showsListName) }
        }
    }

    private func rows(_ tasks: [TaskItem], state: AppState, today: String, showsListName: Bool) -> some View {
        ForEach(tasks) { task in
            TaskRow(task: task, listName: showsListName ? listName(for: task, in: state) : nil, today: today, hideMyDay: viewID == "myday")
        }
    }

    private func listName(for task: TaskItem, in state: AppState) -> String? {
        task.listId == inboxID ? "Tasks" : state.lists.first { $0.id == task.listId }?.name
    }
}
