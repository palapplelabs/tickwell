import Foundation

/// Calendar dates are local "YYYY-MM-DD" strings, matching the web app.
enum Dates {
    private static var calendar: Calendar { .current }

    static func day(_ date: Date) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }

    static func today() -> String { day(Date()) }

    static func date(_ day: String) -> Date? {
        let parts = day.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    static func addDays(_ day: String, _ count: Int) -> String {
        guard let start = date(day), let moved = calendar.date(byAdding: .day, value: count, to: start) else { return day }
        return Self.day(moved)
    }

    private static func format(_ date: Date, template: String, locale: Locale) -> String {
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.setLocalizedDateFormatFromTemplate(template)
        return formatter.string(from: date)
    }

    /// "Mon 7 Dec", used for the range label in Planned.
    static func shortDay(_ day: String, locale: Locale = .current) -> String {
        guard let d = date(day) else { return day }
        return format(d, template: "EEEdMMM", locale: locale)
    }

    /// "Today", "Tomorrow", "Yesterday", otherwise a short date (with the year when it differs).
    static func formatDay(_ day: String, today: String, locale: Locale = .current) -> String {
        if day == today { return "Today" }
        if day == addDays(today, 1) { return "Tomorrow" }
        if day == addDays(today, -1) { return "Yesterday" }
        guard let d = date(day) else { return day }
        let sameYear = day.prefix(4) == today.prefix(4)
        return format(d, template: sameYear ? "EEEdMMM" : "EEEdMMMyyyy", locale: locale)
    }

    /// "Sunday 20 December", the My Day heading.
    static func longDay(_ day: String, locale: Locale = .current) -> String {
        guard let d = date(day) else { return day }
        return format(d, template: "EEEEdMMMM", locale: locale)
    }

    /// 0 is Sunday, as in JavaScript's getDay().
    static func weekday(_ day: String) -> Int {
        date(day).map { calendar.component(.weekday, from: $0) - 1 } ?? 0
    }

    static func dayOfMonth(_ day: String) -> Int { Int(day.suffix(2)) ?? 1 }

    /// Adds months, clamping to the last day of a shorter month.
    static func addMonths(_ day: String, _ count: Int) -> String {
        guard let start = date(day) else { return day }
        let parts = calendar.dateComponents([.year, .month, .day], from: start)
        guard let first = calendar.date(from: DateComponents(year: parts.year, month: parts.month, day: 1)),
              let target = calendar.date(byAdding: .month, value: count, to: first),
              let length = calendar.range(of: .day, in: .month, for: target)?.count else { return day }
        let t = calendar.dateComponents([.year, .month], from: target)
        return String(format: "%04d-%02d-%02d", t.year ?? 1970, t.month ?? 1, min(parts.day ?? 1, length))
    }

    static func nextMonday(_ day: String) -> String { addDays(day, 8 - (weekday(day) == 0 ? 7 : weekday(day))) }

    static func daysBetween(_ from: String, _ to: String) -> Int {
        guard let a = date(from), let b = date(to) else { return 0 }
        return calendar.dateComponents([.day], from: a, to: b).day ?? 0
    }

    static func isoString(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: date)
    }

    static func isoNow() -> String { isoString(Date()) }

    /// Moves a timestamp by whole calendar days, keeping the time of day.
    static func shiftTime(_ text: String, days: Int) -> String {
        guard let when = parseTime(text), let moved = calendar.date(byAdding: .day, value: days, to: when) else { return text }
        return isoString(moved)
    }

    /// Server timestamps are ISO 8601, with or without fractional seconds.
    static func parseTime(_ text: String) -> Date? {
        let withFraction = ISO8601DateFormatter()
        withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let found = withFraction.date(from: text) { return found }
        return ISO8601DateFormatter().date(from: text)
    }

    static func formatReminder(_ text: String, locale: Locale = .current) -> String? {
        guard let when = parseTime(text) else { return nil }
        let time = format(when, template: "jmm", locale: locale)
        return "\(formatDay(day(when), today: today(), locale: locale)), \(time)"
    }

    static func formatCreated(_ text: String, locale: Locale = .current) -> String? {
        guard let when = parseTime(text) else { return nil }
        return format(when, template: "EEEdMMMyyyy", locale: locale)
    }
}
