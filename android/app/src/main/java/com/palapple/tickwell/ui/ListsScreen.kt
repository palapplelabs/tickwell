@file:OptIn(ExperimentalMaterial3Api::class)

package com.palapple.tickwell.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.FormatListBulleted
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Inbox
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.foundation.layout.Column
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.palapple.tickwell.AppStore
import com.palapple.tickwell.Dates
import com.palapple.tickwell.INBOX_ID
import com.palapple.tickwell.ViewLogic

private fun icon(smartList: String): ImageVector = when (smartList) {
    "myday" -> Icons.Outlined.WbSunny
    "important" -> Icons.Outlined.StarOutline
    "planned" -> Icons.Outlined.CalendarMonth
    "all" -> Icons.Outlined.Inbox
    "completed" -> Icons.Outlined.CheckCircle
    INBOX_ID -> Icons.Outlined.Home
    else -> Icons.AutoMirrored.Outlined.FormatListBulleted
}

/** The home screen: smart lists, then custom lists and groups. */
@Composable
fun ListsScreen(store: AppStore, open: (String) -> Unit) {
    val p = LocalPalette.current
    val today = Dates.today()
    Column(Modifier.fillMaxSize()) {
        TopBar("Lists") {
            IconButton(onClick = { open("settings") }) { Icon(Icons.Outlined.Settings, "Settings", tint = p.accent) }
        }
        PullToRefreshBox(store.isRefreshing, onRefresh = { store.refresh() }, modifier = Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).navigationBarsPadding()) {
                if (store.isOffline) {
                    Row(Modifier.padding(horizontal = 30.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Outlined.WifiOff, null, Modifier.size(16.dp), tint = p.muted)
                        Spacer(Modifier.width(8.dp))
                        Text("Offline. Showing your last synced tasks.", style = Type.footnote, color = p.muted)
                    }
                }
                val state = store.state ?: return@Column
                Card {
                    ViewLogic.visibleSmartLists(state, today).forEachIndexed { index, smart ->
                        if (index > 0) Divider()
                        val count = if (smart.id == "completed") 0 else ViewLogic.openCount(state, smart.id, today)
                        ListRow(smart.title, icon(smart.id), p.tint(smart.id), count) { open("list/${smart.id}") }
                    }
                }
                val sections = listOf(null to ViewLogic.orderedLists(state, null)) +
                    state.groups.sortedBy { it.position }.map { it.name to ViewLogic.orderedLists(state, it.id) }
                sections.filter { it.second.isNotEmpty() }.forEach { (name, lists) ->
                    Card(name) {
                        lists.forEachIndexed { index, list ->
                            if (index > 0) Divider()
                            ListRow(list.name, icon("custom"), p.accent, ViewLogic.openCount(state, list.id, today)) { open("list/${list.id}") }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Divider() = HorizontalDivider(Modifier.padding(start = 54.dp), color = LocalPalette.current.line)

@Composable
private fun ListRow(title: String, symbol: ImageVector, tint: Color, count: Int, onClick: () -> Unit) {
    val p = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).heightIn(min = 52.dp).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(symbol, null, Modifier.size(22.dp), tint = tint)
        Spacer(Modifier.width(16.dp))
        Text(title, style = Type.body, color = p.ink, modifier = Modifier.weight(1f))
        if (count > 0) Text("$count", style = Type.subheadline, color = p.muted)
    }
}
