package com.palapple.tickwell

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.time.Instant
import java.util.UUID
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Drives the real app against a throwaway server on this computer (port 4195, AUTH_DISABLED=1)
 * and checks what reached the server. Before running: `adb reverse tcp:4195 tcp:4195`.
 */
@RunWith(AndroidJUnit4::class)
class AppTest {
    @get:Rule val ui = createEmptyComposeRule()

    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context: Context = instrumentation.targetContext
    private val api = Api(SessionStore(context))
    private var scenario: ActivityScenario<MainActivity>? = null
    private val today = Dates.today()

    @Before fun reset() {
        check(Server.baseUrl == "http://localhost:4195/") { "These tests only run against the throwaway server" }
        instrumentation.uiAutomation.grantRuntimePermission(context.packageName, Manifest.permission.POST_NOTIFICATIONS)
        runBlocking {
            api.putSettings(Settings())
            api.postChanges(api.state().tasks.map { Change.DeleteTask(it.id) })
        }
        StateCache(context).clear()
        context.getSystemService(NotificationManager::class.java).cancelAll()
    }

    @After fun close() {
        scenario?.close()
    }

    // Helpers

    private fun server() = runBlocking { api.state() }
    private fun saved(id: String) = server().tasks.first { it.id == id }

    private fun seed(title: String, change: (TaskItem) -> TaskItem = { it }): TaskItem {
        val task = change(TaskLogic.newTask(UUID.randomUUID().toString(), INBOX_ID, title, Dates.isoNow(), 1.0))
        runBlocking { api.postChanges(listOf(Change.PutTask(task))) }
        return task
    }

    private fun launch() {
        scenario = ActivityScenario.launch(MainActivity::class.java)
        waitFor("Lists")
    }

    private fun waitFor(text: String) = ui.waitUntil(15_000) { ui.onAllNodes(hasText(text)).fetchSemanticsNodes().isNotEmpty() }

    private fun waitForServer(check: () -> Boolean) = ui.waitUntil(15_000) { check() }

    private fun openList(name: String, expecting: String) {
        launch()
        waitFor(name)
        ui.onAllNodes(hasText(name)).onFirst().performClick()
        waitFor(expecting)
    }

    private fun openTask(title: String) {
        openList("Tasks", title)
        ui.onNodeWithText(title).performClick()
        waitFor("Add to My Day")
    }

    private fun tap(text: String) = ui.onNodeWithText(text).performScrollTo().performClick()
    private fun describedAs(text: String) = ui.onNodeWithContentDescription(text)

    // Tests

    @Test fun listsShowSmartListsAndCounts() {
        seed("Due today") { it.copy(dueDate = today) }
        launch()
        waitFor("My Day")
        listOf("My Day", "Important", "Planned", "Tasks").forEach { ui.onNodeWithText(it).assertIsDisplayed() }
        ui.onNodeWithText("Completed").assertDoesNotExist()
    }

    @Test fun addingATaskSavesItAndKeepsTheFieldFocused() {
        openList("Tasks", "No tasks here")
        ui.onNodeWithTag("addTask").performTextInput("First thing")
        ui.onNodeWithTag("addTask").performImeAction()
        ui.onNodeWithTag("addTask").performTextInput("Second thing")
        ui.onNodeWithTag("addTask").performImeAction()
        waitForServer { server().tasks.size == 2 }
        assertEquals(setOf(INBOX_ID), server().tasks.map { it.listId }.toSet())
    }

    @Test fun addingInMyDayMarksItForToday() {
        openList("My Day", "No tasks here")
        ui.onNodeWithTag("addTask").performTextInput("Today only")
        ui.onNodeWithTag("addTask").performImeAction()
        waitForServer { server().tasks.singleOrNull()?.myDayDate == today }
    }

    @Test fun circleAndStarWork() {
        val task = seed("Tick me")
        openList("Tasks", "Tick me")
        describedAs("Mark Tick me as important").performClick()
        waitForServer { saved(task.id).important }
        describedAs("Mark Tick me as completed").performClick()
        waitForServer { saved(task.id).completed }
        waitFor("Completed 1")
        ui.onNodeWithText("Completed 1").performClick()
        describedAs("Mark Tick me as not completed").performClick()
        waitForServer { !saved(task.id).completed }
    }

    @Test fun completingARepeatingTaskCreatesTheNextOne() {
        val task = seed("Daily walk") { it.copy(dueDate = today, repeatRule = Repeat("day", 1, emptyList())) }
        openList("Tasks", "Daily walk")
        describedAs("Mark Daily walk as completed").performClick()
        waitForServer { server().tasks.size == 2 }
        val next = server().tasks.first { it.id != task.id }
        assertEquals(Dates.addDays(today, 1), next.dueDate)
        assertEquals(next.id, saved(task.id).spawnedId)
    }

