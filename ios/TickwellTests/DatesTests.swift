import Foundation
import Testing
@testable import Tickwell

struct DatesTests {
    private let english = Locale(identifier: "en_GB")

    @Test("Adds days across month and year boundaries")
    func addDays() {
        #expect(Dates.addDays("2026-12-31", 1) == "2027-01-01")
        #expect(Dates.addDays("2026-03-01", -1) == "2026-02-28")
    }

    @Test("Formats relative days")
    func relativeDays() {
        #expect(Dates.formatDay("2026-12-20", today: "2026-12-20") == "Today")
        #expect(Dates.formatDay("2026-12-21", today: "2026-12-20") == "Tomorrow")
        #expect(Dates.formatDay("2026-12-19", today: "2026-12-20") == "Yesterday")
    }

    @Test("Shows the year only when it differs")
    func yearOnlyWhenDifferent() {
        #expect(!Dates.formatDay("2026-12-25", today: "2026-12-20", locale: english).contains("2026"))
        #expect(Dates.formatDay("2025-02-09", today: "2026-12-20", locale: english).contains("2025"))
    }

    @Test("Writes the My Day heading")
    func longDay() {
        #expect(Dates.longDay("2026-12-20", locale: english) == "Sunday 20 December")
    }

    @Test("Parses timestamps with and without fractional seconds")
    func parsesTimes() {
        #expect(Dates.parseTime("2026-12-20T03:00:00.000Z") != nil)
        #expect(Dates.parseTime("2026-12-20T03:00:00Z") != nil)
        #expect(Dates.parseTime("not a date") == nil)
    }
}
