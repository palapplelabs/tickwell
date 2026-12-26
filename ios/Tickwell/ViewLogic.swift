import Foundation

struct SmartList: Identifiable, Hashable {
    let id: String
    let title: String
    let symbol: String
}

struct TaskSection: Identifiable, Hashable {
    let key: String
    let label: String
    let tasks: [TaskItem]
    var id: String { key }
}

/// Ports of shared/views.ts: which tasks belong to a list, and in what order.
enum ViewLogic {
    static let smartLists: [SmartList] = [
        SmartList(id: "myday", title: "My Day", symbol: "sun.max"),
        SmartList(id: "important", title: "Important", symbol: "star"),
        SmartList(id: "planned", title: "Planned", symbol: "calendar"),
        SmartList(id: "all", title: "All", symbol: "tray.full"),
        SmartList(id: "completed", title: "Completed", symbol: "checkmark.circle"),
        SmartList(id: inboxID, title: "Tasks", symbol: "house"),
    ]

    static func smartList(_ id: String) -> SmartList? { smartLists.first { $0.id == id } }

    static func inMyDay(_ task: TaskItem, today: String, settings: Settings) -> Bool {
        if task.myDayDate == today { return true }
        return settings.dueTodayInMyDay && task.dueDate == today
    }

    static func inView(_ task: TaskItem, viewID: String, today: String, settings: Settings) -> Bool {
        switch viewID {
        case "myday": return inMyDay(task, today: today, settings: settings)
        case "important": return task.important
        case "planned": return task.dueDate != nil
        case "all": return !task.completed
        case "completed": return task.completed
        default: return task.listId == viewID
        }
    }

    static func prefs(_ settings: Settings, viewID: String) -> ViewPrefs {
        settings.views[viewID] ?? ViewPrefs(view: "grid", sort: nil, byCategory: false, theme: "plain")
    }

    private static func cmp<T: Comparable>(_ a: T, _ b: T) -> Int { a < b ? -1 : (a > b ? 1 : 0) }

    private static func compare(_ key: String, _ a: TaskItem, _ b: TaskItem) -> Int {
        switch key {
        case "importance": return cmp(b.important ? 1 : 0, a.important ? 1 : 0)
        case "due": return cmp(a.dueDate ?? "\u{FFFF}", b.dueDate ?? "\u{FFFF}")
        case "myday": return cmp(b.myDayDate ?? "", a.myDayDate ?? "")
        case "alpha": return a.title.localizedCompare(b.title).rawValue
        case "created": return cmp(b.createdAt, a.createdAt)
        default: return 0
        }
    }

    static func sortTasks(_ tasks: [TaskItem], sort: SortPref?, starredToTop: Bool) -> [TaskItem] {
        tasks.sorted { a, b in
            let order: Int
            if let sort {
                order = compare(sort.key, a, b) * (sort.desc ? -1 : 1)
            } else {
                order = starredToTop ? compare("importance", a, b) : 0
            }
            return order != 0 ? order < 0 : a.position < b.position
        }
    }

    static func plannedSections(_ tasks: [TaskItem], today: String) -> [TaskSection] {
        let tomorrow = Dates.addDays(today, 1)
        let weekEnd = Dates.addDays(today, 6)
        let rangeLabel = "\(Dates.shortDay(Dates.addDays(today, 2))) to \(Dates.shortDay(weekEnd))"
        let buckets: [(String, String, (String) -> Bool)] = [
            ("earlier", "Earlier", { $0 < today }),
            ("today", "Today", { $0 == today }),
            ("tomorrow", "Tomorrow", { $0 == tomorrow }),
            ("week", rangeLabel, { $0 > tomorrow && $0 <= weekEnd }),
            ("later", "Later", { $0 > weekEnd }),
        ]
        return buckets.map { key, label, test in
            let matching = tasks.filter { $0.dueDate.map(test) ?? false }
            return TaskSection(key: key, label: label, tasks: sortTasks(matching, sort: SortPref(key: "due", desc: false), starredToTop: false))
        }
    }

    static func openCount(_ state: AppState, viewID: String, today: String) -> Int {
        state.tasks.filter { !$0.completed && inView($0, viewID: viewID, today: today, settings: state.settings) }.count
    }

    /// Smart lists switched on in settings, hiding empty ones when the user asked for that.
    static func visibleSmartLists(_ state: AppState, today: String) -> [SmartList] {
        let s = state.settings
        let enabled: [String: Bool] = ["important": s.showImportant, "planned": s.showPlanned, "all": s.showAll, "completed": s.showCompleted]
        return smartLists.filter { list in
            if enabled[list.id] == false { return false }
            let optional = enabled[list.id] != nil
            return !(s.autoHideEmpty && optional && list.id != "completed" && openCount(state, viewID: list.id, today: today) == 0)
        }
    }

    static func orderedLists(_ state: AppState, in groupID: String?) -> [TaskList] {
        state.lists.filter { $0.groupId == groupID }.sorted { $0.position < $1.position }
    }

    /// Matches repeatLabel() in the web app.
    static func repeatDescription(_ rule: Repeat) -> String {
        if rule.unit == "week", rule.interval == 1, rule.weekdays == TaskLogic.weekdays.weekdays { return "Weekdays" }
        let names = ["day": "Daily", "week": "Weekly", "month": "Monthly", "year": "Yearly"]
        let base = rule.interval == 1 ? (names[rule.unit] ?? "Repeats") : "Every \(rule.interval) \(rule.unit)s"
        let days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        let on = rule.weekdays.sorted().compactMap { days.indices.contains($0) ? days[$0] : nil }
        return on.isEmpty ? base : "\(base) on \(on.joined(separator: ", "))"
    }
}
