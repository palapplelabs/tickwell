@file:OptIn(ExperimentalMaterial3Api::class)

package com.palapple.tickwell.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import com.palapple.tickwell.AppState
import com.palapple.tickwell.AppStore
import com.palapple.tickwell.Dates
import com.palapple.tickwell.INBOX_ID
import com.palapple.tickwell.TaskItem
import com.palapple.tickwell.ViewLogic

/** One line of the list: a task, a section heading, or the Completed toggle. */
private sealed interface Entry {
    data class Heading(val text: String) : Entry
    data class Item(val task: TaskItem) : Entry
    data class Completed(val count: Int) : Entry
}

private fun entries(state: AppState, viewId: String, today: String, showCompleted: Boolean): List<Entry> {
    val settings = state.settings
    val inList = state.tasks.filter { ViewLogic.inView(it, viewId, today, settings) }
    val open = ViewLogic.sortTasks(inList.filter { !it.completed }, ViewLogic.prefs(settings, viewId).sort, settings.starredToTop)
    val done = inList.filter { it.completed }.sortedByDescending { it.completedAt.orEmpty() }
    return buildList {
        when (viewId) {
            "completed" -> done.forEach { add(Entry.Item(it)) }
            "planned" -> ViewLogic.plannedSections(open, today).filter { it.tasks.isNotEmpty() }.forEach { section ->
                add(Entry.Heading(section.label))
                section.tasks.forEach { add(Entry.Item(it)) }
            }
            else -> open.forEach { add(Entry.Item(it)) }
        }
        if (inList.isEmpty()) add(Entry.Heading("No tasks here"))
        if (viewId != "completed" && viewId != "all" && done.isNotEmpty()) {
            add(Entry.Completed(done.size))
            if (showCompleted) done.forEach { add(Entry.Item(it)) }
        }
    }
}

/** One list of tasks: a smart list or a custom list, with sorting, Planned sections and a Completed section. */
@Composable
fun TaskListScreen(store: AppStore, viewId: String, open: (String) -> Unit, back: () -> Unit) {
    val p = LocalPalette.current
    val today = Dates.today()
    var showCompleted by rememberSaveable(viewId) { mutableStateOf(false) }
    val state = store.state ?: return
    val smart = ViewLogic.smartList(viewId)
    val title = smart?.title ?: state.lists.firstOrNull { it.id == viewId }?.name ?: "List"
    val showsListName = smart != null && state.lists.any { it.id != viewId }

    Column(Modifier.fillMaxSize().background(p.wash(ViewLogic.prefs(state.settings, viewId).theme)).imePadding()) {
        TopBar(onBack = back)
        PullToRefreshBox(store.isRefreshing, onRefresh = { store.refresh() }, modifier = Modifier.weight(1f)) {
            LazyColumn(
                Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    Column {
                        Text(title, style = Type.largeTitle, color = p.ink)
                        if (viewId == "myday") Text(Dates.longDay(today), style = Type.subheadline, color = p.muted)
                    }
                }
                items(entries(state, viewId, today, showCompleted)) { entry ->
                    when (entry) {
                        is Entry.Heading -> Text(entry.text, style = Type.label, color = p.muted, modifier = Modifier.padding(top = 6.dp))
                        is Entry.Completed -> Row(
                            Modifier.clickable { showCompleted = !showCompleted }.padding(vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(if (showCompleted) Icons.Filled.KeyboardArrowDown else Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = p.accent)
                            Text("Completed ${entry.count}", style = Type.label, color = p.accent)
                        }
                        is Entry.Item -> {
                            val task = entry.task
                            val listName = if (!showsListName) null
                            else if (task.listId == INBOX_ID) "Tasks" else state.lists.firstOrNull { it.id == task.listId }?.name
                            TaskRow(store, task, listName, today, hideMyDay = viewId == "myday") { open("task/${task.id}") }
                        }
                    }
                }
            }
        }
        if (viewId != "completed") AddTaskBar(store, viewId) else androidx.compose.foundation.layout.Spacer(Modifier.navigationBarsPadding())
    }
}

/** The "Add a Task" bar. Done adds the task and keeps the keyboard up for the next one. */
@Composable
private fun AddTaskBar(store: AppStore, viewId: String) {
    val p = LocalPalette.current
    var title by rememberSaveable(viewId) { mutableStateOf("") }
    Box(Modifier.navigationBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp)) {
        TextField(
            value = title,
            onValueChange = { title = it },
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).testTag("addTask"),
            placeholder = { Text("Add a Task") },
            leadingIcon = { Icon(Icons.Filled.Add, null, tint = p.accent) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
            // Handling the action here, without clearing focus, leaves the keyboard open.
            keyboardActions = KeyboardActions(onDone = {
                store.addTask(title, viewId)
                title = ""
            }),
            colors = TextFieldDefaults.colors(
                focusedContainerColor = p.grouped, unfocusedContainerColor = p.grouped,
                focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent,
            ),
        )
    }
}
