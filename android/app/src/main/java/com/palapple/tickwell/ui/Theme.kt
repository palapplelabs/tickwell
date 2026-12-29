@file:OptIn(ExperimentalTextApi::class)

package com.palapple.tickwell.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.palapple.tickwell.R

/** Tickwell's palette, taken from the web app's styles.css. */
data class Palette(
    val dark: Boolean,
    val accent: Color,
    val background: Color,
    val grouped: Color,
    val card: Color,
    val ink: Color,
    val note: Color,
    val muted: Color,
    val line: Color,
    val danger: Color,
) {
    /** Background wash for a list theme (the web app's plain, moss, clay, plum, tide, dusk). */
    fun wash(theme: String): Color = when (theme) {
        "moss" -> pick(0xFFDCE8D4, 0xFF1E2B1F)
        "clay" -> pick(0xFFF0DCCF, 0xFF30231D)
        "plum" -> pick(0xFFE6D8EC, 0xFF2A1F31)
        "tide" -> pick(0xFFCFE6EE, 0xFF16303A)
        "dusk" -> pick(0xFFD6D9EE, 0xFF1D2140)
        else -> background
    }

    fun tint(smartList: String): Color = when (smartList) {
        "myday" -> pick(0xFF3E7FA6, 0xFF91BED4)
        "important" -> danger
        "planned" -> pick(0xFF2E7D6B, 0xFF7CCBB6)
        "completed" -> muted
        else -> accent
    }

    private fun pick(light: Long, darkValue: Long) = Color(if (dark) darkValue else light)
}

private val Light = Palette(
    false, Color(0xFF304269), Color(0xFFFFFFFF), Color(0xFFF2F2F7), Color(0xFFFFFFFF),
    Color(0xFF1F2A44), Color(0xFF4A5262), Color(0xFF5D6B89), Color(0xFFD9E8F5), Color(0xFFC0283C),
)
private val Dark = Palette(
    true, Color(0xFF91BED4), Color(0xFF151C2E), Color(0xFF10172A), Color(0xFF1F2942),
    Color(0xFFEEF4FB), Color(0xFFC9D3E6), Color(0xFFA3B1CD), Color(0xFF304269), Color(0xFFFF8D9C),
)

val LocalPalette = staticCompositionLocalOf { Light }

/** Figtree, the web app's typeface. The file is variable, so each weight sets the axis. */
private val Figtree = FontFamily(
    listOf(400, 500, 600, 700).map {
        Font(R.font.figtree, FontWeight(it), variationSettings = FontVariation.Settings(FontVariation.weight(it)))
    },
)

private fun style(size: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = Figtree, fontSize = size.sp, lineHeight = (size * 1.35).sp, fontWeight = weight)

/** The same sizes as the iPhone app. */
object Type {
    val largeTitle = style(34, FontWeight.SemiBold)
    val title = style(20, FontWeight.Medium)
    val body = style(17)
    val subheadline = style(15)
    val footnote = style(13)
    val label = style(13, FontWeight.Medium)
    val caption = style(12)
}

@Composable
fun TickwellTheme(dark: Boolean, content: @Composable () -> Unit) {
    val p = if (dark) Dark else Light
    val base = if (dark) darkColorScheme() else lightColorScheme()
    val colors = base.copy(
        primary = p.accent, onPrimary = if (dark) p.background else Color.White,
        primaryContainer = p.line, onPrimaryContainer = p.ink,
        secondaryContainer = p.line, onSecondaryContainer = p.ink,
        background = p.background, onBackground = p.ink,
        surface = p.card, onSurface = p.ink, onSurfaceVariant = p.muted,
        surfaceContainerLowest = p.card, surfaceContainerLow = p.card, surfaceContainer = p.card,
        surfaceContainerHigh = p.card, surfaceContainerHighest = p.grouped,
        outline = p.muted, outlineVariant = p.line, error = p.danger,
    )
    val t = Typography()
    val typography = Typography(
        headlineLarge = Type.largeTitle, headlineMedium = t.headlineMedium.copy(fontFamily = Figtree),
        headlineSmall = t.headlineSmall.copy(fontFamily = Figtree), titleLarge = Type.title,
        titleMedium = style(17, FontWeight.Medium), titleSmall = style(15, FontWeight.Medium),
        bodyLarge = Type.body, bodyMedium = Type.subheadline, bodySmall = Type.footnote,
        labelLarge = style(15, FontWeight.Medium), labelMedium = Type.label, labelSmall = Type.caption,
        displayLarge = t.displayLarge.copy(fontFamily = Figtree), displayMedium = t.displayMedium.copy(fontFamily = Figtree),
        displaySmall = t.displaySmall.copy(fontFamily = Figtree),
    )
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(colorScheme = colors, typography = typography, content = content)
    }
}
