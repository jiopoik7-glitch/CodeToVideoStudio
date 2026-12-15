package app.codetovideo.studio.render

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.MediaStore
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.Locale
import java.util.UUID
import java.util.zip.CRC32
import java.util.zip.Deflater
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * CodeToVideo Studio v12.0 (Phase 5) — One-Tap 9-Frame Contact Sheet Pre-Render Audit (Section 6).
 *
 * - Canonical 9 timestamps: index(i) = round(i * (N - 1) / 8) for i in 0..8, plus validated criticalFrames override.
 * - Composites a genuine 3x3 high-resolution PNG from real rendered RGBA frames without altering editor state.
 * - Draws dedicated header & per-cell label strips OUTSIDE primary frame pixels.
 * - Supports non-destructive Safe-Zone Overlay (aspect-aware) and scene/frame-scoped Phase 3 Linter Overlay.
 * - Saves atomically via zero-permission MediaStore + FileProvider Share integration.
 */
data class ContactSheetFrameSampleSpec(
    val slotIndex: Int,
    val percentageLabel: String,
    val frameIndex: Int,
    val timestampSec: Double,
    val isDuplicateTimestamp: Boolean
)

data class ContactSheetLinterWarningV12(
    val sceneId: String?,
    val frameIndex: Int?,
    val category: String,
    val severity: String,
    val message: String
) {
    fun appliesTo(sceneName: String?, cellFrameIndex: Int): Boolean {
        if (frameIndex != null) return frameIndex == cellFrameIndex
        if (!sceneId.isNullOrBlank()) return sceneId.equals(sceneName, ignoreCase = true)
        return true
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("sceneId", sceneId ?: JSONObject.NULL)
        put("frameIndex", frameIndex ?: JSONObject.NULL)
        put("category", category)
        put("severity", severity)
        put("message", message)
    }
}

data class ContactSheetCellInput(
    val sample: ContactSheetFrameSampleSpec,
    val width: Int,
    val height: Int,
    val rgbaBytes: ByteArray,
    val sceneName: String = "Main Scene",
    val verticalFlipped: Boolean = false
)

data class ContactSheetConfigV12(
    val projectId: String,
    val projectName: String,
    val outputWidth: Int,
    val outputHeight: Int,
    val fpsNumerator: Long = 30L,
    val fpsDenominator: Long = 1L,
    val qualityLabel: String = "CINEMA_EXPORT",
    val showSafeZoneOverlay: Boolean = false,
    val showLinterOverlay: Boolean = true,
    val criticalFrames: List<Int>? = null
)

data class ContactSheetImageMetadataV12(
    val assetId: String,
    val mimeType: String = "image/png",
    val width: Int,
    val height: Int,
    val frameCount: Int = 9,
    val path: String,
    val galleryUri: String? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("assetId", assetId)
        put("mimeType", mimeType)
        put("width", width)
        put("height", height)
        put("frameCount", frameCount)
        put("path", path)
        if (galleryUri != null) put("galleryUri", galleryUri)
    }
}

data class ContactSheetResultV12(
    val ok: Boolean,
    val projectId: String,
    val image: ContactSheetImageMetadataV12? = null,
    val frames: List<ContactSheetFrameSampleSpec> = emptyList(),
    val warnings: List<ContactSheetLinterWarningV12> = emptyList(),
    val error: String? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("ok", ok)
        put("projectId", projectId)
        put("image", image?.toJson() ?: JSONObject.NULL)
        put("frames", JSONArray().apply {
            frames.forEach { f ->
                put(JSONObject().apply {
                    put("slotIndex", f.slotIndex)
                    put("percentage", f.percentageLabel)
                    put("frameIndex", f.frameIndex)
                    put("timestampSec", (f.timestampSec * 1000.0).roundToInt() / 1000.0)
                    put("duplicate", f.isDuplicateTimestamp)
                })
            }
        })
        put("warnings", JSONArray().apply { warnings.forEach { put(it.toJson()) } })
        put("error", error ?: JSONObject.NULL)
    }
}

