package com.palapple.tickwell

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import java.time.Instant

private const val CHANNEL = "reminders"
private const val EXTRA_TITLE = "title"

/** Keeps Android's alarms in step with the tasks' reminders. */
class ReminderScheduler(private val context: Context) {
    private val alarms = context.getSystemService(AlarmManager::class.java)
    private val prefs = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)

    fun allowed(): Boolean = context.getSystemService(NotificationManager::class.java).areNotificationsEnabled() &&
        (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

    /** Ids with an alarm set, for tests and for cancelling. */
    fun scheduled(): Set<String> = prefs.getStringSet("ids", emptySet()).orEmpty()

    /** Replaces the pending alarms with the current plan. An empty plan clears them. */
    fun sync(tasks: List<TaskItem>, enabled: Boolean) {
        val plan = if (enabled && allowed()) ReminderPlan.upcoming(tasks, Instant.now()) else emptyList()
        val next = plan.map { it.id }.toSet()
        (scheduled() - next).forEach { alarms.cancel(alarmIntent(it, "")) }
        plan.forEach { item ->
            val intent = alarmIntent(item.id, item.title)
            val at = item.at.toEpochMilli()
            if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
            } else {
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent)
            }
        }
        prefs.edit().putStringSet("ids", next).apply()
    }

    private fun alarmIntent(id: String, title: String): PendingIntent {
        // The data URI keeps each task's alarm separate from the others.
        val intent = Intent(context, ReminderReceiver::class.java)
            .setData(Uri.parse("tickwell://reminder/$id"))
            .putExtra(EXTRA_TITLE, title)
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
}

/** Posts the notification when a reminder comes due. */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH))
        val open = PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = android.app.Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_reminder)
            .setContentTitle("Reminder")
            .setContentText(intent.getStringExtra(EXTRA_TITLE))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        manager.notify(intent.data.toString(), 0, notification)
    }
}

/** Alarms do not survive a restart or an app update, so set them again from the cached tasks. */
class RestoreRemindersReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val state = StateCache(context).load() ?: return
        val scheduler = ReminderScheduler(context)
        scheduler.sync(state.tasks, state.settings.notifications)
    }
}
