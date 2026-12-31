package app.electoralabomination

import android.annotation.SuppressLint
import android.content.Context
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

/**
 * The web's own engine (core.js, as the Mac, Linux and Windows apps run it), in a WebView that is never shown:
 * the one JavaScript engine every Android phone has that compiles. All calls are made on the main thread;
 * the work runs in the WebView's own process.
 */
class Engine private constructor(private val web: WebView) {
    /** what core.js asks its host for: files from the app, and a few kept settings */
    private class Host(context: Context) {
        private val assets = context.assets
        private val store = context.getSharedPreferences("engine", Context.MODE_PRIVATE)

        @JavascriptInterface fun read(path: String): String? =
            try { assets.open("data/$path").bufferedReader().use { it.readText() } } catch (e: java.io.IOException) { null }

        @JavascriptInterface fun get(key: String): String? = store.getString(key, null)

        @JavascriptInterface fun set(key: String, value: String?) {
            store.edit().apply { if (value == null) remove(key) else putString(key, value) }.apply()
        }

        @JavascriptInterface fun log(message: String) { Log.i("engine", message) }

        // Weekly Elections' web requests: each on a thread of its own, the answer kept until it is asked for
        private val answers = java.util.concurrent.ConcurrentHashMap<String, String>()
        private val asked = java.util.concurrent.atomic.AtomicInteger()

        @JavascriptInterface fun fetch(url: String, body: String): String {
            if (!url.startsWith("https://electoralabomination.vercel.app/")) return ""
            val id = asked.incrementAndGet().toString()
            kotlin.concurrent.thread {
                answers[id] = try {
                    val c = java.net.URL(url).openConnection() as java.net.HttpURLConnection
                    c.connectTimeout = 30000
                    c.readTimeout = 30000
                    if (body.isNotEmpty()) {
                        c.requestMethod = "POST"
                        c.doOutput = true
                        c.setRequestProperty("content-type", "application/json")
                        c.outputStream.use { it.write(body.toByteArray()) }
                    }
                    (if (c.responseCode < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
                } catch (e: java.io.IOException) { "" }
            }
            return id
        }

        @JavascriptInterface fun fetched(id: String): String? = answers.remove(id)
    }

    private suspend fun run(js: String): String = suspendCoroutine { done -> web.evaluateJavascript(js) { done.resume(it) } }

    /** EA.name(args…) for a function that answers with a string (JSON, mostly). */
    suspend fun call(name: String, vararg args: Any?): String {
        val list = args.joinToString(",") { a -> if (a is String) JSONObject.quote(a) else a.toString() }
        val answer = run("EA.$name($list)")
        return JSONTokener(answer).nextValue() as? String ?: answer
    }

    /** the same, where the answer may be "" or itself JSON */
    suspend fun text(name: String, vararg args: Any?): String = call(name, *args)

    suspend fun obj(name: String, vararg args: Any?) = JSONObject(call(name, *args))
    suspend fun array(name: String, vararg args: Any?) = JSONArray(call(name, *args))

    suspend fun act(type: String, value: Any?) {
        call("act", JSONObject().put("type", type).put("value", value ?: JSONObject.NULL).toString())
    }

    companion object {
        @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
        suspend fun start(context: Context, systemLanguage: String): Engine {
            val web = WebView(context.applicationContext)
            web.settings.javaScriptEnabled = true
            Log.i("engine", "webview made")
            web.webChromeClient = object : android.webkit.WebChromeClient() {
                override fun onConsoleMessage(m: android.webkit.ConsoleMessage): Boolean {
                    Log.i("engine", "console ${m.lineNumber()}: ${m.message()}")
                    return true
                }
            }
            web.addJavascriptInterface(Host(context.applicationContext), "__native")
            suspendCoroutine { done ->
                web.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView, url: String) { done.resume(Unit) }
                }
                web.loadDataWithBaseURL(null, "<!doctype html><title>engine</title>", "text/html", "utf-8", null)
            }
            Log.i("engine", "page ready")
            val engine = Engine(web)
            // the WebView has no storage of its own for a page like this: the app keeps the engine's settings
            engine.run("Object.defineProperty(window,'localStorage',{value:{getItem:function(k){var v=__native.get(k);return v==null?null:v},setItem:function(k,v){__native.set(k,String(v))},removeItem:function(k){__native.set(k,null)}}});")
            engine.run(context.assets.open("core.js").bufferedReader().use { it.readText() } + ";0")
            Log.i("engine", "core loaded")
            engine.call("initNative", systemLanguage)
            Log.i("engine", "started")
            return engine
        }
    }
}
