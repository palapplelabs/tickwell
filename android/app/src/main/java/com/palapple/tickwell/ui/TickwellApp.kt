package com.palapple.tickwell.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.palapple.tickwell.AppStore
import com.palapple.tickwell.Phase

@Composable
fun TickwellApp(store: AppStore) {
    val dark = when (store.appearance) {
        "light" -> false
        "dark" -> true
        else -> isSystemInDarkTheme()
    }
    // Keep the status bar readable when the app's appearance differs from the system's.
    val view = LocalView.current
    DisposableEffect(dark) {
        (view.context as? android.app.Activity)?.window?.let {
            WindowCompat.getInsetsController(it, view).isAppearanceLightStatusBars = !dark
        }
        onDispose {}
    }
    // Pick up changes made on other devices whenever the app comes back to the front.
    LifecycleEventEffect(Lifecycle.Event.ON_START) { if (store.phase == Phase.SIGNED_IN) store.refresh(showSpinner = false) }

    TickwellTheme(dark) {
        Surface(Modifier.fillMaxSize(), color = LocalPalette.current.grouped) {
            when (store.phase) {
                Phase.CHECKING -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                Phase.SIGNED_OUT -> SignInScreen(store)
                Phase.SIGNED_IN -> SignedIn(store)
            }
        }
        val message = store.errorMessage
        if (store.phase == Phase.SIGNED_IN && message != null) {
            AlertDialog(
                onDismissRequest = { store.errorMessage = null },
                title = { Text("Tickwell") },
                text = { Text(message) },
                confirmButton = { TextButton(onClick = { store.errorMessage = null }) { Text("OK") } },
            )
        }
    }
}

/** Screens are a small back stack: "lists", "list/<id>", "task/<id>" or "settings". */
@Composable
private fun SignedIn(store: AppStore) {
    var stack by rememberSaveable { mutableStateOf(listOf("lists")) }
    val open: (String) -> Unit = { route -> if (stack.last() != route) stack = stack + route }
    val back: () -> Unit = { if (stack.size > 1) stack = stack.dropLast(1) }
    BackHandler(enabled = stack.size > 1, onBack = back)

    val route = stack.last()
    val id = route.substringAfter('/')
    Box(Modifier.fillMaxSize().background(LocalPalette.current.grouped)) {
        when (route.substringBefore('/')) {
            "list" -> TaskListScreen(store, id, open, back)
            "task" -> TaskDetailScreen(store, id, back)
            "settings" -> SettingsScreen(store, back)
            else -> ListsScreen(store, open)
        }
    }
}
