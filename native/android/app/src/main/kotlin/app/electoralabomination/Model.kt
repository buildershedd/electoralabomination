package app.electoralabomination

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONArray
import org.json.JSONObject

/** What the screens show, asked of the engine again after every change. */
class Model(private val context: Context) {
    private val prefs = context.getSharedPreferences("app", Context.MODE_PRIVATE)
    private lateinit var engine: Engine
    val looks = Look.all(context)
    var look by mutableStateOf(looks.firstOrNull { it.id == prefs.getString("theme", null) } ?: looks.first { it.id == "night" })
        private set

    var ready by mutableStateOf(false)
        private set
    var rtl by mutableStateOf(false)
        private set
    var lang by mutableStateOf("en")
        private set
    var words by mutableStateOf(JSONObject())
        private set
    var langs by mutableStateOf(JSONArray())
        private set
    var choices by mutableStateOf(JSONArray())
        private set
    var results by mutableStateOf<JSONObject?>(null)
        private set
    var ballot by mutableStateOf(JSONArray())
        private set
    var map by mutableStateOf<WorldMap?>(null)
        private set

    fun word(key: String): String = words.optString(key, key)

    suspend fun start(language: String) {
        if (ready) return
        engine = Engine.start(context, language)
        langs = engine.array("langs")
        read()
        ready = true
    }

    private suspend fun read() {
        val chosen = engine.obj("prefs")
        lang = chosen.getString("lang")
        rtl = chosen.optBoolean("rtl")
        val keys = listOf("menu.title", "menu.choose", "menu.back", "prefs.title", "disp.theme", "disp.language", "rb.tab", "view.resim", "sp.closest", "foot.undo", "foot.reset") + looks.map { it.label }
        words = engine.obj("strings", JSONArray(keys).toString())
        choices = engine.array("startChoices")
        refresh()
    }

    private suspend fun refresh() {
        results = engine.obj("results")
        ballot = engine.array("ballot")
        map = WorldMap(engine.obj("mapWorld", ""))
    }

    /** one of the start screen's maps */
    suspend fun choose(id: String) {
        engine.act("map", id)
        refresh()
    }

    suspend fun act(action: String, value: Any?) {
        engine.act(action, value)
        refresh()
    }

    suspend fun setLang(id: String) {
        engine.call("pageAct", JSONObject().put("type", "ui.pref").put("key", "lang").put("value", id).toString())
        read()
    }

    fun wear(next: Look) {
        look = next
        prefs.edit().putString("theme", next.id).apply()
    }
}
