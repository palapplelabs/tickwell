import Foundation

/// Ports of shared/repeat.ts and shared/tasks.ts, so the phone and the web app agree on repeats.
enum TaskLogic {
    static let weekdays = Repeat(unit: "week", interval: 1, weekdays: [1, 2, 3, 4, 5], anchor: nil)

    /// The first occurrence strictly after `day`.
    static func nextDate(_ day: String, _ rule: Repeat) -> String {
        switch rule.unit {
        case "day":
            return Dates.addDays(day, rule.interval)
        case "week":
            guard let earliest = rule.weekdays.min() else { return Dates.addDays(day, 7 * rule.interval) }
            let current = Dates.weekday(day)
            if let later = rule.weekdays.sorted().first(where: { $0 > current }) { return Dates.addDays(day, later - current) }
            return Dates.addDays(day, 7 * rule.interval - current + earliest)
        default:
            let moved = Dates.addMonths(day, rule.unit == "month" ? rule.interval : 12 * rule.interval)
            // A series clamped by a short month returns to its original day afterwards.
            let current = Dates.dayOfMonth(day)
            let clamped = Dates.dayOfMonth(Dates.addDays(day, 1)) == 1
            let anchorDay = clamped && (rule.anchor ?? 0) > current ? (rule.anchor ?? current) : current
            let monthStart = "\(moved.prefix(7))-01"
            let last = Dates.dayOfMonth(Dates.addDays(Dates.addMonths(monthStart, 1), -1))
            return "\(moved.prefix(8))\(String(format: "%02d", min(anchorDay, last)))"
        }
    }

    /// Changes the due date and moves the reminder by the same number of days.
    static func moveDue(_ task: TaskItem, to dueDate: String) -> TaskItem {
        var moved = task
        if let reminder = task.reminderAt, let from = task.dueDate {
            moved.reminderAt = Dates.shiftTime(reminder, days: Dates.daysBetween(from, dueDate))
        }
        moved.dueDate = dueDate
        moved.reminderFired = false
        return moved
    }

    private static func withAnchor(_ rule: Repeat, _ due: String) -> Repeat {
        var anchored = rule
        anchored.anchor = max(rule.anchor ?? 0, Dates.dayOfMonth(due))
        return anchored
    }

    /// The follow-on task created when a repeating task is completed.
    static func nextOccurrence(_ task: TaskItem, today: String, id: String, now: String) -> TaskItem? {
        guard let rule = task.repeatRule else { return nil }
        let from = task.dueDate ?? today
        var seed = task
        seed.dueDate = from
        var next = moveDue(seed, to: nextDate(from, rule))
        next.repeatRule = withAnchor(rule, from)
        next.id = id
        next.createdAt = now
        next.completed = false
        next.completedAt = nil
        next.myDayDate = nil
        next.spawnedId = nil
        next.steps = task.steps.map { Step(id: $0.id, title: $0.title, completed: false) }
        next.files = []
        return next
    }

    /// Advances a missed repeating task to its first occurrence on or after today.
    static func skipToCurrent(_ task: TaskItem, today: String) -> TaskItem {
        guard let rule = task.repeatRule, let start = task.dueDate else { return task }
        let anchored = withAnchor(rule, start)
        var due = start
        while due < today { due = nextDate(due, anchored) }
        guard due != start else { return task }
        var moved = moveDue(task, to: due)
        moved.repeatRule = anchored
        return moved
    }

    /// True when the task repeats and its due date has passed, so "Skip to today" applies.
    static func canSkip(_ task: TaskItem, today: String) -> Bool {
        !task.completed && task.repeatRule != nil && task.dueDate.map { $0 < today } == true
            && skipToCurrent(task, today: today).dueDate != task.dueDate
    }

    /// Every task that has to be saved when completion is toggled.
    static func toggleComplete(_ task: TaskItem, today: String, now: String, newID: String, exists: (String) -> Bool) -> [TaskItem] {
        var changed = task
        if task.completed {
            changed.completed = false
            changed.completedAt = nil
            return [changed]
        }
        changed.completed = true
        changed.completedAt = now
        // Re-completing must not create a second copy of the next occurrence.
        if let spawned = task.spawnedId, exists(spawned) { return [changed] }
        guard let next = nextOccurrence(task, today: today, id: newID, now: now) else { return [changed] }
        changed.spawnedId = next.id
        return [changed, next]
    }

    static func newTask(id: String, listId: String, title: String, createdAt: String, position: Double) -> TaskItem {
        TaskItem(
            id: id, listId: listId, title: title, note: "", completed: false, completedAt: nil, important: false,
            myDayDate: nil, dueDate: nil, reminderAt: nil, reminderFired: false, repeatRule: nil,
            categories: [], steps: [], files: [], position: position, createdAt: createdAt, spawnedId: nil
        )
    }

    /// Smart lists have no tasks of their own, so a task added there goes to Tasks.
    static func targetList(_ viewID: String) -> String {
        ["myday", "important", "planned", "all", "completed"].contains(viewID) ? inboxID : viewID
    }
}
