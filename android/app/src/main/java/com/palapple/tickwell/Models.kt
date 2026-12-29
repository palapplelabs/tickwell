@file:OptIn(ExperimentalSerializationApi::class)

package com.palapple.tickwell

import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.encodeToJsonElement

// Mirrors shared/types.ts. The server rejects a record that is missing a key, so empty values are
// written as explicit nulls. The optional repeat anchor and sort are the reverse: they are omitted.

val AppJson = Json {
    ignoreUnknownKeys = true
    encodeDefaults = true
}

const val INBOX_ID = "inbox"

@Serializable
data class Step(val id: String, val title: String, val completed: Boolean)

@Serializable
data class FileRef(val id: String, val name: String, val size: Long)

@Serializable
data class Repeat(
    val unit: String, // day | week | month | year
    val interval: Int,
    val weekdays: List<Int>,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val anchor: Int? = null,
)

@Serializable
data class TaskItem(
    val id: String,
    val listId: String,
    val title: String,
    val note: String,
    val completed: Boolean,
    val completedAt: String?,
    val important: Boolean,
    val myDayDate: String?,
    val dueDate: String?,
    val reminderAt: String?,
    val reminderFired: Boolean,
    @SerialName("repeat") val repeatRule: Repeat?,
    val categories: List<String>,
    val steps: List<Step>,
    val files: List<FileRef>,
    val position: Double,
    val createdAt: String,
    val spawnedId: String?,
)

@Serializable
data class TaskList(val id: String, val name: String, val groupId: String? = null, val position: Double)

@Serializable
data class TaskGroup(val id: String, val name: String, val position: Double, val collapsed: Boolean)

@Serializable
data class SortPref(val key: String, val desc: Boolean) // importance | due | myday | alpha | created

@Serializable
data class ViewPrefs(
    val view: String = "grid",
    @EncodeDefault(EncodeDefault.Mode.NEVER) val sort: SortPref? = null,
    val byCategory: Boolean = false,
    val theme: String = "plain",
)

@Serializable
data class Settings(
    val confirmDelete: Boolean = true,
    val addOnTop: Boolean = true,
    val starredToTop: Boolean = true,
    val sound: Boolean = true,
    val contextMenus: Boolean = true,
    val notifications: Boolean = false,
    val dark: Boolean = false,
    val showImportant: Boolean = true,
    val showPlanned: Boolean = true,
    val showAll: Boolean = false,
    val showCompleted: Boolean = false,
    val autoHideEmpty: Boolean = false,
    val dueTodayInMyDay: Boolean = true,
    val views: Map<String, ViewPrefs> = emptyMap(),
)

@Serializable
data class AppState(
    val tasks: List<TaskItem>,
    val lists: List<TaskList>,
    val groups: List<TaskGroup>,
    val settings: Settings,
)

/** One edit sent to POST /api/changes. A delete carries a null value. */
sealed interface Change {
    data class PutTask(val task: TaskItem) : Change
    data class DeleteTask(val id: String) : Change
}

fun List<Change>.toJson(): JsonArray = JsonArray(
    map { change ->
        val (id, value) = when (change) {
            is Change.PutTask -> change.task.id to AppJson.encodeToJsonElement(change.task)
            is Change.DeleteTask -> change.id to JsonNull
        }
        JsonObject(mapOf("kind" to JsonPrimitive("tasks"), "id" to JsonPrimitive(id), "value" to value))
    },
)

/** The state after applying edits locally, before the server has confirmed them. */
fun AppState.applying(changes: List<Change>): AppState = copy(
    tasks = changes.fold(tasks) { current, change ->
        when (change) {
            is Change.PutTask ->
                if (current.any { it.id == change.task.id }) current.map { if (it.id == change.task.id) change.task else it }
                else current + change.task
            is Change.DeleteTask -> current.filterNot { it.id == change.id }
        }
    },
)
