package com.palapple.tickwell

import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val TODAY = "2026-12-20"

private fun task(id: String = "a", list: String = "l", title: String = id, position: Double = 0.0) =
    TaskLogic.newTask(id, list, title, "2026-12-01T00:00:00.000Z", position)

private fun every(unit: String, interval: Int = 1, weekdays: List<Int> = emptyList(), anchor: Int? = null) =
    Repeat(unit, interval, weekdays, anchor)

private fun state(vararg tasks: TaskItem, settings: Settings = Settings()) = AppState(tasks.toList(), emptyList(), emptyList(), settings)

/** Ported from shared/domain.test.ts and the iPhone app's tests, so all three agree. */
class TaskLogicTest {
    @Test fun nextDateForEachUnit() {
        assertEquals("2026-12-23", TaskLogic.nextDate(TODAY, every("day", 3)))
        assertEquals("2027-01-03", TaskLogic.nextDate(TODAY, every("week", 2)))
        assertEquals("2026-12-21", TaskLogic.nextDate("2026-12-18", TaskLogic.weekdays))
        assertEquals("2026-12-22", TaskLogic.nextDate("2026-12-21", TaskLogic.weekdays))
        assertEquals("2029-02-28", TaskLogic.nextDate("2028-02-29", every("year")))
    }

    @Test fun monthEndSeriesReturnsToTheOriginalDay() {
        val jan = task().copy(dueDate = "2026-01-31", repeatRule = every("month"))
        val feb = TaskLogic.nextOccurrence(jan, TODAY, "b", "now")!!
        val mar = TaskLogic.nextOccurrence(feb, TODAY, "c", "now")!!
        assertEquals(listOf("2026-02-28", "2026-03-31"), listOf(feb.dueDate, mar.dueDate))
    }

    @Test fun manuallyChosenMidMonthDateIsLeftAlone() {
        assertEquals("2026-04-15", TaskLogic.nextDate("2026-03-15", every("month", anchor = 31)))
    }

    @Test fun nextOccurrenceIsFreshAndMovesTheReminder() {
        val zone = ZoneId.systemDefault()
        val nine = java.time.LocalDateTime.of(2026, 12, 20, 9, 0).atZone(zone).toInstant()
        val source = task().copy(
            dueDate = TODAY, reminderAt = Dates.isoString(nine), repeatRule = every("week"),
            steps = listOf(Step("s", "x", true)), myDayDate = TODAY,
        )
        val next = TaskLogic.nextOccurrence(source, TODAY, "b", "now")!!
        assertEquals("2026-12-27", next.dueDate)
        val moved = Dates.parseTime(next.reminderAt!!)!!.atZone(zone)
        assertEquals(27 to 9, moved.dayOfMonth to moved.hour)
        assertFalse(next.steps.first().completed)
        assertNull(next.myDayDate)
        assertNull(TaskLogic.nextOccurrence(task(), TODAY, "b", "now"))
    }

    @Test fun skipKeepsTheMonthEndDayAndLandsOnToday() {
        val monthly = task().copy(dueDate = "2026-01-31", repeatRule = every("month"))
        assertEquals("2026-03-31", TaskLogic.skipToCurrent(monthly, "2026-03-15").dueDate)
        val daily = task().copy(dueDate = "2026-12-01", repeatRule = every("day"))
        assertEquals(TODAY, TaskLogic.skipToCurrent(daily, TODAY).dueDate)
        assertNull(TaskLogic.skipToCurrent(task(), TODAY).dueDate)
    }

    @Test fun skipIsOfferedOnlyForOpenOverdueRepeats() {
        val overdue = task().copy(dueDate = "2026-12-01", repeatRule = every("day"))
        assertTrue(TaskLogic.canSkip(overdue, TODAY))
        assertFalse(TaskLogic.canSkip(overdue.copy(dueDate = TODAY), TODAY))
        assertFalse(TaskLogic.canSkip(overdue.copy(repeatRule = null), TODAY))
        assertFalse(TaskLogic.canSkip(overdue.copy(completed = true), TODAY))
    }

    @Test fun completingARepeatSpawnsItsNextOccurrenceOnce() {
        val repeating = task().copy(dueDate = TODAY, repeatRule = every("day"))
        val first = TaskLogic.toggleComplete(repeating, TODAY, "n", "next") { false }
        assertEquals(2, first.size)
        assertEquals("next", first[0].spawnedId)
        assertEquals("2026-12-21", first[1].dueDate)
        val again = TaskLogic.toggleComplete(first[0].copy(completed = false), TODAY, "n", "other") { it == "next" }
        assertEquals(1, again.size)
    }

    @Test fun unCompletingClearsTheTime() {
        val result = TaskLogic.toggleComplete(task().copy(completed = true, completedAt = "x"), TODAY, "n", "z") { false }
        assertNull(result.single().completedAt)
    }

    @Test fun smartListsAddToTasks() {
        listOf("myday", "important", "planned", "all").forEach { assertEquals(INBOX_ID, TaskLogic.targetList(it)) }
        assertEquals("L1", TaskLogic.targetList("L1"))
    }
}

class ViewLogicTest {
    @Test fun myDayIncludesDueTodayOnlyWhenEnabled() {
        val due = task().copy(dueDate = TODAY)
        assertTrue(ViewLogic.inView(due, "myday", TODAY, Settings()))
        assertFalse(ViewLogic.inView(due, "myday", TODAY, Settings(dueTodayInMyDay = false)))
    }

