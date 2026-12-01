package app.codetovideo.studio.storage

import android.graphics.Bitmap
import java.io.File
import java.io.FileOutputStream
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Harmonious 60-30-10 Fine-Art DKV Color Palette extracted from a product image:
 * - [canvas60]: 60% Gallery / Museum Rag or Chiaroscuro Background
 * - [surface30]: 30% Architectural Plinth / Secondary Surface
 * - [accent10]: 10% Focal Callout / Spec Pin / CTA Accent
 * - [inkText]: Primary Typographic Ink guaranteed to satisfy WCAG contrast ratio >= 4.5:1 against [canvas60]
 */
data class DkvColorPalette(
    val canvas60: String,
    val surface30: String,
    val accent10: String,
    val inkText: String,
    val contrastRatio: Double
)

/**
 * Smart Product Media Tools v6.0 (100% Offline, Pure Kotlin/Bitmap):
 * 1. Border-Seeded Flood-Fill Cutout (Anti-Bolong):
 *    - BFS Queue seeded ONLY from the 4 outer border edges of the bitmap (x=0, x=w-1, y=0, y=h-1).
 *    - Never erases white/bright regions inside the product body or label that are not connected to the outer border.
 *    - Supports adjustable Sensitivity (Tolerance), Soft Edge Feathering (1-3px), and Color Spill Cleanup.
 * 2. Auto 60-30-10 Fine-Art Color Harmonizer:
 *    - Analyzes foreground product pixels to generate a museum-grade 60-30-10 palette with WCAG >= 4.5:1 contrast.
 */
object SmartProductMediaTools {

