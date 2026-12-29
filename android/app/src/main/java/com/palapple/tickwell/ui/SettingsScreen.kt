package com.palapple.tickwell.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.palapple.tickwell.AppStore
import com.palapple.tickwell.BuildConfig
import com.palapple.tickwell.Settings

/** Settings that sync with the web app, plus this phone's own appearance choice. */
@Composable
fun SettingsScreen(store: AppStore, back: () -> Unit) {
    val p = LocalPalette.current
    val settings = store.state?.settings ?: Settings()
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        // The store checks again, and explains what to do if it was refused.
        store.setReminderNotifications(true)
    }

    @Composable
    fun toggle(label: String, value: Boolean, change: (Settings, Boolean) -> Settings) =
        SwitchRow(label, value) { on -> store.updateSettings { change(it, on) } }

    Column(Modifier.fillMaxSize()) {
        TopBar("Settings", onBack = back)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            Card("General") {
                toggle("Confirm before deleting", settings.confirmDelete) { s, on -> s.copy(confirmDelete = on) }
                toggle("Add new tasks on top", settings.addOnTop) { s, on -> s.copy(addOnTop = on) }
                toggle("Move important tasks to top", settings.starredToTop) { s, on -> s.copy(starredToTop = on) }
            }
            Card {
                SwitchRow("Reminder notifications", settings.notifications) { on ->
                    if (on && Build.VERSION.SDK_INT >= 33 && !store.reminders.allowed()) permission.launch(Manifest.permission.POST_NOTIFICATIONS)
                    else store.setReminderNotifications(on)
                }
            }
            Text(
                if (settings.notifications && !store.reminders.allowed()) "Notifications are blocked for Tickwell. Allow them in Android Settings to get reminders."
                else "Alerts you at the time of each task's reminder, even when the app is closed.",
                style = Type.footnote, color = p.muted, modifier = Modifier.padding(horizontal = 30.dp),
            )
            Card("Smart lists") {
                toggle("Important", settings.showImportant) { s, on -> s.copy(showImportant = on) }
                toggle("Planned", settings.showPlanned) { s, on -> s.copy(showPlanned = on) }
                toggle("All", settings.showAll) { s, on -> s.copy(showAll = on) }
                toggle("Completed", settings.showCompleted) { s, on -> s.copy(showCompleted = on) }
                toggle("Auto-hide empty smart lists", settings.autoHideEmpty) { s, on -> s.copy(autoHideEmpty = on) }
                toggle("Show tasks due today in My Day", settings.dueTodayInMyDay) { s, on -> s.copy(dueTodayInMyDay = on) }
            }
            Card("Appearance") {
                val modes = listOf("system" to "System", "light" to "Light", "dark" to "Dark")
                SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(12.dp)) {
                    modes.forEachIndexed { index, (mode, label) ->
                        SegmentedButton(
                            selected = store.appearance == mode,
                            onClick = { store.chooseAppearance(mode) },
                            shape = SegmentedButtonDefaults.itemShape(index, modes.size),
                        ) { Text(label) }
                    }
                }
            }
            Text("Applies to this phone only.", style = Type.footnote, color = p.muted, modifier = Modifier.padding(horizontal = 30.dp))
            Card("Account") {
                Info("Server", BuildConfig.TICKWELL_HOST)
                HorizontalDivider(Modifier.padding(start = 16.dp), color = p.line)
                Info("Version", "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
                HorizontalDivider(Modifier.padding(start = 16.dp), color = p.line)
                TextButton(onClick = { store.signOut() }, modifier = Modifier.padding(horizontal = 4.dp)) {
                    Text("Sign out", style = Type.body, color = p.danger)
                }
            }
        }
    }
}

@Composable
private fun SwitchRow(label: String, value: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().toggleable(value, role = Role.Switch, onValueChange = onChange)
            .heightIn(min = 52.dp).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, style = Type.body, color = LocalPalette.current.ink, modifier = Modifier.weight(1f))
        Switch(value, onCheckedChange = null)
    }
}

@Composable
private fun Info(label: String, value: String) {
    Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = Type.body, color = LocalPalette.current.ink, modifier = Modifier.weight(1f))
        Text(value, style = Type.subheadline, color = LocalPalette.current.muted)
    }
}
