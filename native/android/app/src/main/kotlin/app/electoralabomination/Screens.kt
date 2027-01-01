package app.electoralabomination

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.BoxWithConstraints
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }

private val pad = Modifier.padding(horizontal = 16.dp)

@Composable
private fun Bar(title: String, vararg actions: Pair<String, () -> Unit>, back: Pair<String, () -> Unit>? = null) {
    Column(pad.padding(top = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (back != null) TextButton(onClick = back.second, contentPadding = PaddingValues(end = 12.dp)) { Text(back.first) }
            Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
        }
        if (actions.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for ((label, run) in actions) OutlinedButton(onClick = run) { Text(label) }
        }
    }
}

@Composable
fun StartScreen(model: Model, choose: (String) -> Unit, open: () -> Unit, settings: () -> Unit, weekly: () -> Unit) {
    // it asks the server while this screen is up: until it has its answer, then now and then
    LaunchedEffect(model.lang) {
        while (true) {
            val wait = model.lookAtWeekly()
            if (wait <= 0) break
            delay(wait)
        }
    }
    Column(Modifier.fillMaxSize()) {
        Bar(model.word("menu.title"), model.word("file.open") to open, model.word("prefs.title") to settings)
        Text(model.word("menu.choose"), color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = pad.padding(top = 12.dp, bottom = 4.dp))
        LazyColumn(Modifier.fillMaxSize()) {
            // Weekly Elections is the first of the maps, as a card with its own page
            item {
                WeeklyCard(model, weekly)
                HorizontalDivider(pad)
            }
            // (Make your own needs the place picker, which this app doesn't have yet)
            items(model.choices.objects().filter { it.getString("id") != "custom" && it.getString("id") != "weekly" }) { c ->
                Column(Modifier.fillMaxWidth().clickable { choose(c.getString("id")) }.padding(horizontal = 16.dp, vertical = 12.dp)) {
                    Text(c.getString("name"), style = MaterialTheme.typography.titleMedium)
                    Text(c.getString("desc"), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                HorizontalDivider(pad)
            }
        }
    }
}

private fun colorOf(parties: JSONArray, j: Int): Color = if (j in 0 until parties.length()) hex(parties.getJSONObject(j).getString("color")) else Color.Gray

/** the chamber as one bar, the parties left to right, with a mark at the majority */
@Composable
private fun SeatBar(r: JSONObject) {
    val parties = r.getJSONArray("parties")
    val order = r.getJSONArray("order")
    val total = r.getInt("totalSeats").coerceAtLeast(1)
    BoxWithConstraints(pad.fillMaxWidth().height(28.dp)) {
        val width = maxWidth
        Row(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.outline)) {
            for (i in 0 until order.length()) {
                val seats = parties.getJSONObject(order.getInt(i)).getInt("seats")
                if (seats > 0) Box(Modifier.width(width * (seats.toFloat() / total)).fillMaxHeight().background(colorOf(parties, order.getInt(i))))
            }
        }
        Box(Modifier.padding(start = width * (r.getInt("majority").toFloat() / total) - 1.dp).width(2.dp).fillMaxHeight().background(MaterialTheme.colorScheme.onBackground))
    }
}

@Composable
fun ResultsScreen(model: Model, start: () -> Unit, ballot: () -> Unit, save: () -> Unit, settings: () -> Unit) {
    val r = model.results ?: return
    val scope = rememberCoroutineScope()
    var picked by remember(model.map?.box) { mutableStateOf<String?>(null) }
    val parties = r.getJSONArray("parties")
    val order = r.getJSONArray("order")
    val entities = r.getJSONArray("entities").objects()
    LazyColumn(Modifier.fillMaxSize()) {
        item {
            Bar(
                r.getString("chamber"),
                model.word("rb.tab") to ballot, model.word("view.resim") to { scope.launch { model.act("resimulate", null) }; Unit }, model.word("file.save") to save, model.word("prefs.title") to settings,
                back = model.word("menu.back") to start,
            )
            Row(pad.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                r.optJSONObject("winner")?.let { Portrait(it, 64.dp, Modifier.padding(end = 12.dp)) }
                Text(r.getString("headline"), style = MaterialTheme.typography.headlineMedium)
            }
            Text(r.getString("sub"), color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = pad.padding(bottom = 8.dp))
            SeatBar(r)
            Spacer(Modifier.height(8.dp))
        }
        items((0 until order.length()).map { order.getInt(it) }.map { parties.getJSONObject(it) }.filter { it.getInt("seats") > 0 || it.getDouble("vote") >= 1 }.sortedByDescending { it.getInt("seats") }) { p ->
            Row(pad.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                val pic = p.optJSONObject("pic")
                if (pic != null) Portrait(pic, 28.dp) else Box(Modifier.size(12.dp).clip(CircleShape).background(hex(p.getString("color"))))
                Text(p.getString("name"), Modifier.weight(1f).padding(horizontal = 10.dp))
                Text("%.1f%%".format(p.getDouble("vote")), color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text("${p.getInt("seats")}", Modifier.padding(start = 16.dp), style = MaterialTheme.typography.titleMedium)
            }
        }
        item {
            model.map?.let { map ->
                MapView(map, MaterialTheme.colorScheme.surfaceVariant, MaterialTheme.colorScheme.background, { picked = it }, Modifier.fillMaxWidth().height(320.dp).padding(top = 8.dp))
            }
            entities.firstOrNull { it.getString("id") == picked }?.let { e ->
                Text(e.getString("name"), style = MaterialTheme.typography.titleMedium, modifier = pad.padding(top = 8.dp))
                val shares = e.getJSONArray("shares")
                for (j in (0 until shares.length()).sortedByDescending { shares.getDouble(it) }.filter { shares.getDouble(it) >= 0.5 }.take(4)) {
                    Row(pad.fillMaxWidth()) {
                        Text(parties.getJSONObject(j).getString("name"), Modifier.weight(1f), color = colorOf(parties, j))
                        Text("%.1f%%".format(shares.getDouble(j)))
                    }
                }
            }
            Text(model.word("sp.closest"), style = MaterialTheme.typography.titleLarge, modifier = pad.padding(top = 16.dp, bottom = 4.dp))
        }
        items(r.getJSONArray("closest").objects()) { c ->
            Row(pad.fillMaxWidth().padding(vertical = 6.dp)) {
                Column(Modifier.weight(1f)) {
                    Text(c.getString("name"))
                    if (c.getString("label").isNotEmpty()) Text(c.getString("label"), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Text("${parties.getJSONObject(c.getInt("winner")).getString("short")} +${"%.1f".format(c.getDouble("margin") * 100)}", color = colorOf(parties, c.getInt("winner")))
            }
            HorizontalDivider(pad)
        }
    }
}

/** The ballot's questions, as the engine lists them (EA.ballot): each control sends its action back. */
@Composable
fun BallotScreen(model: Model, done: () -> Unit) {
    val scope = rememberCoroutineScope()
    var open by remember { mutableStateOf<String?>("chamber") }
    fun send(action: String, value: Any?) { scope.launch { model.act(action, value) } }
    Column(Modifier.fillMaxSize()) {
        Bar(model.word("rb.tab"), model.word("foot.undo") to { send("undo", null) }, model.word("foot.reset") to { send("reset", null) }, back = model.word("menu.back") to done)
        LazyColumn(Modifier.fillMaxSize().padding(top = 8.dp)) {
            for (section in model.ballot.objects()) {
                val id = section.getString("id")
                item(key = id) {
                    Column(Modifier.fillMaxWidth().clickable { open = if (open == id) null else id }.padding(horizontal = 16.dp, vertical = 12.dp)) {
                        Text(section.getString("title"), style = MaterialTheme.typography.titleMedium)
                    }
                    if (open == id) {
                        for (c in section.getJSONArray("controls").objects()) Control(c, ::send)
                        section.optString("note").takeIf { it.isNotEmpty() }?.let { Note(it) }
                    }
                    HorizontalDivider(pad)
                }
            }
        }
    }
}

@Composable
private fun Note(text: String) = Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = pad.padding(vertical = 6.dp))

@Composable
private fun Option(label: String, desc: String, selected: Boolean, pick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = pick).padding(horizontal = 8.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        RadioButton(selected = selected, onClick = pick)
        Column(Modifier.padding(vertical = 4.dp)) {
            Text(label)
            if (desc.isNotEmpty()) Text(desc, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun Control(c: JSONObject, send: (String, Any?) -> Unit) {
    when (c.getString("kind")) {
        "note" -> Note(c.getString("text"))
        "choice", "segmented" -> {
            if (c.optString("label").isNotEmpty()) Note(c.getString("label"))
            for (o in c.getJSONArray("options").objects()) Option(o.getString("label"), o.optString("desc"), o.getString("value") == c.getString("value")) { send(c.getString("action"), o.getString("value")) }
        }
        "menu" -> {
            var shown by remember { mutableStateOf(false) }
            val options = c.getJSONArray("options").objects()
            Note(c.getString("label"))
            Box(pad) {
                OutlinedButton(onClick = { shown = true }) { Text(options.firstOrNull { it.getString("value") == c.getString("value") }?.getString("label") ?: "") }
                DropdownMenu(expanded = shown, onDismissRequest = { shown = false }) {
                    for (o in options) DropdownMenuItem(text = { Text(o.getString("label")) }, onClick = { shown = false; send(c.getString("action"), o.getString("value")) })
                }
            }
        }
        "toggle" -> Row(pad.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(c.getString("label"))
                c.optString("desc").takeIf { it.isNotEmpty() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
            Switch(checked = c.getBoolean("value"), onCheckedChange = { send(c.getString("action"), it) })
        }
        "slider" -> {
            val min = c.getDouble("min").toFloat()
            val max = c.getDouble("max").toFloat()
            val step = c.getDouble("step")
            var at by remember(c.getDouble("value")) { mutableFloatStateOf(c.getDouble("value").toFloat()) }
            Column(pad) {
                Row(Modifier.padding(top = 6.dp)) {
                    Text(c.getString("label"), Modifier.weight(1f))
                    Text(c.getString("display"))
                }
                // the engine is asked once, when the finger lifts
                Slider(value = at, valueRange = min..max, onValueChange = { at = it }, onValueChangeFinished = { send(c.getString("action"), (at / step).roundToInt() * step) })
            }
        }
    }
}

@Composable
fun SettingsScreen(model: Model, done: () -> Unit) {
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize()) {
        Bar(model.word("prefs.title"), back = model.word("menu.back") to done)
        LazyColumn(Modifier.fillMaxSize().padding(top = 8.dp)) {
            item { Text(model.word("disp.theme"), style = MaterialTheme.typography.titleMedium, modifier = pad.padding(vertical = 8.dp)) }
            items(model.looks) { l -> Option(model.word(l.label), "", l.id == model.look.id) { model.wear(l) } }
            item { Text(model.word("disp.language"), style = MaterialTheme.typography.titleMedium, modifier = pad.padding(top = 16.dp, bottom = 8.dp)) }
            items(model.langs.objects()) { l -> Option(l.getString("name"), "", l.getString("id") == model.lang) { scope.launch { model.setLang(l.getString("id")) } } }
            item { OutlinedButton({ scope.launch { model.watchIntro() } }, pad.padding(vertical = 16.dp)) { Text(model.word("intro.watch")) } }
        }
    }
}