data class ComposedContactSheetRgba(
    val width: Int,
    val height: Int,
    val rgbaBytes: ByteArray,
    val cellWidth: Int,
    val cellHeight: Int,
    val headerHeight: Int,
    val footerHeight: Int
)

data class DecodedPngInfo(
    val valid: Boolean,
    val width: Int,
    val height: Int,
    val bitDepth: Int,
    val colorType: Int,
    val error: String? = null
)

object ContactSheetGeneratorV12 {
    const val REQUIRED_FRAME_COUNT = 9
    private val CANONICAL_PERCENTS = listOf("0%", "12.5%", "25%", "37.5%", "50%", "62.5%", "75%", "87.5%", "100%")

    /**
     * Exact Section 6 formula: index(i) = round(i * (N - 1) / 8) for i in 0..8.
     * Supports validated 9-element `criticalFrames` override.
     */
    fun selectSampleFrames(
        totalFrames: Int,
        fpsNumerator: Long = 30L,
        fpsDenominator: Long = 1L,
        criticalFramesOverride: List<Int>? = null
    ): List<ContactSheetFrameSampleSpec> {
        require(totalFrames >= 1) { "totalFrames must be >= 1 (got $totalFrames)." }
        val clock = RationalFrameClock(fpsNumerator, fpsDenominator)
        val lastFrame = totalFrames - 1

        val indices: List<Int> = if (criticalFramesOverride != null) {
            require(criticalFramesOverride.size == REQUIRED_FRAME_COUNT) {
                "criticalFrames override must contain exactly $REQUIRED_FRAME_COUNT entries (got ${criticalFramesOverride.size})."
            }
            criticalFramesOverride.map { f ->
                require(f in 0..lastFrame) {
                    "criticalFrames entry $f out of valid range [0, $lastFrame]."
                }
                f
            }
        } else {
            (0 until REQUIRED_FRAME_COUNT).map { i ->
                if (lastFrame == 0) 0
                else ((i.toDouble() * lastFrame.toDouble()) / 8.0).roundToInt().coerceIn(0, lastFrame)
            }
        }

        val seen = HashSet<Int>()
        return indices.mapIndexed { slot, frameIdx ->
            val duplicate = !seen.add(frameIdx)
            val tsSec = clock.ptsUs(frameIdx) / 1_000_000.0
            val pctLabel = if (criticalFramesOverride != null) {
                val pct = if (lastFrame == 0) 0.0 else (frameIdx * 100.0 / lastFrame)
                String.format(Locale.US, "%.1f%%", pct)
            } else {
                CANONICAL_PERCENTS[slot]
            }
            ContactSheetFrameSampleSpec(
                slotIndex = slot,
                percentageLabel = pctLabel,
                frameIndex = frameIdx,
                timestampSec = tsSec,
                isDuplicateTimestamp = duplicate
            )
        }
    }