    /**
     * Pure pixel-array Border-Seeded Flood-Fill (exposed for deterministic JVM unit tests as well as Bitmap operations).
     * Input and output are ARGB_8888 pixel arrays of size [width] * [height].
     */
    fun removeBackgroundPixelsBorderFloodFill(
        srcPixels: IntArray,
        width: Int,
        height: Int,
        tolerance: Float = 0.22f,
        featherPx: Int = 1,
        spillCleanup: Float = 0.35f
    ): IntArray {
        require(width > 0 && height > 0 && srcPixels.size >= width * height) {
            "Dimensi pixel array tidak valid."
        }
        val total = width * height
        val out = srcPixels.copyOf()
        val tol = tolerance.coerceIn(0.02f, 0.85f)

        // 1. Sample outer border pixels to build up to 4 reference background colors (top, bottom, left, right edges)
        val borderRefs = sampleBorderReferenceColors(srcPixels, width, height)

        // 2. BFS Queue seeded ONLY from the 4 border edges (x=0, x=width-1, y=0, y=height-1)
        val visited = BooleanArray(total)
        val isBg = BooleanArray(total)
        val queue = IntArray(total)
        var head = 0
        var tail = 0

        fun tryEnqueueSeed(x: Int, y: Int) {
            val idx = y * width + x
            if (visited[idx]) return
            visited[idx] = true
            val c = srcPixels[idx]
            val a = (c ushr 24) and 0xFF
            if (a < 16 || minPerceptualDistToRefs(c, borderRefs) <= tol * 1.15f) {
                isBg[idx] = true
                queue[tail++] = idx
            }
        }

        for (x in 0 until width) {
            tryEnqueueSeed(x, 0)
            if (height > 1) tryEnqueueSeed(x, height - 1)
        }
        for (y in 1 until height - 1) {
            tryEnqueueSeed(0, y)
            if (width > 1) tryEnqueueSeed(width - 1, y)
        }

        // 3. 4-connected Flood-Fill expansion from border seeds
        // Combines distance to border references AND local neighbor step smoothness so interior product labels stay 100% intact.
        val stepLimit = (tol * 0.65f).coerceAtLeast(0.05f)
        while (head < tail) {
            val currIdx = queue[head++]
            val cx = currIdx % width
            val cy = currIdx / width
            val currColor = srcPixels[currIdx]

            // Check 4 neighbors: left, right, up, down
            if (cx > 0) {
                val nIdx = currIdx - 1
                if (!visited[nIdx]) {
                    visited[nIdx] = true
                    val nc = srcPixels[nIdx]
                    val na = (nc ushr 24) and 0xFF
                    if (na < 16 || (minPerceptualDistToRefs(nc, borderRefs) <= tol && perceptualColorDistance(currColor, nc) <= stepLimit)) {
                        isBg[nIdx] = true
                        queue[tail++] = nIdx
                    }
                }
            }
            if (cx + 1 < width) {
                val nIdx = currIdx + 1
                if (!visited[nIdx]) {
                    visited[nIdx] = true
                    val nc = srcPixels[nIdx]
                    val na = (nc ushr 24) and 0xFF
                    if (na < 16 || (minPerceptualDistToRefs(nc, borderRefs) <= tol && perceptualColorDistance(currColor, nc) <= stepLimit)) {
                        isBg[nIdx] = true
                        queue[tail++] = nIdx
                    }
                }
            }
            if (cy > 0) {
                val nIdx = currIdx - width
                if (!visited[nIdx]) {
                    visited[nIdx] = true
                    val nc = srcPixels[nIdx]
                    val na = (nc ushr 24) and 0xFF
                    if (na < 16 || (minPerceptualDistToRefs(nc, borderRefs) <= tol && perceptualColorDistance(currColor, nc) <= stepLimit)) {
                        isBg[nIdx] = true
                        queue[tail++] = nIdx
                    }
                }
            }
            if (cy + 1 < height) {
                val nIdx = currIdx + width
                if (!visited[nIdx]) {
                    visited[nIdx] = true
                    val nc = srcPixels[nIdx]
                    val na = (nc ushr 24) and 0xFF
                    if (na < 16 || (minPerceptualDistToRefs(nc, borderRefs) <= tol && perceptualColorDistance(currColor, nc) <= stepLimit)) {
                        isBg[nIdx] = true
                        queue[tail++] = nIdx
                    }
                }
            }
        }

        // 4. Compute alpha map (0 for flood-filled background, original alpha for foreground)
        val alphaMap = IntArray(total)
        for (i in 0 until total) {
            alphaMap[i] = if (isBg[i]) 0 else ((srcPixels[i] ushr 24) and 0xFF)
        }

        // 5. Optional Soft Edge Feathering (1..3 px) & Color Spill Cleanup along the foreground boundary
        val radius = featherPx.coerceIn(0, 3)
        val spill = spillCleanup.coerceIn(0f, 1f)
        val primaryBgRef = borderRefs.firstOrNull() ?: 0xFFFFFFFF.toInt()
        val bgR = (primaryBgRef shr 16) and 0xFF
        val bgG = (primaryBgRef shr 8) and 0xFF
        val bgB = primaryBgRef and 0xFF

        for (y in 0 until height) {
            for (x in 0 until width) {
                val idx = y * width + x
                if (isBg[idx]) {
                    out[idx] = 0x00000000
                    continue
                }
                var finalAlpha = alphaMap[idx]
                var touchesBg = false
                if (radius > 0) {
                    var sumA = 0
                    var count = 0
                    val y0 = max(0, y - radius)
                    val y1 = min(height - 1, y + radius)
                    val x0 = max(0, x - radius)
                    val x1 = min(width - 1, x + radius)
                    for (ny in y0..y1) {
                        val rowOffset = ny * width
                        for (nx in x0..x1) {
                            val nA = alphaMap[rowOffset + nx]
                            if (nA == 0) touchesBg = true
                            sumA += nA
                            count++
                        }
                    }
                    if (touchesBg && count > 0) {
                        // Keep core strong while gently feathering the outer 1-2px silhouette edge
                        val avgA = sumA / count
                        finalAlpha = min(finalAlpha, ((avgA * 1.35f).roundToInt()).coerceIn(24, 255))
                    }
                } else {
                    if ((x > 0 && isBg[idx - 1]) ||
                        (x + 1 < width && isBg[idx + 1]) ||
                        (y > 0 && isBg[idx - width]) ||
                        (y + 1 < height && isBg[idx + width])
                    ) {
                        touchesBg = true
                    }
                }

                val c = srcPixels[idx]
                var r = (c shr 16) and 0xFF
                var g = (c shr 8) and 0xFF
                var b = c and 0xFF

                // Color Spill Cleanup on boundary pixels: decontaminate background halo towards neutral product luminance
                if (touchesBg && spill > 0.01f) {
                    val lum = ((r * 299 + g * 587 + b * 114) / 1000).coerceIn(0, 255)
                    val distToBg = perceptualColorDistance(c, primaryBgRef)
                    val spillFactor = ((1f - (distToBg / (tol * 1.6f)).coerceIn(0f, 1f)) * spill).coerceIn(0f, 0.85f)
                    // Pull away from background tint toward neutral luminance
                    r = (r + ((lum - bgR) * 0.25f + (lum - r) * 0.65f) * spillFactor).roundToInt().coerceIn(0, 255)
                    g = (g + ((lum - bgG) * 0.25f + (lum - g) * 0.65f) * spillFactor).roundToInt().coerceIn(0, 255)
                    b = (b + ((lum - bgB) * 0.25f + (lum - b) * 0.65f) * spillFactor).roundToInt().coerceIn(0, 255)
                }

                out[idx] = ((finalAlpha and 0xFF) shl 24) or ((r and 0xFF) shl 16) or ((g and 0xFF) shl 8) or (b and 0xFF)
            }
        }
        return out
    }

