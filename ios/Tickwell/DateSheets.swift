import SwiftUI

/// Due date: Today, Tomorrow, Next Week, or any date, like To Do's Due sheet.
struct DueSheet: View {
    let current: String?
    let onPick: (String?) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var picking = false
    @State private var date = Date()

    var body: some View {
        let today = Dates.today()
        NavigationStack {
            List {
                if picking {
                    DatePicker("Date", selection: $date, displayedComponents: .date).datePickerStyle(.graphical)
                    Button("Done") { choose(Dates.day(date)) }.fontWeight(.medium)
                } else {
                    choice("Today", symbol: "calendar", day: today, detail: Dates.shortDay(today))
                    choice("Tomorrow", symbol: "calendar.badge.plus", day: Dates.addDays(today, 1), detail: Dates.shortDay(Dates.addDays(today, 1)))
                    choice("Next Week", symbol: "calendar.day.timeline.right", day: Dates.nextMonday(today), detail: Dates.shortDay(Dates.nextMonday(today)))
                    Button { picking = true } label: { Label("Pick a Date", systemImage: "calendar.badge.clock") }
                    if current != nil {
                        Button("Remove due date", role: .destructive) { choose(nil) }
                    }
                }
            }
            .navigationTitle("Due")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
        .onAppear { date = current.flatMap(Dates.date) ?? Date() }
    }

    private func choose(_ day: String?) {
        onPick(day)
        dismiss()
    }

    private func choice(_ title: String, symbol: String, day: String, detail: String) -> some View {
        Button { choose(day) } label: {
            HStack {
                Label(title, systemImage: symbol)
                Spacer()
                Text(detail).foregroundStyle(Palette.muted)
            }
        }
    }
}

/// Reminder: a date and time.
struct ReminderSheet: View {
    let current: Date?
    let onPick: (Date?) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var date = Date().addingTimeInterval(3600)

    var body: some View {
        NavigationStack {
            List {
                DatePicker("Remind me", selection: $date, displayedComponents: [.date, .hourAndMinute]).datePickerStyle(.graphical)
                Button("Done") { choose(date) }.fontWeight(.medium)
                if current != nil {
                    Button("Remove reminder", role: .destructive) { choose(nil) }
                }
            }
            .navigationTitle("Reminder")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
        .presentationDetents([.large])
        .onAppear { if let current { date = current } }
    }

    private func choose(_ picked: Date?) {
        onPick(picked)
        dismiss()
    }
}