    /**
     * Pure JVM-testable 3x3 RGBA Contact Sheet compositor.
     * Never modifies the input `cells[i].rgbaBytes` arrays; labels are drawn in dedicated header/footer bands
     * OUTSIDE the rendered frame pixels.
     */
    fun composeContactSheetRgba(
        config: ContactSheetConfigV12,
        cells: List<ContactSheetCellInput>,
        warnings: List<ContactSheetLinterWarningV12> = emptyList()
    ): ComposedContactSheetRgba {
        require(cells.size == REQUIRED_FRAME_COUNT) {
            "Contact sheet requires exactly $REQUIRED_FRAME_COUNT cells (got ${cells.size})."
        }
        val cellW = cells.first().width
        val cellH = cells.first().height
        require(cellW >= 16 && cellH >= 16) { "Cell dimensions too small: ${cellW}x${cellH}." }
        cells.forEach { c ->
            require(c.width == cellW && c.height == cellH) {
                "All 9 cells must have uniform dimensions (${cellW}x${cellH})."
            }
            FramePixelBufferValidator.validateRgbaFrame(c.width, c.height, c.rgbaBytes.size)
        }

        val pad = max(8, min(20, cellW / 24))
        val headerH = max(44, min(72, cellH / 8))
        val footerH = max(32, min(52, cellH / 10))
        val sheetW = pad * 4 + cellW * 3
        val sheetH = headerH + pad * 4 + (cellH + footerH) * 3
        val out = ByteArray(sheetW * sheetH * 4)

        // Fill dark cinema matte background (#080B13)
        fillRect(out, sheetW, sheetH, 0, 0, sheetW, sheetH, 8, 11, 19, 255)
        // Header strip (#0E1525)
        fillRect(out, sheetW, sheetH, 0, 0, sheetW, headerH, 14, 21, 37, 255)
        fillRect(out, sheetW, sheetH, 0, headerH - 1, sheetW, 1, 56, 189, 248, 180)

        val fpsVal = config.fpsNumerator.toDouble() / config.fpsDenominator.toDouble()
        val fpsLabel = if (config.fpsDenominator == 1L) "${config.fpsNumerator}FPS" else String.format(Locale.US, "%.2fFPS", fpsVal)
        val headerLine = "${config.projectName.uppercase(Locale.US).take(26)} | ${config.outputWidth}X${config.outputHeight} | $fpsLabel | ${config.qualityLabel}"
        drawBitmapText(out, sheetW, sheetH, pad, max(8, (headerH - 14) / 2), headerLine, scale = max(1, headerH / 28), r = 242, g = 246, b = 252)

        for (i in 0 until REQUIRED_FRAME_COUNT) {
            val cell = cells[i]
            val col = i % 3
            val row = i / 3
            val x0 = pad + col * (cellW + pad)
            val y0 = headerH + pad + row * (cellH + footerH + pad)

            // Copy cell pixels cleanly (respecting optional verticalFlipped flag)
            for (sy in 0 until cellH) {
                val srcRow = if (cell.verticalFlipped) (cellH - 1 - sy) else sy
                val srcOff = srcRow * cellW * 4
                val dstOff = ((y0 + sy) * sheetW + x0) * 4
                System.arraycopy(cell.rgbaBytes, srcOff, out, dstOff, cellW * 4)
            }

            // Optional Safe-Zone Overlay drawn onto the contact sheet copy only (source cell pixels untouched)
            if (config.showSafeZoneOverlay) {
                drawSafeZoneGuide(out, sheetW, sheetH, x0, y0, cellW, cellH, config.outputWidth, config.outputHeight)
            }

            // Scene/frame-scoped Linter Warnings
            val cellWarnings = if (config.showLinterOverlay) {
                warnings.filter { it.appliesTo(cell.sceneName, cell.sample.frameIndex) }
            } else {
                emptyList()
            }

            // Cell border (amber/red if warnings exist, subtle rim otherwise)
            val hasError = cellWarnings.any { it.severity.equals("error", ignoreCase = true) }
            val hasWarn = cellWarnings.isNotEmpty()
            val (br, bg, bb) = when {
                hasError -> Triple(251, 113, 133)
                hasWarn -> Triple(251, 191, 36)
                else -> Triple(64, 84, 112)
            }
            strokeRect(out, sheetW, sheetH, x0 - 1, y0 - 1, cellW + 2, cellH + footerH + 2, br, bg, bb, 255)

            // Dedicated footer label bar OUTSIDE primary image content
            val footerY = y0 + cellH
            fillRect(out, sheetW, sheetH, x0, footerY, cellW, footerH, 13, 19, 32, 255)
            val dupTag = if (cell.sample.isDuplicateTimestamp) " [DUP]" else ""
            val warnTag = if (cellWarnings.isNotEmpty()) " W:${cellWarnings.size}" else ""
            val line1 = "F${cell.sample.frameIndex} ${String.format(Locale.US, "%.2fS", cell.sample.timestampSec)} ${cell.sample.percentageLabel}$dupTag"
            val line2 = "${cell.sceneName.uppercase(Locale.US).take(16)}$warnTag"
            val textScale = max(1, footerH / 26)
            drawBitmapText(out, sheetW, sheetH, x0 + 6, footerY + 5, line1, textScale, 240, 246, 255)
            drawBitmapText(
                out,
                sheetW,
                sheetH,
                x0 + 6,
                footerY + 5 + textScale * 9,
                line2,
                textScale,
                if (hasError) 251 else if (hasWarn) 251 else 152,
                if (hasError) 113 else if (hasWarn) 191 else 172,
                if (hasError) 133 else if (hasWarn) 36 else 200
            )
        }

        return ComposedContactSheetRgba(
            width = sheetW,
            height = sheetH,
            rgbaBytes = out,
            cellWidth = cellW,
            cellHeight = cellH,
            headerHeight = headerH,
            footerHeight = footerH
        )
    }

