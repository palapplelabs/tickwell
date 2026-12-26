import Testing
@testable import Tickwell

struct ViewLogicTests {
    private let today = "2026-12-20"

    @Test("My Day holds tasks added today and, by default, tasks due today")
    func myDayMembership() {
        let added = Fixtures.task("a", myDay: today)
        let dueToday = Fixtures.task("b", due: today)
        let other = Fixtures.task("c", due: "2026-12-25")
        var settings = Settings.defaults
        #expect([added, dueToday, other].filter { ViewLogic.inView($0, viewID: "myday", today: today, settings: settings) }.map(\.id) == ["a", "b"])
        settings.dueTodayInMyDay = false
        #expect([added, dueToday, other].filter { ViewLogic.inView($0, viewID: "myday", today: today, settings: settings) }.map(\.id) == ["a"])
    }

    @Test("Smart lists and custom lists pick the right tasks", arguments: [
        ("important", ["imp"]), ("planned", ["due"]), ("all", ["imp", "due", "plain"]), ("completed", ["done"]), ("L1", ["plain"]),
    ])
    func membership(viewID: String, expected: [String]) {
        let tasks = [
            Fixtures.task("imp", important: true), Fixtures.task("due", due: "2026-12-30"),
            Fixtures.task("plain", list: "L1"), Fixtures.task("done", completed: true),
        ]
        #expect(tasks.filter { ViewLogic.inView($0, viewID: viewID, today: today, settings: .defaults) }.map(\.id) == expected)
    }

    @Test("Default order puts starred tasks first, then position")
    func defaultSort() {
        let tasks = [Fixtures.task("a", position: 1), Fixtures.task("b", important: true, position: 3), Fixtures.task("c", position: 2)]
        #expect(ViewLogic.sortTasks(tasks, sort: nil, starredToTop: true).map(\.id) == ["b", "a", "c"])
        #expect(ViewLogic.sortTasks(tasks, sort: nil, starredToTop: false).map(\.id) == ["a", "c", "b"])
    }

    @Test("Sorting by due date puts undated tasks last and honours descending")
    func dueSort() {
        let tasks = [Fixtures.task("none"), Fixtures.task("late", due: "2026-12-30"), Fixtures.task("soon", due: "2026-12-21")]
        #expect(ViewLogic.sortTasks(tasks, sort: SortPref(key: "due", desc: false), starredToTop: false).map(\.id) == ["soon", "late", "none"])
        #expect(ViewLogic.sortTasks(tasks, sort: SortPref(key: "due", desc: true), starredToTop: false).map(\.id) == ["none", "late", "soon"])
    }

    @Test("Sorting alphabetically and by creation date")
    func alphaAndCreated() {
        let tasks = [
            Fixtures.task("b", title: "Banana", created: "2026-01-01T00:00:00.000Z"),
            Fixtures.task("a", title: "apple", created: "2026-02-01T00:00:00.000Z"),
        ]
        #expect(ViewLogic.sortTasks(tasks, sort: SortPref(key: "alpha", desc: false), starredToTop: false).map(\.id) == ["a", "b"])
        #expect(ViewLogic.sortTasks(tasks, sort: SortPref(key: "created", desc: false), starredToTop: false).map(\.id) == ["a", "b"])
    }

    @Test("Planned groups tasks into Earlier, Today, Tomorrow, this week and Later")
    func plannedBuckets() {
        let tasks = [
            Fixtures.task("old", due: "2026-12-01"), Fixtures.task("now", due: today), Fixtures.task("next", due: "2026-12-21"),
            Fixtures.task("week", due: "2026-12-24"), Fixtures.task("far", due: "2027-02-01"),
        ]
        let sections = ViewLogic.plannedSections(tasks, today: today)
        #expect(sections.map(\.key) == ["earlier", "today", "tomorrow", "week", "later"])
        #expect(sections.map { $0.tasks.map(\.id) } == [["old"], ["now"], ["next"], ["week"], ["far"]])
    }

    @Test("Counts open tasks only")
    func openCounts() {
        let state = Fixtures.state([Fixtures.task("a", list: "L1"), Fixtures.task("b", list: "L1", completed: true)])
        #expect(ViewLogic.openCount(state, viewID: "L1", today: today) == 1)
    }

    @Test("Optional smart lists follow settings and auto-hide")
    func visibleSmartLists() {
        var settings = Settings.defaults
        var state = Fixtures.state([], settings: settings)
        #expect(ViewLogic.visibleSmartLists(state, today: today).map(\.id) == ["myday", "important", "planned", inboxID])

        settings.autoHideEmpty = true
        settings.showAll = true
        state = Fixtures.state([Fixtures.task("a", important: true)], settings: settings)
        #expect(ViewLogic.visibleSmartLists(state, today: today).map(\.id) == ["myday", "important", "all", inboxID])
    }

    @Test("Describes repeat rules", arguments: [
        (Repeat(unit: "day", interval: 1, weekdays: []), "Daily"),
        (Repeat(unit: "week", interval: 1, weekdays: [1, 2, 3, 4, 5]), "Weekdays"),
        (Repeat(unit: "month", interval: 1, weekdays: []), "Monthly"),
        (Repeat(unit: "week", interval: 2, weekdays: [1]), "Every 2 weeks on Mon"),
        (Repeat(unit: "week", interval: 1, weekdays: []), "Weekly"),
    ])
    func repeatText(rule: Repeat, expected: String) {
        #expect(ViewLogic.repeatDescription(rule) == expected)
    }
}