    /**
     * Bitmap convenience wrapper around [removeBackgroundPixelsBorderFloodFill].
     */
    fun removeBackgroundBorderFloodFill(
        source: Bitmap,
        tolerance: Float = 0.22f,
        featherPx: Int = 1,
        spillCleanup: Float = 0.35f
    ): Bitmap {
        val w = source.width.coerceAtLeast(1)
        val h = source.height.coerceAtLeast(1)
        val argbSource = if (source.config == Bitmap.Config.ARGB_8888) {
            source
        } else {
            source.copy(Bitmap.Config.ARGB_8888, false)
        }
        val pixels = IntArray(w * h)
        argbSource.getPixels(pixels, 0, w, 0, 0, w, h)
        val outPixels = removeBackgroundPixelsBorderFloodFill(
            srcPixels = pixels,
            width = w,
            height = h,
            tolerance = tolerance,
            featherPx = featherPx,
            spillCleanup = spillCleanup
        )
        val outBitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        outBitmap.setPixels(outPixels, 0, w, 0, 0, w, h)
        return outBitmap
    }

    /**
     * Saves a transparent PNG cutout into [MediaAssetRepository] and returns the created [LocalMediaAsset].
     */
    fun saveCutoutBitmapAsAsset(
        context: android.content.Context,
        cutoutBitmap: Bitmap,
        baseAlias: String
    ): LocalMediaAsset {
        val cleanAlias = MediaAssetRepository.sanitizeAlias(
            if (baseAlias.endsWith("_cutout")) baseAlias else "${baseAlias}_cutout"
        )
        val targetFileName = "${cleanAlias}.png"
        val dir = MediaAssetRepository.dir(context)
        dir.listFiles { f -> f.isFile && f.nameWithoutExtension == cleanAlias && f.name != targetFileName }
            ?.forEach { it.delete() }
        val target = File(dir, targetFileName)
        FileOutputStream(target).use { out ->
            cutoutBitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
            out.fd.sync()
        }
        return LocalMediaAsset(
            alias = cleanAlias,
            fileName = targetFileName,
            mimeType = "image/png",
            sizeBytes = target.length()
        )
    }

