@file:OptIn(ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)

package com.palapple.tickwell.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.StickyNote2
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.Repeat
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.palapple.tickwell.AppStore
import com.palapple.tickwell.Dates
import com.palapple.tickwell.TaskItem
import com.palapple.tickwell.TaskLogic

/** A task card: a check circle, the title and details (which open the task), and the importance star. */
@Composable
fun TaskRow(store: AppStore, task: TaskItem, listName: String?, today: String, hideMyDay: Boolean, open: () -> Unit) {
    val p = LocalPalette.current
    var menu by remember { mutableStateOf(false) }
    val overdue = !task.completed && task.dueDate?.let { it < today } == true
    val shape = RoundedCornerShape(8.dp)
    Row(
        Modifier.fillMaxWidth().clip(shape).background(p.card).border(BorderStroke(1.dp, p.line), shape),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = { store.toggleComplete(task.id) }) {
            Icon(
                if (task.completed) Icons.Filled.CheckCircle else Icons.Outlined.RadioButtonUnchecked,
                if (task.completed) "Mark ${task.title} as not completed" else "Mark ${task.title} as completed",
                tint = if (task.completed) p.accent else p.muted,
            )
        }
        Column(
            Modifier.weight(1f).combinedClickable(onClick = open, onLongClick = { menu = true }).padding(vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Text(
                task.title, style = Type.body, color = if (task.completed) p.muted else p.ink,
                textDecoration = if (task.completed) TextDecoration.LineThrough else null,
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                listName?.let { Detail(it) }
                if (task.steps.isNotEmpty()) Detail("${task.steps.count { it.completed }} of ${task.steps.size}")
                if (!hideMyDay && task.myDayDate == today) Detail("My Day", Icons.Outlined.WbSunny)
                task.dueDate?.let { Detail(Dates.formatDay(it, today), Icons.Outlined.CalendarMonth, if (overdue) p.danger else p.muted) }
                if (task.repeatRule != null) Detail(null, Icons.Outlined.Repeat, description = "Repeats")
                if (task.note.isNotEmpty()) Detail(null, Icons.AutoMirrored.Outlined.StickyNote2, description = "Has a note")
            }
            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                fun item(label: String, action: () -> Unit): @Composable () -> Unit = {
                    DropdownMenuItem(text = { Text(label) }, onClick = { menu = false; action() })
                }
                item(if (task.completed) "Mark as not completed" else "Mark as completed") { store.toggleComplete(task.id) }()
                item(if (task.important) "Remove importance" else "Mark as important") { store.toggleImportant(task.id) }()
                item(if (task.myDayDate == today) "Remove from My Day" else "Add to My Day") { store.toggleMyDay(task.id) }()
                if (TaskLogic.canSkip(task, today)) item("Skip to current") { store.skipToCurrent(task.id) }()
            }
        }
        IconButton(onClick = { store.toggleImportant(task.id) }) {
            Icon(
                if (task.important) Icons.Filled.Star else Icons.Outlined.StarOutline,
                if (task.important) "Remove importance from ${task.title}" else "Mark ${task.title} as important",
                tint = if (task.important) p.accent else p.muted,
            )
        }
    }
}

@Composable
private fun Detail(text: String?, icon: ImageVector? = null, color: Color = LocalPalette.current.muted, description: String? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        if (icon != null) Icon(icon, description, Modifier.size(14.dp), tint = color)
        if (text != null) Text(text, style = Type.caption, color = color)
    }
}