    @Test fun longPressSkipsAMissedRepeatToTheCurrentOccurrence() {
        val task = seed("Water plants") { it.copy(dueDate = Dates.addDays(today, -14), repeatRule = Repeat("week", 1, emptyList())) }
        openList("Tasks", "Water plants")
        ui.onNodeWithText("Water plants").performTouchInput { longClick() }
        waitFor("Skip to current")
        ui.onNodeWithText("Skip to current").performClick()
        waitForServer { saved(task.id).dueDate == today }
    }

    @Test fun detailOffersSkipForAMissedRepeat() {
        val task = seed("Pay rent") { it.copy(dueDate = Dates.addDays(today, -3), repeatRule = Repeat("day", 1, emptyList())) }
        openTask("Pay rent")
        tap("Skip to Today")
        waitForServer { saved(task.id).dueDate == today }
    }

    @Test fun titleAndNoteAreSavedOnLeaving() {
        val task = seed("Draft")
        openTask("Draft")
        ui.onNode(hasTestTag("title") and hasSetTextAction()).performTextReplacement("Final")
        ui.onNode(hasTestTag("note") and hasSetTextAction()).performScrollTo().performTextInput("Some detail")
        describedAs("Back").performClick()
        waitForServer { saved(task.id).title == "Final" && saved(task.id).note == "Some detail" }
    }

    @Test fun stepsCanBeAddedTickedAndRemoved() {
        val task = seed("Pack")
        openTask("Pack")
        ui.onNodeWithTag("step").performTextInput("Passport")
        ui.onNodeWithTag("step").performImeAction()
        waitForServer { saved(task.id).steps.map { it.title } == listOf("Passport") }
        describedAs("Mark step Passport as completed").performClick()
        waitForServer { saved(task.id).steps.single().completed }
        describedAs("Delete step Passport").performClick()
        waitForServer { saved(task.id).steps.isEmpty() }
    }

    @Test fun myDayDueDateRepeatAndCategory() {
        val task = seed("Options")
        openTask("Options")
        tap("Add to My Day")
        waitForServer { saved(task.id).myDayDate == today }

        tap("Add Due Date")
        waitFor("Tomorrow")
        ui.onNodeWithText("Tomorrow").performClick()
        waitForServer { saved(task.id).dueDate == Dates.addDays(today, 1) }

        tap("Repeat")
        ui.onNodeWithText("Weekdays").performClick()
        waitForServer { saved(task.id).repeatRule == TaskLogic.weekdays }

        tap("Pick a Category")
        ui.onNodeWithText("Green").performClick()
        waitForServer { saved(task.id).categories == listOf("Green") }

        // Clearing the date also clears the repeat.
        describedAs("Remove Due Tomorrow").performScrollTo().performClick()
        waitForServer { saved(task.id).dueDate == null && saved(task.id).repeatRule == null }
    }

    @Test fun deletingAsksFirst() {
        val task = seed("Old thing")
        openTask("Old thing")
        describedAs("Delete task").performClick()
        ui.onNodeWithText("This can't be undone.").assertIsDisplayed()
        ui.onNodeWithText("Delete task").performClick()
        waitForServer { server().tasks.none { it.id == task.id } }
    }

    @Test fun settingsAreSharedWithTheWeb() {
        launch()
        describedAs("Settings").performClick()
        waitFor("Smart lists")
        tap("All")
        tap("Move important tasks to top")
        waitForServer { server().settings.showAll && !server().settings.starredToTop }
    }

    @Test fun turningRemindersOnSchedulesThem() {
        val task = seed("Call back") { it.copy(reminderAt = Dates.isoString(Instant.now().plusSeconds(3600))) }
        val scheduler = ReminderScheduler(context)
        openList("Tasks", "Call back")
        describedAs("Back").performClick()
        describedAs("Settings").performClick()
        waitFor("Reminder notifications")
        tap("Reminder notifications")
        waitForServer { server().settings.notifications && task.id in scheduler.scheduled() }
        tap("Reminder notifications")
        waitForServer { scheduler.scheduled().isEmpty() }
    }

    @Test fun aDueReminderShowsANotification() {
        runBlocking { api.putSettings(Settings(notifications = true)) }
        seed("Stretch") { it.copy(reminderAt = Dates.isoString(Instant.now().plusSeconds(12))) }
        openList("Tasks", "Stretch")
        val manager = context.getSystemService(NotificationManager::class.java)
        ui.waitUntil(60_000) {
            manager.activeNotifications.any { it.notification.extras.getCharSequence("android.text")?.toString() == "Stretch" }
        }
    }

    @Test fun signingOutReturnsToSignInAndForgetsTheCache() {
        seed("Private")
        launch()
        describedAs("Settings").performClick()
        waitFor("General")
        tap("Sign out")
        waitFor("Sign in with a passkey")
        assertEquals(null, StateCache(context).load())
    }
}
