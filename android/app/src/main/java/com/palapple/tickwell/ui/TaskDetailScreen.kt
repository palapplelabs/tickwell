@file:OptIn(ExperimentalMaterial3Api::class)

package com.palapple.tickwell.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Label
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.AttachFile
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.Repeat
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.palapple.tickwell.AppStore
import com.palapple.tickwell.Dates
import com.palapple.tickwell.Repeat
import com.palapple.tickwell.TaskItem
import com.palapple.tickwell.TaskLogic
import com.palapple.tickwell.ViewLogic
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset

private val categoryNames = listOf("Blue", "Green", "Orange", "Purple", "Red", "Yellow")

/**
 * A text being edited. It follows the server until the user types, and is only saved when the user
 * changed it, so an old draft never overwrites a newer value from another device.
 */
private class Draft(value: String) {
    var text by mutableStateOf(value)
    var loaded = value

    fun follow(latest: String) {
        if (text == loaded) text = latest
        loaded = latest
    }

    fun save(write: (String) -> Unit) {
        if (text == loaded) return
        loaded = text
        write(text)
    }
}

/** Task detail: edit the title, steps, My Day, reminder, due date, repeat, categories and note. */
@Composable
fun TaskDetailScreen(store: AppStore, taskId: String, back: () -> Unit) {
    val p = LocalPalette.current
    val task = store.task(taskId)
    if (task == null) {
        Column(Modifier.fillMaxSize()) {
            TopBar(onBack = back)
            Text("Task not found", style = Type.body, color = p.muted, modifier = Modifier.padding(32.dp))
        }
        return
    }
    val today = Dates.today()
    var confirmingDelete by rememberSaveable { mutableStateOf(false) }
    var choosingDue by rememberSaveable { mutableStateOf(false) }
    var choosingReminder by rememberSaveable { mutableStateOf(false) }

    val title = remember(taskId) { Draft(task.title) }
    val note = remember(taskId) { Draft(task.note) }
    LaunchedEffect(task.title) { title.follow(task.title) }
    LaunchedEffect(task.note) { note.follow(task.note) }
    val saveDrafts by rememberUpdatedState {
        title.save { store.setTitle(taskId, it) }
        if (title.text.isBlank()) title.text = store.task(taskId)?.title.orEmpty()
        note.save { store.setNote(taskId, it) }
    }
    DisposableEffect(taskId) { onDispose { saveDrafts() } }
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { saveDrafts() }

    val delete = {
        back()
        store.deleteTask(taskId)
    }

    Column(Modifier.fillMaxSize().imePadding()) {
        TopBar(onBack = back) {
            IconButton(onClick = { if (store.state?.settings?.confirmDelete != false) confirmingDelete = true else delete() }) {
                Icon(Icons.Outlined.Delete, "Delete task", tint = p.accent)
            }
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            TitleAndSteps(store, task, title) { saveDrafts() }
            Options(store, task, today, onDue = { choosingDue = true }, onReminder = { choosingReminder = true })
            if (TaskLogic.canSkip(task, today)) {
                // Shown for a repeating task whose date has passed, like the web app's notice.
                val target = TaskLogic.skipToCurrent(task, today).dueDate ?: today
                Card {
                    Column(Modifier.padding(16.dp)) {
                        Text("This repeating task has missed dates.", style = Type.subheadline, color = p.muted)
                        Spacer(Modifier.height(10.dp))
                        Button(onClick = { store.skipToCurrent(taskId) }) { Text("Skip to ${Dates.formatDay(target, today)}") }
                    }
                }
            }
            Card {
                MenuRow(
                    Icons.AutoMirrored.Outlined.Label,
                    task.categories.joinToString(", ").ifEmpty { "Pick a Category" },
                    active = task.categories.isNotEmpty(),
                    options = categoryNames.map { name -> (if (name in task.categories) "✓ $name" else name) to { store.toggleCategory(taskId, name) } },
                )
                task.files.forEach { file -> OptionRow(Icons.Outlined.AttachFile, file.name) }
            }
            Card("Note") {
                PlainField(
                    note.text, { note.text = it }, "Add Note", Type.body.copy(color = p.note),
                    Modifier.fillMaxWidth().heightIn(min = 120.dp).testTag("note").onFocusChanged { if (!it.isFocused) saveDrafts() },
                )
            }
            Dates.formatCreated(task.createdAt)?.let {
                Text("Created $it", style = Type.footnote, color = p.muted, modifier = Modifier.padding(horizontal = 30.dp, vertical = 12.dp))
            }
        }
    }

    if (confirmingDelete) {
        AlertDialog(
            onDismissRequest = { confirmingDelete = false },
            title = { Text("Delete \"${task.title}\"?") },
            text = { Text("This can't be undone.") },
            confirmButton = { TextButton(onClick = { confirmingDelete = false; delete() }) { Text("Delete task", color = p.danger) } },
            dismissButton = { TextButton(onClick = { confirmingDelete = false }) { Text("Cancel") } },
        )
    }
    if (choosingDue) DueSheet(task.dueDate, onPick = { store.setDue(taskId, it) }, onClose = { choosingDue = false })
    if (choosingReminder) ReminderPicker(task.reminderAt?.let(Dates::parseTime), onPick = { store.setReminder(taskId, it) }, onClose = { choosingReminder = false })
}

