package com.palapple.tickwell

import android.content.Context
import android.os.Build
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

object Server {
    private const val DEV_SERVER = "http://localhost:4195"

    /**
     * Debug builds on an emulator use a throwaway dev server on this computer, port 4195, reached
     * through `adb reverse tcp:4195 tcp:4195`. Everything else uses your real server.
     */
    private val useDevServer = BuildConfig.DEBUG && Build.HARDWARE == "ranchu"

    /** Set in android/local.properties and compiled in as BuildConfig values. */
    val origin: String = if (useDevServer) DEV_SERVER else "https://${BuildConfig.TICKWELL_HOST}"

    val baseUrl: String = if (useDevServer) "$DEV_SERVER/" else "$origin/${BuildConfig.TICKWELL_PATH}"
}

sealed class ApiError(message: String) : IOException(message) {
    class Unauthorized : ApiError("Please sign in again.")
    class Refused(message: String) : ApiError(message)
    class Offline : ApiError("Can't reach Tickwell. Check your connection.")
}

data class LoginChallenge(val ceremony: String, val optionsJson: String)

/** The login is a cookie session, kept in this app's private storage. */
class SessionStore(context: Context) {
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)
    var token: String?
        get() = prefs.getString("token", null)
        set(value) = prefs.edit().putString("token", value).apply()
}

/** Talks to the Tickwell server. */
class Api(private val session: SessionStore) {
    private suspend fun send(path: String, method: String = "GET", body: String? = null): String = withContext(Dispatchers.IO) {
        try {
            val connection = URL(Server.baseUrl + path).openConnection() as HttpURLConnection
            try {
                connection.requestMethod = method
                connection.connectTimeout = 20_000
                connection.readTimeout = 20_000
                session.token?.let { connection.setRequestProperty("Cookie", "$COOKIE=$it") }
                // The server only accepts writes that come from its own origin.
                if (method != "GET") connection.setRequestProperty("Origin", Server.origin)
                if (body != null) {
                    connection.doOutput = true
                    connection.setRequestProperty("Content-Type", "application/json")
                    connection.outputStream.use { it.write(body.toByteArray()) }
                }
                val status = connection.responseCode
                keepCookie(connection)
                if (status !in 200..299) {
                    if (status == 401) throw ApiError.Unauthorized()
                    val text = connection.errorStream?.bufferedReader()?.use { it.readText() }
                    throw ApiError.Refused(errorMessage(text) ?: "Request failed ($status)")
                }
                connection.inputStream.bufferedReader().use { it.readText() }
            } finally {
                connection.disconnect()
            }
        } catch (error: ApiError) {
            throw error
        } catch (error: IOException) {
            throw ApiError.Offline()
        }
    }

    private fun errorMessage(text: String?): String? = runCatching {
        AppJson.parseToJsonElement(text!!).jsonObject["error"]?.jsonPrimitive?.contentOrNull
    }.getOrNull()

    private fun keepCookie(connection: HttpURLConnection) {
        val header = connection.headerFields.entries.firstOrNull { it.key.equals("Set-Cookie", true) }
            ?.value?.firstOrNull { it.startsWith("$COOKIE=") } ?: return
        session.token = header.substringAfter('=').substringBefore(';').ifEmpty { null }
    }

    suspend fun authenticated(): Boolean =
        AppJson.parseToJsonElement(send("api/auth/status")).jsonObject.getValue("authenticated").jsonPrimitive.boolean

    suspend fun state(): AppState = AppJson.decodeFromString(send("api/state"))

    suspend fun loginChallenge(): LoginChallenge {
        val reply = AppJson.parseToJsonElement(send("api/auth/login/options", "POST", "{}")).jsonObject
        return LoginChallenge(reply.getValue("ceremony").jsonPrimitive.content, reply.getValue("options").toString())
    }

    /** [responseJson] is the WebAuthn response exactly as Credential Manager produced it. */
    suspend fun loginVerify(ceremony: String, responseJson: String) {
        val body = JsonObject(mapOf("ceremony" to JsonPrimitive(ceremony), "response" to AppJson.parseToJsonElement(responseJson)))
        send("api/auth/login/verify", "POST", body.toString())
    }

    suspend fun putSettings(settings: Settings) {
        send("api/settings", "PUT", AppJson.encodeToString(settings))
    }

    suspend fun postChanges(changes: List<Change>) {
        send("api/changes", "POST", changes.toJson().toString())
    }

    suspend fun deleteFile(id: String) {
        send("api/files/$id", "DELETE")
    }

    suspend fun logout() {
        runCatching { send("api/auth/logout", "POST", "{}") }
        session.token = null
    }

    private companion object {
        const val COOKIE = "tickwell_session"
    }
}