    /**
     * Pure-Kotlin deterministic PNG encoder (8-bit RGBA, explicit zlib compression level, valid CRC32 chunks).
     */
    fun encodeRgbaToPngBytes(
        width: Int,
        height: Int,
        rgbaBytes: ByteArray,
        compressionLevel: Int = Deflater.DEFAULT_COMPRESSION
    ): ByteArray {
        FramePixelBufferValidator.validateRgbaFrame(width, height, rgbaBytes.size)
        val rawScanlines = ByteArray(height * (1 + width * 4))
        var dst = 0
        for (y in 0 until height) {
            rawScanlines[dst++] = 0 // PNG filter type 0 (None)
            System.arraycopy(rgbaBytes, y * width * 4, rawScanlines, dst, width * 4)
            dst += width * 4
        }

        val compressed = ByteArrayOutputStream()
        val deflater = Deflater(compressionLevel)
        try {
            deflater.setInput(rawScanlines)
            deflater.finish()
            val buf = ByteArray(16_384)
            while (!deflater.finished()) {
                val n = deflater.deflate(buf)
                if (n > 0) compressed.write(buf, 0, n)
            }
        } finally {
            deflater.end()
        }

        val out = ByteArrayOutputStream()
        val dos = DataOutputStream(out)
        // PNG Signature
        dos.write(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))
        // IHDR
        val ihdr = ByteBuffer.allocate(13).order(ByteOrder.BIG_ENDIAN).apply {
            putInt(width)
            putInt(height)
            put(8.toByte()) // bit depth
            put(6.toByte()) // RGBA color type
            put(0.toByte()) // compression
            put(0.toByte()) // filter
            put(0.toByte()) // interlace
        }.array()
        writePngChunk(dos, "IHDR", ihdr)
        writePngChunk(dos, "IDAT", compressed.toByteArray())
        writePngChunk(dos, "IEND", ByteArray(0))
        dos.flush()
        return out.toByteArray()
    }

    /**
     * Pure-Kotlin PNG structural & CRC decoder verifying valid PNG signature, IHDR, IDAT, and IEND.
     */
    fun verifyPngBytes(pngBytes: ByteArray): DecodedPngInfo {
        if (pngBytes.size < 33) return DecodedPngInfo(false, 0, 0, 0, 0, "PNG too small.")
        val sig = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
        for (i in sig.indices) {
            if (pngBytes[i] != sig[i]) return DecodedPngInfo(false, 0, 0, 0, 0, "Invalid PNG signature.")
        }
        val bb = ByteBuffer.wrap(pngBytes).order(ByteOrder.BIG_ENDIAN)
        bb.position(8)
        var width = 0
        var height = 0
        var bitDepth = 0
        var colorType = 0
        var hasIdat = false
        var hasIend = false
        while (bb.remaining() >= 12) {
            val len = bb.int
            if (len < 0 || bb.remaining() < len + 8) {
                return DecodedPngInfo(false, 0, 0, 0, 0, "Truncated PNG chunk.")
            }
            val typeBytes = ByteArray(4)
            bb.get(typeBytes)
            val type = String(typeBytes, Charsets.US_ASCII)
            val data = ByteArray(len)
            bb.get(data)
            val expectedCrc = bb.int
            val crc = CRC32().apply { update(typeBytes); update(data) }.value.toInt()
            if (crc != expectedCrc) {
                return DecodedPngInfo(false, 0, 0, 0, 0, "CRC mismatch in chunk '$type'.")
            }
            when (type) {
                "IHDR" -> {
                    if (len != 13) return DecodedPngInfo(false, 0, 0, 0, 0, "Invalid IHDR length.")
                    val ih = ByteBuffer.wrap(data).order(ByteOrder.BIG_ENDIAN)
                    width = ih.int
                    height = ih.int
                    bitDepth = ih.get().toInt() and 0xFF
                    colorType = ih.get().toInt() and 0xFF
                }
                "IDAT" -> hasIdat = true
                "IEND" -> {
                    hasIend = true
                    break
                }
            }
        }
        val valid = width > 0 && height > 0 && hasIdat && hasIend
        return DecodedPngInfo(valid, width, height, bitDepth, colorType, if (valid) null else "Missing required PNG chunks.")
    }

    /**
     * Writes the final PNG atomically to `<projectDir>/exports/contact_sheets/<assetId>.png`.
     * Interrupted writes never leave a partial `.png` behind.
     */
    fun writeContactSheetAtomic(
        projectDir: File,
        config: ContactSheetConfigV12,
        composed: ComposedContactSheetRgba,
        frames: List<ContactSheetFrameSampleSpec>,
        warnings: List<ContactSheetLinterWarningV12>,
        simulateInterruptForTest: Boolean = false
    ): ContactSheetResultV12 {
        val assetId = "contact_sheet_${UUID.randomUUID().toString().replace("-", "").take(10)}"
        val relPath = "exports/contact_sheets/$assetId.png"
        val outFile = File(projectDir, relPath)
        outFile.parentFile?.mkdirs()
        val tmpFile = File(outFile.parentFile, "$assetId.png.tmp")

        return try {
            val pngBytes = encodeRgbaToPngBytes(composed.width, composed.height, composed.rgbaBytes)
            val check = verifyPngBytes(pngBytes)
            require(check.valid) { "PNG self-check failed: ${check.error}" }
            FileOutputStream(tmpFile).use { fos ->
                fos.write(pngBytes)
                fos.fd.sync()
            }
            if (simulateInterruptForTest) {
                throw InterruptedException("Simulated interrupted contact-sheet export.")
            }
            try {
                Files.move(tmpFile.toPath(), outFile.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
            } catch (_: Throwable) {
                Files.move(tmpFile.toPath(), outFile.toPath(), StandardCopyOption.REPLACE_EXISTING)
            }
            ContactSheetResultV12(
                ok = true,
                projectId = config.projectId,
                image = ContactSheetImageMetadataV12(
                    assetId = assetId,
                    mimeType = "image/png",
                    width = composed.width,
                    height = composed.height,
                    frameCount = REQUIRED_FRAME_COUNT,
                    path = relPath
                ),
                frames = frames,
                warnings = warnings
            )
        } catch (err: Throwable) {
            runCatching { if (tmpFile.exists()) tmpFile.delete() }
            ContactSheetResultV12(
                ok = false,
                projectId = config.projectId,
                frames = frames,
                warnings = warnings,
                error = err.message ?: "Contact sheet export failed."
            )
        }
    }

    /**
     * Zero-permission Android MediaStore save into `Pictures/CodeToVideoStudio/` (no READ/WRITE_EXTERNAL_STORAGE).
     */
    fun savePngToAndroidGallery(context: Context, pngFile: File, displayName: String): Uri? {
        if (!pngFile.isFile) return null
        val safeName = displayName.trim().replace(Regex("[^A-Za-z0-9._-]"), "_").let {
            if (it.endsWith(".png", ignoreCase = true)) it else "$it.png"
        }
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, safeName)
            put(MediaStore.Images.Media.MIME_TYPE, "image/png")
            put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/CodeToVideoStudio/")
            put(MediaStore.Images.Media.IS_PENDING, 1)
        }
        val resolver = context.contentResolver
        val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return null
        return try {
            resolver.openOutputStream(uri)?.use { out ->
                pngFile.inputStream().use { it.copyTo(out) }
            } ?: throw IllegalStateException("Cannot open MediaStore output stream.")
            values.clear()
            values.put(MediaStore.Images.Media.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            uri
        } catch (_: Throwable) {
            runCatching { resolver.delete(uri, null, null) }
            null
        }
    }

    /**
     * Creates a scoped `Intent.ACTION_SEND` using FileProvider (`app.codetovideo.studio.fileprovider`) or MediaStore URI.
     */
    fun buildShareIntent(context: Context, pngFile: File, galleryUri: Uri? = null): Intent {
        val shareUri = galleryUri ?: FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            pngFile
        )
        return Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, shareUri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    private fun drawSafeZoneGuide(
        buf: ByteArray,
        w: Int,
        h: Int,
        x0: Int,
        y0: Int,
        cellW: Int,
        cellH: Int,
        outputW: Int,
        outputH: Int
    ) {
        val isPortrait = outputH > outputW
        val topFrac = if (isPortrait) 0.10f else 0.06f
        val bottomFrac = if (isPortrait) 0.20f else 0.10f
        val leftFrac = if (isPortrait) 0.06f else 0.06f
        val rightFrac = if (isPortrait) 0.16f else 0.06f
        val sx = x0 + (cellW * leftFrac).roundToInt()
        val sy = y0 + (cellH * topFrac).roundToInt()
        val sw = (cellW * (1f - leftFrac - rightFrac)).roundToInt().coerceAtLeast(4)
        val sh = (cellH * (1f - topFrac - bottomFrac)).roundToInt().coerceAtLeast(4)
        // Cyan safe boundary + subtle HUD exclusion stripe on right/bottom
        strokeRect(buf, w, h, sx, sy, sw, sh, 56, 189, 248, 220)
        strokeRect(buf, w, h, sx + 1, sy + 1, sw - 2, sh - 2, 56, 189, 248, 120)
    }

    private fun writePngChunk(dos: DataOutputStream, type: String, data: ByteArray) {
        val typeBytes = type.toByteArray(Charsets.US_ASCII)
        dos.writeInt(data.size)
        dos.write(typeBytes)
        dos.write(data)
        val crc = CRC32().apply { update(typeBytes); update(data) }.value.toInt()
        dos.writeInt(crc)
    }

    private fun fillRect(buf: ByteArray, bw: Int, bh: Int, x: Int, y: Int, rw: Int, rh: Int, r: Int, g: Int, b: Int, a: Int) {
        val xStart = max(0, x)
        val yStart = max(0, y)
        val xEnd = min(bw, x + rw)
        val yEnd = min(bh, y + rh)
        for (py in yStart until yEnd) {
            var off = (py * bw + xStart) * 4
            for (px in xStart until xEnd) {
                buf[off] = r.toByte()
                buf[off + 1] = g.toByte()
                buf[off + 2] = b.toByte()
                buf[off + 3] = a.toByte()
                off += 4
            }
        }
    }

    private fun strokeRect(buf: ByteArray, bw: Int, bh: Int, x: Int, y: Int, rw: Int, rh: Int, r: Int, g: Int, b: Int, a: Int) {
        fillRect(buf, bw, bh, x, y, rw, 1, r, g, b, a)
        fillRect(buf, bw, bh, x, y + rh - 1, rw, 1, r, g, b, a)
        fillRect(buf, bw, bh, x, y, 1, rh, r, g, b, a)
        fillRect(buf, bw, bh, x + rw - 1, y, 1, rh, r, g, b, a)
    }

    // Crisp 5x7 pixel font for header/footer cell labels (works identically on JVM & Android without platform font deps)
    private fun drawBitmapText(buf: ByteArray, bw: Int, bh: Int, startX: Int, startY: Int, text: String, scale: Int, r: Int, g: Int, b: Int) {
        var cx = startX
        for (ch in text) {
            val glyph = GLYPHS_5X7[ch] ?: GLYPHS_5X7[' ']!!
            for (row in 0 until 7) {
                val bits = glyph[row]
                for (col in 0 until 5) {
                    if ((bits and (1 shl (4 - col))) != 0) {
                        fillRect(buf, bw, bh, cx + col * scale, startY + row * scale, scale, scale, r, g, b, 255)
                    }
                }
            }
            cx += 6 * scale
            if (cx >= bw - 6 * scale) break
        }
    }

    private val GLYPHS_5X7: Map<Char, IntArray> = mapOf(
        ' ' to intArrayOf(0, 0, 0, 0, 0, 0, 0),
        '0' to intArrayOf(0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E),
        '1' to intArrayOf(0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E),
        '2' to intArrayOf(0x0E, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1F),
        '3' to intArrayOf(0x1E, 0x01, 0x01, 0x0E, 0x01, 0x01, 0x1E),
        '4' to intArrayOf(0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02),
        '5' to intArrayOf(0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E),
        '6' to intArrayOf(0x0E, 0x10, 0x1E, 0x11, 0x11, 0x11, 0x0E),
        '7' to intArrayOf(0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08),
        '8' to intArrayOf(0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E),
        '9' to intArrayOf(0x0E, 0x11, 0x11, 0x0F, 0x01, 0x01, 0x0E),
        'A' to intArrayOf(0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11),
        'B' to intArrayOf(0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E),
        'C' to intArrayOf(0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E),
        'D' to intArrayOf(0x1C, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1C),
        'E' to intArrayOf(0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F),
        'F' to intArrayOf(0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10),
        'G' to intArrayOf(0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F),
        'H' to intArrayOf(0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11),
        'I' to intArrayOf(0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E),
        'J' to intArrayOf(0x07, 0x02, 0x02, 0x02, 0x12, 0x12, 0x0C),
        'K' to intArrayOf(0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11),
        'L' to intArrayOf(0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F),
        'M' to intArrayOf(0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11),
        'N' to intArrayOf(0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11),
        'O' to intArrayOf(0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E),
        'P' to intArrayOf(0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10),
        'Q' to intArrayOf(0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D),
        'R' to intArrayOf(0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11),
        'S' to intArrayOf(0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E),
        'T' to intArrayOf(0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04),
        'U' to intArrayOf(0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E),
        'V' to intArrayOf(0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04),
        'W' to intArrayOf(0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11),
        'X' to intArrayOf(0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11),
        'Y' to intArrayOf(0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04),
        'Z' to intArrayOf(0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F),
        '.' to intArrayOf(0, 0, 0, 0, 0, 0x0C, 0x0C),
        ':' to intArrayOf(0, 0x0C, 0x0C, 0, 0x0C, 0x0C, 0),
        '-' to intArrayOf(0, 0, 0, 0x1F, 0, 0, 0),
        '_' to intArrayOf(0, 0, 0, 0, 0, 0, 0x1F),
        '/' to intArrayOf(0x01, 0x02, 0x04, 0x08, 0x10, 0, 0),
        '|' to intArrayOf(0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04),
        '%' to intArrayOf(0x19, 0x1A, 0x04, 0x08, 0x13, 0x03, 0),
        '[' to intArrayOf(0x0E, 0x08, 0x08, 0x08, 0x08, 0x08, 0x0E),
        ']' to intArrayOf(0x0E, 0x02, 0x02, 0x02, 0x02, 0x02, 0x0E)
    )
}
