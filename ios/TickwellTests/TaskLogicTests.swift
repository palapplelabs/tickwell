import Foundation
import Testing
@testable import Tickwell

/// Ported from the web app's shared/domain.test.ts so both apps repeat tasks the same way.
struct TaskLogicTests {
    private let today = "2026-12-20"

    private func task(_ over: (inout TaskItem) -> Void = { _ in }) -> TaskItem {
        var t = Fixtures.task("a", list: "l")
        over(&t)
        return t
    }

    @Test("Computes the next date for each unit")
    func nextDates() {
        #expect(TaskLogic.nextDate(today, Repeat(unit: "day", interval: 3, weekdays: [])) == "2026-12-23")
        #expect(TaskLogic.nextDate(today, Repeat(unit: "week", interval: 2, weekdays: [])) == "2027-01-03")
        #expect(TaskLogic.nextDate("2026-12-18", TaskLogic.weekdays) == "2026-12-21")
        #expect(TaskLogic.nextDate("2026-12-21", TaskLogic.weekdays) == "2026-12-22")
        #expect(TaskLogic.nextDate("2028-02-29", Repeat(unit: "year", interval: 1, weekdays: [])) == "2029-02-28")
    }

    @Test("Month-end series returns to the original day after a short month")
    func monthEnd() throws {
        let jan = task { $0.dueDate = "2026-01-31"; $0.repeatRule = Repeat(unit: "month", interval: 1, weekdays: []) }
        let feb = try #require(TaskLogic.nextOccurrence(jan, today: today, id: "b", now: "now"))
        let mar = try #require(TaskLogic.nextOccurrence(feb, today: today, id: "c", now: "now"))
        #expect([feb.dueDate, mar.dueDate] == ["2026-02-28", "2026-03-31"])
    }

    @Test("Leaves a manually chosen mid-month date alone")
    func midMonth() {
        #expect(TaskLogic.nextDate("2026-03-15", Repeat(unit: "month", interval: 1, weekdays: [], anchor: 31)) == "2026-04-15")
    }

    @Test("Creates a fresh next occurrence and moves the reminder with it")
    func nextOccurrence() throws {
        let nine = try #require(Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 20, hour: 9)))
        let source = task {
            $0.dueDate = today
            $0.reminderAt = Dates.isoString(nine)
            $0.repeatRule = Repeat(unit: "week", interval: 1, weekdays: [])
            $0.steps = [Step(id: "s", title: "x", completed: true)]
            $0.myDayDate = today
        }
        let next = try #require(TaskLogic.nextOccurrence(source, today: today, id: "b", now: "now"))
        #expect(next.dueDate == "2026-12-27")
        let moved = try #require(next.reminderAt.flatMap(Dates.parseTime))
        #expect(Calendar.current.component(.day, from: moved) == 27)
        #expect(Calendar.current.component(.hour, from: moved) == 9)
        #expect(next.steps.first?.completed == false)
        #expect(next.myDayDate == nil && !next.completed && next.id == "b")
        #expect(TaskLogic.nextOccurrence(task(), today: today, id: "b", now: "now") == nil)
    }

    @Test("Skips missed occurrences and keeps the month-end day")
    func skipToCurrent() {
        let missed = task { $0.dueDate = "2026-01-31"; $0.repeatRule = Repeat(unit: "month", interval: 1, weekdays: []) }
        #expect(TaskLogic.skipToCurrent(missed, today: "2026-03-15").dueDate == "2026-03-31")
        #expect(TaskLogic.skipToCurrent(task(), today: today).dueDate == nil)
    }

    @Test("Skip lands on today when a daily task is weeks behind")
    func skipDailyToToday() {
        let behind = task { $0.dueDate = "2026-12-01"; $0.repeatRule = Repeat(unit: "day", interval: 1, weekdays: []) }
        #expect(TaskLogic.skipToCurrent(behind, today: today).dueDate == today)
    }

    @Test("Offers skip only for open, repeating tasks that are overdue")
    func canSkip() {
        let rule = Repeat(unit: "day", interval: 1, weekdays: [])
        #expect(TaskLogic.canSkip(task { $0.dueDate = "2026-12-01"; $0.repeatRule = rule }, today: today))
        #expect(!TaskLogic.canSkip(task { $0.dueDate = today; $0.repeatRule = rule }, today: today))
        #expect(!TaskLogic.canSkip(task { $0.dueDate = "2026-12-01" }, today: today))
        #expect(!TaskLogic.canSkip(task { $0.dueDate = "2026-12-01"; $0.repeatRule = rule; $0.completed = true }, today: today))
    }

    @Test("Completing a repeating task saves it and its next occurrence once")
    func completeRepeating() {
        let repeating = task { $0.dueDate = today; $0.repeatRule = Repeat(unit: "day", interval: 1, weekdays: []) }
        let first = TaskLogic.toggleComplete(repeating, today: today, now: "n", newID: "next") { _ in false }
        #expect(first.count == 2 && first[0].completed && first[0].spawnedId == "next" && first[1].dueDate == "2026-12-21")

        var reopened = first[0]
        reopened.completed = false
        let again = TaskLogic.toggleComplete(reopened, today: today, now: "n", newID: "other") { $0 == "next" }
        #expect(again.count == 1)
    }

