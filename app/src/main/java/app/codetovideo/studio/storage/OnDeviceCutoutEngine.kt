package app.codetovideo.studio.storage

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import app.codetovideo.studio.render.CutoutEventV12
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.CRC32
import java.util.zip.Deflater
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

enum class CutoutEngineMode(val wireName: String) {
    /**
     * 100% offline deterministic CIELAB perceptual matting + Sobel edge refinement
     * + chromatic spill suppression + morphological speckle cleanup.
     */
    EDGE_GUIDED_MATTING("edge_guided_matting"),

    /**
     * 100% offline deterministic chroma-key extraction (green/blue/custom key color)
     * with soft edge transition and spill suppression.
     */
    CHROMA_KEY("chroma_key"),

    /**
     * 100% offline border-seeded flood-fill cutout via SmartProductMediaTools.
     */
    BORDER_FLOOD_FILL("border_flood_fill")
}

data class CutoutConfig(
    val mode: CutoutEngineMode = CutoutEngineMode.EDGE_GUIDED_MATTING,
    val sensitivity: Float = 0.24f,
    val edgeSoftness: Float = 0.14f,
    val spillSuppression: Float = 0.45f,
    val chromaKeyRgb: Int = 0x00FF00, // Used only when mode == CHROMA_KEY
    val maxDimensionPx: Int = 2048
)

data class CutoutCapabilities(
    val offlineOnly: Boolean = true,
    val bundledMlModelAvailable: Boolean = false,
    val defaultMode: CutoutEngineMode = CutoutEngineMode.EDGE_GUIDED_MATTING,
    val supportedModes: List<String> = CutoutEngineMode.entries.map { it.wireName },
    val reason: String = "No on-device ML segmentation weights are bundled in APK; Play Services cloud model download is prohibited by offline-first policy. Using deterministic on-device CIELAB edge-guided matting, chroma-key, and border flood-fill."
)

data class CutoutPixelResult(
    val ok: Boolean,
    val pixels: IntArray = IntArray(0),
    val width: Int = 0,
    val height: Int = 0,
    val foregroundPixelCount: Int = 0,
    val transparentPixelCount: Int = 0,
    val softEdgePixelCount: Int = 0,
    val engineMode: CutoutEngineMode = CutoutEngineMode.EDGE_GUIDED_MATTING,
    val bundledMlModelAvailable: Boolean = false,
    val errorCode: String? = null,
    val errorMessage: String? = null
)

data class CutoutAssetResult(
    val ok: Boolean,
    val outputAsset: VaultAssetEntry? = null,
    val width: Int = 0,
    val height: Int = 0,
    val foregroundPixelCount: Int = 0,
    val transparentPixelCount: Int = 0,
    val engineMode: CutoutEngineMode = CutoutEngineMode.EDGE_GUIDED_MATTING,
    val bundledMlModelAvailable: Boolean = false,
    val offlineOnly: Boolean = true,
    val errorCode: String? = null,
    val errorMessage: String? = null
)

/**
 * CodeToVideo Studio v12.0 (Phase 2) — 100% Offline On-Device Background Removal & Cutout Engine (Section 14).
 *
 * Strictly zero network dependency, zero Play Services dynamic model downloads.
 * Explicitly reports `bundledMlModelAvailable = false` and implements genuine, deterministic,
 * edge-preserving alpha matting, chroma-keying, and border flood-fill fallback.
 */
object OnDeviceCutoutEngine {
    val capabilities: CutoutCapabilities = CutoutCapabilities()