    @Test fun importantFirstThenPosition() {
        val tasks = listOf(task("b", position = 2.0), task("c", position = 3.0).copy(important = true), task("a", position = 1.0))
        assertEquals(listOf("c", "a", "b"), ViewLogic.sortTasks(tasks, null, true).map { it.id })
        assertEquals(listOf("a", "b", "c"), ViewLogic.sortTasks(tasks, null, false).map { it.id })
    }

    @Test fun plannedSectionsByDueDate() {
        val tasks = listOf("2026-12-19", TODAY, "2026-12-21", "2026-12-24", "2027-01-09").mapIndexed { i, day -> task("t$i").copy(dueDate = day) }
        val sections = ViewLogic.plannedSections(tasks, TODAY)
        assertEquals(listOf("earlier", "today", "tomorrow", "week", "later"), sections.map { it.key })
        assertTrue(sections.all { it.tasks.size == 1 })
    }

    @Test fun emptyOptionalSmartListsCanBeHidden() {
        val s = state(task().copy(dueDate = TODAY), settings = Settings(autoHideEmpty = true))
        assertEquals(listOf("myday", "planned", INBOX_ID), ViewLogic.visibleSmartLists(s, TODAY).map { it.id })
    }

    @Test fun repeatLabelsMatchTheWeb() {
        assertEquals("Daily", ViewLogic.repeatDescription(every("day")))
        assertEquals("Weekdays", ViewLogic.repeatDescription(TaskLogic.weekdays))
        assertEquals("Weekly", ViewLogic.repeatDescription(every("week")))
        assertEquals("Every 2 weeks on Mon", ViewLogic.repeatDescription(every("week", 2, listOf(1))))
    }

    @Test fun relativeDayNames() {
        assertEquals("Today", Dates.formatDay(TODAY, TODAY, Locale.UK))
        assertEquals("Tomorrow", Dates.formatDay("2026-12-21", TODAY, Locale.UK))
        assertEquals("Yesterday", Dates.formatDay("2026-12-19", TODAY, Locale.UK))
        assertEquals("Sat 12 Dec", Dates.formatDay("2026-12-12", TODAY, Locale.UK))
        assertEquals("Sun 3 Jan 2027", Dates.formatDay("2027-01-03", TODAY, Locale.UK))
        assertEquals("2026-12-21", Dates.nextMonday(TODAY))
        assertEquals("2026-12-28", Dates.nextMonday("2026-12-21"))
    }
}

/** The server rejects records with a missing key, so empty values must be explicit nulls. */
class EncodingTest {
    @Test fun emptyFieldsAreNullAndAnEmptyAnchorIsOmitted() {
        val change = listOf<Change>(Change.PutTask(task().copy(repeatRule = every("day")))).toJson().single().jsonObject
        val value = change["value"]!!.jsonObject
        listOf("completedAt", "myDayDate", "dueDate", "reminderAt", "spawnedId").forEach { assertEquals(it, JsonNull, value[it]) }
        assertEquals(
            setOf(
                "id", "listId", "title", "note", "completed", "completedAt", "important", "myDayDate", "dueDate", "reminderAt",
                "reminderFired", "repeat", "categories", "steps", "files", "position", "createdAt", "spawnedId",
            ),
            value.keys,
        )
        assertFalse("anchor" in value["repeat"]!!.jsonObject)
        assertEquals("tasks", change["kind"]!!.jsonPrimitive.content)
    }

    @Test fun deleteSendsNullAndNoRepeatSendsNull() {
        assertEquals(JsonNull, listOf<Change>(Change.DeleteTask("a")).toJson().single().jsonObject["value"])
        val value = listOf<Change>(Change.PutTask(task())).toJson().single().jsonObject["value"]!!.jsonObject
        assertEquals(JsonNull, value["repeat"])
    }

    @Test fun applyingAddsReplacesAndRemoves() {
        val result = state(task("a", title = "Old")).applying(
            listOf(Change.PutTask(task("a", title = "New")), Change.PutTask(task("b")), Change.DeleteTask("zzz")),
        )
        assertEquals(listOf("a", "b"), result.tasks.map { it.id })
        assertEquals("New", result.tasks[0].title)
        assertEquals(listOf("b"), result.applying(listOf(Change.DeleteTask("a"))).tasks.map { it.id })
    }

    @Test fun settingsRoundTripWithEveryKey() {
        val settings = Settings(notifications = true, views = mapOf("l" to ViewPrefs(theme = "moss")))
        val text = AppJson.encodeToString(settings)
        val keys = AppJson.parseToJsonElement(text).jsonObject.keys
        assertTrue(keys.containsAll(listOf("confirmDelete", "sound", "contextMenus", "dark", "dueTodayInMyDay", "views")))
        assertFalse("\"sort\"" in text)
        assertEquals(settings, AppJson.decodeFromString<Settings>(text))
    }
}

class ReminderPlanTest {
    private val now = Instant.ofEpochSecond(1_800_000_000)
    private fun reminding(id: String, offset: Long?) = task(id).copy(reminderAt = offset?.let { Dates.isoString(now.plusSeconds(it)) })

    @Test fun onlyOpenUnfiredFutureRemindersSoonestFirst() {
        val tasks = listOf(
            reminding("later", 7200), reminding("soon", 60), reminding("past", -60), reminding("none", null),
            reminding("done", 60).copy(completed = true), reminding("fired", 60).copy(reminderFired = true),
        )
        assertEquals(listOf("soon", "later"), ReminderPlan.upcoming(tasks, now).map { it.id })
    }

    @Test fun neverMoreThanTheLimit() {
        val plan = ReminderPlan.upcoming((0 until 100).map { reminding("t$it", (it + 1) * 60L) }, now)
        assertEquals(ReminderPlan.LIMIT, plan.size)
        assertEquals("t0", plan.first().id)
    }
}
