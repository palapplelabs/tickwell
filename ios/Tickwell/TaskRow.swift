import SwiftUI

/// A task card: a check circle, the title and details (which open the task), and the importance star.
struct TaskRow: View {
    @Environment(AppStore.self) private var store
    let task: TaskItem
    let listName: String?
    let today: String
    let hideMyDay: Bool

    private var overdue: Bool { !task.completed && (task.dueDate.map { $0 < today } ?? false) }

    var body: some View {
        HStack(spacing: 0) {
            Button { store.toggleComplete(task.id) } label: {
                Image(systemName: task.completed ? "checkmark.circle.fill" : "circle")
                    .font(.tw(.title3))
                    .foregroundStyle(task.completed ? Palette.accent : Palette.muted)
                    .padding(.leading, 14).padding(.trailing, 12)
                    .frame(minHeight: 48)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(task.completed ? "Mark \(task.title) as not completed" : "Mark \(task.title) as completed")

            NavigationLink(value: Route.task(task.id)) {
                VStack(alignment: .leading, spacing: 5) {
                    Text(task.title)
                        .foregroundStyle(task.completed ? Palette.muted : Palette.ink)
                        .strikethrough(task.completed)
                        .multilineTextAlignment(.leading)
                    details
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.vertical, 14)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            Button { store.toggleImportant(task.id) } label: {
                Image(systemName: task.important ? "star.fill" : "star")
                    .foregroundStyle(task.important ? Palette.accent : Palette.muted)
                    .padding(14)
                    .frame(minHeight: 48)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(task.important ? "Remove importance from \(task.title)" : "Mark \(task.title) as important")
        }
        .background(Palette.card, in: RoundedRectangle(cornerRadius: 8))
        .contextMenu { menu }
    }

    @ViewBuilder
    private var menu: some View {
        Button(task.completed ? "Mark as not completed" : "Mark as completed", systemImage: task.completed ? "circle" : "checkmark.circle") {
            store.toggleComplete(task.id)
        }
        Button(task.important ? "Remove importance" : "Mark as important", systemImage: task.important ? "star.slash" : "star") {
            store.toggleImportant(task.id)
        }
        Button(task.myDayDate == today ? "Remove from My Day" : "Add to My Day", systemImage: "sun.max") {
            store.toggleMyDay(task.id)
        }
        if TaskLogic.canSkip(task, today: today) {
            Button("Skip to current", systemImage: "forward.end") { store.skipToCurrent(task.id) }
        }
    }

    @ViewBuilder
    private var details: some View {
        let parts = detailParts
        if !parts.isEmpty {
            HStack(spacing: 6) {
                ForEach(Array(parts.enumerated()), id: \.offset) { index, part in
                    if index > 0 { Text("·") }
                    part
                }
            }
            .font(.tw(.caption))
            .foregroundStyle(Palette.muted)
        }
    }

    private var detailParts: [AnyView] {
        var parts: [AnyView] = []
        if let listName { parts.append(AnyView(Text(listName))) }
        if !task.steps.isEmpty {
            let done = task.steps.filter(\.completed).count
            parts.append(AnyView(Text("\(done) of \(task.steps.count)")))
        }
        if !hideMyDay && task.myDayDate == today { parts.append(AnyView(Label("My Day", systemImage: "sun.max"))) }
        if let due = task.dueDate {
            parts.append(AnyView(
                Label(Dates.formatDay(due, today: today), systemImage: "calendar")
                    .foregroundStyle(overdue ? Palette.danger : Palette.muted)
            ))
        }
        if task.repeatRule != nil { parts.append(AnyView(Image(systemName: "repeat"))) }
        if !task.note.isEmpty { parts.append(AnyView(Image(systemName: "note.text"))) }
        return parts
    }
}
