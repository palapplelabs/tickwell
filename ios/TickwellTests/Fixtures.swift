@testable import Tickwell

enum Fixtures {
    static func task(
        _ id: String, list: String = inboxID, title: String = "Task", completed: Bool = false, important: Bool = false,
        due: String? = nil, myDay: String? = nil, position: Double = 0, created: String = "2026-01-01T00:00:00.000Z"
    ) -> TaskItem {
        TaskItem(
            id: id, listId: list, title: title, note: "", completed: completed, completedAt: nil, important: important,
            myDayDate: myDay, dueDate: due, reminderAt: nil, reminderFired: false, repeatRule: nil,
            categories: [], steps: [], files: [], position: position, createdAt: created, spawnedId: nil
        )
    }

    static func state(_ tasks: [TaskItem], settings: Settings = .defaults) -> AppState {
        AppState(tasks: tasks, lists: [TaskList(id: "L1", name: "Private", groupId: nil, position: 0)], groups: [], settings: settings)
    }

    /// A payload shaped like the server's GET /api/state.
    static let stateJSON = """
    {"tasks":[{"id":"t1","listId":"inbox","title":"Pay rent","note":"","completed":false,"completedAt":null,
      "important":true,"myDayDate":"2026-12-20","dueDate":"2026-12-20","reminderAt":"2026-12-20T03:00:00.000Z",
      "reminderFired":false,"repeat":{"unit":"month","interval":1,"weekdays":[]},"categories":["Blue"],
      "steps":[{"id":"s1","title":"Log in","completed":true}],"files":[{"id":"f1","name":"a.pdf","size":10}],
      "position":1.5,"createdAt":"2020-04-20T10:00:00.000Z","spawnedId":null}],
     "lists":[{"id":"L1","name":"Private","groupId":null,"position":0}],
     "groups":[{"id":"G1","name":"Work","position":0,"collapsed":false}],
     "settings":{"confirmDelete":true,"addOnTop":true,"starredToTop":true,"sound":true,"contextMenus":true,
      "notifications":false,"dark":false,"showImportant":true,"showPlanned":true,"showAll":false,"showCompleted":false,
      "autoHideEmpty":false,"dueTodayInMyDay":true,
      "views":{"L1":{"view":"list","sort":{"key":"due","desc":true},"byCategory":false,"theme":"moss"}}}}
    """
}
