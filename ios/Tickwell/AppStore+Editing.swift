import Foundation

/// The edits you can make to a task, mirroring createActions() in the web app.
extension AppStore {
    private var today: String { Dates.today() }
    private func newID() -> String { UUID().uuidString.lowercased() }
    private func task(_ id: String) -> TaskItem? { state?.tasks.first { $0.id == id } }

    func save(_ tasks: [TaskItem]) { commit(tasks.map(Change.putTask)) }

    func update(_ id: String, _ change: (inout TaskItem) -> Void) {
        guard var edited = task(id) else { return }
        change(&edited)
        save([edited])
    }

    func toggleComplete(_ id: String) {
        guard let state, let target = task(id) else { return }
        save(TaskLogic.toggleComplete(target, today: today, now: Dates.isoNow(), newID: newID()) { spawned in
            state.tasks.contains { $0.id == spawned }
        })
    }

    func toggleImportant(_ id: String) { update(id) { $0.important.toggle() } }

    func toggleMyDay(_ id: String) { update(id) { [today] in $0.myDayDate = $0.myDayDate == today ? nil : today } }

    func skipToCurrent(_ id: String) {
        guard let target = task(id) else { return }
        save([TaskLogic.skipToCurrent(target, today: today)])
    }

    /// Adds a task to the top (or bottom) of the list, with the same defaults as the web app.
    func addTask(_ rawTitle: String, viewID: String) {
        let title = rawTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty, let state else { return }
        let positions = state.tasks.map(\.position)
        let position = state.settings.addOnTop ? min(0, positions.min() ?? 0) - 1 : max(0, positions.max() ?? 0) + 1
        var added = TaskLogic.newTask(id: newID(), listId: TaskLogic.targetList(viewID), title: title, createdAt: Dates.isoNow(), position: position)
        switch viewID {
        case "myday": added.myDayDate = today
        case "important": added.important = true
        case "planned": added.dueDate = today
        default: break
        }
        save([added])
    }

    func deleteTask(_ id: String) {
        guard let state, let target = task(id) else { return }
        commit([.deleteTask(id)])
        let stillUsed = Set(state.tasks.filter { $0.id != id }.flatMap { $0.files.map(\.id) })
        deleteAttachments(target.files.filter { !stillUsed.contains($0.id) })
    }

    func setTitle(_ id: String, _ title: String) {
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed != task(id)?.title else { return }
        update(id) { $0.title = trimmed }
    }

    func setNote(_ id: String, _ note: String) {
        guard note != task(id)?.note else { return }
        update(id) { $0.note = note }
    }

    /// Clearing the due date also clears the repeat, as on the web.
    func setDue(_ id: String, _ day: String?) {
        update(id) {
            $0.dueDate = day
            if day == nil { $0.repeatRule = nil }
        }
    }

    func setReminder(_ id: String, _ date: Date?) {
        update(id) {
            $0.reminderAt = date.map(Dates.isoString)
            $0.reminderFired = false
        }
    }

    /// A repeating task needs a date to repeat from.
    func setRepeat(_ id: String, _ rule: Repeat?) {
        update(id) { [today] in
            $0.repeatRule = rule
            if rule != nil && $0.dueDate == nil { $0.dueDate = today }
        }
    }

    func toggleCategory(_ id: String, _ name: String) {
        update(id) { $0.categories = $0.categories.contains(name) ? $0.categories.filter { $0 != name } : $0.categories + [name] }
    }

    func addStep(_ id: String, _ rawTitle: String) {
        let title = rawTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty else { return }
        update(id) { $0.steps.append(Step(id: UUID().uuidString.lowercased(), title: title, completed: false)) }
    }

    func toggleStep(_ id: String, stepID: String) {
        update(id) { edited in
            edited.steps = edited.steps.map { $0.id == stepID ? Step(id: $0.id, title: $0.title, completed: !$0.completed) : $0 }
        }
    }

    func deleteStep(_ id: String, stepID: String) {
        update(id) { $0.steps.removeAll { $0.id == stepID } }
    }
}
