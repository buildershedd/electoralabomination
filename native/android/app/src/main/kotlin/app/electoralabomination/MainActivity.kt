package app.electoralabomination

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.SystemBarStyle
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.unit.LayoutDirection
import java.util.Locale
import kotlinx.coroutines.launch

enum class Page { Start, Results, Ballot, Settings }

class MainActivity : ComponentActivity() {
    private val model by lazy { Model(this) }
    private var page by mutableStateOf(Page.Start)
    private var stopped by mutableStateOf(false)

    override fun onStart() {
        super.onStart()
        stopped = false
    }

    override fun onStop() {
        stopped = true
        super.onStop()
    }

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        page = saved?.getString("page")?.let { Page.valueOf(it) } ?: Page.Start
        setContent {
            val scope = rememberCoroutineScope()
            LaunchedEffect(Unit) { model.start(Locale.getDefault().language) }
            val look = model.look
            // the status bar's icons follow the theme, not the phone
            LaunchedEffect(look.id) {
                val bar = if (look.dark) SystemBarStyle.dark(0) else SystemBarStyle.light(0, 0)
                enableEdgeToEdge(bar, bar)
            }
            val from = if (page == Page.Results || page == Page.Settings) Page.Start else Page.Results
            BackHandler(page != Page.Start) { page = from }
            look.Apply {
                CompositionLocalProvider(LocalLayoutDirection provides if (model.rtl) LayoutDirection.Rtl else LayoutDirection.Ltr) {
                    Surface(Modifier.fillMaxSize()) {
                        Box(Modifier.safeDrawingPadding(), contentAlignment = Alignment.TopCenter) {
                            if (!model.ready) CircularProgressIndicator(Modifier.align(Alignment.Center))
                            else when (page) {
                                Page.Start -> StartScreen(model, { id -> scope.launch { model.choose(id); page = Page.Results } }, { page = Page.Settings })
                                Page.Results -> ResultsScreen(model, { page = Page.Start }, { page = Page.Ballot }, { page = Page.Settings })
                                Page.Ballot -> BallotScreen(model) { page = Page.Results }
                                Page.Settings -> SettingsScreen(model) { page = from }
                            }
                        }
                    }
                }
                // last, so it is over everything, and its Back closes it
                model.intro?.let { Intro(it, model.updated, stopped, model::closeIntro) }
            }
        }
    }

    override fun onSaveInstanceState(out: Bundle) {
        super.onSaveInstanceState(out)
        out.putString("page", page.name)
    }
}
