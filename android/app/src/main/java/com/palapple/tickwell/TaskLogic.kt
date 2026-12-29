package com.palapple.tickwell

/** Ports of shared/repeat.ts and shared/tasks.ts, so the phone and the web app agree on repeats. */
object TaskLogic {
    val weekdays = Repeat(unit = "week", interval = 1, weekdays = listOf(1, 2, 3, 4, 5))

    /** The first occurrence strictly after [day]. */
    fun nextDate(day: String, rule: Repeat): String = when (rule.unit) {
        "day" -> Dates.addDays(day, rule.interval)
        "week" -> {
            val days = rule.weekdays.sorted()
            if (days.isEmpty()) {
                Dates.addDays(day, 7 * rule.interval)
            } else {
                val current = Dates.weekday(day)
                val later = days.firstOrNull { it > current }
                if (later != null) Dates.addDays(day, later - current)
                else Dates.addDays(day, 7 * rule.interval - current + days.first())
            }
        }
        else -> {
            val moved = Dates.addMonths(day, if (rule.unit == "month") rule.interval else 12 * rule.interval)
            // A series clamped by a short month returns to its original day afterwards.
            val current = Dates.dayOfMonth(day)
            val clamped = Dates.dayOfMonth(Dates.addDays(day, 1)) == 1
            val anchorDay = if (clamped && (rule.anchor ?: 0) > current) rule.anchor ?: current else current
            val last = Dates.date(moved)?.lengthOfMonth() ?: 28
            moved.take(8) + minOf(anchorDay, last).toString().padStart(2, '0')
        }
    }

    /** Changes the due date and moves the reminder by the same number of days. */
    fun moveDue(task: TaskItem, dueDate: String): TaskItem {
        val from = task.dueDate
        val reminder = task.reminderAt
        val moved = if (reminder != null && from != null) Dates.shiftTime(reminder, Dates.daysBetween(from, dueDate)) else reminder
        return task.copy(dueDate = dueDate, reminderAt = moved, reminderFired = false)
    }

    private fun withAnchor(rule: Repeat, due: String) = rule.copy(anchor = maxOf(rule.anchor ?: 0, Dates.dayOfMonth(due)))

    /** The follow-on task created when a repeating task is completed. */
    fun nextOccurrence(task: TaskItem, today: String, id: String, now: String): TaskItem? {
        val rule = task.repeatRule ?: return null
        val from = task.dueDate ?: today
        return moveDue(task.copy(dueDate = from), nextDate(from, rule)).copy(
            repeatRule = withAnchor(rule, from),
            id = id,
            createdAt = now,
            completed = false,
            completedAt = null,
            myDayDate = null,
            spawnedId = null,
            steps = task.steps.map { it.copy(completed = false) },
            files = emptyList(),
        )
    }

    /** Advances a missed repeating task to its first occurrence on or after today. */
    fun skipToCurrent(task: TaskItem, today: String): TaskItem {
        val rule = task.repeatRule ?: return task
        val start = task.dueDate ?: return task
        val anchored = withAnchor(rule, start)
        var due = start
        while (due < today) due = nextDate(due, anchored)
        return if (due == start) task else moveDue(task, due).copy(repeatRule = anchored)
    }

    /** True when the task repeats and its due date has passed, so "Skip to today" applies. */
    fun canSkip(task: TaskItem, today: String): Boolean {
        val due = task.dueDate ?: return false
        return !task.completed && task.repeatRule != null && due < today && skipToCurrent(task, today).dueDate != due
    }

    /** Every task that has to be saved when completion is toggled. */
    fun toggleComplete(task: TaskItem, today: String, now: String, newId: String, exists: (String) -> Boolean): List<TaskItem> {
        if (task.completed) return listOf(task.copy(completed = false, completedAt = null))
        val done = task.copy(completed = true, completedAt = now)
        // Re-completing must not create a second copy of the next occurrence.
        val spawned = task.spawnedId
        if (spawned != null && exists(spawned)) return listOf(done)
        val next = nextOccurrence(task, today, newId, now) ?: return listOf(done)
        return listOf(done.copy(spawnedId = next.id), next)
    }

    fun newTask(id: String, listId: String, title: String, createdAt: String, position: Double) = TaskItem(
        id = id, listId = listId, title = title, note = "", completed = false, completedAt = null, important = false,
        myDayDate = null, dueDate = null, reminderAt = null, reminderFired = false, repeatRule = null,
        categories = emptyList(), steps = emptyList(), files = emptyList(), position = position, createdAt = createdAt, spawnedId = null,
    )

    /** Smart lists have no tasks of their own, so a task added there goes to Tasks. */
    fun targetList(viewId: String): String =
        if (viewId in listOf("myday", "important", "planned", "all", "completed")) INBOX_ID else viewId
}
