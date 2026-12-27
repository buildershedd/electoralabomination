package app.electoralabomination

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import kotlin.math.PI
import kotlin.math.ln
import kotlin.math.min
import kotlin.math.tan
import org.json.JSONArray
import org.json.JSONObject

/** The results map of EA.mapWorld: its places as Mercator paths about the middle of its frame. */
class WorldMap(json: JSONObject) {
    class Shape(val place: String, val kind: Int, val color: Color?, val path: Path, val rings: List<FloatArray>)

    val shapes: List<Shape>
    val borders: Path
    /** west, north, width, height of the frame, projected */
    val box: FloatArray

    init {
        val frame = json.getJSONArray("frame")
        val middle = (frame.getDouble(0) + frame.getDouble(2)) / 2
        fun wrap(d: Double) = d - 360 * Math.floor((d + 180) / 360)
        fun y(lat: Double) = -ln(tan(PI / 4 + lat.coerceIn(-85.0, 85.0) * PI / 360))
        /** each point follows the last, so a ring over the date line stays in one piece */
        fun project(ring: JSONArray): FloatArray {
            val out = FloatArray(ring.length())
            var lon = ring.getDouble(0)
            var x = wrap(lon - middle)
            var i = 0
            while (i + 1 < ring.length()) {
                x += wrap(ring.getDouble(i) - lon)
                lon = ring.getDouble(i)
                out[i] = (x * PI / 180).toFloat()
                out[i + 1] = y(ring.getDouble(i + 1)).toFloat()
                i += 2
            }
            return out
        }
        fun add(path: Path, r: FloatArray, close: Boolean) {
            if (r.size < 4) return
            path.moveTo(r[0], r[1])
            var i = 2
            while (i + 1 < r.size) { path.lineTo(r[i], r[i + 1]); i += 2 }
            if (close) path.close()
        }
        val places = json.getJSONArray("places")
        val kinds = json.getJSONArray("kinds")
        val colors = json.getJSONArray("colors")
        val rings = json.getJSONArray("rings")
        shapes = (0 until places.length()).map { i ->
            val list = rings.getJSONArray(i).let { a -> (0 until a.length()).map { project(a.getJSONArray(it)) } }
            val path = Path().apply { fillType = PathFillType.EvenOdd }
            list.forEach { add(path, it, true) }
            Shape(places.getString(i), kinds.getInt(i), if (colors.isNull(i)) null else hex(colors.getString(i)), path, list)
        }
        val lines = json.getJSONArray("lines")
        borders = Path()
        for (i in 0 until lines.length()) add(borders, project(lines.getJSONArray(i)), false)
        val west = (wrap(frame.getDouble(0) - middle) * PI / 180).toFloat()
        val width = ((frame.getDouble(2) - frame.getDouble(0)) * PI / 180).toFloat()
        val north = y(frame.getDouble(3)).toFloat()
        box = floatArrayOf(west, north, width, y(frame.getDouble(1)).toFloat() - north)
    }

    /** the place drawn at a projected point, the constituency layer over the places */
    fun at(x: Float, y: Float): String? = shapes.lastOrNull { s ->
        s.kind != 0 && s.rings.count { r ->
            var inside = false
            var j = r.size - 2
            var i = 0
            while (i + 1 < r.size) {
                if ((r[i + 1] > y) != (r[j + 1] > y) && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside
                j = i
                i += 2
            }
            inside
        } % 2 == 1
    }?.place
}

/** The map, to drag and pinch; a tap picks a place. */
@Composable
fun MapView(map: WorldMap, land: Color, gap: Color, picked: (String?) -> Unit, modifier: Modifier = Modifier) {
    var zoom by remember(map.box) { mutableStateOf(1f) }
    var pan by remember(map.box) { mutableStateOf(Offset.Zero) }
    fun scaleFor(w: Float, h: Float) = min(w / map.box[2], h / map.box[3]) * 0.96f * zoom
    fun originFor(w: Float, h: Float, s: Float) = Offset(w / 2 - (map.box[0] + map.box[2] / 2) * s, h / 2 - (map.box[1] + map.box[3] / 2) * s) + pan
    Canvas(
        modifier.clipToBounds()
            .pointerInput(map) {
                // two fingers zoom; one finger moves the map only once zoomed in, and otherwise scrolls the page
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    do {
                        val event = awaitPointerEvent()
                        if (event.changes.count { it.pressed } > 1 || zoom > 1f) {
                            val next = (zoom * event.calculateZoom()).coerceIn(1f, 40f)
                            val centroid = event.calculateCentroid(useCurrent = false)
                            if (centroid != Offset.Unspecified) {
                                val middle = Offset(size.width / 2f, size.height / 2f)
                                // keep what is under the fingers under them
                                pan = if (next == 1f) Offset.Zero else centroid - middle - (centroid - middle - pan) * (next / zoom) + event.calculatePan()
                                zoom = next
                                event.changes.forEach { if (it.positionChanged()) it.consume() }
                            }
                        }
                    } while (event.changes.any { it.pressed })
                }
            }
            .pointerInput(map) {
                detectTapGestures(onDoubleTap = { zoom = 1f; pan = Offset.Zero }) { tap ->
                    val s = scaleFor(size.width.toFloat(), size.height.toFloat())
                    val o = originFor(size.width.toFloat(), size.height.toFloat(), s)
                    picked(map.at((tap.x - o.x) / s, (tap.y - o.y) / s))
                }
            },
    ) {
        val s = scaleFor(size.width, size.height)
        val o = originFor(size.width, size.height, s)
        withTransform({
            translate(o.x, o.y)
            scale(s, s, Offset.Zero)
        }) {
            val hair = Stroke(width = 1.2f / s)
            for (shape in map.shapes) {
                drawPath(shape.path, shape.color ?: land)
                drawPath(shape.path, gap, style = hair)
            }
            drawPath(map.borders, gap, style = Stroke(width = 3f / s))
        }
    }
}
