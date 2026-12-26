import SwiftUI

let categoryNames = ["Blue", "Green", "Orange", "Purple", "Red", "Yellow"]

/// Task detail: edit the title, steps, My Day, reminder, due date, repeat, categories and note.
struct TaskDetailView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let taskID: String

    private enum Field: Hashable { case title, step, note }
    private enum Sheet: String, Identifiable { case due, reminder; var id: String { rawValue } }

    @State private var titleDraft = ""
    @State private var noteDraft = ""
    @State private var stepDraft = ""
    @State private var sheet: Sheet?
    @State private var confirmingDelete = false
    @FocusState private var focus: Field?

    var body: some View {
        if let task = store.state?.tasks.first(where: { $0.id == taskID }) {
            detail(task)
        } else {
            ContentUnavailableView("Task not found", systemImage: "questionmark.circle")
        }
    }

    private func detail(_ task: TaskItem) -> some View {
        let today = Dates.today()
        return List {
            titleAndSteps(task)
            options(task, today: today)
            if TaskLogic.canSkip(task, today: today) { skipNotice(task, today: today) }
            Section {
                categoryMenu(task)
                ForEach(task.files) { file in Label(file.name, systemImage: "paperclip") }
            }
            Section("Note") {
                TextEditor(text: $noteDraft)
                    .foregroundStyle(Palette.note)
                    .focused($focus, equals: .note)
                    .frame(minHeight: 110)
                    .overlay(alignment: .topLeading) {
                        if noteDraft.isEmpty { Text("Add Note").foregroundStyle(Palette.muted).padding(.top, 8).padding(.leading, 5).allowsHitTesting(false) }
                    }
            }
            if let created = Dates.formatCreated(task.createdAt) {
                Section { Text("Created \(created)").font(.tw(.footnote)).foregroundStyle(Palette.muted) }
            }
        }
        .listStyle(.insetGrouped)
        .navigationBarTitleDisplayMode(.inline)
        .task(id: taskID) {
            titleDraft = task.title
            noteDraft = task.note
        }
        .onChange(of: focus) { old, _ in
            if old == .title { store.setTitle(taskID, titleDraft) }
            if old == .note { store.setNote(taskID, noteDraft) }
        }
        .onDisappear {
            store.setTitle(taskID, titleDraft)
            store.setNote(taskID, noteDraft)
        }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Delete task", systemImage: "trash", role: .destructive) { deleteTapped() }
            }
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") { focus = nil }
            }
        }
        .confirmationDialog("Delete \"\(task.title)\"?", isPresented: $confirmingDelete, titleVisibility: .visible) {
            Button("Delete task", role: .destructive) {
                dismiss()
                store.deleteTask(taskID)
            }
        } message: {
            Text("This can't be undone.")
        }
        .sheet(item: $sheet) { sheet in
            switch sheet {
            case .due: DueSheet(current: task.dueDate) { store.setDue(taskID, $0) }
            case .reminder: ReminderSheet(current: task.reminderAt.flatMap(Dates.parseTime)) { store.setReminder(taskID, $0) }
            }
        }
    }

    /// Asks first unless the "Confirm before deleting" setting is off.
    private func deleteTapped() {
        if store.state?.settings.confirmDelete ?? true {
            confirmingDelete = true
        } else {
            dismiss()
            store.deleteTask(taskID)
        }
    }

    private func titleAndSteps(_ task: TaskItem) -> some View {
        Section {
            HStack(spacing: 12) {
                Button { store.toggleComplete(taskID) } label: {
                    Image(systemName: task.completed ? "checkmark.circle.fill" : "circle")
                        .font(.tw(.title2)).foregroundStyle(task.completed ? Palette.accent : Palette.muted)
                }
                .buttonStyle(.borderless)
                .accessibilityLabel(task.completed ? "Mark as not completed" : "Mark as completed")
                TextField("Title", text: $titleDraft, axis: .vertical)
                    .font(.tw(.title3, .medium))
                    .strikethrough(task.completed)
                    .lineLimit(1...4)
                    .focused($focus, equals: .title)
                    .submitLabel(.done)
                    .onSubmit { focus = nil }
                Button { store.toggleImportant(taskID) } label: {
                    Image(systemName: task.important ? "star.fill" : "star").foregroundStyle(task.important ? Palette.accent : Palette.muted)
                }
                .buttonStyle(.borderless)
                .accessibilityLabel(task.important ? "Remove importance" : "Mark as important")
            }
            ForEach(task.steps) { step in
                HStack(spacing: 12) {
                    Button { store.toggleStep(taskID, stepID: step.id) } label: {
                        Image(systemName: step.completed ? "checkmark.circle.fill" : "circle")
                            .foregroundStyle(step.completed ? Palette.accent : Palette.muted)
                    }
                    .buttonStyle(.borderless)
                    .accessibilityLabel(step.completed ? "Mark step as not completed" : "Mark step as completed")
                    Text(step.title).strikethrough(step.completed).foregroundStyle(step.completed ? Palette.muted : Palette.ink)
                }
                .swipeActions {
                    Button("Delete", role: .destructive) { store.deleteStep(taskID, stepID: step.id) }
                }
            }
            HStack(spacing: 12) {
                Image(systemName: "plus").foregroundStyle(Palette.accent)
                TextField(task.steps.isEmpty ? "Add Step" : "Next Step", text: $stepDraft)
                    .focused($focus, equals: .step)
                    .submitLabel(.done)
                    .onSubmit {
                        store.addStep(taskID, stepDraft)
                        stepDraft = ""
                        focus = .step
                    }
            }
        }
    }

    private func options(_ task: TaskItem, today: String) -> some View {
        let inMyDay = task.myDayDate == today
        let overdue = !task.completed && (task.dueDate.map { $0 < today } ?? false)
        return Section {
            optionRow(symbol: "sun.max", title: inMyDay ? "Added to My Day" : "Add to My Day", active: inMyDay) {
                store.toggleMyDay(taskID)
            } clear: { store.toggleMyDay(taskID) }

            optionRow(symbol: "bell", title: task.reminderAt.flatMap { Dates.formatReminder($0) } ?? "Remind Me",
                      active: task.reminderAt != nil) { sheet = .reminder } clear: { store.setReminder(taskID, nil) }

            optionRow(symbol: "calendar", title: task.dueDate.map { "Due \(Dates.formatDay($0, today: today))" } ?? "Add Due Date",
                      active: task.dueDate != nil, danger: overdue) { sheet = .due } clear: { store.setDue(taskID, nil) }

            HStack {
                Menu {
                    Button("Daily") { store.setRepeat(taskID, Repeat(unit: "day", interval: 1, weekdays: [])) }
                    Button("Weekdays") { store.setRepeat(taskID, TaskLogic.weekdays) }
                    Button("Weekly") { store.setRepeat(taskID, Repeat(unit: "week", interval: 1, weekdays: [])) }
                    Button("Monthly") { store.setRepeat(taskID, Repeat(unit: "month", interval: 1, weekdays: [])) }
                    Button("Yearly") { store.setRepeat(taskID, Repeat(unit: "year", interval: 1, weekdays: [])) }
                } label: {
                    Label(task.repeatRule.map(ViewLogic.repeatDescription) ?? "Repeat", systemImage: "repeat")
                        .foregroundStyle(task.repeatRule != nil ? Palette.accent : Palette.ink)
                }
                Spacer()
                if task.repeatRule != nil { clearButton { store.setRepeat(taskID, nil) } }
            }
        }
    }

    /// Shown for a repeating task whose date has passed, like the web app's "missed dates" notice.
    private func skipNotice(_ task: TaskItem, today: String) -> some View {
        let target = TaskLogic.skipToCurrent(task, today: today).dueDate ?? today
        return Section {
            VStack(alignment: .leading, spacing: 10) {
                Text("This repeating task has missed dates.").font(.tw(.subheadline)).foregroundStyle(Palette.muted)
                Button("Skip to \(Dates.formatDay(target, today: today))") { store.skipToCurrent(taskID) }
                    .buttonStyle(.borderedProminent)
            }
            .padding(.vertical, 4)
        }
    }

    private func categoryMenu(_ task: TaskItem) -> some View {
        HStack {
            Menu {
                ForEach(categoryNames, id: \.self) { name in
                    Button { store.toggleCategory(taskID, name) } label: {
                        if task.categories.contains(name) { Label(name, systemImage: "checkmark") } else { Text(name) }
                    }
                }
            } label: {
                Label(task.categories.isEmpty ? "Pick a Category" : task.categories.joined(separator: ", "), systemImage: "tag")
                    .foregroundStyle(task.categories.isEmpty ? Palette.ink : Palette.accent)
            }
            Spacer()
        }
    }

    private func optionRow(symbol: String, title: String, active: Bool, danger: Bool = false, action: @escaping () -> Void, clear: @escaping () -> Void) -> some View {
        HStack {
            Button(action: action) {
                Label(title, systemImage: symbol).lineLimit(1).foregroundStyle(danger ? Palette.danger : (active ? Palette.accent : Palette.ink))
            }
            .buttonStyle(.borderless)
            Spacer()
            if active { clearButton(clear) }
        }
    }

    private func clearButton(_ action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: "xmark").font(.tw(.footnote, .medium)).foregroundStyle(Palette.muted) }
            .buttonStyle(.borderless)
            .accessibilityLabel("Remove")
    }
}
