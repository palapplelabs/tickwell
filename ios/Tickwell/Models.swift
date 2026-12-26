import Foundation

// Mirrors shared/types.ts. The server validates every record, so these decode strictly.

struct Step: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var completed: Bool
}

struct FileRef: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var size: Int
}

struct Repeat: Codable, Hashable {
    var unit: String // day | week | month | year
    var interval: Int
    var weekdays: [Int]
    var anchor: Int?
}

struct TaskItem: Codable, Identifiable, Hashable {
    var id: String
    var listId: String
    var title: String
    var note: String
    var completed: Bool
    var completedAt: String?
    var important: Bool
    var myDayDate: String?
    var dueDate: String?
    var reminderAt: String?
    var reminderFired: Bool
    var repeatRule: Repeat?
    var categories: [String]
    var steps: [Step]
    var files: [FileRef]
    var position: Double
    var createdAt: String
    var spawnedId: String?

    enum CodingKeys: String, CodingKey {
        case id, listId, title, note, completed, completedAt, important, myDayDate, dueDate
        case reminderAt, reminderFired, repeatRule = "repeat", categories, steps, files
        case position, createdAt, spawnedId
    }

    /// The server rejects a record that is missing a key, so empty values are sent as explicit nulls
    /// (Swift would otherwise leave them out). The repeat's optional anchor is the reverse: it must be omitted.
    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id)
        try c.encode(listId, forKey: .listId)
        try c.encode(title, forKey: .title)
        try c.encode(note, forKey: .note)
        try c.encode(completed, forKey: .completed)
        try c.encode(completedAt, forKey: .completedAt)
        try c.encode(important, forKey: .important)
        try c.encode(myDayDate, forKey: .myDayDate)
        try c.encode(dueDate, forKey: .dueDate)
        try c.encode(reminderAt, forKey: .reminderAt)
        try c.encode(reminderFired, forKey: .reminderFired)
        try c.encode(repeatRule, forKey: .repeatRule)
        try c.encode(categories, forKey: .categories)
        try c.encode(steps, forKey: .steps)
        try c.encode(files, forKey: .files)
        try c.encode(position, forKey: .position)
        try c.encode(createdAt, forKey: .createdAt)
        try c.encode(spawnedId, forKey: .spawnedId)
    }
}

/// One edit sent to POST /api/changes. A delete carries a null value.
enum Change: Encodable {
    case putTask(TaskItem)
    case deleteTask(String)

    private enum CodingKeys: String, CodingKey { case kind, id, value }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode("tasks", forKey: .kind)
        switch self {
        case .putTask(let task):
            try c.encode(task.id, forKey: .id)
            try c.encode(task, forKey: .value)
        case .deleteTask(let id):
            try c.encode(id, forKey: .id)
            try c.encodeNil(forKey: .value)
        }
    }
}

extension AppState {
    /// The state after applying edits locally, before the server has confirmed them.
    func applying(_ changes: [Change]) -> AppState {
        var next = self
        for change in changes {
            switch change {
            case .putTask(let task):
                if let index = next.tasks.firstIndex(where: { $0.id == task.id }) { next.tasks[index] = task } else { next.tasks.append(task) }
            case .deleteTask(let id):
                next.tasks.removeAll { $0.id == id }
            }
        }
        return next
    }
}

struct TaskList: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var groupId: String?
    var position: Double
}

struct TaskGroup: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var position: Double
    var collapsed: Bool
}

struct SortPref: Codable, Hashable {
    var key: String // importance | due | myday | alpha | created
    var desc: Bool
}

struct ViewPrefs: Codable, Hashable {
    var view: String
    var sort: SortPref?
    var byCategory: Bool
    var theme: String
}

struct Settings: Codable, Hashable {
    var confirmDelete: Bool
    var addOnTop: Bool
    var starredToTop: Bool
    var sound: Bool
    var contextMenus: Bool
    var notifications: Bool
    var dark: Bool
    var showImportant: Bool
    var showPlanned: Bool
    var showAll: Bool
    var showCompleted: Bool
    var autoHideEmpty: Bool
    var dueTodayInMyDay: Bool
    var views: [String: ViewPrefs]

    static let defaults = Settings(
        confirmDelete: true, addOnTop: true, starredToTop: true, sound: true,
        contextMenus: true, notifications: false, dark: false,
        showImportant: true, showPlanned: true, showAll: false, showCompleted: false,
        autoHideEmpty: false, dueTodayInMyDay: true, views: [:]
    )
}

struct AppState: Codable, Hashable {
    var tasks: [TaskItem]
    var lists: [TaskList]
    var groups: [TaskGroup]
    var settings: Settings
}

let inboxID = "inbox"
