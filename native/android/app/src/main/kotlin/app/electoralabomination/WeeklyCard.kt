package app.electoralabomination

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject

/** the size the map is asked for, and drawn to fit from */
const val CARD_WIDE = 520
const val CARD_HIGH = 290

/** EA.startPicture's rings as paths: the land around first (no colour of its own), then each state in its own */
private fun shapes(map: JSONObject): List<Pair<Color?, Path>> {
    fun path(ring: JSONArray) = Path().apply {
        moveTo(ring.getDouble(0).toFloat(), ring.getDouble(1).toFloat())
        for (j in 2 until ring.length() - 1 step 2) lineTo(ring.getDouble(j).toFloat(), ring.getDouble(j + 1).toFloat())
        close()
    }
    val rest = map.getJSONArray("rest")
    val places = map.getJSONArray("places")
    val colors = map.optJSONArray("colors")
    return (0 until rest.length()).map { null to path(rest.getJSONArray(it)) } +
        (0 until places.length()).map { i -> colors?.let { hex(it.getString(i)) } to path(places.getJSONArray(i)) }
}

/** Weekly Elections, first on the start screen: the US in the logo's colours with who is standing, and the phase. */
@Composable
fun WeeklyCard(model: Model, open: () -> Unit) {
    val card = model.weeklyCard
    val map = model.weeklyMap
    val drawn = remember(map) { map?.let(::shapes).orEmpty() }
    val land = MaterialTheme.colorScheme.outlineVariant
    Column(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = open).padding(horizontal = 16.dp, vertical = 12.dp)) {
        Box(
            Modifier.fillMaxWidth().aspectRatio(CARD_WIDE.toFloat() / CARD_HIGH).clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant),
            contentAlignment = Alignment.BottomCenter,
        ) {
            Canvas(Modifier.fillMaxSize()) {
                val k = size.width / CARD_WIDE
                scale(k, k, pivot = Offset.Zero) {
                    for ((color, path) in drawn) drawPath(path, color ?: land)
                }
            }
            val faces = card?.optJSONArray("faces")?.objects().orEmpty()
            val names = card?.optJSONArray("names")?.let { a -> (0 until a.length()).joinToString { a.getString(it) } }.orEmpty()
            if (faces.isNotEmpty()) Row(Modifier.padding(bottom = 8.dp).clearAndSetSemantics { contentDescription = names }, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                for (face in faces) {
                    // white, then the party's colour, round the face: it stands on a map
                    Box(Modifier.size(44.dp).clip(CircleShape).background(Color.White).padding(2.dp).clip(CircleShape).background(hex(face.getString("color"))).padding(2.dp)) {
                        Portrait(face, 36.dp)
                    }
                }
            }
        }
        Text(model.word("wk.title"), style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(top = 8.dp))
        val phase = card?.optString("phase").orEmpty()
        if (phase.isNotEmpty()) Text(phase, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary)
    }
}
