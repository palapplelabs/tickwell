package com.palapple.tickwell

import java.time.Instant

/** Which reminders to hand to Android. Kept separate from the scheduler so it can be tested. */
object ReminderPlan {
    /** The same ceiling as the iPhone app, well under Android's alarm limit. */
    const val LIMIT = 60

    data class Item(val id: String, val title: String, val at: Instant)

    /** The soonest reminders that are still ahead, for tasks that are open and have not already alerted. */
    fun upcoming(tasks: List<TaskItem>, now: Instant): List<Item> = tasks.mapNotNull { task ->
        val at = task.reminderAt?.let(Dates::parseTime)
        if (task.completed || task.reminderFired || at == null || !at.isAfter(now)) null else Item(task.id, task.title, at)
    }.sortedBy { it.at }.take(LIMIT)
}