    /**
     * Pure JVM-testable deterministic cutout processor operating on ARGB_8888 pixel arrays.
     * Rejects empty/invalid images and all-transparent/empty masks with explicit error codes.
     */
    fun processCutoutPixels(
        srcPixels: IntArray,
        width: Int,
        height: Int,
        config: CutoutConfig = CutoutConfig()
    ): CutoutPixelResult {
        if (width < 2 || height < 2 || srcPixels.size < width * height) {
            return CutoutPixelResult(
                ok = false,
                engineMode = config.mode,
                bundledMlModelAvailable = false,
                errorCode = "E_CUTOUT_INVALID_IMAGE",
                errorMessage = "Dimensi atau buffer gambar tidak valid (${width}x${height}, len=${srcPixels.size})."
            )
        }

        val outPixels = when (config.mode) {
            CutoutEngineMode.EDGE_GUIDED_MATTING -> runEdgeGuidedMatting(srcPixels, width, height, config)
            CutoutEngineMode.CHROMA_KEY -> runChromaKeyMatting(srcPixels, width, height, config)
            CutoutEngineMode.BORDER_FLOOD_FILL -> SmartProductMediaTools.removeBackgroundPixelsBorderFloodFill(
                srcPixels = srcPixels,
                width = width,
                height = height,
                tolerance = config.sensitivity.coerceIn(0.05f, 0.75f),
                featherPx = if (config.edgeSoftness > 0.05f) 2 else 0,
                spillCleanup = config.spillSuppression.coerceIn(0f, 1f)
            )
        }

        val total = width * height
        var fgCount = 0
        var transCount = 0
        var softCount = 0
        for (i in 0 until total) {
            val a = (outPixels[i] ushr 24) and 0xFF
            when {
                a == 0 -> transCount++
                a == 255 -> fgCount++
                else -> {
                    softCount++
                    if (a >= 128) fgCount++ else transCount++
                }
            }
        }

        if (fgCount == 0) {
            return CutoutPixelResult(
                ok = false,
                width = width,
                height = height,
                foregroundPixelCount = 0,
                transparentPixelCount = transCount,
                softEdgePixelCount = softCount,
                engineMode = config.mode,
                bundledMlModelAvailable = false,
                errorCode = "E_CUTOUT_EMPTY_MASK",
                errorMessage = "Hasil cutout menghasilkan mask kosong (0 piksel subjek). Sesuaikan sensitivitas atau mode."
            )
        }

        return CutoutPixelResult(
            ok = true,
            pixels = outPixels,
            width = width,
            height = height,
            foregroundPixelCount = fgCount,
            transparentPixelCount = transCount,
            softEdgePixelCount = softCount,
            engineMode = config.mode,
            bundledMlModelAvailable = false
        )
    }

