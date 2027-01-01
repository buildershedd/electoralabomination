package app.electoralabomination

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONArray
import org.json.JSONObject

/** What the screens show, asked of the engine again after every change. */
class Model(private val context: Context) {
    private companion object { const val SEEN = "introSeen" }

    private val prefs = context.getSharedPreferences("app", Context.MODE_PRIVATE)
    private lateinit var engine: Engine
    val looks = Look.all(context)
    var look by mutableStateOf(looks.firstOrNull { it.id == prefs.getString("theme", null) } ?: looks.first { it.id == "night" })
        private set

    var ready by mutableStateOf(false)
        private set
    /** the intro film's words and timing while it's up (EA.intro), else null */
    var intro by mutableStateOf<JSONObject?>(null)
        private set
    /** the app had been used before this run, so the rename plays ahead of the film */
    var updated = false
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
    /** Weekly Elections' card on the start screen (EA.weeklyCard), and the map behind its faces */
    var weeklyCard by mutableStateOf<JSONObject?>(null)
        private set
    var weeklyMap by mutableStateOf<JSONObject?>(null)
        private set

    fun word(key: String): String = words.optString(key, key)

    suspend fun start(language: String) {
        if (ready) return
        // read before this run keeps anything of its own
        val used = listOf("app", "engine").any { name -> context.getSharedPreferences(name, Context.MODE_PRIVATE).all.keys.any { it != SEEN } }
        engine = Engine.start(context, language)
        langs = engine.array("langs")
        read()
        val info = engine.obj("intro")
        if (prefs.getString(SEEN, null) != info.getString("version")) {
            updated = used
            intro = info
        }
        ready = true
    }

    private suspend fun read() {
        val chosen = engine.obj("prefs")
        lang = chosen.getString("lang")
        rtl = chosen.optBoolean("rtl")
        val keys = listOf("menu.title", "wk.title", "menu.choose", "menu.back", "prefs.title", "disp.theme", "disp.language", "rb.tab", "view.resim", "sp.closest", "foot.undo", "foot.reset", "intro.watch", "file.open", "file.save", "file.saved", "file.saveFail", "file.opened", "file.notElabs", "file.newer", "file.broken") + looks.map { it.label }
        words = engine.obj("strings", JSONArray(keys).toString())
        choices = engine.array("startChoices")
        refresh()
    }

    private suspend fun refresh() {
        results = engine.obj("results")
        ballot = engine.array("ballot")
        map = WorldMap(engine.obj("mapWorld", ""))
    }

    /** the scenario and its pictures, as an .elabs file's bytes */
    suspend fun saveFile(): ByteArray = ScenarioFile.write(engine.text("elabsHead"))

    /** "" when it opened, else the key of the message to show */
    suspend fun openFile(file: ByteArray): String {
        val (body, why) = ScenarioFile.body(file)
        if (body == null) return why
        val answer = engine.text("openElabs", android.util.Base64.encodeToString(body, android.util.Base64.NO_WRAP))
        if (answer.isEmpty()) refresh()
        return answer
    }

    /** looks at the card again; how long until it is worth another look (ms) */
    suspend fun lookAtWeekly(): Long {
        if (weeklyMap == null) weeklyMap = engine.obj("startPicture", "weekly", CARD_WIDE, CARD_HIGH)
        val next = engine.obj("weeklyCard")
        weeklyCard = next
        return next.optLong("tick")
    }

    /** the Weekly Elections page, as the engine draws it */
    suspend fun weekly(): JSONObject = engine.obj("page", "weekly")

    /** a button, choice or field of that page */
    suspend fun weeklyAct(args: JSONObject, value: Any?) {
        engine.call("pageAct", JSONObject(args.toString()).put("type", "ui.wk").put("value", value ?: JSONObject.NULL).toString())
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

    suspend fun watchIntro() {
        updated = false
        intro = engine.obj("intro")
    }

    /** on screen: noted at once, so leaving halfway doesn't bring it back every time */
    fun introShown() {
        val version = intro?.getString("version") ?: return
        prefs.edit().putString(SEEN, version).apply()
    }

    /** shown: false where it couldn't play, so it is tried again next time */
    fun closeIntro(shown: Boolean) {
        val version = intro?.getString("version") ?: return
        if (shown) prefs.edit().putString(SEEN, version).apply()
        intro = null
    }

    fun wear(next: Look) {
        look = next
        prefs.edit().putString("theme", next.id).apply()
    }
}
