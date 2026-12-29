package com.palapple.tickwell

import android.app.Activity
import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import java.util.UUID
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

enum class Phase { CHECKING, SIGNED_OUT, SIGNED_IN }

/** App state and every edit, mirroring the iPhone app's AppStore and the web app's createActions(). */
class AppStore(application: Application) : AndroidViewModel(application) {
    private val api = Api(SessionStore(application))
    private val cache = StateCache(application)
    val reminders = ReminderScheduler(application)
    private val prefs = application.getSharedPreferences("appearance", Context.MODE_PRIVATE)

    var phase by mutableStateOf(Phase.CHECKING)
        private set
    private var current by mutableStateOf<AppState?>(null)
    var state: AppState?
        get() = current
        private set(value) {
            current = value
            if (value != null) reminders.sync(value.tasks, value.settings.notifications)
        }
    var isOffline by mutableStateOf(false)
        private set
    var isWorking by mutableStateOf(false)
        private set
    var isRefreshing by mutableStateOf(false)
        private set
    var errorMessage by mutableStateOf<String?>(null)

    /** system | light | dark, for this phone only. */
    var appearance by mutableStateOf(prefs.getString("mode", "system") ?: "system")
        private set

    fun chooseAppearance(mode: String) {
        appearance = mode
        prefs.edit().putString("mode", mode).apply()
    }

    /** Counts local edits, so a sync that started before an edit never overwrites it. */
    private var editCount = 0

    /** Edits are sent one after another, in the order they were made. */
    private var saveTail: Job? = null

    init {
        viewModelScope.launch { start() }
    }

    /** Shows the cached tasks straight away, then checks the session and syncs. */
    private suspend fun start() {
        state = cache.load()
        try {
            if (!api.authenticated()) return endSession()
            phase = Phase.SIGNED_IN
            sync()
        } catch (error: Exception) {
            // No connection: stay usable if there is something cached to show.
            phase = if (state == null) Phase.SIGNED_OUT else Phase.SIGNED_IN
            isOffline = state != null
            if (state == null) errorMessage = error.message
        }
    }

    /** [showSpinner] is for pull-to-refresh; coming back to the app syncs quietly. */
    fun refresh(showSpinner: Boolean = true) {
        viewModelScope.launch {
            isRefreshing = showSpinner
            try {
                sync()
            } finally {
                isRefreshing = false
            }
        }
    }

    /** Syncs after any pending edits have been saved. */
    private suspend fun sync() {
        saveTail?.join()
        loadState()
    }

    /** Fetches the server's state. Returns false when it could not. */
    private suspend fun loadState(): Boolean {
        val before = editCount
        try {
            val fresh = api.state()
            // An edit made while this request was running is newer than its answer.
            if (editCount == before) {
                state = fresh
                cache.save(fresh)
            }
            isOffline = false
            phase = Phase.SIGNED_IN
            return true
        } catch (error: ApiError.Unauthorized) {
            endSession()
        } catch (error: Exception) {
            isOffline = true
        }
        return false
    }

    /** Applies edits on screen at once, then saves them to the server. */
    private fun commit(changes: List<Change>) {
        val now = state ?: return
        if (changes.isEmpty() || blockedOffline()) return
        editCount += 1
        state = now.applying(changes)
        persist { api.postChanges(changes) }
    }

    fun updateSettings(change: (Settings) -> Settings) {
        val now = state ?: return
        if (blockedOffline()) return
        val settings = change(now.settings)
        editCount += 1
        state = now.copy(settings = settings)
        persist { api.putSettings(settings) }
    }

    private fun blockedOffline(): Boolean {
        if (isOffline) errorMessage = "You're offline. Pull down on the lists to reconnect, then try again."
        return isOffline
    }

    private fun enqueue(work: suspend () -> Unit) {
        val previous = saveTail
        saveTail = viewModelScope.launch {
            previous?.join()
            work()
        }
    }

    /** Sends an edit after the ones before it. If the server refuses, shows why and reloads. */
    private fun persist(send: suspend () -> Unit) = enqueue {
        try {
            send()
        } catch (error: ApiError.Unauthorized) {
            endSession()
        } catch (error: Exception) {
            errorMessage = "Your last change was not saved: ${error.message}"
            if (!loadState()) state = cache.load() ?: state
        }
    }

    fun signIn(activity: Activity) {
        viewModelScope.launch {
            isWorking = true
            errorMessage = null
            try {
                val challenge = api.loginChallenge()
                api.loginVerify(challenge.ceremony, Passkey.assert(activity, challenge.optionsJson))
                phase = Phase.SIGNED_IN
                sync()
            } catch (error: GetCredentialCancellationException) {
                // The user closed the passkey sheet.
            } catch (error: Exception) {
                errorMessage = error.message
            } finally {
                isWorking = false
            }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            saveTail?.join()
            api.logout()
            endSession()
        }
    }