    /**
     * Pure pixel-array 60-30-10 Fine-Art DKV Color Harmonizer (exposed for JVM unit tests and Bitmap calls).
     * Guarantees WCAG 2.1 contrast ratio >= 4.5:1 between [DkvColorPalette.canvas60] and [DkvColorPalette.inkText].
     */
    fun extractHarmonizedPaletteFromPixels(
        pixels: IntArray,
        width: Int,
        height: Int
    ): DkvColorPalette {
        var sumR = 0L
        var sumG = 0L
        var sumB = 0L
        var count = 0L

        var bestVibrantR = 200
        var bestVibrantG = 148
        var bestVibrantB = 78
        var bestVibrancyScore = -1f

        val total = min(pixels.size, width * height)
        val step = max(1, total / 4096)

        var i = 0
        while (i < total) {
            val c = pixels[i]
            val a = (c ushr 24) and 0xFF
            if (a >= 96) {
                val r = (c shr 16) and 0xFF
                val g = (c shr 8) and 0xFF
                val b = c and 0xFF
                sumR += r
                sumG += g
                sumB += b
                count++

                val maxC = max(r, max(g, b))
                val minC = min(r, min(g, b))
                val sat = if (maxC == 0) 0f else (maxC - minC).toFloat() / maxC.toFloat()
                val lum = (0.2126f * r + 0.7152f * g + 0.0722f * b) / 255f
                // Prefer rich mid-tone saturated product accents
                val score = sat * (1f - abs(lum - 0.52f) * 1.4f)
                if (score > bestVibrancyScore) {
                    bestVibrancyScore = score
                    bestVibrantR = r
                    bestVibrantG = g
                    bestVibrantB = b
                }
            }
            i += step
        }

        val avgR = if (count > 0) (sumR / count).toInt().coerceIn(0, 255) else 140
        val avgG = if (count > 0) (sumG / count).toInt().coerceIn(0, 255) else 128
        val avgB = if (count > 0) (sumB / count).toInt().coerceIn(0, 255) else 112

        val avgLum = relativeLuminance(avgR, avgG, avgB)

        // Derive 60% Canvas (Warm Archival Museum Rag for darker/vibrant products, or Chiaroscuro Obsidian for very light products)
        val useEditorialLightCanvas = avgLum < 0.62
        val canvasR: Int
        val canvasG: Int
        val canvasB: Int
        val surfaceR: Int
        val surfaceG: Int
        val surfaceB: Int

        if (useEditorialLightCanvas) {
            // 60% Warm Archival Paper tinted subtly with 8% of product hue
            canvasR = (245 * 0.92f + avgR * 0.08f).roundToInt().coerceIn(232, 250)
            canvasG = (240 * 0.92f + avgG * 0.08f).roundToInt().coerceIn(226, 246)
            canvasB = (231 * 0.92f + avgB * 0.08f).roundToInt().coerceIn(215, 240)
            // 30% Secondary Stone Plinth
            surfaceR = (224 * 0.85f + avgR * 0.15f).roundToInt().coerceIn(195, 232)
            surfaceG = (216 * 0.85f + avgG * 0.15f).roundToInt().coerceIn(188, 226)
            surfaceB = (204 * 0.85f + avgB * 0.15f).roundToInt().coerceIn(178, 216)
        } else {
            // 60% Chiaroscuro Gallery Obsidian tinted with 10% of product hue
            canvasR = (18 * 0.90f + avgR * 0.10f).roundToInt().coerceIn(12, 34)
            canvasG = (17 * 0.90f + avgG * 0.10f).roundToInt().coerceIn(12, 32)
            canvasB = (16 * 0.90f + avgB * 0.10f).roundToInt().coerceIn(12, 32)
            // 30% Sculptural Slate Plinth
            surfaceR = (38 * 0.85f + avgR * 0.15f).roundToInt().coerceIn(28, 62)
            surfaceG = (35 * 0.85f + avgG * 0.15f).roundToInt().coerceIn(26, 58)
            surfaceB = (32 * 0.85f + avgB * 0.15f).roundToInt().coerceIn(24, 56)
        }

        // 10% Focal Callout Accent from product's most vibrant pigment, refined for visual authority
        val accR = bestVibrantR.coerceIn(36, 235)
        val accG = bestVibrantG.coerceIn(32, 220)
        val accB = bestVibrantB.coerceIn(28, 220)

        // Primary Ink Text guaranteed WCAG >= 4.5:1 against 60% Canvas
        val darkInk = Triple(22, 20, 18)
        val lightInk = Triple(246, 242, 234)
        val contrastDark = wcagContrastRatio(canvasR, canvasG, canvasB, darkInk.first, darkInk.second, darkInk.third)
        val contrastLight = wcagContrastRatio(canvasR, canvasG, canvasB, lightInk.first, lightInk.second, lightInk.third)

        val chosenInk = if (contrastDark >= contrastLight) darkInk else lightInk
        val bestContrast = max(contrastDark, contrastLight)

        return DkvColorPalette(
            canvas60 = rgbToHex(canvasR, canvasG, canvasB),
            surface30 = rgbToHex(surfaceR, surfaceG, surfaceB),
            accent10 = rgbToHex(accR, accG, accB),
            inkText = rgbToHex(chosenInk.first, chosenInk.second, chosenInk.third),
            contrastRatio = (bestContrast * 100.0).roundToInt() / 100.0
        )
    }