    /**
     * Pure JVM-testable end-to-end cutout vault registration:
     * - Reads source entry metadata from [ProjectVaultManager] (original asset remains untouched)
     * - Runs deterministic pixel cutout
     * - Encodes valid lossless RGBA PNG bytes
     * - Commits new transparent cutout PNG into the Project Vault with derived alias
     * - Emits canonical `cutout.start`, `cutout.progress`, `cutout.completed`, or `cutout.failed` events
     */
    fun createCutoutAssetFromPixels(
        projectDir: File,
        projectId: String,
        sourceAliasOrId: String,
        srcPixels: IntArray,
        width: Int,
        height: Int,
        outputAliasOverride: String? = null,
        config: CutoutConfig = CutoutConfig(),
        onEvent: ((CutoutEventV12) -> Unit)? = null
    ): CutoutAssetResult {
        val resolved = ProjectVaultManager.resolveAsset(projectDir, projectId, sourceAliasOrId, verifyChecksum = true)
        if (!resolved.ok || resolved.asset == null) {
            val code = resolved.errorCode ?: "E_CUTOUT_SOURCE_NOT_FOUND"
            val msg = resolved.errorMessage ?: "Aset sumber '$sourceAliasOrId' tidak ditemukan."
            onEvent?.invoke(CutoutEventV12.Failed(projectId, sourceAliasOrId, code, msg))
            return CutoutAssetResult(ok = false, engineMode = config.mode, errorCode = code, errorMessage = msg)
        }

        val srcAsset = resolved.asset
        onEvent?.invoke(CutoutEventV12.Start(projectId, srcAsset.id, config.mode.wireName, bundledMlModelAvailable = false))
        onEvent?.invoke(CutoutEventV12.Progress(projectId, srcAsset.id, 25.0, "analyzing_background"))

        val pixelRes = processCutoutPixels(srcPixels, width, height, config)
        if (!pixelRes.ok) {
            val code = pixelRes.errorCode ?: "E_CUTOUT_FAILED"
            val msg = pixelRes.errorMessage ?: "Cutout gagal diproses."
            onEvent?.invoke(CutoutEventV12.Failed(projectId, srcAsset.id, code, msg))
            return CutoutAssetResult(ok = false, engineMode = config.mode, errorCode = code, errorMessage = msg)
        }

        onEvent?.invoke(CutoutEventV12.Progress(projectId, srcAsset.id, 70.0, "encoding_transparent_png"))
        val pngBytes = try {
            encodeArgbToPngBytes(pixelRes.pixels, width, height)
        } catch (e: Exception) {
            val msg = "Gagal mengenkode PNG transparan: ${e.message}"
            onEvent?.invoke(CutoutEventV12.Failed(projectId, srcAsset.id, "E_CUTOUT_ENCODE_FAILED", msg))
            return CutoutAssetResult(ok = false, engineMode = config.mode, errorCode = "E_CUTOUT_ENCODE_FAILED", errorMessage = msg)
        }

        val derivedAlias = outputAliasOverride?.trim()?.takeIf { it.isNotEmpty() }
            ?: "${srcAsset.alias}_cutout"

        onEvent?.invoke(CutoutEventV12.Progress(projectId, srcAsset.id, 90.0, "saving_to_vault"))
        val importRes = ProjectVaultManager.importBytes(
            projectDir = projectDir,
            projectId = projectId,
            alias = derivedAlias,
            originalFileName = "${derivedAlias}.png",
            rawBytes = pngBytes,
            mimeHint = "image/png",
            explicitTypeOverride = "cutout",
            sourceType = "ON_DEVICE_CUTOUT_${config.mode.name}",
            derivedFromAssetId = srcAsset.id
        )

        if (!importRes.ok || importRes.asset == null) {
            val code = importRes.errorCode ?: "E_CUTOUT_WRITE_FAILED"
            val msg = importRes.errorMessage ?: "Gagal menyimpan aset cutout ke Project Vault."
            onEvent?.invoke(CutoutEventV12.Failed(projectId, srcAsset.id, code, msg))
            return CutoutAssetResult(ok = false, engineMode = config.mode, errorCode = code, errorMessage = msg)
        }

        val outAsset = importRes.asset
        onEvent?.invoke(
            CutoutEventV12.Completed(
                projectId = projectId,
                sourceAssetId = srcAsset.id,
                outputAssetId = outAsset.id,
                outputAlias = outAsset.alias,
                relativePath = outAsset.relativePath,
                width = width,
                height = height,
                engineMode = config.mode.wireName,
                bundledMlModelAvailable = false
            )
        )
        return CutoutAssetResult(
            ok = true,
            outputAsset = outAsset,
            width = width,
            height = height,
            foregroundPixelCount = pixelRes.foregroundPixelCount,
            transparentPixelCount = pixelRes.transparentPixelCount,
            engineMode = config.mode,
            bundledMlModelAvailable = false,
            offlineOnly = true
        )
    }

    /**
     * Android runtime entry point reading a project vault image file safely off the UI thread
     * with automatic `inSampleSize` downsampling to prevent OOM on large camera photos.
     */
    fun createCutoutAssetFromVaultFile(
        projectDir: File,
        projectId: String,
        sourceAliasOrId: String,
        outputAliasOverride: String? = null,
        config: CutoutConfig = CutoutConfig(),
        onEvent: ((CutoutEventV12) -> Unit)? = null
    ): CutoutAssetResult {
        val resolved = ProjectVaultManager.resolveAsset(projectDir, projectId, sourceAliasOrId, verifyChecksum = true)
        if (!resolved.ok || resolved.file == null || resolved.asset == null) {
            val code = resolved.errorCode ?: "E_CUTOUT_SOURCE_NOT_FOUND"
            val msg = resolved.errorMessage ?: "Aset sumber tidak ditemukan."
            onEvent?.invoke(CutoutEventV12.Failed(projectId, sourceAliasOrId, code, msg))
            return CutoutAssetResult(ok = false, engineMode = config.mode, errorCode = code, errorMessage = msg)
        }

        val file = resolved.file
        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.absolutePath, boundsOpts)
        if (boundsOpts.outWidth <= 0 || boundsOpts.outHeight <= 0) {
            val msg = "File gambar sumber korup atau gagal didekode oleh BitmapFactory."
            onEvent?.invoke(CutoutEventV12.Failed(projectId, resolved.asset.id, "E_CUTOUT_DECODE_FAILED", msg))
            return CutoutAssetResult(ok = false, engineMode = config.mode, errorCode = "E_CUTOUT_DECODE_FAILED", errorMessage = msg)
        }

