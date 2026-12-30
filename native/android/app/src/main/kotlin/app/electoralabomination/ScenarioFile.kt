package app.electoralabomination

import java.io.ByteArrayOutputStream
import java.util.zip.Deflater
import java.util.zip.DeflaterOutputStream
import java.util.zip.Inflater
import java.util.zip.InflaterInputStream

/** .elabs files (src/state/elabs.ts): the header and the compression here, the body in core.js. */
object ScenarioFile {
    private val magic = "ELABS".toByteArray()
    private const val LIMIT = 64 * 1024 * 1024

    /** the file's body, inflated; null with the message key when it isn't a file this app reads */
    fun body(file: ByteArray): Pair<ByteArray?, String> {
        if (file.size < 7 || !file.copyOfRange(0, 5).contentEquals(magic)) return null to "file.notElabs"
        if (file[5] > 1) return null to "file.newer"
        val rest = file.copyOfRange(7, file.size)
        if (file[6].toInt() and 1 == 0) return rest to ""
        return try {
            val out = ByteArrayOutputStream()
            val chunk = ByteArray(65536)
            InflaterInputStream(rest.inputStream(), Inflater(true)).use { z ->
                while (true) {
                    val n = z.read(chunk)
                    if (n < 0) break
                    out.write(chunk, 0, n)
                    if (out.size() > LIMIT) return null to "file.broken"
                }
            }
            out.toByteArray() to ""
        } catch (e: java.io.IOException) {
            null to "file.broken"
        }
    }

    /** a file around the header JSON core.js gives (EA.elabsHead) */
    fun write(head: String): ByteArray {
        val json = head.toByteArray()
        val out = ByteArrayOutputStream()
        out.write(magic)
        out.write(1)
        out.write(1)
        val z = DeflaterOutputStream(out, Deflater(Deflater.BEST_COMPRESSION, true))
        for (shift in 0..24 step 8) z.write(json.size shr shift and 255)
        z.write(json)
        z.close()
        return out.toByteArray()
    }
}