    fun extractHarmonizedPalette60_30_10(source: Bitmap): DkvColorPalette {
        val w = source.width.coerceAtLeast(1)
        val h = source.height.coerceAtLeast(1)
        val argb = if (source.config == Bitmap.Config.ARGB_8888) source else source.copy(Bitmap.Config.ARGB_8888, false)
        val pixels = IntArray(w * h)
        argb.getPixels(pixels, 0, w, 0, 0, w, h)
        return extractHarmonizedPaletteFromPixels(pixels, w, h)
    }

    fun wcagContrastRatio(r1: Int, g1: Int, b1: Int, r2: Int, g2: Int, b2: Int): Double {
        val l1 = relativeLuminance(r1, g1, b1)
        val l2 = relativeLuminance(r2, g2, b2)
        val lighter = max(l1, l2)
        val darker = min(l1, l2)
        return (lighter + 0.05) / (darker + 0.05)
    }

    fun relativeLuminance(r: Int, g: Int, b: Int): Double {
        fun chan(v: Int): Double {
            val s = (v.coerceIn(0, 255)) / 255.0
            return if (s <= 0.03928) s / 12.92 else ((s + 0.055) / 1.055).pow(2.4)
        }
        return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b)
    }

    private fun rgbToHex(r: Int, g: Int, b: Int): String =
        String.format("#%02X%02X%02X", r.coerceIn(0, 255), g.coerceIn(0, 255), b.coerceIn(0, 255))

    private fun sampleBorderReferenceColors(pixels: IntArray, width: Int, height: Int): IntArray {
        val edgeSamples = IntArray(4)
        // Top edge average
        edgeSamples[0] = averageEdgeColor(pixels, width, 0, 0, width - 1, 0)
        // Bottom edge average
        edgeSamples[1] = averageEdgeColor(pixels, width, 0, height - 1, width - 1, height - 1)
        // Left edge average
        edgeSamples[2] = averageEdgeColor(pixels, width, 0, 0, 0, height - 1)
        // Right edge average
        edgeSamples[3] = averageEdgeColor(pixels, width, width - 1, 0, width - 1, height - 1)
        return edgeSamples
    }

    private fun averageEdgeColor(pixels: IntArray, width: Int, x0: Int, y0: Int, x1: Int, y1: Int): Int {
        var rSum = 0L
        var gSum = 0L
        var bSum = 0L
        var count = 0L
        for (y in y0..y1) {
            val row = y * width
            for (x in x0..x1) {
                val c = pixels[row + x]
                rSum += (c shr 16) and 0xFF
                gSum += (c shr 8) and 0xFF
                bSum += c and 0xFF
                count++
            }
        }
        if (count == 0L) return 0xFFFFFFFF.toInt()
        val r = (rSum / count).toInt().coerceIn(0, 255)
        val g = (gSum / count).toInt().coerceIn(0, 255)
        val b = (bSum / count).toInt().coerceIn(0, 255)
        return (0xFF shl 24) or (r shl 16) or (g shl 8) or b
    }

    private fun minPerceptualDistToRefs(color: Int, refs: IntArray): Float {
        var best = Float.MAX_VALUE
        for (ref in refs) {
            val d = perceptualColorDistance(color, ref)
            if (d < best) best = d
        }
        return best
    }

    /**
     * Redmean-weighted perceptual RGB distance normalized to [0.0, 1.0].
     */
    fun perceptualColorDistance(c1: Int, c2: Int): Float {
        val r1 = (c1 shr 16) and 0xFF
        val g1 = (c1 shr 8) and 0xFF
        val b1 = c1 and 0xFF
        val r2 = (c2 shr 16) and 0xFF
        val g2 = (c2 shr 8) and 0xFF
        val b2 = c2 and 0xFF
        val rMean = (r1 + r2) / 2.0
        val dr = (r1 - r2).toDouble()
        val dg = (g1 - g2).toDouble()
        val db = (b1 - b2).toDouble()
        val weightR = 2.0 + rMean / 256.0
        val weightG = 4.0
        val weightB = 2.0 + (255.0 - rMean) / 256.0
        val dist = sqrt(weightR * dr * dr + weightG * dg * dg + weightB * db * db)
        // Maximum possible distance is ~764.83
        return (dist / 764.833).toFloat().coerceIn(0f, 1f)
    }
}
