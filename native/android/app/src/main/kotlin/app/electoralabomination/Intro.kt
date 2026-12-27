package app.electoralabomination

import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import android.graphics.SurfaceTexture
import android.graphics.Typeface
import android.media.MediaPlayer
import android.os.Build
import android.provider.Settings
import android.view.Surface
import android.view.TextureView
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.Canvas as Drawing
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.runtime.CompositionLocalProvider
import org.json.JSONObject
import kotlin.math.pow

private class Line(val from: Double, val to: Double, val text: String)

/**
 * The intro film (public/intro, src/state/intro.ts) over the whole app, with its words drawn on the film in the
 * app's language. updated: the rename plays first, then the film from the seam. done(false): it couldn't play.
 */
@Composable
fun Intro(info: JSONObject, updated: Boolean, stopped: Boolean, done: (Boolean) -> Unit) {
    val context = LocalContext.current
    val seam = info.getDouble("seam")
    val rtl = info.getBoolean("rtl")
    val lines = remember(info) {
        val all = info.getJSONArray("lines")
        (0 until all.length()).map { all.getJSONObject(it) }.map { Line(it.getDouble("from"), it.getDouble("to"), it.getString("text").uppercase()) }
    }
    // no motion was asked for: a still, until Play
    var held by remember { mutableStateOf(Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f) }
    var renaming by remember { mutableStateOf(updated && !held) }
    var muted by remember { mutableStateOf(false) }
    var surface by remember { mutableStateOf<Surface?>(null) }
    var player by remember { mutableStateOf<MediaPlayer?>(null) }
    var time by remember { mutableDoubleStateOf(0.0) }
    var shown by remember { mutableStateOf(false) }

    DisposableEffect(surface, renaming) {
        var made: MediaPlayer? = null
        val on = surface
        if (on != null) try {
            made = MediaPlayer().also { p ->
                context.assets.openFd(if (renaming) "intro/rename.mp4" else "intro/trailer.mp4").use { p.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
                p.setSurface(on)
                p.setOnErrorListener { _, _, _ -> done(false); true }
                p.setOnCompletionListener { if (renaming) renaming = false else done(true) }
                p.setOnPreparedListener {
                    val from = if (held || (updated && !renaming)) (seam * 1000).toInt() else 0
                    if (from > 0) {
                        if (Build.VERSION.SDK_INT >= 26) p.seekTo(from.toLong(), MediaPlayer.SEEK_CLOSEST) else p.seekTo(from)
                    }
                    player = p
                }
                p.prepareAsync()
            }
        } catch (e: java.io.IOException) {
            done(false)
        }
        onDispose {
            player = null
            made?.release()
        }
    }
    LaunchedEffect(player, held, stopped, muted) {
        val p = player ?: return@LaunchedEffect
        if (held) return@LaunchedEffect
        if (stopped) {
            p.pause()
            return@LaunchedEffect
        }
        p.start()
        val handedOver = updated && !renaming
        while (true) {
            withFrameNanos { }
            time = p.currentPosition / 1000.0
            // the film's sound comes up over the handover from the rename
            val up = if (handedOver) ((time - seam) / 0.26).coerceIn(0.0, 1.0).toFloat() else 1f
            val volume = if (muted) 0f else up
            p.setVolume(volume, volume)
            shown = true
        }
    }
    BackHandler { done(true) }

    val face = remember {
        try { Typeface.createFromAsset(context.assets, "intro/Oswald-Bold.ttf") } catch (e: RuntimeException) { Typeface.DEFAULT_BOLD }
    }
    // the film itself is never mirrored; only its words' side and the buttons follow the language
    Box(Modifier.fillMaxSize().background(Color(0xFF0D001F)).clickable(interactionSource = null, indication = null) {}) {
        Box(Modifier.align(Alignment.Center).fillMaxWidth().aspectRatio(16f / 9f)) {
            AndroidView({ c ->
                TextureView(c).apply {
                    isOpaque = false
                    surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                        override fun onSurfaceTextureAvailable(t: SurfaceTexture, width: Int, height: Int) { surface = Surface(t) }
                        override fun onSurfaceTextureSizeChanged(t: SurfaceTexture, width: Int, height: Int) {}
                        override fun onSurfaceTextureDestroyed(t: SurfaceTexture): Boolean { surface = null; return true }
                        override fun onSurfaceTextureUpdated(t: SurfaceTexture) {}
                    }
                }
            }, Modifier.fillMaxSize())
            Drawing(Modifier.fillMaxSize()) {
                val t = time
                if (!renaming && !held && shown) drawIntoCanvas { c ->
                    val canvas = c.nativeCanvas
                    canvas.save()
                    canvas.scale(size.width / 1920f, size.height / 1080f)
                    for (l in lines) plate(canvas, face, l, t, rtl)
                    canvas.restore()
                }
            }
        }
        CompositionLocalProvider(LocalLayoutDirection provides if (rtl) LayoutDirection.Rtl else LayoutDirection.Ltr) {
            Row(Modifier.align(Alignment.BottomEnd).safeDrawingPadding().padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val colours = ButtonDefaults.textButtonColors(containerColor = Color(0x99000000), contentColor = Color.White)
                if (held) TextButton({ held = false; player?.seekTo(0) }, colors = colours) { Text(info.getString("play")) }
                else TextButton({ muted = !muted }, colors = colours) { Text((if (muted) "🔇 " else "🔊 ") + info.getString("sound")) }
                TextButton({ done(true) }, colors = colours) { Text(info.getString("skip")) }
            }
        }
    }
}

private fun outExpo(k: Double) = if (k >= 1) 1.0 else 1 - 2.0.pow(-10 * k)

/** One line on the app's own headline plate, in the film's 1920 × 1080. */
private fun plate(canvas: Canvas, face: Typeface, l: Line, t: Double, rtl: Boolean) {
    val into = outExpo(((t - l.from) / 0.55).coerceIn(0.0, 1.0))
    val out = ((t - l.to) / 0.35).coerceIn(0.0, 1.0).pow(3)
    if (t < l.from || out > 0.94) return
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = face; textSize = 82f; color = 0xFF1B0035.toInt() }
    val slant = 34f
    val height = 118f
    val top = 1080f - 184f - height
    val width = paint.measureText(l.text) + 138f
    val x = if (rtl) (1920 - 110 - width - out * 60 + (1 - into) * 40).toFloat() else (110 + out * 60 - (1 - into) * 40).toFloat()
    val left = (out * width).toFloat()
    val right = (into * width).toFloat()
    val shape = Path().apply {
        moveTo(x + left + slant, top)
        lineTo(x + right, top)
        lineTo(x + right - slant, top + height)
        lineTo(x + left, top + height)
        close()
    }
    canvas.save()
    canvas.clipPath(shape)
    canvas.drawColor(android.graphics.Color.WHITE)
    val rise = 1 - ((t - l.from - 0.1) / 0.4).coerceIn(0.0, 1.0)
    val metrics = paint.fontMetrics
    canvas.drawText(l.text, x + 64, (top + height / 2 - (metrics.ascent + metrics.descent) / 2 + rise * rise * rise * 96).toFloat(), paint)
    val bar = Paint().apply {
        shader = LinearGradient(x, 0f, x + width, 0f, intArrayOf(0xFF2F46FF.toInt(), 0xFF9A2AD4.toInt(), 0xFFE10600.toInt()), null, Shader.TileMode.CLAMP)
    }
    canvas.drawRect(x, top + height - 10, x + width, top + height, bar)
    canvas.restore()
}
