package app.codetovideo.studio.render

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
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
import kotlin.math.sqrt

/**
 * CodeToVideo Studio v12.0 (Phase 5) — One-Tap 9-Frame Contact Sheet Pre-Render Audit (Section 6).
 *
 * - Canonical 9 timestamps: index(i) = round(i * (N - 1) / 8) for i in 0..8, plus validated criticalFrames override.
 * - Composites a genuine 3x3 PNG from real rendered RGBA frames without altering editor state.
 * - Bounded memory budget (< 6 MB total bitmap) with sequential 1-by-1 frame compositing & OutOfMemoryError 0.75x fallback.
 * - Draws dedicated header & per-cell label strips OUTSIDE primary frame pixels.
 * - Supports non-destructive Safe-Zone Overlay (aspect-aware) and scene/frame-scoped Phase 3 Linter Overlay.
 * - Saves atomically via zero-permission MediaStore + FileProvider Share integration.
 */
data class ContactSheetLayoutBudget(
    val cellWidth: Int,
    val cellHeight: Int,
    val pad: Int,
    val headerHeight: Int,
    val footerHeight: Int,
    val sheetWidth: Int,
    val sheetHeight: Int
) {
    val sheetByteSize: Long get() = sheetWidth.toLong() * sheetHeight.toLong() * 4L
    val cellLongEdge: Int get() = max(cellWidth, cellHeight)
}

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
    const val MAX_CELL_LONG_EDGE = 440
    const val MAX_SHEET_RGBA_BYTES = 5_800_000L // Strictly < 6 MB (safe on 256MB Android heap)
    private val CANONICAL_PERCENTS = listOf("0%", "12.5%", "25%", "37.5%", "50%", "62.5%", "75%", "87.5%", "100%")

    /**
     * Computes memory-safe thumbnail cell and 3x3 sheet dimensions for any aspect ratio (16:9, 9:16, 1:1, 4:5, 4K).
     * Guarantees total 3x3 RGBA pixel buffer strictly stays under 6 MB (~4-5 MB max), never > 16 MB.
     * Supports `scaleFactor` (e.g. 0.75f) for automatic OutOfMemoryError fallback.
     */
    fun computeContactSheetBudget(
        outputWidth: Int,
        outputHeight: Int,
        scaleFactor: Float = 1.0f
    ): ContactSheetLayoutBudget {
        val safeW = outputWidth.coerceAtLeast(16)
        val safeH = outputHeight.coerceAtLeast(16)
        val safeScale = scaleFactor.coerceIn(0.35f, 1.0f)

        val longest = max(safeW, safeH)
        val baseMaxLong = (MAX_CELL_LONG_EDGE * safeScale).roundToInt().coerceAtLeast(96)
        val initialScale = if (longest > baseMaxLong) baseMaxLong.toFloat() / longest.toFloat() else safeScale

        var cw = ((safeW * initialScale).roundToInt().coerceAtLeast(16) / 2) * 2
        var ch = ((safeH * initialScale).roundToInt().coerceAtLeast(16) / 2) * 2
        if (cw < 16) cw = 16
        if (ch < 16) ch = 16

        fun buildBudget(w: Int, h: Int): ContactSheetLayoutBudget {
            val pad = max(8, min(14, w / 28))
            val headerH = max(40, min(56, h / 8))
            val footerH = max(28, min(42, h / 10))
            val sw = pad * 4 + w * 3
            val sh = headerH + pad * 4 + (h + footerH) * 3
            return ContactSheetLayoutBudget(w, h, pad, headerH, footerH, sw, sh)
        }

        var budget = buildBudget(cw, ch)
        val maxBytes = (MAX_SHEET_RGBA_BYTES * safeScale.toDouble() * safeScale.toDouble()).toLong().coerceAtLeast(1_200_000L)
        while (budget.sheetByteSize > maxBytes && cw > 64 && ch > 64) {
            val shrink = sqrt(maxBytes.toDouble() / budget.sheetByteSize.toDouble()) * 0.96
            cw = (((cw * shrink).toInt().coerceAtLeast(64)) / 2) * 2
            ch = (((ch * shrink).toInt().coerceAtLeast(64)) / 2) * 2
            budget = buildBudget(cw, ch)
        }
        return budget
    }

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
     * Automatically bounds cell dimensions via `computeContactSheetBudget` so large 1080p/4K inputs
     * are downsampled on-the-fly into a < 6 MB output sheet (never allocating > 16 MB).
     */
    fun composeContactSheetRgba(
        config: ContactSheetConfigV12,
        cells: List<ContactSheetCellInput>,
        warnings: List<ContactSheetLinterWarningV12> = emptyList(),
        scaleFactor: Float = 1.0f
    ): ComposedContactSheetRgba {
        require(cells.size == REQUIRED_FRAME_COUNT) {
            "Contact sheet requires exactly $REQUIRED_FRAME_COUNT cells (got ${cells.size})."
        }
        val srcW = cells.first().width
        val srcH = cells.first().height
        require(srcW >= 16 && srcH >= 16) { "Cell dimensions too small: ${srcW}x${srcH}." }
        cells.forEach { c ->
            require(c.width == srcW && c.height == srcH) {
                "All 9 cells must have uniform dimensions (${srcW}x${srcH})."
            }
            FramePixelBufferValidator.validateRgbaFrame(c.width, c.height, c.rgbaBytes.size)
        }

        val budget = computeContactSheetBudget(srcW, srcH, scaleFactor = scaleFactor)
        val cellW = min(srcW, budget.cellWidth)
        val cellH = min(srcH, budget.cellHeight)
        val pad = max(8, min(14, cellW / 28))
        val headerH = max(44, min(56, cellH / 8))
        val footerH = max(32, min(42, cellH / 10))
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

            // Copy or nearest-downsample cell pixels cleanly without allocating intermediate buffers
            if (srcW == cellW && srcH == cellH) {
                for (sy in 0 until cellH) {
                    val srcRow = if (cell.verticalFlipped) (cellH - 1 - sy) else sy
                    val srcOff = srcRow * cellW * 4
                    val dstOff = ((y0 + sy) * sheetW + x0) * 4
                    System.arraycopy(cell.rgbaBytes, srcOff, out, dstOff, cellW * 4)
                }
            } else {
                for (dy in 0 until cellH) {
                    val mappedY = ((dy.toLong() * srcH) / cellH).toInt().coerceIn(0, srcH - 1)
                    val srcRow = if (cell.verticalFlipped) (srcH - 1 - mappedY) else mappedY
                    val srcRowOff = srcRow * srcW
                    val dstRowOff = (y0 + dy) * sheetW + x0
                    for (dx in 0 until cellW) {
                        val sx = ((dx.toLong() * srcW) / cellW).toInt().coerceIn(0, srcW - 1)
                        val sBase = (srcRowOff + sx) * 4
                        val dBase = (dstRowOff + dx) * 4
                        out[dBase] = cell.rgbaBytes[sBase]
                        out[dBase + 1] = cell.rgbaBytes[sBase + 1]
                        out[dBase + 2] = cell.rgbaBytes[sBase + 2]
                        out[dBase + 3] = cell.rgbaBytes[sBase + 3]
                    }
                }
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
     * Memory-safe Android sequential 1-by-1 9-Frame Contact Sheet generator.
     *
     * Architecture (OOM-proof on 256MB Android heap):
     * - Allocates strictly ONE output Bitmap (< 6 MB total) wrapped with OutOfMemoryError guard + 0.75x / 0.55x fallback.
     * - Captures each frame sequentially at thumbnail resolution, draws it directly onto the output Canvas,
     *   and immediately calls `cellBitmap.recycle()` before requesting the next frame (never holds 9 full frames in RAM).
     * - Compresses directly to disk via `Bitmap.CompressFormat.PNG` atomically without allocating duplicate scanline copies.
     */
    suspend fun composeAndWriteContactSheetStreaming(
        projectDir: File,
        config: ContactSheetConfigV12,
        frames: List<ContactSheetFrameSampleSpec>,
        warnings: List<ContactSheetLinterWarningV12> = emptyList(),
        sceneName: String = "Main Scene",
        captureFrameRgba: suspend (sample: ContactSheetFrameSampleSpec, targetW: Int, targetH: Int, budget: ContactSheetLayoutBudget) -> Triple<ByteArray, Int, Int>,
        onCellCompleted: (slotIndex: Int) -> Unit = {}
    ): Pair<ContactSheetResultV12, Bitmap?> {
        require(frames.size == REQUIRED_FRAME_COUNT) {
            "Contact sheet requires exactly $REQUIRED_FRAME_COUNT frames (got ${frames.size})."
        }
        val scaleAttempts = floatArrayOf(1.0f, 0.75f, 0.55f)
        var lastOom: OutOfMemoryError? = null

        for (scale in scaleAttempts) {
            val budget = computeContactSheetBudget(config.outputWidth, config.outputHeight, scaleFactor = scale)
            val assetId = "contact_sheet_${UUID.randomUUID().toString().replace("-", "").take(10)}"
            val relPath = "exports/contact_sheets/$assetId.png"
            val outFile = File(projectDir, relPath)
            outFile.parentFile?.mkdirs()
            val tmpFile = File(outFile.parentFile, "$assetId.png.tmp")

            var sheetBitmap: Bitmap? = null
            try {
                sheetBitmap = Bitmap.createBitmap(budget.sheetWidth, budget.sheetHeight, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(sheetBitmap)
                val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
                val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2f }
                val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.FILL
                    isFakeBoldText = true
                }

                // Background matte + header bar
                fillPaint.color = android.graphics.Color.rgb(8, 11, 19)
                canvas.drawRect(0f, 0f, budget.sheetWidth.toFloat(), budget.sheetHeight.toFloat(), fillPaint)
                fillPaint.color = android.graphics.Color.rgb(14, 21, 37)
                canvas.drawRect(0f, 0f, budget.sheetWidth.toFloat(), budget.headerHeight.toFloat(), fillPaint)
                fillPaint.color = android.graphics.Color.argb(180, 56, 189, 248)
                canvas.drawRect(0f, (budget.headerHeight - 2).toFloat(), budget.sheetWidth.toFloat(), budget.headerHeight.toFloat(), fillPaint)

                val fpsVal = config.fpsNumerator.toDouble() / config.fpsDenominator.toDouble()
                val fpsLabel = if (config.fpsDenominator == 1L) "${config.fpsNumerator}FPS" else String.format(Locale.US, "%.2fFPS", fpsVal)
                val headerLine = "${config.projectName.uppercase(Locale.US).take(26)} | ${config.outputWidth}x${config.outputHeight} | $fpsLabel | ${config.qualityLabel}"
                textPaint.color = android.graphics.Color.rgb(242, 246, 252)
                textPaint.textSize = (budget.headerHeight * 0.34f).coerceIn(12f, 20f)
                canvas.drawText(headerLine, budget.pad.toFloat(), budget.headerHeight * 0.65f, textPaint)

                val bitmapPaint = Paint(Paint.FILTER_BITMAP_FLAG)

                // Draw each cell sequentially 1-by-1 and recycle immediately
                for (i in 0 until REQUIRED_FRAME_COUNT) {
                    val sample = frames[i]
                    val col = i % 3
                    val row = i / 3
                    val x0 = budget.pad + col * (budget.cellWidth + budget.pad)
                    val y0 = budget.headerHeight + budget.pad + row * (budget.cellHeight + budget.footerHeight + budget.pad)

                    val (rgba, capW, capH) = captureFrameRgba(sample, budget.cellWidth, budget.cellHeight, budget)
                    var cellBitmap: Bitmap? = null
                    try {
                        cellBitmap = rgbaToBitmapSafe(rgba, capW, capH)
                        val dstRect = Rect(x0, y0, x0 + budget.cellWidth, y0 + budget.cellHeight)
                        canvas.drawBitmap(cellBitmap, null, dstRect, bitmapPaint)
                    } finally {
                        runCatching { cellBitmap?.recycle() }
                    }

                    // Optional Safe-Zone Overlay
                    if (config.showSafeZoneOverlay) {
                        val isVertical = config.outputHeight > config.outputWidth
                        val left = if (isVertical) (budget.cellWidth * 0.06f) else (budget.cellWidth * 0.08f)
                        val right = if (isVertical) (budget.cellWidth * 0.18f) else (budget.cellWidth * 0.08f)
                        val top = if (isVertical) (budget.cellHeight * 0.12f) else (budget.cellHeight * 0.10f)
                        val bottom = if (isVertical) (budget.cellHeight * 0.22f) else (budget.cellHeight * 0.10f)
                        strokePaint.color = android.graphics.Color.argb(210, 56, 189, 248)
                        strokePaint.strokeWidth = 2f
                        canvas.drawRect(
                            RectF(
                                x0 + left,
                                y0 + top,
                                (x0 + budget.cellWidth - right).coerceAtLeast(x0 + left + 4f),
                                (y0 + budget.cellHeight - bottom).coerceAtLeast(y0 + top + 4f)
                            ),
                            strokePaint
                        )
                    }

                    val cellWarnings = if (config.showLinterOverlay) {
                        warnings.filter { it.appliesTo(sceneName, sample.frameIndex) }
                    } else {
                        emptyList()
                    }
                    val hasError = cellWarnings.any { it.severity.equals("error", ignoreCase = true) }
                    val hasWarn = cellWarnings.isNotEmpty()
                    strokePaint.color = when {
                        hasError -> android.graphics.Color.rgb(251, 113, 133)
                        hasWarn -> android.graphics.Color.rgb(251, 191, 36)
                        else -> android.graphics.Color.rgb(64, 84, 112)
                    }
                    strokePaint.strokeWidth = 2f
                    canvas.drawRect(
                        RectF(
                            (x0 - 1).toFloat(),
                            (y0 - 1).toFloat(),
                            (x0 + budget.cellWidth + 1).toFloat(),
                            (y0 + budget.cellHeight + budget.footerHeight + 1).toFloat()
                        ),
                        strokePaint
                    )

                    // Dedicated footer bar outside frame pixels
                    val footerY = y0 + budget.cellHeight
                    fillPaint.color = android.graphics.Color.rgb(13, 19, 32)
                    canvas.drawRect(
                        x0.toFloat(),
                        footerY.toFloat(),
                        (x0 + budget.cellWidth).toFloat(),
                        (footerY + budget.footerHeight).toFloat(),
                        fillPaint
                    )

                    val dupTag = if (sample.isDuplicateTimestamp) " [DUP]" else ""
                    val warnTag = if (cellWarnings.isNotEmpty()) " W:${cellWarnings.size}" else ""
                    val line1 = "F${sample.frameIndex} ${String.format(Locale.US, "%.2fs", sample.timestampSec)} ${sample.percentageLabel}$dupTag"
                    val line2 = "${sceneName.take(18)}$warnTag"
                    val textSize = (budget.footerHeight * 0.30f).coerceIn(9f, 13f)
                    textPaint.textSize = textSize
                    textPaint.color = android.graphics.Color.rgb(240, 246, 255)
                    canvas.drawText(line1, (x0 + 6).toFloat(), footerY + textSize + 3f, textPaint)
                    textPaint.color = when {
                        hasError -> android.graphics.Color.rgb(251, 113, 133)
                        hasWarn -> android.graphics.Color.rgb(251, 191, 36)
                        else -> android.graphics.Color.rgb(152, 172, 200)
                    }
                    canvas.drawText(line2, (x0 + 6).toFloat(), footerY + textSize * 2.15f + 4f, textPaint)
                    onCellCompleted(i + 1)
                }

                // Stream PNG directly to disk atomically (zero duplicate RGBA scanline ByteArray)
                FileOutputStream(tmpFile).use { fos ->
                    val ok = sheetBitmap.compress(Bitmap.CompressFormat.PNG, 100, fos)
                    require(ok) { "Bitmap PNG compression failed." }
                    fos.fd.sync()
                }
                try {
                    Files.move(tmpFile.toPath(), outFile.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
                } catch (_: Throwable) {
                    Files.move(tmpFile.toPath(), outFile.toPath(), StandardCopyOption.REPLACE_EXISTING)
                }

                val res = ContactSheetResultV12(
                    ok = true,
                    projectId = config.projectId,
                    image = ContactSheetImageMetadataV12(
                        assetId = assetId,
                        mimeType = "image/png",
                        width = budget.sheetWidth,
                        height = budget.sheetHeight,
                        frameCount = REQUIRED_FRAME_COUNT,
                        path = relPath
                    ),
                    frames = frames,
                    warnings = warnings
                )
                return res to sheetBitmap
            } catch (oom: OutOfMemoryError) {
                lastOom = oom
                runCatching { sheetBitmap?.recycle() }
                runCatching { if (tmpFile.exists()) tmpFile.delete() }
                System.gc()
            } catch (err: Throwable) {
                runCatching { sheetBitmap?.recycle() }
                runCatching { if (tmpFile.exists()) tmpFile.delete() }
                throw err
            }
        }

        return ContactSheetResultV12(
            ok = false,
            projectId = config.projectId,
            frames = frames,
            warnings = warnings,
            error = "Memori perangkat terlalu penuh untuk membuat Contact Sheet (${lastOom?.message ?: "OOM"})."
        ) to null
    }

    fun flipRgbaRowsVertically(rgba: ByteArray, width: Int, height: Int): ByteArray {
        if (width <= 0 || height <= 1) return rgba
        val rowBytes = width * 4
        if (rgba.size < rowBytes * height) return rgba
        val flipped = ByteArray(rowBytes * height)
        for (y in 0 until height) {
            System.arraycopy(rgba, (height - 1 - y) * rowBytes, flipped, y * rowBytes, rowBytes)
        }
        return flipped
    }

    private fun rgbaToBitmapSafe(rgba: ByteArray, width: Int, height: Int): Bitmap {
        val safeW = width.coerceAtLeast(2)
        val safeH = height.coerceAtLeast(2)
        val bmp = Bitmap.createBitmap(safeW, safeH, Bitmap.Config.ARGB_8888)
        if (rgba.size >= safeW * safeH * 4) {
            bmp.copyPixelsFromBuffer(ByteBuffer.wrap(rgba, 0, safeW * safeH * 4))
        }
        return bmp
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
