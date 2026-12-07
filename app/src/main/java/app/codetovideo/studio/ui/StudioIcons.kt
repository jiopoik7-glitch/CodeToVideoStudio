package app.codetovideo.studio.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Uniform, crisp 1.75dp-stroke minimalist vector icon system for Studio Craft v5.0.
 * Zero emojis, zero extra Gradle icon dependencies.
 */
enum class CraftIcon {
    PLAY, PAUSE, STOP, REFRESH, WAND, IMAGE, CODE, FILM, GALLERY, FOLDER, BOOK,
    SUN, MOON, SETTINGS, HELP, COPY, PASTE, UNDO, REDO, CHECK, CLOSE, TRASH,
    EDIT, SHARE, SEARCH, WARNING, SAFE_ZONE, EXPAND, COLLAPSE, PLUS, DOWNLOAD,
    UPLOAD, AUDIO_WAVE, SLIDERS, TIMELINE, EXPORT, SUBTITLES, CAMERA, LAYERS,
    ARROW_LEFT, CHEVRON_RIGHT, SHIELD_OK, LOCK, GLOBE, KEY, EYE, EYE_OFF, DATABASE,
    GRID, FIT_FILL
}

@Composable
fun StudioIcon(
    icon: CraftIcon,
    tint: Color,
    modifier: Modifier = Modifier,
    size: Dp = 18.dp
) {
    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val sw = (w * 0.095f).coerceIn(1.5f, 3.2f)
        val stroke = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round)

        when (icon) {
            CraftIcon.PLAY -> {
                val p = Path().apply {
                    moveTo(w * 0.28f, h * 0.20f)
                    lineTo(w * 0.80f, h * 0.50f)
                    lineTo(w * 0.28f, h * 0.80f)
                    close()
                }
                drawPath(p, color = tint)
            }
            CraftIcon.PAUSE -> {
                drawRoundRect(tint, Offset(w * 0.24f, h * 0.20f), Size(w * 0.18f, h * 0.60f), CornerRadius(w * 0.05f))
                drawRoundRect(tint, Offset(w * 0.58f, h * 0.20f), Size(w * 0.18f, h * 0.60f), CornerRadius(w * 0.05f))
            }
            CraftIcon.STOP -> {
                drawRoundRect(tint, Offset(w * 0.24f, h * 0.24f), Size(w * 0.52f, h * 0.52f), CornerRadius(w * 0.08f))
            }
            CraftIcon.REFRESH -> {
                drawArc(tint, startAngle = -60f, sweepAngle = 290f, useCenter = false, topLeft = Offset(w * 0.18f, h * 0.18f), size = Size(w * 0.64f, h * 0.64f), style = stroke)
                val p = Path().apply {
                    moveTo(w * 0.72f, h * 0.14f)
                    lineTo(w * 0.82f, h * 0.30f)
                    lineTo(w * 0.64f, h * 0.32f)
                }
                drawPath(p, color = tint, style = stroke)
            }
            CraftIcon.WAND -> {
                drawLine(tint, Offset(w * 0.18f, h * 0.82f), Offset(w * 0.66f, h * 0.34f), strokeWidth = sw, cap = StrokeCap.Round)
                drawLine(tint, Offset(w * 0.70f, h * 0.14f), Offset(w * 0.70f, h * 0.28f), strokeWidth = sw * 0.9f, cap = StrokeCap.Round)
                drawLine(tint, Offset(w * 0.63f, h * 0.21f), Offset(w * 0.77f, h * 0.21f), strokeWidth = sw * 0.9f, cap = StrokeCap.Round)
                drawLine(tint, Offset(w * 0.84f, h * 0.36f), Offset(w * 0.84f, h * 0.46f), strokeWidth = sw * 0.85f, cap = StrokeCap.Round)
                drawLine(tint, Offset(w * 0.79f, h * 0.41f), Offset(w * 0.89f, h * 0.41f), strokeWidth = sw * 0.85f, cap = StrokeCap.Round)
            }
            CraftIcon.IMAGE -> {
                drawRoundRect(tint, Offset(w * 0.14f, h * 0.18f), Size(w * 0.72f, h * 0.64f), CornerRadius(w * 0.10f), style = stroke)
                drawCircle(tint, radius = w * 0.07f, center = Offset(w * 0.34f, h * 0.38f))
                val p = Path().apply {
                    moveTo(w * 0.18f, h * 0.72f)
                    lineTo(w * 0.42f, h * 0.50f)
                    lineTo(w * 0.58f, h * 0.64f)
                    lineTo(w * 0.72f, h * 0.52f)
                    lineTo(w * 0.84f, h * 0.72f)
                }
                drawPath(p, color = tint, style = stroke)
            }
            CraftIcon.CODE -> {
                val left = Path().apply {
                    moveTo(w * 0.36f, h * 0.26f)
                    lineTo(w * 0.16f, h * 0.50f)
                    lineTo(w * 0.36f, h * 0.74f)
                }
                val right = Path().apply {
                    moveTo(w * 0.64f, h * 0.26f)
                    lineTo(w * 0.84f, h * 0.50f)
                    lineTo(w * 0.64f, h * 0.74f)
                }
                drawPath(left, tint, style = stroke)
                drawPath(right, tint, style = stroke)
                drawLine(tint, Offset(w * 0.55f, h * 0.22f), Offset(w * 0.45f, h * 0.78f), strokeWidth = sw, cap = StrokeCap.Round)
            }
            CraftIcon.FILM -> {
                drawRoundRect(tint, Offset(w * 0.14f, h * 0.20f), Size(w * 0.72f, h * 0.60f), CornerRadius(w * 0.10f), style = stroke)
                drawLine(tint, Offset(w * 0.30f, h * 0.20f), Offset(w * 0.30f, h * 0.80f), strokeWidth = sw * 0.85f)
                drawLine(tint, Offset(w * 0.70f, h * 0.20f), Offset(w * 0.70f, h * 0.80f), strokeWidth = sw * 0.85f)
                drawLine(tint, Offset(w * 0.14f, h * 0.50f), Offset(w * 0.30f, h * 0.50f), strokeWidth = sw * 0.85f)
                drawLine(tint, Offset(w * 0.70f, h * 0.50f), Offset(w * 0.86f, h * 0.50f), strokeWidth = sw * 0.85f)
            }
            CraftIcon.GALLERY -> {
                drawRoundRect(tint, Offset(w * 0.16f, h * 0.16f), Size(w * 0.28f, h * 0.28f), CornerRadius(w * 0.06f), style = stroke)
                drawRoundRect(tint, Offset(w * 0.56f, h * 0.16f), Size(w * 0.28f, h * 0.28f), CornerRadius(w * 0.06f), style = stroke)
                drawRoundRect(tint, Offset(w * 0.16f, h * 0.56f), Size(w * 0.28f, h * 0.28f), CornerRadius(w * 0.06f), style = stroke)
                drawRoundRect(tint, Offset(w * 0.56f, h * 0.56f), Size(w * 0.28f, h * 0.28f), CornerRadius(w * 0.06f), style = stroke)
            }
            CraftIcon.FOLDER -> {
                val p = Path().apply {
                    moveTo(w * 0.14f, h * 0.28f)
                    lineTo(w * 0.40f, h * 0.28f)
                    lineTo(w * 0.48f, h * 0.36f)
                    lineTo(w * 0.86f, h * 0.36f)
                    lineTo(w * 0.86f, h * 0.78f)
                    lineTo(w * 0.14f, h * 0.78f)
                    close()
                }
                drawPath(p, tint, style = stroke)
            }
            CraftIcon.BOOK -> {
                drawRoundRect(tint, Offset(w * 0.18f, h * 0.14f), Size(w * 0.64f, h * 0.72f), CornerRadius(w * 0.08f), style = stroke)
                drawLine(tint, Offset(w * 0.34f, h * 0.16f), Offset(w * 0.34f, h * 0.84f), strokeWidth = sw * 0.9f)
                drawLine(tint, Offset(w * 0.46f, h * 0.36f), Offset(w * 0.70f, h * 0.36f), strokeWidth = sw * 0.85f, cap = StrokeCap.Round)
                drawLine(tint, Offset(w * 0.46f, h * 0.52f), Offset(w * 0.66f, h * 0.52f), strokeWidth = sw * 0.85f, cap = StrokeCap.Round)
            }
            CraftIcon.SUN -> {
                drawCircle(tint, radius = w * 0.20f, center = Offset(w * 0.50f, h * 0.50f), style = stroke)
                val dirs = listOf(0f to -1f, 0f to 1f, -1f to 0f, 1f to 0f, -0.7f to -0.7f, 0.7f to -0.7f, -0.7f to 0.7f, 0.7f to 0.7f)
                dirs.forEach { (dx, dy) ->
                    drawLine(tint, Offset(w * 0.50f + dx * w * 0.30f, h * 0.50f + dy * h * 0.30f), Offset(w * 0.50f + dx * w * 0.40f, h * 0.50f + dy * h * 0.40f), strokeWidth = sw * 0.9f, cap = StrokeCap.Round)
                }
            }
            CraftIcon.MOON -> {
                val p = Path().apply {
                    moveTo(w * 0.66f, h * 0.20f)
                    cubicTo(w * 0.42f, h * 0.22f, w * 0.24f, h * 0.42f, w * 0.28f, h * 0.64f)
                    cubicTo(w * 0.32f, h * 0.82f, w * 0.58f, h * 0.88f, w * 0.76f, h * 0.72f)
                    cubicTo(w * 0.54f, h * 0.74f, w * 0.42f, h * 0.52f, w * 0.56f, h * 0.32f)
                    cubicTo(w * 0.59f, h * 0.27f, w * 0.62f, h * 0.23f, w * 0.66f, h * 0.20f)
                    close()
                }
                drawPath(p, tint, style = stroke)
            }
            CraftIcon.SETTINGS -> {
                drawCircle(tint, radius = w * 0.16f, center = Offset(w * 0.50f, h * 0.50f), style = stroke)
                drawCircle(tint, radius = w * 0.33f, center = Offset(w * 0.50f, h * 0.50f), style = stroke)
                val dirs = listOf(0f to -1f, 0f to 1f, -1f to 0f, 1f to 0f)
                dirs.forEach { (dx, dy) ->
                    drawLine(tint, Offset(w * 0.50f + dx * w * 0.33f, h * 0.50f + dy * h * 0.33f), Offset(w * 0.50f + dx * w * 0.44f, h * 0.50f + dy * h * 0.44f), strokeWidth = sw, cap = StrokeCap.Round)
                }
            }
            CraftIcon.HELP -> {
                drawCircle(tint, radius = w * 0.38f, center = Offset(w * 0.50f, h * 0.50f), style = stroke)
                val p = Path().apply {
                    moveTo(w * 0.40f, h * 0.38f)
                    cubicTo(w * 0.40f, h * 0.28f, w * 0.60f, h * 0.28f, w * 0.60f, h * 0.40f)
                    cubicTo(w * 0.60f, h * 0.48f, w * 0.50f, h * 0.50f, w * 0.50f, h * 0.58f)
                }
                drawPath(p, tint, style = stroke)
                drawCircle(tint, radius = sw * 0.65f, center = Offset(w * 0.50f, h * 0.70f))
            }
            CraftIcon.COPY -> {
                drawRoundRect(tint, Offset(w * 0.34f, h * 0.32f), Size(w * 0.50f, h * 0.54f), CornerRadius(w * 0.08f), style = stroke)
                val p = Path().apply {
                    moveTo(w * 0.26f, h * 0.66f)
                    lineTo(w * 0.18f, h * 0.66f)
                    lineTo(w * 0.18f, h * 0.16f)
                    lineTo(w * 0.64f, h * 0.16f)
                    lineTo(w * 0.64f, h * 0.24f)
                }
                drawPath(p, tint, style = stroke)
            }
            CraftIcon.PASTE -> {
                drawRoundRect(tint, Offset(w * 0.20f, h * 0.24f), Size(w * 0.60f, h * 0.62f), CornerRadius(w * 0.08f), style = stroke)
                drawRoundRect(tint, Offset(w * 0.36f, h * 0.14f), Size(w * 0.28f, h * 0.16f), CornerRadius(w * 0.04f), style = stroke)
            }
            CraftIcon.UNDO -> {
                val p = Path().apply {
                    moveTo(w * 0.36f, h * 0.26f)
                    lineTo(w * 0.18f, h * 0.42f)
                    lineTo(w * 0.36f, h * 0.58f)
                }
                drawPath(p, tint, style = stroke)
                val arc = Path().apply {
                    moveTo(w * 0.20f, h * 0.42f)
                    lineTo(w * 0.62f, h * 0.42f)
                    cubicTo(w * 0.82f, h * 0.42f, w * 0.82f, h * 0.74f, w * 0.60f, h * 0.74f)
                    lineTo(w * 0.36f, h * 0.74f)
                }
                drawPath(arc, tint, style = stroke)
            }
            CraftIcon.REDO -> {
                val p = Path().apply {
                    moveTo(w * 0.64f, h * 0.26f)
                    lineTo(w * 0.82f, h * 0.42f)
                    lineTo(w * 0.64f, h * 0.58f)
                }
                drawPath(p, tint, style = stroke)
                val arc = Path().apply {
                    moveTo(w * 0.80f, h * 0.42f)
                    lineTo(w * 0.38f, h * 0.42f)
                    cubicTo(w * 0.18f, h * 0.42f, w * 0.18f, h * 0.74f, w * 0.40f, h * 0.74f)
                    lineTo(w * 0.64f, h * 0.74f)
                }
                drawPath(arc, tint, style = stroke)
            }
            CraftIcon.CHECK -> {
                val p = Path().apply {
                    moveTo(w * 0.20f, h * 0.52f)
                    lineTo(w * 0.42f, h * 0.74f)
                    lineTo(w * 0.82f, h * 0.28f)
                }
                drawPath(p, tint, style = stroke)
            }
            CraftIcon.CLOSE -> {
                drawLine(tint, Offset(w * 0.24f, h * 0.24f), Offset(w * 0.76f, h * 0.76f), strokeWidth = sw, cap = StrokeCap.Round)
                drawLine(tint, Offset(w * 0.76f, h * 0.24f), Offset(w * 0.24f, h * 0.76f), strokeWidth = sw, cap = StrokeCap.Round)
            }
            CraftIcon.TRASH -> {
                drawLine(tint, Offset(w * 0.18f, h * 0.26f), Offset(w * 0.82f, h * 0.26f), strokeWidth = sw, cap = StrokeCap.Round)
                drawLine(tint, Offset(w * 0.38f, h * 0.16f), Offset(w * 0.62f, h * 0.16f), strokeWidth = sw, cap = StrokeCap.Round)
                val p = Path().apply {
                    moveTo(w * 0.26f, h * 0.28f)
                    lineTo(w * 0.30f, h * 0.82f)
                    lineTo(w * 0.70f, h * 0.82f)
                    lineTo(w * 0.74f, h * 0.28f)
                }
                drawPath(p, tint, style = stroke)
            }
            CraftIcon.EDIT -> {
                val p = Path().apply {
                    moveTo(w * 0.20f, h * 0.80f)
                    lineTo(w * 0.28f, h * 0.58f)
                    lineTo(w * 0.68f, h * 0.18f)
                    lineTo(w * 0.82f, h * 0.32f)
                    lineTo(w * 0.42f, h * 0.72f)
                    close()
                }
                drawPath(p, tint, style = stroke)
            }
            CraftIcon.SHARE -> {
                drawCircle(tint, radius = w * 0.10f, center = Offset(w * 0.72f, h * 0.24f), style = stroke)
                drawCircle(tint, radius = w * 0.10f, center = Offset(w * 0.28f, h * 0.50f), style = stroke)
                drawCircle(tint, radius = w * 0.10f, center = Offset(w * 0.72f, h * 0.76f), style = stroke)
                drawLine(tint, Offset(w * 0.37f, h * 0.45f), Offset(w * 0.63f, h * 0.29f), strokeWidth = sw * 0.9f)
                drawLine(tint, Offset(w * 0.37f, h * 0.55f), Offset(w * 0.63f, h * 0.71f), strokeWidth = sw * 0.9f)
            }
            CraftIcon.SEARCH -> {
                drawCircle(tint, radius = w * 0.26f, center = Offset(w * 0.44f, h * 0.44f), style = stroke)
                drawLine(tint, Offset(w * 0.64f, h * 0.64f), Offset(w * 0.84f, h * 0.84f), strokeWidth = sw, cap = StrokeCap.Round)
            }
            CraftIcon.WARNING -> {
                val p = Path().apply {
                    moveTo(w * 0.50f, h * 0.16f)
                    lineTo(w * 0.86f, h * 0.82f)
                    lineTo(w * 0.14f, h * 0.82f)
                    close()
                }
                drawPath(p, tint, style = stroke)
                drawLine(tint, Offset(w * 0.50f, h * 0.40f), Offset(w * 0.50f, h * 0.58f), strokeWidth = sw, cap = StrokeCap.Round)
                drawCircle(tint, radius = sw * 0.65f, center = Offset(w * 0.50f, h * 0.70f))
            }
            CraftIcon.SAFE_ZONE -> {
                val m = w * 0.16f
                val l = w * 0.20f
                drawLine(tint, Offset(m, m), Offset(m + l, m), sw, StrokeCap.Round)
                drawLine(tint, Offset(m, m), Offset(m, m + l), sw, StrokeCap.Round)
                drawLine(tint, Offset(w - m, m), Offset(w - m - l, m), sw, StrokeCap.Round)
                drawLine(tint, Offset(w - m, m), Offset(w - m, m + l), sw, StrokeCap.Round)
                drawLine(tint, Offset(m, h - m), Offset(m + l, h - m), sw, StrokeCap.Round)
                drawLine(tint, Offset(m, h - m), Offset(m, h - m - l), sw, StrokeCap.Round)
                drawLine(tint, Offset(w - m, h - m), Offset(w - m - l, h - m), sw, StrokeCap.Round)
                drawLine(tint, Offset(w - m, h - m), Offset(w - m, h - m - l), sw, StrokeCap.Round)
                drawRoundRect(tint.copy(alpha = 0.7f), Offset(w * 0.30f, h * 0.30f), Size(w * 0.40f, h * 0.40f), CornerRadius(w * 0.05f), style = Stroke(sw * 0.75f))
            }
            CraftIcon.EXPAND -> {
                drawLine(tint, Offset(w * 0.60f, h * 0.20f), Offset(w * 0.80f, h * 0.20f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.80f, h * 0.20f), Offset(w * 0.80f, h * 0.40f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.80f, h * 0.20f), Offset(w * 0.56f, h * 0.44f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.40f, h * 0.80f), Offset(w * 0.20f, h * 0.80f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.20f, h * 0.80f), Offset(w * 0.20f, h * 0.60f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.20f, h * 0.80f), Offset(w * 0.44f, h * 0.56f), sw, StrokeCap.Round)
            }
            CraftIcon.COLLAPSE -> {
                drawLine(tint, Offset(w * 0.56f, h * 0.26f), Offset(w * 0.56f, h * 0.44f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.56f, h * 0.44f), Offset(w * 0.74f, h * 0.44f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.80f, h * 0.20f), Offset(w * 0.56f, h * 0.44f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.44f, h * 0.74f), Offset(w * 0.44f, h * 0.56f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.44f, h * 0.56f), Offset(w * 0.26f, h * 0.56f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.20f, h * 0.80f), Offset(w * 0.44f, h * 0.56f), sw, StrokeCap.Round)
            }
            CraftIcon.PLUS -> {
                drawLine(tint, Offset(w * 0.50f, h * 0.22f), Offset(w * 0.50f, h * 0.78f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.22f, h * 0.50f), Offset(w * 0.78f, h * 0.50f), sw, StrokeCap.Round)
            }
            CraftIcon.DOWNLOAD -> {
                drawLine(tint, Offset(w * 0.50f, h * 0.18f), Offset(w * 0.50f, h * 0.64f), sw, StrokeCap.Round)
                val p = Path().apply {
                    moveTo(w * 0.30f, h * 0.48f)
                    lineTo(w * 0.50f, h * 0.68f)
                    lineTo(w * 0.70f, h * 0.48f)
                }
                drawPath(p, tint, style = stroke)
                drawLine(tint, Offset(w * 0.20f, h * 0.82f), Offset(w * 0.80f, h * 0.82f), sw, StrokeCap.Round)
            }
            CraftIcon.UPLOAD, CraftIcon.EXPORT -> {
                drawLine(tint, Offset(w * 0.50f, h * 0.66f), Offset(w * 0.50f, h * 0.20f), sw, StrokeCap.Round)
                val p = Path().apply {
                    moveTo(w * 0.30f, h * 0.38f)
                    lineTo(w * 0.50f, h * 0.18f)
                    lineTo(w * 0.70f, h * 0.38f)
                }
                drawPath(p, tint, style = stroke)
                drawLine(tint, Offset(w * 0.20f, h * 0.82f), Offset(w * 0.80f, h * 0.82f), sw, StrokeCap.Round)
            }
            CraftIcon.AUDIO_WAVE -> {
                val xs = listOf(0.18f, 0.34f, 0.50f, 0.66f, 0.82f)
                val hs = listOf(0.24f, 0.52f, 0.72f, 0.44f, 0.28f)
                xs.zip(hs).forEach { (xf, hf) ->
                    val top = h * (0.5f - hf * 0.5f)
                    drawLine(tint, Offset(w * xf, top), Offset(w * xf, top + h * hf), sw, StrokeCap.Round)
                }
            }
            CraftIcon.SLIDERS -> {
                listOf(0.26f to 0.38f, 0.50f to 0.68f, 0.74f to 0.32f).forEach { (yf, knobX) ->
                    drawLine(tint, Offset(w * 0.16f, h * yf), Offset(w * 0.84f, h * yf), sw * 0.85f, StrokeCap.Round)
                    drawCircle(tint, radius = w * 0.08f, center = Offset(w * knobX, h * yf))
                }
            }
            CraftIcon.TIMELINE -> {
                drawRoundRect(tint, Offset(w * 0.14f, h * 0.22f), Size(w * 0.42f, h * 0.14f), CornerRadius(w * 0.04f), style = stroke)
                drawRoundRect(tint, Offset(w * 0.32f, h * 0.44f), Size(w * 0.54f, h * 0.14f), CornerRadius(w * 0.04f), style = stroke)
                drawRoundRect(tint, Offset(w * 0.18f, h * 0.66f), Size(w * 0.36f, h * 0.14f), CornerRadius(w * 0.04f), style = stroke)
                drawLine(tint, Offset(w * 0.52f, h * 0.14f), Offset(w * 0.52f, h * 0.86f), sw * 0.85f, StrokeCap.Round)
            }
            CraftIcon.SUBTITLES -> {
                drawRoundRect(tint, Offset(w * 0.14f, h * 0.22f), Size(w * 0.72f, h * 0.56f), CornerRadius(w * 0.10f), style = stroke)
                drawLine(tint, Offset(w * 0.26f, h * 0.52f), Offset(w * 0.54f, h * 0.52f), sw * 0.9f, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.62f, h * 0.52f), Offset(w * 0.74f, h * 0.52f), sw * 0.9f, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.26f, h * 0.65f), Offset(w * 0.42f, h * 0.65f), sw * 0.9f, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.50f, h * 0.65f), Offset(w * 0.74f, h * 0.65f), sw * 0.9f, StrokeCap.Round)
            }
            CraftIcon.CAMERA -> {
                drawRoundRect(tint, Offset(w * 0.14f, h * 0.28f), Size(w * 0.72f, h * 0.52f), CornerRadius(w * 0.10f), style = stroke)
                drawLine(tint, Offset(w * 0.34f, h * 0.28f), Offset(w * 0.40f, h * 0.18f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.40f, h * 0.18f), Offset(w * 0.60f, h * 0.18f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.60f, h * 0.18f), Offset(w * 0.66f, h * 0.28f), sw, StrokeCap.Round)
                drawCircle(tint, radius = w * 0.14f, center = Offset(w * 0.50f, h * 0.54f), style = stroke)
            }
            CraftIcon.LAYERS -> {
                val top = Path().apply {
                    moveTo(w * 0.50f, h * 0.18f); lineTo(w * 0.84f, h * 0.36f)
                    lineTo(w * 0.50f, h * 0.54f); lineTo(w * 0.16f, h * 0.36f); close()
                }
                val mid = Path().apply {
                    moveTo(w * 0.16f, h * 0.54f); lineTo(w * 0.50f, h * 0.72f); lineTo(w * 0.84f, h * 0.54f)
                }
                val bot = Path().apply {
                    moveTo(w * 0.16f, h * 0.68f); lineTo(w * 0.50f, h * 0.86f); lineTo(w * 0.84f, h * 0.68f)
                }
                drawPath(top, tint, style = stroke)
                drawPath(mid, tint, style = stroke)
                drawPath(bot, tint, style = stroke)
            }
            CraftIcon.ARROW_LEFT -> {
                val p = Path().apply {
                    moveTo(w * 0.58f, h * 0.22f)
                    lineTo(w * 0.28f, h * 0.50f)
                    lineTo(w * 0.58f, h * 0.78f)
                }
                drawPath(p, tint, style = stroke)
            }
            CraftIcon.CHEVRON_RIGHT -> {
                val p = Path().apply {
                    moveTo(w * 0.38f, h * 0.24f)
                    lineTo(w * 0.66f, h * 0.50f)
                    lineTo(w * 0.38f, h * 0.76f)
                }
                drawPath(p, tint, style = stroke)
            }
            CraftIcon.SHIELD_OK -> {
                val p = Path().apply {
                    moveTo(w * 0.50f, h * 0.14f)
                    lineTo(w * 0.80f, h * 0.26f)
                    lineTo(w * 0.80f, h * 0.52f)
                    cubicTo(w * 0.80f, h * 0.70f, w * 0.64f, h * 0.80f, w * 0.50f, h * 0.86f)
                    cubicTo(w * 0.36f, h * 0.80f, w * 0.20f, h * 0.70f, w * 0.20f, h * 0.52f)
                    lineTo(w * 0.20f, h * 0.26f)
                    close()
                }
                drawPath(p, tint, style = stroke)
                val chk = Path().apply {
                    moveTo(w * 0.36f, h * 0.50f)
                    lineTo(w * 0.46f, h * 0.60f)
                    lineTo(w * 0.66f, h * 0.40f)
                }
                drawPath(chk, tint, style = stroke)
            }
            CraftIcon.LOCK -> {
                drawRoundRect(
                    color = tint,
                    topLeft = Offset(w * 0.22f, h * 0.44f),
                    size = Size(w * 0.56f, h * 0.42f),
                    cornerRadius = CornerRadius(w * 0.10f),
                    style = stroke
                )
                val shackle = Path().apply {
                    moveTo(w * 0.34f, h * 0.44f)
                    lineTo(w * 0.34f, h * 0.30f)
                    cubicTo(w * 0.34f, h * 0.16f, w * 0.66f, h * 0.16f, w * 0.66f, h * 0.30f)
                    lineTo(w * 0.66f, h * 0.44f)
                }
                drawPath(shackle, tint, style = stroke)
                drawCircle(tint, radius = sw * 0.7f, center = Offset(w * 0.50f, h * 0.64f))
            }
            CraftIcon.GLOBE -> {
                drawCircle(tint, radius = w * 0.36f, center = Offset(w * 0.50f, h * 0.50f), style = stroke)
                drawLine(tint, Offset(w * 0.15f, h * 0.50f), Offset(w * 0.85f, h * 0.50f), sw * 0.85f, StrokeCap.Round)
                val meridian = Path().apply {
                    moveTo(w * 0.50f, h * 0.14f)
                    cubicTo(w * 0.32f, h * 0.32f, w * 0.32f, h * 0.68f, w * 0.50f, h * 0.86f)
                    moveTo(w * 0.50f, h * 0.14f)
                    cubicTo(w * 0.68f, h * 0.32f, w * 0.68f, h * 0.68f, w * 0.50f, h * 0.86f)
                }
                drawPath(meridian, tint, style = stroke)
            }
            CraftIcon.KEY -> {
                drawCircle(tint, radius = w * 0.18f, center = Offset(w * 0.34f, h * 0.50f), style = stroke)
                drawLine(tint, Offset(w * 0.52f, h * 0.50f), Offset(w * 0.84f, h * 0.50f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.70f, h * 0.50f), Offset(w * 0.70f, h * 0.66f), sw, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.82f, h * 0.50f), Offset(w * 0.82f, h * 0.68f), sw, StrokeCap.Round)
            }
            CraftIcon.EYE -> {
                val eye = Path().apply {
                    moveTo(w * 0.14f, h * 0.50f)
                    cubicTo(w * 0.32f, h * 0.24f, w * 0.68f, h * 0.24f, w * 0.86f, h * 0.50f)
                    cubicTo(w * 0.68f, h * 0.76f, w * 0.32f, h * 0.76f, w * 0.14f, h * 0.50f)
                    close()
                }
                drawPath(eye, tint, style = stroke)
                drawCircle(tint, radius = w * 0.10f, center = Offset(w * 0.50f, h * 0.50f), style = stroke)
            }
            CraftIcon.EYE_OFF -> {
                val eye = Path().apply {
                    moveTo(w * 0.14f, h * 0.50f)
                    cubicTo(w * 0.32f, h * 0.26f, w * 0.68f, h * 0.26f, w * 0.86f, h * 0.50f)
                    cubicTo(w * 0.68f, h * 0.74f, w * 0.32f, h * 0.74f, w * 0.14f, h * 0.50f)
                    close()
                }
                drawPath(eye, tint, style = stroke)
                drawLine(tint, Offset(w * 0.20f, h * 0.80f), Offset(w * 0.80f, h * 0.20f), sw, StrokeCap.Round)
            }
            CraftIcon.DATABASE -> {
                drawRoundRect(tint, Offset(w * 0.20f, h * 0.18f), Size(w * 0.60f, h * 0.18f), CornerRadius(w * 0.08f), style = stroke)
                drawRoundRect(tint, Offset(w * 0.20f, h * 0.42f), Size(w * 0.60f, h * 0.18f), CornerRadius(w * 0.08f), style = stroke)
                drawRoundRect(tint, Offset(w * 0.20f, h * 0.66f), Size(w * 0.60f, h * 0.18f), CornerRadius(w * 0.08f), style = stroke)
            }
            CraftIcon.GRID -> {
                drawRoundRect(tint, Offset(w * 0.16f, h * 0.16f), Size(w * 0.68f, h * 0.68f), CornerRadius(w * 0.08f), style = stroke)
                drawLine(tint, Offset(w * 0.39f, h * 0.16f), Offset(w * 0.39f, h * 0.84f), sw * 0.8f)
                drawLine(tint, Offset(w * 0.61f, h * 0.16f), Offset(w * 0.61f, h * 0.84f), sw * 0.8f)
                drawLine(tint, Offset(w * 0.16f, h * 0.39f), Offset(w * 0.84f, h * 0.39f), sw * 0.8f)
                drawLine(tint, Offset(w * 0.16f, h * 0.61f), Offset(w * 0.84f, h * 0.61f), sw * 0.8f)
            }
            CraftIcon.FIT_FILL -> {
                drawRoundRect(tint, Offset(w * 0.14f, h * 0.22f), Size(w * 0.72f, h * 0.56f), CornerRadius(w * 0.08f), style = stroke)
                drawRoundRect(tint.copy(alpha = 0.6f), Offset(w * 0.28f, h * 0.34f), Size(w * 0.44f, h * 0.32f), CornerRadius(w * 0.04f), style = Stroke(sw * 0.75f))
            }
        }
    }
}