        var sampleSize = 1
        val maxDim = config.maxDimensionPx.coerceIn(256, 4096)
        while ((boundsOpts.outWidth / sampleSize) > maxDim || (boundsOpts.outHeight / sampleSize) > maxDim) {
            sampleSize *= 2
        }

        val decodeOpts = BitmapFactory.Options().apply {
            inSampleSize = sampleSize
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        val decoded = BitmapFactory.decodeFile(file.absolutePath, decodeOpts)
        if (decoded == null) {
            val msg = "Gagal mengalokasikan bitmap untuk cutout."
            onEvent?.invoke(CutoutEventV12.Failed(projectId, resolved.asset.id, "E_CUTOUT_OOM_OR_DECODE", msg))
            return CutoutAssetResult(ok = false, engineMode = config.mode, errorCode = "E_CUTOUT_OOM_OR_DECODE", errorMessage = msg)
        }

        return try {
            val w = decoded.width
            val h = decoded.height
            val pixels = IntArray(w * h)
            decoded.getPixels(pixels, 0, w, 0, 0, w, h)
            createCutoutAssetFromPixels(
                projectDir = projectDir,
                projectId = projectId,
                sourceAliasOrId = resolved.asset.id,
                srcPixels = pixels,
                width = w,
                height = h,
                outputAliasOverride = outputAliasOverride,
                config = config,
                onEvent = onEvent
            )
        } finally {
            decoded.recycle()
        }
    }

