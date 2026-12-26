import Foundation
import UserNotifications

/// Which reminders to hand to iOS. Kept separate from the scheduler so it can be tested.
enum ReminderPlan {
    /// iOS keeps at most 64 pending local notifications.
    static let limit = 60

    struct Item: Equatable {
        let id: String
        let title: String
        let fireDate: Date
    }

    /// The soonest reminders that are still ahead, for tasks that are open and have not already alerted.
    static func upcoming(_ tasks: [TaskItem], now: Date) -> [Item] {
        let items = tasks.compactMap { task -> Item? in
            guard !task.completed, !task.reminderFired, let text = task.reminderAt,
                  let date = Dates.parseTime(text), date > now else { return nil }
            return Item(id: task.id, title: task.title, fireDate: date)
        }
        return Array(items.sorted { $0.fireDate < $1.fireDate }.prefix(limit))
    }
}

/// Shows reminders as banners even while the app is open.
final class NotificationDelegate: NSObject, UNUserNotificationCenterDelegate {
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound]
    }
}

/// Keeps iOS's pending notifications in step with the tasks' reminders.
@MainActor
final class ReminderScheduler {
    private let center = UNUserNotificationCenter.current()
    private var lastPlan: [ReminderPlan.Item]?
    private var running: Task<Void, Never>?

    func authorizationStatus() async -> UNAuthorizationStatus {
        await center.notificationSettings().authorizationStatus
    }

    /// Asks iOS for permission the first time; returns whether alerts are allowed.
    func requestAuthorization() async -> Bool {
        switch await authorizationStatus() {
        case .authorized, .provisional, .ephemeral: return true
        case .notDetermined: return (try? await center.requestAuthorization(options: [.alert, .sound])) ?? false
        default: return false
        }
    }

    /// Replaces the pending notifications with the current plan. An empty plan clears them.
    func sync(tasks: [TaskItem], enabled: Bool) {
        let plan = enabled ? ReminderPlan.upcoming(tasks, now: Date()) : []
        guard plan != lastPlan else { return }
        running?.cancel()
        running = Task { [center] in
            let status = await authorizationStatus()
            let allowed = [.authorized, .provisional, .ephemeral].contains(status)
            guard !Task.isCancelled else { return }
            center.removeAllPendingNotificationRequests()
            guard allowed else { return }
            for item in plan {
                let content = UNMutableNotificationContent()
                content.title = "Reminder"
                content.body = item.title
                content.sound = .default
                let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, item.fireDate.timeIntervalSinceNow), repeats: false)
                try? await center.add(UNNotificationRequest(identifier: item.id, content: content, trigger: trigger))
            }
            if !Task.isCancelled { lastPlan = plan }
        }
    }
}
