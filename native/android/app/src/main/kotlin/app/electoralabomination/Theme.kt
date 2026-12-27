package app.electoralabomination

import android.content.Context
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.font.FontFamily
import org.json.JSONArray
import org.json.JSONObject

/** One of the web's themes (themes.json): its colours and the kind of face it sets things in. */
class Look(private val json: JSONObject) {
    val id: String = json.getString("id")
    val label: String = json.getString("label")
    val dark = json.getBoolean("dark")
    private val colors = json.getJSONObject("colors")
    private fun color(name: String) = hex(colors.getString(name))
    val background = color("background")
    val text = color("text")
    val muted = color("textMuted")
    val line = color("line")
    val panel = color("panel")
    val focus = color("focus")
    val selected = color("selected")
    val tile = color("emptyTile")
    private val body = json.getJSONObject("type").getString("body")

    private val family = when {
        body.contains("monospace") -> FontFamily.Monospace
        body.contains("sans-serif") || body.contains("system-ui") -> FontFamily.SansSerif
        body.contains("serif") -> FontFamily.Serif
        else -> FontFamily.Default
    }

    fun scheme(): ColorScheme {
        val on = if (focus.luminance() > 0.4f) Color.Black else Color.White
        val base = if (dark) darkColorScheme() else lightColorScheme()
        return base.copy(
            primary = focus, onPrimary = on, secondaryContainer = selected, onSecondaryContainer = text,
            background = background, onBackground = text, surface = background, onSurface = text,
            surfaceVariant = panel, onSurfaceVariant = muted, outline = line, outlineVariant = line,
            surfaceContainerLowest = panel, surfaceContainerLow = panel, surfaceContainer = panel,
            surfaceContainerHigh = panel, surfaceContainerHighest = panel,
        )
    }

    @Composable
    fun Apply(content: @Composable () -> Unit) {
        val t = Typography()
        val typography = t.copy(
            headlineMedium = t.headlineMedium.copy(fontFamily = family), titleLarge = t.titleLarge.copy(fontFamily = family),
            titleMedium = t.titleMedium.copy(fontFamily = family), bodyLarge = t.bodyLarge.copy(fontFamily = family),
            bodyMedium = t.bodyMedium.copy(fontFamily = family), bodySmall = t.bodySmall.copy(fontFamily = family),
            labelLarge = t.labelLarge.copy(fontFamily = family),
        )
        MaterialTheme(colorScheme = scheme(), typography = typography, content = content)
    }

    companion object {
        fun all(context: Context): List<Look> {
            val list = JSONArray(context.assets.open("themes.json").bufferedReader().use { it.readText() })
            return (0 until list.length()).map { list.getJSONObject(it) }
                .filter { !it.optBoolean("hidden") }.map { Look(it) }
        }
    }
}

/** "#rrggbb" or "#rgb"; anything else is grey */
fun hex(s: String): Color {
    val h = s.removePrefix("#").let { if (it.length == 3) it.map { c -> "$c$c" }.joinToString("") else it }
    val v = h.take(6).toLongOrNull(16) ?: return Color.Gray
    return Color(0xFF000000 or v)
}