    // =========================================================================
    // Mode 1: Deterministic CIELAB Edge-Guided Alpha Matting
    // =========================================================================
    private fun runEdgeGuidedMatting(
        src: IntArray,
        width: Int,
        height: Int,
        config: CutoutConfig
    ): IntArray {
        val total = width * height
        val sens = config.sensitivity.coerceIn(0.05f, 0.80f)
        val softBand = config.edgeSoftness.coerceIn(0.02f, 0.40f)
        val spill = config.spillSuppression.coerceIn(0f, 1f)

        // 1. Convert pixels to perceptual CIELAB + compute luminance for Sobel edge guide
        val labL = FloatArray(total)
        val labA = FloatArray(total)
        val labB = FloatArray(total)
        val lum = FloatArray(total)
        for (i in 0 until total) {
            val c = src[i]
            val r = (c shr 16) and 0xFF
            val g = (c shr 8) and 0xFF
            val b = c and 0xFF
            val lab = rgbToLab(r, g, b)
            labL[i] = lab[0]
            labA[i] = lab[1]
            labB[i] = lab[2]
            lum[i] = (0.2126f * r + 0.7152f * g + 0.0722f * b) / 255f
        }

        // 2. Build 4-edge background color model from outer border strips
        val bgSamples = mutableListOf<FloatArray>()
        fun addBorderMean(x0: Int, y0: Int, x1: Int, y1: Int) {
            var sL = 0f; var sA = 0f; var sB = 0f; var n = 0
            for (y in y0..y1) {
                val row = y * width
                for (x in x0..x1) {
                    val idx = row + x
                    sL += labL[idx]; sA += labA[idx]; sB += labB[idx]; n++
                }
            }
            if (n > 0) bgSamples += floatArrayOf(sL / n, sA / n, sB / n)
        }
        addBorderMean(0, 0, width - 1, 0)
        addBorderMean(0, height - 1, width - 1, height - 1)
        addBorderMean(0, 0, 0, height - 1)
        addBorderMean(width - 1, 0, width - 1, height - 1)

        // Compute normalized Delta-E distance to nearest border background model
        val distMap = FloatArray(total)
        for (i in 0 until total) {
            var best = Float.MAX_VALUE
            val l = labL[i]; val a = labA[i]; val b = labB[i]
            for (ref in bgSamples) {
                val dL = l - ref[0]
                val dA = a - ref[1]
                val dB = b - ref[2]
                val dE = sqrt(dL * dL + dA * dA + dB * dB) / 100f
                if (dE < best) best = dE
            }
            distMap[i] = best.coerceIn(0f, 1.5f)
        }

        // 3. Border-connected flood-fill identifies exterior background (prevents holes inside bright subjects!)
        val visited = BooleanArray(total)
        val exteriorBg = BooleanArray(total)
        val queue = IntArray(total)
        var head = 0
        var tail = 0
        val hardBgThresh = sens * 0.95f
        val transitionHi = hardBgThresh + softBand

        fun seed(x: Int, y: Int) {
            val idx = y * width + x
            if (visited[idx]) return
            visited[idx] = true
            val origA = (src[idx] ushr 24) and 0xFF
            if (origA < 16 || distMap[idx] <= transitionHi) {
                exteriorBg[idx] = true
                queue[tail++] = idx
            }
        }
        for (x in 0 until width) { seed(x, 0); seed(x, height - 1) }
        for (y in 1 until height - 1) { seed(0, y); seed(width - 1, y) }

        while (head < tail) {
            val curr = queue[head++]
            val cx = curr % width
            val cy = curr / width
            fun tryNeighbor(nx: Int, ny: Int) {
                val nIdx = ny * width + nx
                if (visited[nIdx]) return
                visited[nIdx] = true
                val origA = (src[nIdx] ushr 24) and 0xFF
                val localStep = abs(labL[curr] - labL[nIdx]) / 100f
                if (origA < 16 || (distMap[nIdx] <= transitionHi && localStep <= sens * 0.9f + 0.08f)) {
                    exteriorBg[nIdx] = true
                    queue[tail++] = nIdx
                }
            }
            if (cx > 0) tryNeighbor(cx - 1, cy)
            if (cx + 1 < width) tryNeighbor(cx + 1, cy)
            if (cy > 0) tryNeighbor(cx, cy - 1)
            if (cy + 1 < height) tryNeighbor(cx, cy + 1)
        }

        // 4. Compute Sobel edge magnitude and smooth alpha matte along silhouette transition band
        val alphaF = FloatArray(total)
        for (y in 0 until height) {
            for (x in 0 until width) {
                val idx = y * width + x
                val origA = ((src[idx] ushr 24) and 0xFF) / 255f
                if (!exteriorBg[idx]) {
                    alphaF[idx] = origA
                } else {
                    val d = distMap[idx]
                    if (d <= hardBgThresh) {
                        alphaF[idx] = 0f
                    } else {
                        // Edge-guided soft transition inside [hardBgThresh, transitionHi]
                        val t = ((d - hardBgThresh) / max(1e-4f, softBand)).coerceIn(0f, 1f)
                        val sobel = sobelMagnitude(lum, width, height, x, y)
                        val edgeBoost = (sobel * 0.45f).coerceIn(0f, 0.35f)
                        alphaF[idx] = (smoothstep(0f, 1f, t + edgeBoost) * origA).coerceIn(0f, 1f)
                    }
                }
            }
        }

        // 5. Morphological single-pixel speckle suppression + spill decontamination
        val primaryBg = src[0]
        val bgR = (primaryBg shr 16) and 0xFF
        val bgG = (primaryBg shr 8) and 0xFF
        val bgB = primaryBg and 0xFF

        val out = IntArray(total)
        for (y in 0 until height) {
            for (x in 0 until width) {
                val idx = y * width + x
                var a = alphaF[idx]
                // Suppress isolated 1px speckles in transparent exterior
                if (a > 0f && a < 0.85f && x in 1 until (width - 1) && y in 1 until (height - 1)) {
                    val neighborSum = alphaF[idx - 1] + alphaF[idx + 1] + alphaF[idx - width] + alphaF[idx + width]
                    if (neighborSum < 0.25f) a = 0f
                }

                val aInt = (a * 255f).roundToInt().coerceIn(0, 255)
                if (aInt == 0) {
                    out[idx] = 0x00000000
                    continue
                }

                val c = src[idx]
                var r = (c shr 16) and 0xFF
                var g = (c shr 8) and 0xFF
                var b = c and 0xFF

                if (aInt < 250 && spill > 0.01f) {
                    val factor = (1f - a) * spill * 0.75f
                    val neutralLum = ((r * 299 + g * 587 + b * 114) / 1000).coerceIn(0, 255)
                    r = (r + (neutralLum - bgR) * factor * 0.35f).roundToInt().coerceIn(0, 255)
                    g = (g + (neutralLum - bgG) * factor * 0.35f).roundToInt().coerceIn(0, 255)
                    b = (b + (neutralLum - bgB) * factor * 0.35f).roundToInt().coerceIn(0, 255)
                }
                out[idx] = (aInt shl 24) or (r shl 16) or (g shl 8) or b
            }
        }
        return out
    }