    fun setReminderNotifications(on: Boolean) {
        if (on && !reminders.allowed()) {
            errorMessage = "Notifications are turned off for Tickwell in Android Settings. Allow them there to get reminders."
            return
        }
        updateSettings { it.copy(notifications = on) }
    }

    private fun endSession() {
        reminders.sync(emptyList(), false)
        cache.clear()
        SessionStore(getApplication<Application>()).token = null
        state = null
        isOffline = false
        phase = Phase.SIGNED_OUT
    }

    // Task edits

    private fun today() = Dates.today()
    private fun newId() = UUID.randomUUID().toString()
    fun task(id: String): TaskItem? = state?.tasks?.firstOrNull { it.id == id }
    private fun save(tasks: List<TaskItem>) = commit(tasks.map { Change.PutTask(it) })
    private fun update(id: String, change: (TaskItem) -> TaskItem) {
        task(id)?.let { save(listOf(change(it))) }
    }

    fun toggleComplete(id: String) {
        val tasks = state?.tasks ?: return
        val target = task(id) ?: return
        save(TaskLogic.toggleComplete(target, today(), Dates.isoNow(), newId()) { spawned -> tasks.any { it.id == spawned } })
    }

    fun toggleImportant(id: String) = update(id) { it.copy(important = !it.important) }

    fun toggleMyDay(id: String) = update(id) { it.copy(myDayDate = if (it.myDayDate == today()) null else today()) }

    fun skipToCurrent(id: String) = update(id) { TaskLogic.skipToCurrent(it, today()) }

    /** Adds a task to the top (or bottom) of the list, with the same defaults as the web app. */
    fun addTask(rawTitle: String, viewId: String) {
        val title = rawTitle.trim()
        val now = state ?: return
        if (title.isEmpty()) return
        val positions = now.tasks.map { it.position }
        val position = if (now.settings.addOnTop) minOf(0.0, positions.minOrNull() ?: 0.0) - 1
        else maxOf(0.0, positions.maxOrNull() ?: 0.0) + 1
        val added = TaskLogic.newTask(newId(), TaskLogic.targetList(viewId), title, Dates.isoNow(), position)
        save(
            listOf(
                when (viewId) {
                    "myday" -> added.copy(myDayDate = today())
                    "important" -> added.copy(important = true)
                    "planned" -> added.copy(dueDate = today())
                    else -> added
                },
            ),
        )
    }

    fun deleteTask(id: String) {
        val tasks = state?.tasks ?: return
        val target = task(id) ?: return
        if (blockedOffline()) return
        commit(listOf(Change.DeleteTask(id)))
        val stillUsed = tasks.filter { it.id != id }.flatMap { task -> task.files.map { it.id } }.toSet()
        val orphans = target.files.filter { it.id !in stillUsed }
        if (orphans.isNotEmpty()) enqueue { orphans.forEach { runCatching { api.deleteFile(it.id) } } }
    }

    fun setTitle(id: String, title: String) {
        val trimmed = title.trim()
        if (trimmed.isNotEmpty() && trimmed != task(id)?.title) update(id) { it.copy(title = trimmed) }
    }

    fun setNote(id: String, note: String) {
        if (note != task(id)?.note) update(id) { it.copy(note = note) }
    }

    /** Clearing the due date also clears the repeat, as on the web. */
    fun setDue(id: String, day: String?) = update(id) {
        it.copy(dueDate = day, repeatRule = if (day == null) null else it.repeatRule)
    }

    fun setReminder(id: String, at: java.time.Instant?) = update(id) {
        it.copy(reminderAt = at?.let(Dates::isoString), reminderFired = false)
    }

    /** A repeating task needs a date to repeat from. */
    fun setRepeat(id: String, rule: Repeat?) = update(id) {
        it.copy(repeatRule = rule, dueDate = if (rule != null) it.dueDate ?: today() else it.dueDate)
    }

    fun toggleCategory(id: String, name: String) = update(id) {
        it.copy(categories = if (name in it.categories) it.categories - name else it.categories + name)
    }

    fun addStep(id: String, rawTitle: String) {
        val title = rawTitle.trim()
        if (title.isNotEmpty()) update(id) { it.copy(steps = it.steps + Step(newId(), title, false)) }
    }

    fun toggleStep(id: String, stepId: String) = update(id) { task ->
        task.copy(steps = task.steps.map { if (it.id == stepId) it.copy(completed = !it.completed) else it })
    }

    fun deleteStep(id: String, stepId: String) = update(id) { task -> task.copy(steps = task.steps.filterNot { it.id == stepId }) }
}
