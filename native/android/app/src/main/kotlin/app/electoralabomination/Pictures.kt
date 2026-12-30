package app.electoralabomination

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

/** A face in a circle, or a party's one-colour symbol in white on its colour (core.ts, picture). */
@Composable
fun Portrait(pic: JSONObject, size: Dp, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val src = pic.optString("src")
    val image = remember(src) {
        if (src.isEmpty()) null
        else try {
            if (src.startsWith("data:")) Base64.decode(src.substringAfter(','), Base64.DEFAULT).let { BitmapFactory.decodeByteArray(it, 0, it.size) }
            else context.assets.open("data/$src").use { BitmapFactory.decodeStream(it) }
        } catch (e: Exception) { null }?.asImageBitmap()
    }
    Box(modifier.size(size).clip(CircleShape).background(hex(pic.getString("color"))), contentAlignment = Alignment.Center) {
        when {
            image == null -> Text(pic.optString("text"), color = Color.White, fontSize = (size.value * 0.3f).sp, fontWeight = FontWeight.Bold, maxLines = 1)
            // a little high: the face is
            pic.optBoolean("face") -> Image(image, null, Modifier.fillMaxSize(), alignment = BiasAlignment(0f, -0.5f), contentScale = ContentScale.Crop)
            else -> Image(image, null, Modifier.fillMaxSize().padding(size * 0.14f), contentScale = ContentScale.Fit, colorFilter = ColorFilter.tint(Color.White))
        }
    }
}