    // =========================================================================
    // Mode 2: Deterministic Chroma-Key Extraction + Spill Suppression
    // =========================================================================
    private fun runChromaKeyMatting(
        src: IntArray,
        width: Int,
        height: Int,
        config: CutoutConfig
    ): IntArray {
        val total = width * height
        val keyR = (config.chromaKeyRgb shr 16) and 0xFF
        val keyG = (config.chromaKeyRgb shr 8) and 0xFF
        val keyB = config.chromaKeyRgb and 0xFF
        val keyLab = rgbToLab(keyR, keyG, keyB)

        val lo = (config.sensitivity * 0.85f).coerceIn(0.05f, 0.70f)
        val hi = (lo + config.edgeSoftness.coerceIn(0.03f, 0.35f)).coerceAtMost(0.95f)
        val spill = config.spillSuppression.coerceIn(0f, 1f)

        val out = IntArray(total)
        for (i in 0 until total) {
            val c = src[i]
            val origA = ((c ushr 24) and 0xFF) / 255f
            var r = (c shr 16) and 0xFF
            var g = (c shr 8) and 0xFF
            var b = c and 0xFF
            val lab = rgbToLab(r, g, b)
            // Emphasize chroma channels (a*, b*) over lightness so shadows on green/blue screens key cleanly
            val dL = (lab[0] - keyLab[0]) * 0.45f
            val dA = lab[1] - keyLab[1]
            val dB = lab[2] - keyLab[2]
            val dist = sqrt(dL * dL + dA * dA + dB * dB) / 100f

            val alpha = when {
                dist <= lo -> 0f
                dist >= hi -> origA
                else -> smoothstep(lo, hi, dist) * origA
            }
            val aInt = (alpha * 255f).roundToInt().coerceIn(0, 255)
            if (aInt == 0) {
                out[i] = 0x00000000
                continue
            }

            // Green/Blue screen spill suppression
            if (spill > 0.01f) {
                val spillWeight = ((1f - (dist / (hi * 1.4f)).coerceIn(0f, 1f)) * spill)
                if (keyG >= keyR && keyG >= keyB) {
                    val maxRb = max(r, b)
                    if (g > maxRb) {
                        g = (g - (g - maxRb) * spillWeight).roundToInt().coerceIn(0, 255)
                    }
                } else if (keyB >= keyR && keyB >= keyG) {
                    val maxRg = max(r, g)
                    if (b > maxRg) {
                        b = (b - (b - maxRg) * spillWeight).roundToInt().coerceIn(0, 255)
                    }
                }
            }
            out[i] = (aInt shl 24) or (r shl 16) or (g shl 8) or b
        }
        return out
    }

    private fun sobelMagnitude(lum: FloatArray, w: Int, h: Int, x: Int, y: Int): Float {
        if (x <= 0 || y <= 0 || x >= w - 1 || y >= h - 1) return 0f
        val tl = lum[(y - 1) * w + (x - 1)]
        val tc = lum[(y - 1) * w + x]
        val tr = lum[(y - 1) * w + (x + 1)]
        val ml = lum[y * w + (x - 1)]
        val mr = lum[y * w + (x + 1)]
        val bl = lum[(y + 1) * w + (x - 1)]
        val bc = lum[(y + 1) * w + x]
        val br = lum[(y + 1) * w + (x + 1)]
        val gx = -tl + tr - 2f * ml + 2f * mr - bl + br
        val gy = -tl - 2f * tc - tr + bl + 2f * bc + br
        return sqrt(gx * gx + gy * gy)
    }