@Composable
private fun TitleAndSteps(store: AppStore, task: TaskItem, title: Draft, save: () -> Unit) {
    val p = LocalPalette.current
    val focus = LocalFocusManager.current
    var step by rememberSaveable(task.id) { mutableStateOf("") }
    val struck = if (task.completed) TextDecoration.LineThrough else null
    Card {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = { store.toggleComplete(task.id) }) {
                Icon(
                    if (task.completed) Icons.Filled.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                    if (task.completed) "Mark as not completed" else "Mark as completed",
                    tint = if (task.completed) p.accent else p.muted,
                )
            }
            PlainField(
                title.text, { title.text = it.replace("\n", " ") }, "Title", Type.title.copy(color = p.ink, textDecoration = struck),
                Modifier.weight(1f).testTag("title").onFocusChanged { if (!it.isFocused) save() },
                onDone = { focus.clearFocus() },
            )
            IconButton(onClick = { store.toggleImportant(task.id) }) {
                Icon(
                    if (task.important) Icons.Filled.Star else Icons.Outlined.StarOutline,
                    if (task.important) "Remove importance" else "Mark as important",
                    tint = if (task.important) p.accent else p.muted,
                )
            }
        }
        task.steps.forEach { item ->
            HorizontalDivider(Modifier.padding(start = 48.dp), color = p.line)
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { store.toggleStep(task.id, item.id) }) {
                    Icon(
                        if (item.completed) Icons.Filled.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                        if (item.completed) "Mark step ${item.title} as not completed" else "Mark step ${item.title} as completed",
                        Modifier.size(20.dp), tint = if (item.completed) p.accent else p.muted,
                    )
                }
                Text(
                    item.title, style = Type.body, color = if (item.completed) p.muted else p.ink,
                    textDecoration = if (item.completed) TextDecoration.LineThrough else null,
                    modifier = Modifier.weight(1f).padding(start = 16.dp),
                )
                ClearButton("Delete step ${item.title}") { store.deleteStep(task.id, item.id) }
            }
        }
        HorizontalDivider(Modifier.padding(start = 48.dp), color = p.line)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Add, null, Modifier.padding(horizontal = 14.dp).size(20.dp), tint = p.accent)
            PlainField(
                step, { step = it }, if (task.steps.isEmpty()) "Add Step" else "Next Step", Type.body.copy(color = p.ink),
                Modifier.weight(1f).testTag("step"),
                onDone = {
                    store.addStep(task.id, step)
                    step = ""
                },
            )
        }
    }
}

@Composable
private fun Options(store: AppStore, task: TaskItem, today: String, onDue: () -> Unit, onReminder: () -> Unit) {
    val p = LocalPalette.current
    val inMyDay = task.myDayDate == today
    val overdue = !task.completed && task.dueDate?.let { it < today } == true
    Card {
        OptionRow(Icons.Outlined.WbSunny, if (inMyDay) "Added to My Day" else "Add to My Day", inMyDay,
            clear = if (inMyDay) ({ store.toggleMyDay(task.id) }) else null) { store.toggleMyDay(task.id) }
        HorizontalDivider(Modifier.padding(start = 54.dp), color = p.line)
        OptionRow(Icons.Outlined.Notifications, task.reminderAt?.let { Dates.formatReminder(it) } ?: "Remind Me", task.reminderAt != null,
            clear = if (task.reminderAt != null) ({ store.setReminder(task.id, null) }) else null, onClick = onReminder)
        HorizontalDivider(Modifier.padding(start = 54.dp), color = p.line)
        OptionRow(Icons.Outlined.CalendarMonth, task.dueDate?.let { "Due ${Dates.formatDay(it, today)}" } ?: "Add Due Date", task.dueDate != null,
            danger = overdue, clear = if (task.dueDate != null) ({ store.setDue(task.id, null) }) else null, onClick = onDue)
        HorizontalDivider(Modifier.padding(start = 54.dp), color = p.line)
        fun rule(unit: String) = { store.setRepeat(task.id, Repeat(unit, 1, emptyList())) }
        MenuRow(
            Icons.Outlined.Repeat, task.repeatRule?.let(ViewLogic::repeatDescription) ?: "Repeat", task.repeatRule != null,
            clear = if (task.repeatRule != null) ({ store.setRepeat(task.id, null) }) else null,
            options = listOf(
                "Daily" to rule("day"),
                "Weekdays" to { store.setRepeat(task.id, TaskLogic.weekdays) },
                "Weekly" to rule("week"),
                "Monthly" to rule("month"),
                "Yearly" to rule("year"),
            ),
        )
    }
}

