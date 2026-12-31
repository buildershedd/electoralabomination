package app.electoralabomination

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Rect
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

private val edge = Modifier.padding(horizontal = 16.dp, vertical = 4.dp)

/** Weekly Elections: the page's items come from the engine; this draws them and sends back what was pressed. */
@Composable
fun WeeklyScreen(model: Model, done: () -> Unit) {
    var page by remember { mutableStateOf<JSONObject?>(null) }
    var round by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(round) {
        val next = model.weekly()
        page = next
        // ask again while an answer is on its way, or a count is running
        val wait = next.optLong("tick")
        if (wait > 0) {
            delay(wait)
            round++
        }
    }
    val send = { c: JSONObject, value: Any?, redraw: Boolean ->
        scope.launch {
            model.weeklyAct(c.optJSONObject("args") ?: JSONObject(), value)
            if (redraw) round++
        }
        Unit
    }
    Column(Modifier.fillMaxSize()) {
        Row(edge, verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = done) { Text(model.word("menu.back")) }
            Text(model.word("wk.title"), style = MaterialTheme.typography.titleLarge)
        }
        val items = page?.getJSONArray("items")?.objects() ?: emptyList()
        LazyColumn(Modifier.fillMaxSize()) {
            itemsIndexed(items) { _, c ->
                when (c.getString("kind")) {
                    "head" -> Text(c.getString("text"), edge.padding(top = 12.dp), style = MaterialTheme.typography.titleMedium)
                    "note" -> Text(c.getString("text"), edge, style = if (c.optBoolean("strong")) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyMedium)
                    "row" -> Row(edge.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        val pic = c.optJSONObject("pic")
                        if (pic != null) Portrait(pic, 28.dp, Modifier.padding(end = 10.dp))
                        else c.optString("color").takeIf { it.isNotEmpty() }?.let { Box(Modifier.padding(end = 10.dp).size(12.dp).clip(CircleShape).background(hex(it))) }
                        Text(c.getString("label"), Modifier.weight(1f))
                        val values = c.getJSONArray("values")
                        Text((0 until values.length()).joinToString("  ") { values.getString(it) }, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    "button" -> OutlinedButton(onClick = { send(c, null, true) }, modifier = edge, enabled = !c.optBoolean("disabled")) { Text(c.getString("label")) }
                    "image" -> {
                        val context = LocalContext.current
                        val choose = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
                            if (uri != null) squareJpeg(context, uri)?.let { send(c, it, true) }
                        }
                        OutlinedButton(onClick = { choose.launch("image/*") }, modifier = edge) { Text(c.getString("label")) }
                    }
                    "picture" -> c.optJSONObject("pic")?.let { Portrait(it, 72.dp, edge) }
                    "text" -> {
                        var typed by rememberSaveable(c.getString("label")) { mutableStateOf(c.getString("value")) }
                        // sent as typed, the page redrawn only when the field is left alone for a moment
                        LaunchedEffect(typed) {
                            if (typed != c.getString("value")) {
                                send(c, typed, false)
                                delay(700)
                                round++
                            }
                        }
                        OutlinedTextField(typed, { typed = it }, edge.fillMaxWidth(), label = { Text(c.getString("label")) })
                    }
                    "menu" -> {
                        var shown by remember { mutableStateOf(false) }
                        val options = c.getJSONArray("options").objects()
                        Column(edge) {
                            Text(c.getString("label"), style = MaterialTheme.typography.labelLarge)
                            Box {
                                OutlinedButton(onClick = { shown = true }) { Text(options.firstOrNull { it.getString("value") == c.getString("value") }?.getString("label") ?: "—") }
                                DropdownMenu(expanded = shown, onDismissRequest = { shown = false }) {
                                    for (o in options) DropdownMenuItem(text = { Text(o.getString("label")) }, onClick = { shown = false; send(c, o.getString("value"), true) })
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** A candidate's picture as the server takes it: cut square from the middle, 256 across, on white. */
private fun squareJpeg(context: Context, uri: Uri): String? = try {
    val open = { context.contentResolver.openInputStream(uri) }
    val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open()?.use { BitmapFactory.decodeStream(it, null, size) }
    // read no bigger than is needed: a phone's photo is far larger
    val least = minOf(size.outWidth, size.outHeight)
    val read = BitmapFactory.Options().apply { inSampleSize = maxOf(1, Integer.highestOneBit(maxOf(1, least / 256))) }
    open()?.use { BitmapFactory.decodeStream(it, null, read) }?.let { whole ->
        val side = minOf(whole.width, whole.height)
        val square = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888)
        Canvas(square).apply {
            drawColor(android.graphics.Color.WHITE)
            val from = Rect((whole.width - side) / 2, (whole.height - side) / 2, (whole.width + side) / 2, (whole.height + side) / 2)
            drawBitmap(whole, from, Rect(0, 0, 256, 256), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
        }
        val bytes = java.io.ByteArrayOutputStream()
        square.compress(Bitmap.CompressFormat.JPEG, 85, bytes)
        "data:image/jpeg;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
    }
} catch (e: java.io.IOException) { null } catch (e: SecurityException) { null }