    private fun smoothstep(edge0: Float, edge1: Float, x: Float): Float {
        val t = ((x - edge0) / max(1e-6f, edge1 - edge0)).coerceIn(0f, 1f)
        return t * t * (3f - 2f * t)
    }

    private fun rgbToLab(r8: Int, g8: Int, b8: Int): FloatArray {
        fun lin(c: Int): Double {
            val s = c / 255.0
            return if (s <= 0.04045) s / 12.92 else ((s + 0.055) / 1.055).pow(2.4)
        }
        val r = lin(r8); val g = lin(g8); val b = lin(b8)
        // sRGB D65 -> XYZ
        val x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047
        val y = (r * 0.2126729 + g * 0.7151522 + b * 0.0721750) / 1.00000
        val z = (r * 0.0193339 + g * 0.1191920 + b * 0.9503041) / 1.08883
        fun f(t: Double): Double = if (t > 0.008856) Math.cbrt(t) else (7.787 * t) + (16.0 / 116.0)
        val fx = f(x); val fy = f(y); val fz = f(z)
        return floatArrayOf(
            (116.0 * fy - 16.0).toFloat(),
            (500.0 * (fx - fy)).toFloat(),
            (200.0 * (fy - fz)).toFloat()
        )
    }

    /**
     * Pure Kotlin standard RGBA PNG encoder (Color Type 6, 8-bit depth, zlib Deflater, valid CRC32).
     * Enables deterministic PNG cutout creation on both Android runtime and headless JVM tests.
     */
    fun encodeArgbToPngBytes(pixels: IntArray, width: Int, height: Int): ByteArray {
        require(width > 0 && height > 0 && pixels.size >= width * height) {
            "Invalid dimensions for PNG encoding (${width}x${height})."
        }
        val rawScanlines = ByteArray(height * (1 + width * 4))
        var pos = 0
        for (y in 0 until height) {
            rawScanlines[pos++] = 0 // Filter type 0 (None)
            val rowOff = y * width
            for (x in 0 until width) {
                val argb = pixels[rowOff + x]
                rawScanlines[pos++] = ((argb shr 16) and 0xFF).toByte() // R
                rawScanlines[pos++] = ((argb shr 8) and 0xFF).toByte()  // G
                rawScanlines[pos++] = (argb and 0xFF).toByte()          // B
                rawScanlines[pos++] = ((argb ushr 24) and 0xFF).toByte() // A
            }
        }

        val compressed = ByteArrayOutputStream()
        val deflater = Deflater(Deflater.DEFAULT_COMPRESSION)
        try {
            deflater.setInput(rawScanlines)
            deflater.finish()
            val buf = ByteArray(4096)
            while (!deflater.finished()) {
                val n = deflater.deflate(buf)
                if (n > 0) compressed.write(buf, 0, n)
            }
        } finally {
            deflater.end()
        }

        val out = ByteArrayOutputStream()
        // PNG Signature
        out.write(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))

        // IHDR chunk
        val ihdr = ByteBuffer.allocate(13).order(ByteOrder.BIG_ENDIAN)
            .putInt(width)
            .putInt(height)
            .put(8) // bit depth
            .put(6) // color type 6 = RGBA
            .put(0) // compression
            .put(0) // filter
            .put(0) // interlace
            .array()
        writePngChunk(out, "IHDR", ihdr)
        writePngChunk(out, "IDAT", compressed.toByteArray())
        writePngChunk(out, "IEND", ByteArray(0))
        return out.toByteArray()
    }

    private fun writePngChunk(out: ByteArrayOutputStream, type: String, data: ByteArray) {
        val typeBytes = type.toByteArray(Charsets.US_ASCII)
        val lenBytes = ByteBuffer.allocate(4).order(ByteOrder.BIG_ENDIAN).putInt(data.size).array()
        out.write(lenBytes)
        out.write(typeBytes)
        out.write(data)
        val crc = CRC32()
        crc.update(typeBytes)
        crc.update(data)
        val crcBytes = ByteBuffer.allocate(4).order(ByteOrder.BIG_ENDIAN).putInt(crc.value.toInt()).array()
        out.write(crcBytes)
    }
}
