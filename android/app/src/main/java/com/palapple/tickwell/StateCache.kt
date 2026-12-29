package com.palapple.tickwell

import android.content.Context
import java.io.File
import kotlinx.serialization.encodeToString

/** The last synced state, in app-private storage, so lists open instantly and offline. */
class StateCache(context: Context) {
    private val file = File(context.filesDir, "state.json")

    fun load(): AppState? = runCatching { AppJson.decodeFromString<AppState>(file.readText()) }.getOrNull()

    fun save(state: AppState) {
        runCatching {
            val next = File(file.parentFile, "state.json.tmp")
            next.writeText(AppJson.encodeToString(state))
            next.renameTo(file)
        }
    }

    fun clear() {
        file.delete()
    }
}