    @Test("Un-completing clears the completion time")
    func uncomplete() {
        let done = task { $0.completed = true; $0.completedAt = "x" }
        let result = TaskLogic.toggleComplete(done, today: today, now: "n", newID: "z") { _ in false }
        #expect(result.count == 1 && !result[0].completed && result[0].completedAt == nil)
    }

    @Test("Smart lists add to Tasks, custom lists to themselves", arguments: [
        ("myday", inboxID), ("important", inboxID), ("planned", inboxID), ("all", inboxID), ("L1", "L1"), (inboxID, inboxID),
    ])
    func targetList(view: String, expected: String) {
        #expect(TaskLogic.targetList(view) == expected)
    }
}

struct EncodingTests {
    /// The server rejects records with a missing key, so empty values must be explicit nulls.
    @Test("Encodes empty fields as null and omits an empty repeat anchor")
    func serverShape() throws {
        var t = Fixtures.task("a")
        t.repeatRule = Repeat(unit: "day", interval: 1, weekdays: [])
        let object = try #require(try JSONSerialization.jsonObject(with: JSONEncoder().encode(Change.putTask(t))) as? [String: Any])
        let value = try #require(object["value"] as? [String: Any])
        for key in ["completedAt", "myDayDate", "dueDate", "reminderAt", "spawnedId"] {
            #expect(value[key] is NSNull, "\(key) must be null")
        }
        #expect(Set(value.keys) == [
            "id", "listId", "title", "note", "completed", "completedAt", "important", "myDayDate", "dueDate", "reminderAt",
            "reminderFired", "repeat", "categories", "steps", "files", "position", "createdAt", "spawnedId",
        ])
        let rule = try #require(value["repeat"] as? [String: Any])
        #expect(rule["anchor"] == nil)
        #expect(object["kind"] as? String == "tasks" && object["id"] as? String == "a")
    }

    @Test("A task with no repeat sends repeat as null")
    func nullRepeat() throws {
        let object = try #require(try JSONSerialization.jsonObject(with: JSONEncoder().encode(Change.putTask(Fixtures.task("a")))) as? [String: Any])
        #expect((object["value"] as? [String: Any])?["repeat"] is NSNull)
    }

    @Test("A delete sends a null value")
    func deleteShape() throws {
        let object = try #require(try JSONSerialization.jsonObject(with: JSONEncoder().encode(Change.deleteTask("a"))) as? [String: Any])
        #expect(object["value"] is NSNull && object["id"] as? String == "a")
    }

    @Test("Applying changes adds, replaces and removes tasks")
    func applying() {
        let state = Fixtures.state([Fixtures.task("a", title: "Old")])
        var edited = Fixtures.task("a", title: "New")
        edited.important = true
        let result = state.applying([.putTask(edited), .putTask(Fixtures.task("b")), .deleteTask("zzz")])
        #expect(result.tasks.map(\.id) == ["a", "b"] && result.tasks[0].title == "New")
        #expect(result.applying([.deleteTask("a")]).tasks.map(\.id) == ["b"])
    }
}

struct ReminderPlanTests {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    private func task(_ id: String, offset: TimeInterval?, _ change: (inout TaskItem) -> Void = { _ in }) -> TaskItem {
        var t = Fixtures.task(id)
        t.reminderAt = offset.map { Dates.isoString(now.addingTimeInterval($0)) }
        change(&t)
        return t
    }

    @Test("Plans only open, unfired reminders that are still ahead, soonest first")
    func upcoming() {
        let tasks = [
            task("later", offset: 7200), task("soon", offset: 60), task("past", offset: -60),
            task("none", offset: nil), task("done", offset: 60) { $0.completed = true },
            task("fired", offset: 60) { $0.reminderFired = true },
        ]
        #expect(ReminderPlan.upcoming(tasks, now: now).map(\.id) == ["soon", "later"])
    }

    @Test("Never plans more than iOS can hold")
    func limited() {
        let tasks = (0..<100).map { task("t\($0)", offset: Double($0 + 1) * 60) }
        let plan = ReminderPlan.upcoming(tasks, now: now)
        #expect(plan.count == ReminderPlan.limit && plan.first?.id == "t0")
    }
}

struct SettingsEncodingTests {
    @Test("Settings round-trip with every key the server checks")
    func roundTrip() throws {
        var settings = Settings.defaults
        settings.notifications = true
        let data = try JSONEncoder().encode(settings)
        let object = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        for key in ["confirmDelete", "addOnTop", "starredToTop", "sound", "contextMenus", "notifications", "dark",
                    "showImportant", "showPlanned", "showAll", "showCompleted", "autoHideEmpty", "dueTodayInMyDay"] {
            #expect(object[key] is Bool, "\(key) must be a boolean")
        }
        #expect(object["views"] is [String: Any])
        #expect(try JSONDecoder().decode(Settings.self, from: data) == settings)
    }
}