@Composable
private fun OptionRow(
    icon: ImageVector,
    text: String,
    active: Boolean = false,
    danger: Boolean = false,
    clear: (() -> Unit)? = null,
    onClick: () -> Unit = {},
) {
    val p = LocalPalette.current
    val color = if (danger) p.danger else if (active) p.accent else p.ink
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).heightIn(min = 52.dp).padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(22.dp), tint = color)
        Spacer(Modifier.width(16.dp))
        Text(text, style = Type.body, color = color, maxLines = 1, modifier = Modifier.weight(1f))
        if (clear != null) ClearButton("Remove $text", clear)
    }
}

@Composable
private fun MenuRow(
    icon: ImageVector,
    text: String,
    active: Boolean,
    options: List<Pair<String, () -> Unit>>,
    clear: (() -> Unit)? = null,
) {
    var expanded by remember { mutableStateOf(false) }
    Column {
        OptionRow(icon, text, active, clear = clear) { expanded = true }
        DropdownMenu(expanded, onDismissRequest = { expanded = false }) {
            options.forEach { (label, action) -> DropdownMenuItem(text = { Text(label) }, onClick = { expanded = false; action() }) }
        }
    }
}

@Composable
private fun ClearButton(description: String, onClick: () -> Unit) {
    IconButton(onClick) { Icon(Icons.Filled.Close, description, Modifier.size(18.dp), tint = LocalPalette.current.muted) }
}

@Composable
private fun PlainField(
    value: String,
    onChange: (String) -> Unit,
    placeholder: String,
    style: TextStyle,
    modifier: Modifier,
    onDone: (() -> Unit)? = null,
) {
    TextField(
        value, onChange, modifier,
        textStyle = style,
        placeholder = { Text(placeholder, style = style.copy(color = LocalPalette.current.muted)) },
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.Sentences,
            imeAction = if (onDone != null) ImeAction.Done else ImeAction.Default,
        ),
        keyboardActions = KeyboardActions(onDone = { onDone?.invoke() }),
        colors = TextFieldDefaults.colors(
            focusedContainerColor = Color.Transparent, unfocusedContainerColor = Color.Transparent,
            focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent,
        ),
    )
}

/** Due date: Today, Tomorrow, Next Week, or any date. */
@Composable
private fun DueSheet(current: String?, onPick: (String?) -> Unit, onClose: () -> Unit) {
    val p = LocalPalette.current
    val today = Dates.today()
    var picking by rememberSaveable { mutableStateOf(false) }
    val choose = { day: String? ->
        onPick(day)
        onClose()
    }
    if (picking) {
        DayDialog(current?.let(Dates::date) ?: LocalDate.now(), onDismiss = onClose) { choose(it.toString()) }
        return
    }
    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(bottom = 16.dp)) {
            Text("Due", style = Type.title, color = p.ink, modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp))
            listOf("Today" to today, "Tomorrow" to Dates.addDays(today, 1), "Next Week" to Dates.nextMonday(today)).forEach { (label, day) ->
                SheetRow(label, Dates.shortDay(day)) { choose(day) }
            }
            SheetRow("Pick a Date") { picking = true }
            if (current != null) SheetRow("Remove due date", color = p.danger) { choose(null) }
        }
    }
}

@Composable
private fun SheetRow(label: String, detail: String = "", color: Color = LocalPalette.current.ink, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).heightIn(min = 52.dp).padding(horizontal = 24.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = Type.body, color = color, modifier = Modifier.weight(1f))
        Text(detail, style = Type.subheadline, color = LocalPalette.current.muted)
    }
}

@Composable
private fun DayDialog(initial: LocalDate, confirm: String = "Done", onDismiss: () -> Unit, onPick: (LocalDate) -> Unit) {
    // The Material date picker works in UTC midnights.
    val state = rememberDatePickerState(initialSelectedDateMillis = initial.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(onClick = {
                state.selectedDateMillis?.let { onPick(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate()) }
            }) { Text(confirm) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    ) { DatePicker(state) }
}

/** Reminder: a date, then a time. */
@Composable
private fun ReminderPicker(current: Instant?, onPick: (Instant) -> Unit, onClose: () -> Unit) {
    val zone = ZoneId.systemDefault()
    val start = remember { (current ?: Instant.now().plusSeconds(3600)).atZone(zone) }
    var day by remember { mutableStateOf<LocalDate?>(null) }
    val chosen = day
    if (chosen == null) {
        DayDialog(start.toLocalDate(), confirm = "Next", onDismiss = onClose) { day = it }
    } else {
        val time = rememberTimePickerState(start.hour, start.minute)
        AlertDialog(
            onDismissRequest = onClose,
            title = { Text("Remind me") },
            text = { TimePicker(time) },
            confirmButton = {
                TextButton(onClick = {
                    onPick(chosen.atTime(LocalTime.of(time.hour, time.minute)).atZone(zone).toInstant())
                    onClose()
                }) { Text("Done") }
            },
            dismissButton = { TextButton(onClick = onClose) { Text("Cancel") } },
        )
    }
}
