package com.palapple.tickwell.ui

import android.app.Activity
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.palapple.tickwell.AppStore
import com.palapple.tickwell.R

@Composable
fun SignInScreen(store: AppStore) {
    val p = LocalPalette.current
    val activity = LocalContext.current as Activity
    Column(
        Modifier.fillMaxSize().background(p.background).padding(horizontal = 32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
    ) {
        Image(painterResource(R.drawable.logo), null, Modifier.size(96.dp).clip(RoundedCornerShape(20.dp)))
        Text("Tickwell", style = Type.largeTitle, color = p.ink)
        Text("Sign in", style = Type.body, color = p.muted)
        Button(onClick = { store.signIn(activity) }, enabled = !store.isWorking, modifier = Modifier.fillMaxWidth()) {
            Text(if (store.isWorking) "Signing in…" else "Sign in with a passkey")
        }
        store.errorMessage?.let { Text(it, style = Type.footnote, color = p.danger, textAlign = TextAlign.Center) }
    }
}
