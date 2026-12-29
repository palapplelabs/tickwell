package com.palapple.tickwell

import java.text.Collator

data class SmartList(val id: String, val title: String)

data class TaskSection(val key: String, val label: String, val tasks: List<TaskItem>)

/** Ports of shared/views.ts: which tasks belong to a list, and in what order. */
object ViewLogic {
    val smartLists = listOf(
        SmartList("myday", "My Day"),
        SmartList("important", "Important"),
        SmartList("planned", "Planned"),
        SmartList("all", "All"),
        SmartList("completed", "Completed"),
        SmartList(INBOX_ID, "Tasks"),
    )

    fun smartList(id: String) = smartLists.firstOrNull { it.id == id }

    fun inMyDay(task: TaskItem, today: String, settings: Settings) =
        task.myDayDate == today || (settings.dueTodayInMyDay && task.dueDate == today)

    fun inView(task: TaskItem, viewId: String, today: String, settings: Settings): Boolean = when (viewId) {
        "myday" -> inMyDay(task, today, settings)
        "important" -> task.important
        "planned" -> task.dueDate != null
        "all" -> !task.completed
        "completed" -> task.completed
        else -> task.listId == viewId
    }

    fun prefs(settings: Settings, viewId: String) = settings.views[viewId] ?: ViewPrefs()

    private fun compare(key: String, a: TaskItem, b: TaskItem): Int = when (key) {
        "importance" -> b.important.compareTo(a.important)
        "due" -> (a.dueDate ?: "\uFFFF").compareTo(b.dueDate ?: "\uFFFF")
        "myday" -> (b.myDayDate ?: "").compareTo(a.myDayDate ?: "")
        "alpha" -> Collator.getInstance().compare(a.title, b.title)
        "created" -> b.createdAt.compareTo(a.createdAt)
        else -> 0
    }

    fun sortTasks(tasks: List<TaskItem>, sort: SortPref?, starredToTop: Boolean): List<TaskItem> = tasks.sortedWith { a, b ->
        val order = when {
            sort != null -> compare(sort.key, a, b) * (if (sort.desc) -1 else 1)
            starredToTop -> compare("importance", a, b)
            else -> 0
        }
        if (order != 0) order else a.position.compareTo(b.position)
    }

    fun plannedSections(tasks: List<TaskItem>, today: String): List<TaskSection> {
        val tomorrow = Dates.addDays(today, 1)
        val weekEnd = Dates.addDays(today, 6)
        val range = "${Dates.shortDay(Dates.addDays(today, 2))} to ${Dates.shortDay(weekEnd)}"
        val buckets: List<Triple<String, String, (String) -> Boolean>> = listOf(
            Triple("earlier", "Earlier") { it < today },
            Triple("today", "Today") { it == today },
            Triple("tomorrow", "Tomorrow") { it == tomorrow },
            Triple("week", range) { it > tomorrow && it <= weekEnd },
            Triple("later", "Later") { it > weekEnd },
        )
        return buckets.map { (key, label, test) ->
            val matching = tasks.filter { task -> task.dueDate?.let(test) == true }
            TaskSection(key, label, sortTasks(matching, SortPref("due", false), starredToTop = false))
        }
    }

    fun openCount(state: AppState, viewId: String, today: String) =
        state.tasks.count { !it.completed && inView(it, viewId, today, state.settings) }

    /** Smart lists switched on in settings, hiding empty ones when the user asked for that. */
    fun visibleSmartLists(state: AppState, today: String): List<SmartList> {
        val s = state.settings
        val optional = mapOf("important" to s.showImportant, "planned" to s.showPlanned, "all" to s.showAll, "completed" to s.showCompleted)
        return smartLists.filter { list ->
            val enabled = optional[list.id] ?: return@filter true
            enabled && !(s.autoHideEmpty && list.id != "completed" && openCount(state, list.id, today) == 0)
        }
    }

    fun orderedLists(state: AppState, groupId: String?) = state.lists.filter { it.groupId == groupId }.sortedBy { it.position }

    /** Matches repeatLabel() in the web app. */
    fun repeatDescription(rule: Repeat): String {
        if (rule.unit == "week" && rule.interval == 1 && rule.weekdays == TaskLogic.weekdays.weekdays) return "Weekdays"
        val names = mapOf("day" to "Daily", "week" to "Weekly", "month" to "Monthly", "year" to "Yearly")
        val base = if (rule.interval == 1) names[rule.unit] ?: "Repeats" else "Every ${rule.interval} ${rule.unit}s"
        val days = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
        val on = rule.weekdays.sorted().mapNotNull { days.getOrNull(it) }
        return if (on.isEmpty()) base else "$base on ${on.joinToString(", ")}"
    }
}
