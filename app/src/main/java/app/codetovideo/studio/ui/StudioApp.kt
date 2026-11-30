package app.codetovideo.studio.ui

import android.content.Intent
import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.widget.MediaController
import android.widget.Toast
import android.widget.VideoView
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.activity.result.contract.ActivityResultContracts.OpenDocument
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.ai.MasterPromptV21
import app.codetovideo.studio.ai.MasterPromptV30
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.PropType
import app.codetovideo.studio.core.StudioMetadata
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.core.StudioSubtitleConfig
import app.codetovideo.studio.core.StudioTemplatesV21
import app.codetovideo.studio.core.StudioTemplatesV30
import app.codetovideo.studio.render.AudioAuditionPlayer
import app.codetovideo.studio.render.ProceduralAudioEngine
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.render.WebCanvasRuntime
import app.codetovideo.studio.storage.GalleryRepository
import app.codetovideo.studio.storage.GalleryVideo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.abs
import kotlin.math.roundToInt

private enum class StudioTab(val label: String) {
    EDITOR("Editor"),
    RENDER("Render"),
    GALLERY("Galeri"),
    PROJECTS("Simpan"),
    DOCS("Docs")
}

private data class GlassPalette(
    val isLight: Boolean,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val accent: Color,
    val iosBlue: Color,
    val iosGreen: Color,
    val panelTop: Color,
    val panelMid: Color,
    val panelBot: Color,
    val borderTop: Color,
    val borderMid: Color,
    val borderBot: Color,
    val wellBg: Color,
    val dockTop: Color,
    val dockBot: Color,
    val dialogBg: Color
)

private fun glassPalette(light: Boolean): GlassPalette = if (light) {
    GlassPalette(
        isLight = true,
        textPrimary = Color(0xFF0E141D),
        textSecondary = Color(0xFF475569),
        textMuted = Color(0xFF748296),
        accent = Color(0xFF0A84FF),
        iosBlue = Color(0xFF007AFF),
        iosGreen = Color(0xFF34C759),
        panelTop = Color(0xDCFFFFFF),
        panelMid = Color(0xB8F7FAFF),
        panelBot = Color(0xCEFFFFFF),
        borderTop = Color(0xFFFFFFFF),
        borderMid = Color(0x381D3557),
        borderBot = Color(0xE0FFFFFF),
        wellBg = Color(0xADFFFFFF),
        dockTop = Color(0xE6F8FBFF),
        dockBot = Color(0xF0EAF1F9),
        dialogBg = Color(0xFFF4F7FC)
    )
} else {
    GlassPalette(
        isLight = false,
        textPrimary = Color(0xFFF6F8FB),
        textSecondary = Color(0xFFA7B3C4),
        textMuted = Color(0xFF727F92),
        accent = Color(0xFFE9EFF6),
        iosBlue = Color(0xFF4AA3FF),
        iosGreen = Color(0xFF32D74B),
        panelTop = Color(0x28FFFFFF),
        panelMid = Color(0x11FFFFFF),
        panelBot = Color(0x1AFFFFFF),
        borderTop = Color(0x70FFFFFF),
        borderMid = Color(0x2892C5FF),
        borderBot = Color(0x42FFFFFF),
        wellBg = Color(0x8805070C),
        dockTop = Color(0xDC1A212E),
        dockBot = Color(0xEE0D1119),
        dialogBg = Color(0xFF151B26)
    )
}

@Composable
private fun LiquidGlassBackdrop(light: Boolean) {
    val modifier = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        Modifier
            .fillMaxSize()
            .graphicsLayer {
                renderEffect = android.graphics.RenderEffect
                    .createBlurEffect(28f, 28f, android.graphics.Shader.TileMode.CLAMP)
                    .asComposeRenderEffect()
            }
    } else {
        Modifier.fillMaxSize()
    }
    Canvas(modifier = modifier) {
        if (light) {
            drawRect(Brush.verticalGradient(listOf(Color(0xFFEEF3FA), Color(0xFFE4ECF6), Color(0xFFEEF2F8))))
            drawCircle(
                brush = Brush.radialGradient(
                    listOf(Color(0x70A4D0FF), Color(0x26CBE4FF), Color.Transparent),
                    center = Offset(size.width * 0.85f, size.height * 0.14f),
                    radius = size.minDimension * 0.88f
                ),
                radius = size.minDimension * 0.88f,
                center = Offset(size.width * 0.85f, size.height * 0.14f)
            )
            drawCircle(
                brush = Brush.radialGradient(
                    listOf(Color(0x55D4C2F8), Color(0x1AEAE4FB), Color.Transparent),
                    center = Offset(size.width * 0.12f, size.height * 0.78f),
                    radius = size.minDimension * 0.85f
                ),
                radius = size.minDimension * 0.85f,
                center = Offset(size.width * 0.12f, size.height * 0.78f)
            )
        } else {
            drawRect(Brush.verticalGradient(listOf(Color(0xFF090C12), Color(0xFF0E141F), Color(0xFF06080D))))
            drawCircle(
                brush = Brush.radialGradient(
                    listOf(Color(0x42D5E4F7), Color(0x147AA4D6), Color.Transparent),
                    center = Offset(size.width * 0.86f, size.height * 0.12f),
                    radius = size.minDimension * 0.86f
                ),
                radius = size.minDimension * 0.86f,
                center = Offset(size.width * 0.86f, size.height * 0.12f)
            )
            drawCircle(
                brush = Brush.radialGradient(
                    listOf(Color(0x327BA6D8), Color(0x0E4A6588), Color.Transparent),
                    center = Offset(size.width * 0.12f, size.height * 0.82f),
                    radius = size.minDimension * 0.82f
                ),
                radius = size.minDimension * 0.82f,
                center = Offset(size.width * 0.12f, size.height * 0.82f)
            )
        }
    }
}

@Composable
private fun GlassPanel(
    pal: GlassPalette,
    modifier: Modifier = Modifier,
    cornerRadius: Int = 26,
    content: @Composable ColumnScope.() -> Unit
) {
    val shape = RoundedCornerShape(cornerRadius.dp)
    Box(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(Brush.verticalGradient(listOf(pal.panelTop, pal.panelMid, pal.panelBot)))
            .border(
                width = 1.dp,
                brush = Brush.linearGradient(listOf(pal.borderTop, pal.borderMid, pal.borderBot)),
                shape = shape
            )
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            content = content
        )
    }
}

@Composable
private fun GlassPrimaryButton(
    text: String,
    pal: GlassPalette,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val sc by animateFloatAsState(if (pressed) 0.96f else 1f, spring(0.65f, 520f), label = "btn_sc")
    val shape = RoundedCornerShape(50)
    val bg = when {
        !enabled -> Brush.verticalGradient(listOf(Color(0x30888888), Color(0x20888888)))
        pal.isLight -> Brush.verticalGradient(listOf(Color(0xFF1F2733), Color(0xFF0C1016)))
        else -> Brush.verticalGradient(listOf(Color(0xFFFFFFFF), Color(0xFFD6DEE8)))
    }
    Box(
        modifier = modifier
            .height(46.dp)
            .scale(sc)
            .clip(shape)
            .background(bg)
            .border(1.dp, if (pal.isLight) Color(0x44FFFFFF) else Color(0xAAFFFFFF), shape)
            .clickable(interactionSource = interaction, indication = null, enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            color = when {
                !enabled -> pal.textMuted
                pal.isLight -> Color.White
                else -> Color(0xFF0B0F15)
            },
            fontWeight = FontWeight.SemiBold,
            fontSize = 13.sp
        )
    }
}

@Composable
private fun GlassSecondaryButton(
    text: String,
    pal: GlassPalette,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val sc by animateFloatAsState(if (pressed) 0.96f else 1f, spring(0.65f, 520f), label = "sec_sc")
    val shape = RoundedCornerShape(50)
    Box(
        modifier = modifier
            .height(44.dp)
            .scale(sc)
            .clip(shape)
            .background(Brush.verticalGradient(listOf(pal.panelTop, pal.panelMid, pal.panelBot)))
            .border(1.dp, Brush.linearGradient(listOf(pal.borderTop, pal.borderMid, pal.borderBot)), shape)
            .clickable(interactionSource = interaction, indication = null, enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            color = if (enabled) pal.textPrimary else pal.textMuted,
            fontWeight = FontWeight.Medium,
            fontSize = 12.sp
        )
    }
}

@Composable
private fun GlassMiniPill(label: String, pal: GlassPalette, onClick: () -> Unit) {
    val shape = RoundedCornerShape(50)
    Box(
        modifier = Modifier
            .clip(shape)
            .background(if (pal.isLight) Color(0xD8FFFFFF) else Color(0x24FFFFFF))
            .border(1.dp, if (pal.isLight) Color(0x401D3557) else Color(0x42FFFFFF), shape)
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(label, color = pal.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.Medium)
    }
}

@Composable
private fun LiquidGlassSwitch(
    checked: Boolean,
    pal: GlassPalette,
    onCheckedChange: (Boolean) -> Unit
) {
    val haptic = LocalHapticFeedback.current
    var pressed by remember { mutableStateOf(false) }
    val trackCol by animateColorAsState(
        targetValue = if (checked) pal.iosGreen else (if (pal.isLight) Color(0x2A101828) else Color(0x32FFFFFF)),
        animationSpec = tween(220),
        label = "sw_track"
    )
    val thumbOffset by animateDpAsState(
        targetValue = if (checked) 24.dp else 2.dp,
        animationSpec = spring(dampingRatio = 0.68f, stiffness = 460f),
        label = "sw_pos"
    )
    val thumbW by animateDpAsState(if (pressed) 34.dp else 28.dp, spring(0.65f, 520f), label = "sw_w")
    val thumbH by animateDpAsState(if (pressed) 28.dp else 24.dp, spring(0.65f, 520f), label = "sw_h")
    val shape = RoundedCornerShape(50)

    Box(
        modifier = Modifier
            .width(56.dp)
            .height(30.dp)
            .clip(shape)
            .background(trackCol)
            .border(1.dp, if (checked) Color(0x66FFFFFF) else pal.borderMid, shape)
            .pointerInput(checked) {
                detectTapGestures(
                    onPress = { pressed = true; tryAwaitRelease(); pressed = false },
                    onTap = { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onCheckedChange(!checked) }
                )
            },
        contentAlignment = Alignment.CenterStart
    ) {
        val adjX = if (pressed && checked) (thumbOffset - 6.dp).coerceAtLeast(2.dp) else thumbOffset
        Box(
            modifier = Modifier
                .offset(x = adjX)
                .width(thumbW)
                .height(thumbH)
                .clip(shape)
                .background(
                    if (pressed) Brush.verticalGradient(listOf(Color(0x99FFFFFF), Color(0x40FFFFFF), Color(0x78FFFFFF)))
                    else Brush.verticalGradient(listOf(Color(0xFFFFFFFF), Color(0xFFE8EEF5)))
                )
                .border(1.dp, Brush.linearGradient(listOf(Color(0xEEFFFFFF), Color(0x55A4D4FF), Color(0xBBFFFFFF))), shape)
        )
    }
}

@Composable
private fun LiquidGlassSlider(
    value: Float,
    onValueChange: (Float) -> Unit,
    valueRange: ClosedFloatingPointRange<Float>,
    pal: GlassPalette,
    modifier: Modifier = Modifier
) {
    val latestOnChange by rememberUpdatedState(onValueChange)
    val span = (valueRange.endInclusive - valueRange.start).coerceAtLeast(0.0001f)
    val frac = ((value - valueRange.start) / span).coerceIn(0f, 1f)
    var dragging by remember { mutableStateOf(false) }

    val thumbW by animateDpAsState(if (dragging) 38.dp else 30.dp, spring(0.65f, 460f), label = "sl_w")
    val thumbH by animateDpAsState(if (dragging) 24.dp else 20.dp, spring(0.65f, 460f), label = "sl_h")

    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .height(34.dp)
            .pointerInput(valueRange) {
                detectTapGestures { pos ->
                    val u = (pos.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                    latestOnChange(valueRange.start + u * span)
                }
            }
            .pointerInput(valueRange) {
                detectHorizontalDragGestures(
                    onDragStart = { pos ->
                        dragging = true
                        val u = (pos.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                        latestOnChange(valueRange.start + u * span)
                    },
                    onDragEnd = { dragging = false },
                    onDragCancel = { dragging = false },
                    onHorizontalDrag = { change, _ ->
                        change.consume()
                        val u = (change.position.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                        latestOnChange(valueRange.start + u * span)
                    }
                )
            },
        contentAlignment = Alignment.CenterStart
    ) {
        val trackShape = RoundedCornerShape(50)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(trackShape)
                .background(if (pal.isLight) Color(0x28101828) else Color(0x2EFFFFFF))
        )
        Box(
            modifier = Modifier
                .fillMaxWidth(frac.coerceAtLeast(0.02f))
                .height(6.dp)
                .clip(trackShape)
                .background(if (pal.isLight) pal.iosBlue else Color.White)
        )
        val travel = (maxWidth - thumbW).coerceAtLeast(0.dp)
        val xPos = travel * frac
        Box(
            modifier = Modifier
                .offset(x = xPos)
                .width(thumbW)
                .height(thumbH)
                .clip(trackShape)
                .background(
                    if (dragging) Brush.verticalGradient(listOf(Color(0x90FFFFFF), Color(0x36FFFFFF), Color(0x70FFFFFF)))
                    else Brush.verticalGradient(listOf(Color(0xF5FFFFFF), Color(0xD8E7EEF7)))
                )
                .border(1.dp, Brush.linearGradient(listOf(Color(0xFFFFFFFF), Color(0x6692CCFF), Color(0xCCFFFFFF))), trackShape)
        )
    }
}

@Composable
private fun GlassSegmentBar(
    title: String,
    options: List<String>,
    selected: String,
    pal: GlassPalette,
    onSelect: (String) -> Unit
) {
    val haptic = LocalHapticFeedback.current
    val latestSelect by rememberUpdatedState(onSelect)
    val selectedIdx = options.indexOf(selected).coerceAtLeast(0)
    var dragging by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
        Text(title, color = pal.textSecondary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
        val trackShape = RoundedCornerShape(50)
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .height(40.dp)
                .clip(trackShape)
                .background(if (pal.isLight) Color(0x1E15243A) else pal.wellBg)
                .border(1.dp, pal.borderMid, trackShape)
                .padding(3.dp)
                .pointerInput(options) {
                    detectHorizontalDragGestures(
                        onDragStart = { dragging = true },
                        onDragEnd = { dragging = false },
                        onDragCancel = { dragging = false },
                        onHorizontalDrag = { change, _ ->
                            change.consume()
                            val idx = ((change.position.x / size.width.coerceAtLeast(1)) * options.size)
                                .toInt().coerceIn(0, options.lastIndex)
                            if (options[idx] != selected) {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                latestSelect(options[idx])
                            }
                        }
                    )
                }
        ) {
            val itemW = maxWidth / options.size.coerceAtLeast(1)
            val indicatorX by animateDpAsState(itemW * selectedIdx, spring(0.72f, 430f), label = "seg_x")
            val lensScale by animateFloatAsState(if (dragging) 1.04f else 1f, spring(0.6f, 420f), label = "seg_sc")
            val pillShape = RoundedCornerShape(50)

            Box(
                modifier = Modifier
                    .offset(x = indicatorX)
                    .width(itemW)
                    .fillMaxHeight()
                    .scale(lensScale)
                    .clip(pillShape)
                    .background(
                        if (pal.isLight) Brush.verticalGradient(listOf(Color(0xFFFFFFFF), Color(0xF2F3F7FC)))
                        else Brush.verticalGradient(listOf(Color(0x64FFFFFF), Color(0x28FFFFFF), Color(0x46FFFFFF)))
                    )
                    .border(1.dp, Brush.linearGradient(listOf(Color(0xDDFFFFFF), Color(0x4891C8FF), Color(0x99FFFFFF))), pillShape)
            )
            Row(modifier = Modifier.fillMaxSize()) {
                options.forEachIndexed { idx, opt ->
                    val isSel = idx == selectedIdx
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                                onClick = { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onSelect(opt) }
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = opt,
                            color = if (isSel) pal.textPrimary else pal.textSecondary,
                            fontSize = 11.sp,
                            fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AppBrandLogo(modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(12.dp)
    Box(
        modifier = modifier
            .size(38.dp)
            .clip(shape)
            .background(Brush.linearGradient(listOf(Color(0xFFECEFF3), Color(0xFFA7B0BA), Color(0xFF4F5762))))
            .border(1.dp, Color(0xBBFFFFFF), shape),
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.size(26.dp)) {
            val w = size.width; val h = size.height
            val leaf = Path().apply {
                moveTo(w * 0.52f, h * 0.24f)
                cubicTo(w * 0.51f, h * 0.12f, w * 0.62f, h * 0.04f, w * 0.72f, h * 0.04f)
                cubicTo(w * 0.73f, h * 0.15f, w * 0.63f, h * 0.24f, w * 0.52f, h * 0.24f)
                close()
            }
            drawPath(leaf, color = Color.White)
            val apple = Path().apply {
                moveTo(w * 0.76f, h * 0.55f)
                cubicTo(w * 0.76f, h * 0.44f, w * 0.85f, h * 0.39f, w * 0.86f, h * 0.38f)
                cubicTo(w * 0.80f, h * 0.30f, w * 0.71f, h * 0.29f, w * 0.68f, h * 0.29f)
                cubicTo(w * 0.60f, h * 0.28f, w * 0.53f, h * 0.33f, w * 0.50f, h * 0.33f)
                cubicTo(w * 0.46f, h * 0.33f, w * 0.41f, h * 0.29f, w * 0.35f, h * 0.29f)
                cubicTo(w * 0.27f, h * 0.29f, w * 0.20f, h * 0.34f, w * 0.16f, h * 0.41f)
                cubicTo(w * 0.08f, h * 0.55f, w * 0.14f, h * 0.76f, w * 0.22f, h * 0.87f)
                cubicTo(w * 0.26f, h * 0.93f, w * 0.31f, h * 0.98f, w * 0.37f, h * 0.98f)
                cubicTo(w * 0.43f, h * 0.98f, w * 0.45f, h * 0.94f, w * 0.52f, h * 0.94f)
                cubicTo(w * 0.59f, h * 0.94f, w * 0.61f, h * 0.98f, w * 0.68f, h * 0.98f)
                cubicTo(w * 0.74f, h * 0.98f, w * 0.79f, h * 0.92f, w * 0.83f, h * 0.87f)
                cubicTo(w * 0.88f, h * 0.80f, w * 0.90f, h * 0.74f, w * 0.90f, h * 0.73f)
                cubicTo(w * 0.90f, h * 0.73f, w * 0.76f, h * 0.68f, w * 0.76f, h * 0.55f)
                close()
            }
            drawPath(apple, brush = Brush.verticalGradient(listOf(Color.White, Color(0xFFD5DCE4))))
            val play = Path().apply {
                moveTo(w * 0.45f, h * 0.54f); lineTo(w * 0.61f, h * 0.63f); lineTo(w * 0.45f, h * 0.72f); close()
            }
            drawPath(play, color = Color(0xFF47505C))
        }
    }
}

@Composable
private fun IosTabIcon(tab: StudioTab, active: Boolean, pal: GlassPalette) {
    val tint = if (active) (if (pal.isLight) pal.iosBlue else Color.White) else pal.textSecondary
    val iconScale by animateFloatAsState(if (active) 1.12f else 0.96f, spring(0.55f, 420f), label = "ic_sc")
    Canvas(modifier = Modifier.size(20.dp).scale(iconScale)) {
        val w = size.width; val h = size.height
        val sw = if (active) 2.15.dp.toPx() else 1.65.dp.toPx()
        val stroke = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round)
        when (tab) {
            StudioTab.EDITOR -> {
                val left = Path().apply { moveTo(w * 0.36f, h * 0.24f); lineTo(w * 0.14f, h * 0.50f); lineTo(w * 0.36f, h * 0.76f) }
                val right = Path().apply { moveTo(w * 0.64f, h * 0.24f); lineTo(w * 0.86f, h * 0.50f); lineTo(w * 0.64f, h * 0.76f) }
                drawPath(left, tint, style = stroke); drawPath(right, tint, style = stroke)
                drawLine(tint, Offset(w * 0.56f, h * 0.20f), Offset(w * 0.44f, h * 0.80f), strokeWidth = sw, cap = StrokeCap.Round)
            }
            StudioTab.RENDER -> {
                drawCircle(tint, radius = w * 0.42f, style = stroke)
                val tri = Path().apply { moveTo(w * 0.42f, h * 0.34f); lineTo(w * 0.68f, h * 0.50f); lineTo(w * 0.42f, h * 0.66f); close() }
                drawPath(tri, tint)
            }
            StudioTab.GALLERY -> {
                val r = CornerRadius(3.5.dp.toPx())
                drawRoundRect(tint, Offset(w * 0.12f, h * 0.14f), Size(w * 0.76f, h * 0.72f), r, style = stroke)
                val hill = Path().apply {
                    moveTo(w * 0.18f, h * 0.72f); lineTo(w * 0.42f, h * 0.46f); lineTo(w * 0.60f, h * 0.64f)
                    lineTo(w * 0.72f, h * 0.52f); lineTo(w * 0.84f, h * 0.72f)
                }
                drawPath(hill, tint, style = stroke)
                drawCircle(tint, radius = w * 0.06f, center = Offset(w * 0.68f, h * 0.34f))
            }
            StudioTab.PROJECTS -> {
                val folder = Path().apply {
                    moveTo(w * 0.12f, h * 0.26f); lineTo(w * 0.40f, h * 0.26f); lineTo(w * 0.50f, h * 0.36f)
                    lineTo(w * 0.88f, h * 0.36f); lineTo(w * 0.88f, h * 0.78f); lineTo(w * 0.12f, h * 0.78f); close()
                }
                drawPath(folder, tint, style = stroke)
            }
            StudioTab.DOCS -> {
                val r = CornerRadius(3.dp.toPx())
                drawRoundRect(tint, Offset(w * 0.18f, h * 0.12f), Size(w * 0.64f, h * 0.76f), r, style = stroke)
                drawLine(tint, Offset(w * 0.32f, h * 0.36f), Offset(w * 0.68f, h * 0.36f), strokeWidth = sw, cap = StrokeCap.Round)
                drawLine(tint, Offset(w * 0.32f, h * 0.54f), Offset(w * 0.68f, h * 0.54f), strokeWidth = sw, cap = StrokeCap.Round)
                drawLine(tint, Offset(w * 0.32f, h * 0.72f), Offset(w * 0.56f, h * 0.72f), strokeWidth = sw, cap = StrokeCap.Round)
            }
        }
    }
}

@Composable
private fun FloatingLiquidGlassDockRow(
    selectedTab: StudioTab,
    pal: GlassPalette,
    onSelect: (StudioTab) -> Unit,
    onOrbClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tabs = StudioTab.entries
    val selectedIdx = tabs.indexOf(selectedTab).coerceAtLeast(0)
    val haptic = LocalHapticFeedback.current
    val density = LocalDensity.current
    val latestSelect by rememberUpdatedState(onSelect)

    var isDragging by remember { mutableStateOf(false) }
    var dragFrac by remember { mutableFloatStateOf(selectedIdx.toFloat()) }
    var dragVel by remember { mutableFloatStateOf(0f) }

    val animatedFrac by animateFloatAsState(
        targetValue = if (isDragging) dragFrac else selectedIdx.toFloat(),
        animationSpec = if (isDragging) spring(0.85f, 900f) else spring(0.64f, 350f),
        label = "dock_frac"
    )
    val lensInflate by animateFloatAsState(if (isDragging) 1.12f else 1.0f, spring(0.58f, 400f), label = "dock_inflate")
    val stretchX by animateFloatAsState(if (isDragging) (1f + (abs(dragVel) * 0.008f).coerceAtMost(0.16f)) else 1f, spring(0.62f, 460f), label = "dock_stretch")
    val dockShape = RoundedCornerShape(34.dp)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        BoxWithConstraints(
            modifier = Modifier
                .weight(1f)
                .height(64.dp)
                .clip(dockShape)
                .background(Brush.verticalGradient(listOf(pal.dockTop, pal.dockBot)))
                .border(1.dp, Brush.linearGradient(listOf(pal.borderTop, pal.borderMid, pal.borderBot)), dockShape)
                .padding(5.dp)
                .pointerInput(tabs.size) {
                    detectHorizontalDragGestures(
                        onDragStart = { pos ->
                            isDragging = true
                            val raw = ((pos.x / size.width.coerceAtLeast(1)) * tabs.size - 0.5f).coerceIn(0f, (tabs.size - 1).toFloat())
                            dragFrac = raw
                            val nearest = raw.roundToInt().coerceIn(0, tabs.lastIndex)
                            if (tabs[nearest] != selectedTab) {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                latestSelect(tabs[nearest])
                            }
                        },
                        onDragEnd = {
                            isDragging = false; dragVel = 0f
                            latestSelect(tabs[dragFrac.roundToInt().coerceIn(0, tabs.lastIndex)])
                        },
                        onDragCancel = { isDragging = false; dragVel = 0f },
                        onHorizontalDrag = { change, dragAmount ->
                            change.consume(); dragVel = dragAmount
                            val raw = ((change.position.x / size.width.coerceAtLeast(1)) * tabs.size - 0.5f).coerceIn(0f, (tabs.size - 1).toFloat())
                            dragFrac = raw
                            val nearest = raw.roundToInt().coerceIn(0, tabs.lastIndex)
                            if (tabs[nearest] != selectedTab) {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                latestSelect(tabs[nearest])
                            }
                        }
                    )
                }
        ) {
            val tabWidth = maxWidth / tabs.size
            val xOffsetDp = with(density) { (tabWidth.toPx() * animatedFrac).toDp() }
            val pillShape = RoundedCornerShape(28.dp)

            Box(
                modifier = Modifier
                    .offset(x = xOffsetDp)
                    .width(tabWidth)
                    .fillMaxHeight()
                    .graphicsLayer {
                        scaleX = lensInflate * stretchX
                        scaleY = lensInflate / (1f + (stretchX - 1f) * 0.45f)
                    }
                    .clip(pillShape)
                    .background(
                        if (pal.isLight) Brush.verticalGradient(listOf(Color(0xF8FFFFFF), Color(0xCEF0F6FD), Color(0xF0FFFFFF)))
                        else Brush.verticalGradient(listOf(Color(0x66FFFFFF), Color(0x20FFFFFF), Color(0x46FFFFFF)))
                    )
                    .border(
                        width = if (isDragging) 1.5.dp else 1.dp,
                        brush = Brush.linearGradient(listOf(Color(0xF0FFFFFF), Color(0x7882C6FF), Color(0x44FFB8DC), Color(0xBBFFFFFF))),
                        shape = pillShape
                    )
            )

            Row(modifier = Modifier.fillMaxSize()) {
                tabs.forEachIndexed { idx, tab ->
                    val isNear = abs(animatedFrac - idx) < 0.5f
                    val magScale = if (isDragging && isNear) 1.12f else if (tab == selectedTab) 1.03f else 0.95f
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .scale(magScale)
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                                onClick = { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onSelect(tab) }
                            ),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        IosTabIcon(tab = tab, active = isNear, pal = pal)
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = tab.label,
                            color = if (isNear) (if (pal.isLight) pal.iosBlue else Color.White) else pal.textSecondary,
                            fontSize = 9.5.sp,
                            fontWeight = if (isNear) FontWeight.SemiBold else FontWeight.Normal,
                            maxLines = 1
                        )
                    }
                }
            }
        }

        val orbInteraction = remember { MutableInteractionSource() }
        val orbPressed by orbInteraction.collectIsPressedAsState()
        val orbScale by animateFloatAsState(if (orbPressed) 0.88f else 1f, spring(0.55f, 480f), label = "orb_sc")
        Box(
            modifier = Modifier
                .size(58.dp)
                .scale(orbScale)
                .clip(CircleShape)
                .background(Brush.verticalGradient(listOf(pal.dockTop, pal.dockBot)))
                .border(1.2.dp, Brush.linearGradient(listOf(Color(0xEEFFFFFF), Color(0x668CC6FF), Color(0x99FFFFFF))), CircleShape)
                .clickable(interactionSource = orbInteraction, indication = null) {
                    haptic.performHapticFeedback(HapticFeedbackType.LongPress); onOrbClick()
                },
            contentAlignment = Alignment.Center
        ) {
            Canvas(modifier = Modifier.size(22.dp)) {
                val w = size.width; val h = size.height
                val tint = if (pal.isLight) pal.iosBlue else Color.White
                if (selectedTab == StudioTab.RENDER) {
                    drawArc(tint, -60f, 290f, false, style = Stroke(2.2.dp.toPx(), cap = StrokeCap.Round))
                    val tip = Path().apply { moveTo(w * 0.78f, h * 0.14f); lineTo(w * 0.92f, h * 0.34f); lineTo(w * 0.66f, h * 0.34f); close() }
                    drawPath(tip, tint)
                } else {
                    val tri = Path().apply { moveTo(w * 0.30f, h * 0.18f); lineTo(w * 0.84f, h * 0.50f); lineTo(w * 0.30f, h * 0.82f); close() }
                    drawPath(tri, tint)
                }
            }
        }
    }
}

private fun queryDisplayName(activity: MainActivity, uri: Uri): String {
    return runCatching {
        activity.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        }
    }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/') ?: "Voiceover Audio"
}

@Composable
fun StudioApp(activity: MainActivity) {
    val repository = activity.projects
    var project by remember { mutableStateOf(repository.loadOrCreate()) }
    var selectedTab by remember { mutableStateOf(StudioTab.EDITOR) }
    var isLightGlass by remember { mutableStateOf(false) }
    var savedLabel by remember { mutableStateOf("Tersimpan") }
    var renderReady by remember { mutableStateOf(false) }
    var exportSupported by remember { mutableStateOf(false) }
    var isRendering by remember { mutableStateOf(false) }
    var renderDone by remember { mutableIntStateOf(0) }
    var renderTotal by remember { mutableIntStateOf(0) }
    var renderStartMs by remember { mutableLongStateOf(0L) }
    var liveRenderBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var renderMessage by remember { mutableStateOf("") }
    var refreshProjects by remember { mutableIntStateOf(0) }
    var refreshGallery by remember { mutableIntStateOf(0) }
    var previewTick by remember { mutableIntStateOf(0) }
    var creatorMode by remember { mutableStateOf(false) }
    var showAiSettings by remember { mutableStateOf(false) }
    var showQuickRevise by remember { mutableStateOf(false) }
    var showMediaManager by remember { mutableStateOf(false) }
    var showPromptWizard by remember { mutableStateOf(false) }
    var runtimeError by remember { mutableStateOf<RuntimeErrorInfo?>(null) }
    var lastRenderMs by remember { mutableStateOf(0.0) }
    var threeLoaded by remember { mutableStateOf(false) }
    var fontsPreloaded by remember { mutableStateOf(false) }
    var engineInitializing by remember { mutableStateOf(true) }
    var initStageMessage by remember { mutableStateOf("Menyiapkan Engine 3D…") }
    var isSoftwareGpu by remember { mutableStateOf(false) }
    var previewScale by remember { mutableStateOf(0.5f) }
    val aiHistory = remember { androidx.compose.runtime.mutableStateListOf<StudioProject>() }

    val pal = remember(isLightGlass) { glassPalette(isLightGlass) }
    val clipboard = LocalClipboardManager.current

    LaunchedEffect(
        project.projectId,
        project.name,
        project.sourceBody,
        project.propsValues,
        project.renderSettings,
        project.audioCueOverrides,
        project.subtitleConfig
    ) {
        delay(650)
        runCatching { repository.save(project) }
            .onSuccess { savedLabel = "Tersimpan lokal"; refreshProjects++ }
            .onFailure { savedLabel = "Gagal menyimpan" }
    }
    LaunchedEffect(Unit) {
        while (true) {
            renderReady = activity.canvasRuntime.ready
            exportSupported = activity.canvasRuntime.exportSupported
            runtimeError = activity.canvasRuntime.lastError
            lastRenderMs = activity.canvasRuntime.lastRenderMs
            threeLoaded = activity.canvasRuntime.threeLoaded
            fontsPreloaded = activity.canvasRuntime.fontsPreloaded
            engineInitializing = activity.canvasRuntime.engineInitializing
            initStageMessage = activity.canvasRuntime.initStageMessage
            isSoftwareGpu = activity.canvasRuntime.isSoftwareGpu
            previewScale = activity.canvasRuntime.lastPreviewScale
            delay(300)
        }
    }

    val importProject = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? ->
        if (uri != null) runCatching {
            project = repository.importFrom(activity.contentResolver, uri)
            selectedTab = StudioTab.EDITOR
            Toast.makeText(activity, "Proyek berhasil diimpor", Toast.LENGTH_SHORT).show()
        }.onFailure { Toast.makeText(activity, it.message ?: "Import gagal", Toast.LENGTH_LONG).show() }
    }
    val exportProject = rememberLauncherForActivityResult(CreateDocument("application/json")) { uri: Uri? ->
        if (uri != null) runCatching { repository.exportTo(activity.contentResolver, uri, project) }
            .onSuccess { Toast.makeText(activity, "File proyek diekspor", Toast.LENGTH_SHORT).show() }
            .onFailure { Toast.makeText(activity, it.message ?: "Export proyek gagal", Toast.LENGTH_LONG).show() }
    }
    val pickVoiceover = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? ->
        if (uri != null) {
            runCatching { activity.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
            val name = queryDisplayName(activity, uri).take(60)
            project = project.copy(renderSettings = project.renderSettings.copy(voiceoverUri = uri.toString(), voiceoverName = name, includeAudio = true))
            Toast.makeText(activity, "Track 1 (Voiceover) dipilih: $name", Toast.LENGTH_SHORT).show()
        }
    }
    val pickBgm = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? ->
        if (uri != null) {
            runCatching { activity.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
            val name = queryDisplayName(activity, uri).take(60)
            project = project.copy(renderSettings = project.renderSettings.copy(bgmUri = uri.toString(), bgmName = name, includeAudio = true))
            Toast.makeText(activity, "Track 2 (BGM Kustom) dipilih: $name", Toast.LENGTH_SHORT).show()
        }
    }
    val saveDocs = rememberLauncherForActivityResult(CreateDocument("text/markdown")) { uri: Uri? ->
        if (uri != null) runCatching {
            activity.assets.open("docs/skill.md").use { input ->
                activity.contentResolver.openOutputStream(uri, "wt")?.use { output -> input.copyTo(output) }
                    ?: throw IllegalStateException("File tujuan tidak bisa dibuka.")
            }
        }.onSuccess { Toast.makeText(activity, "Dokumentasi v4.0 disimpan", Toast.LENGTH_SHORT).show() }
            .onFailure { Toast.makeText(activity, it.message ?: "Gagal menyimpan Docs", Toast.LENGTH_LONG).show() }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        LiquidGlassBackdrop(light = isLightGlass)

        Box(modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
            Column(modifier = Modifier.fillMaxSize()) {
                TopGlassHeader(
                    projectName = project.name,
                    status = savedLabel,
                    webReady = renderReady,
                    pal = pal,
                    onToggleTheme = { isLightGlass = !isLightGlass }
                )
                LiquidModeSwitcherBar(
                    creatorMode = creatorMode,
                    isLight = isLightGlass,
                    showQuickReviseBtn = (selectedTab == StudioTab.RENDER && !isRendering),
                    canUndo = aiHistory.isNotEmpty(),
                    onModeChange = { isCreator ->
                        creatorMode = isCreator
                        if (isCreator && selectedTab != StudioTab.EDITOR && selectedTab != StudioTab.RENDER) {
                            selectedTab = StudioTab.EDITOR
                        }
                    },
                    onOpenAiSettings = { showAiSettings = true },
                    onQuickRevise = { showQuickRevise = true },
                    onUndo = {
                        if (aiHistory.isNotEmpty()) {
                            project = aiHistory.removeAt(aiHistory.lastIndex)
                            previewTick++
                            Toast.makeText(activity, "Kembali ke versi sebelumnya", Toast.LENGTH_SHORT).show()
                        }
                    }
                )
                if (selectedTab == StudioTab.EDITOR) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 2.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(50))
                                .background(
                                    Brush.horizontalGradient(
                                        listOf(pal.iosBlue.copy(alpha = 0.22f), pal.iosGreen.copy(alpha = 0.18f))
                                    )
                                )
                                .border(1.dp, pal.iosBlue.copy(alpha = 0.5f), RoundedCornerShape(50))
                                .clickable {
                                    clipboard.setText(AnnotatedString(MasterPromptV30.buildCopyablePrompt()))
                                    Toast.makeText(activity, "Master Prompt v4.0 disalin! Tempel ke Gemini.", Toast.LENGTH_LONG).show()
                                }
                                .padding(horizontal = 11.dp, vertical = 7.dp)
                                .testTag("copy_master_prompt_button"),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                "✨ Salin Master Prompt v4.0",
                                color = pal.textPrimary,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(Brush.verticalGradient(listOf(pal.panelTop, pal.panelBot)))
                                .border(1.dp, pal.iosGreen.copy(alpha = 0.55f), RoundedCornerShape(50))
                                .clickable { showPromptWizard = true }
                                .padding(horizontal = 11.dp, vertical = 7.dp)
                                .testTag("open_prompt_wizard_button"),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("🪄 Wizard", color = pal.iosGreen, fontSize = 10.5.sp, fontWeight = FontWeight.Bold)
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(Brush.verticalGradient(listOf(pal.panelTop, pal.panelBot)))
                                .border(1.dp, pal.borderMid, RoundedCornerShape(50))
                                .clickable { showMediaManager = true }
                                .padding(horizontal = 11.dp, vertical = 7.dp)
                                .testTag("open_media_manager_button"),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("🖼 Media", color = pal.textPrimary, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                    AnimatedContent(
                        targetState = selectedTab,
                        transitionSpec = { fadeIn(tween(180, delayMillis = 60)) togetherWith fadeOut(tween(110)) },
                        label = "tab_content"
                    ) { tab ->
                        when (tab) {
                            StudioTab.EDITOR -> if (creatorMode) {
                                AiCreatorScreen(
                                    activity = activity,
                                    project = project,
                                    isLight = isLightGlass,
                                    canUndo = aiHistory.isNotEmpty(),
                                    onApplyGenerated = { newProject ->
                                        aiHistory.add(project)
                                        if (aiHistory.size > 10) aiHistory.removeAt(0)
                                        project = newProject
                                        selectedTab = StudioTab.RENDER
                                        previewTick++
                                    },
                                    onUndo = {
                                        if (aiHistory.isNotEmpty()) {
                                            project = aiHistory.removeAt(aiHistory.lastIndex)
                                            previewTick++
                                            Toast.makeText(activity, "Kembali ke versi sebelumnya", Toast.LENGTH_SHORT).show()
                                        }
                                    },
                                    onOpenSettings = { showAiSettings = true },
                                    onSwitchToPro = { creatorMode = false },
                                    onGoRender = { selectedTab = StudioTab.RENDER; previewTick++ }
                                )
                            } else {
                                EditorScreen(
                                    activity = activity,
                                    project = project,
                                    pal = pal,
                                    runtimeError = runtimeError,
                                    onDismissRuntimeError = { activity.canvasRuntime.clearError(); runtimeError = null },
                                    onOpenMedia = { showMediaManager = true },
                                    onOpenWizard = { showPromptWizard = true },
                                    onProjectChange = { project = it },
                                    onImport = { importProject.launch(arrayOf("application/json", "text/json")) },
                                    onExport = { exportProject.launch("${project.name.replace(Regex("[^A-Za-z0-9_-]"), "_")}.json") }
                                )
                            }
                            StudioTab.RENDER -> RenderScreen(
                                activity = activity,
                                project = project,
                                pal = pal,
                                onProjectChange = { project = it },
                                runtime = activity.canvasRuntime,
                                ready = renderReady,
                                engineInitializing = engineInitializing,
                                initStageMessage = initStageMessage,
                                exportSupported = exportSupported,
                                threeLoaded = threeLoaded,
                                fontsPreloaded = fontsPreloaded,
                                isSoftwareGpu = isSoftwareGpu,
                                previewScale = previewScale,
                                lastRenderMs = lastRenderMs,
                                runtimeError = runtimeError,
                                onDismissRuntimeError = { activity.canvasRuntime.clearError(); runtimeError = null },
                                isRendering = isRendering,
                                renderDone = renderDone,
                                renderTotal = renderTotal,
                                renderStartMs = renderStartMs,
                                liveBitmap = liveRenderBitmap,
                                renderMessage = renderMessage,
                                externalRefreshTick = previewTick,
                                onPickVoiceover = { pickVoiceover.launch(arrayOf("audio/*")) },
                                onPickBgm = { pickBgm.launch(arrayOf("audio/*")) },
                                onPreview = { activity.canvasRuntime.preview(project, it) },
                                onRender = {
                                    renderMessage = "Memuat 269 Studio SFX, Procedural BGM & Three.js, menyiapkan encoder MP4…"
                                    isRendering = true
                                    renderDone = 0
                                    renderTotal = project.renderSettings.totalFrames()
                                    renderStartMs = System.currentTimeMillis()
                                    liveRenderBitmap = null
                                    activity.renderController.render(
                                        project,
                                        onProgress = { done, total ->
                                            renderDone = done
                                            renderTotal = total
                                            renderMessage = "Merender frame $done dari $total"
                                        },
                                        onLiveFrame = { bmp -> liveRenderBitmap = bmp },
                                        onComplete = { result ->
                                            isRendering = false
                                            liveRenderBitmap = null
                                            result.onSuccess {
                                                renderMessage = "MP4 selesai divalidasi & disimpan ke Movies/CodeToVideoStudio"
                                                refreshGallery++
                                                Toast.makeText(activity, "Video tersimpan di Galeri", Toast.LENGTH_LONG).show()
                                            }.onFailure { error ->
                                                renderMessage = error.message?.takeIf { it.isNotBlank() } ?: "${error::class.java.simpleName}: Render gagal."
                                                Toast.makeText(activity, renderMessage, Toast.LENGTH_LONG).show()
                                            }
                                        }
                                    )
                                },
                                onDraftRender = {
                                    val draftProject = project.copy(
                                        name = "${project.name}_Draft480p",
                                        renderSettings = project.renderSettings.copy(longEdge = 480, quality = "medium", motionBlurSamples = 1)
                                    )
                                    renderMessage = "Draft Kilat 480p: menyiapkan encoder cepat…"
                                    isRendering = true
                                    renderDone = 0
                                    renderTotal = draftProject.renderSettings.totalFrames()
                                    renderStartMs = System.currentTimeMillis()
                                    liveRenderBitmap = null
                                    activity.renderController.render(
                                        draftProject,
                                        onProgress = { done, total ->
                                            renderDone = done
                                            renderTotal = total
                                            renderMessage = "Draft Kilat 480p: frame $done / $total"
                                        },
                                        onLiveFrame = { bmp -> liveRenderBitmap = bmp },
                                        onComplete = { result ->
                                            isRendering = false
                                            liveRenderBitmap = null
                                            result.onSuccess {
                                                renderMessage = "Draft Kilat 480p selesai & disimpan ke Galeri!"
                                                refreshGallery++
                                                Toast.makeText(activity, "Draft Kilat 480p tersimpan di Galeri", Toast.LENGTH_LONG).show()
                                            }.onFailure { error ->
                                                renderMessage = error.message?.takeIf { it.isNotBlank() } ?: "Render Draft gagal."
                                                Toast.makeText(activity, renderMessage, Toast.LENGTH_LONG).show()
                                            }
                                        }
                                    )
                                },
                                onBatchRender = {
                                    val batchAspects = listOf("9:16", "16:9")
                                    renderMessage = "Batch Auto-Reframe (9:16 + 16:9): menyiapkan antrean render…"
                                    isRendering = true
                                    renderDone = 0
                                    renderTotal = project.renderSettings.totalFrames()
                                    renderStartMs = System.currentTimeMillis()
                                    liveRenderBitmap = null
                                    activity.renderController.renderBatch(
                                        baseProject = project,
                                        aspects = batchAspects,
                                        onBatchProgress = { idx, totalB, aspect, done, total ->
                                            renderDone = done
                                            renderTotal = total
                                            renderMessage = "Batch [$idx/$totalB · $aspect]: frame $done dari $total"
                                        },
                                        onLiveFrame = { bmp -> liveRenderBitmap = bmp },
                                        onComplete = { result ->
                                            isRendering = false
                                            liveRenderBitmap = null
                                            result.onSuccess { uris ->
                                                renderMessage = "Batch Export (${uris.size} video: 9:16 & 16:9) selesai disimpan ke Galeri!"
                                                refreshGallery++
                                                Toast.makeText(activity, "Batch 9:16 + 16:9 tersimpan di Galeri!", Toast.LENGTH_LONG).show()
                                            }.onFailure { error ->
                                                renderMessage = error.message?.takeIf { it.isNotBlank() } ?: "Batch Render gagal."
                                                Toast.makeText(activity, renderMessage, Toast.LENGTH_LONG).show()
                                            }
                                        }
                                    )
                                },
                                onCancel = { activity.renderController.cancel(); liveRenderBitmap = null; renderMessage = "Permintaan pembatalan dikirim." }
                            )
                            StudioTab.GALLERY -> GalleryScreen(
                                activity = activity,
                                pal = pal,
                                keyRefresh = refreshGallery,
                                onShare = { video ->
                                    val intent = Intent(Intent.ACTION_SEND).apply {
                                        type = "video/mp4"
                                        putExtra(Intent.EXTRA_STREAM, video.uri)
                                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                    }
                                    activity.startActivity(Intent.createChooser(intent, "Bagikan video"))
                                },
                                onRename = { video, newName ->
                                    runCatching {
                                        GalleryRepository(activity).rename(video.uri, newName)
                                        refreshGallery++
                                        Toast.makeText(activity, "Nama video diubah", Toast.LENGTH_SHORT).show()
                                    }.onFailure { Toast.makeText(activity, it.message ?: "Gagal mengubah nama", Toast.LENGTH_LONG).show() }
                                },
                                onDelete = { video ->
                                    runCatching { GalleryRepository(activity).delete(video.uri); refreshGallery++ }
                                        .onFailure { Toast.makeText(activity, it.message ?: "Hapus gagal", Toast.LENGTH_LONG).show() }
                                }
                            )
                            StudioTab.PROJECTS -> ProjectsScreen(
                                activity = activity,
                                pal = pal,
                                keyRefresh = refreshProjects,
                                currentProjectId = project.projectId,
                                onOpen = { opened -> project = opened; selectedTab = StudioTab.EDITOR },
                                onNew = { project = repository.save(StudioProject(name = "Director's Cut Studio v4.0")); selectedTab = StudioTab.EDITOR },
                                onDuplicate = { item -> repository.duplicate(item); refreshProjects++ },
                                onRename = { item, name ->
                                    val updated = repository.save(item.copy(name = name.take(80)))
                                    if (item.projectId == project.projectId) project = updated
                                    refreshProjects++
                                },
                                onDelete = { item ->
                                    repository.delete(item.projectId)
                                    if (item.projectId == project.projectId) project = repository.loadOrCreate()
                                    refreshProjects++
                                },
                                onImport = { importProject.launch(arrayOf("application/json", "text/json")) },
                                onExportCurrent = { exportProject.launch("${project.name.replace(Regex("[^A-Za-z0-9_-]"), "_")}.json") }
                            )
                            StudioTab.DOCS -> DocsScreen(
                                activity = activity,
                                pal = pal,
                                onOpenWizard = { showPromptWizard = true },
                                onSave = { saveDocs.launch("render-video-code-skill-v4.0.md") }
                            )
                        }
                    }
                }
            }

            FloatingLiquidGlassDockRow(
                selectedTab = selectedTab,
                pal = pal,
                onSelect = { selectedTab = it },
                onOrbClick = {
                    if (selectedTab != StudioTab.RENDER) selectedTab = StudioTab.RENDER
                    else if (!isRendering) previewTick++
                },
                modifier = Modifier.align(Alignment.BottomCenter)
            )

            if (showQuickRevise) {
                AiQuickReviseOverlay(
                    activity = activity,
                    project = project,
                    isLight = isLightGlass,
                    onDismiss = { showQuickRevise = false },
                    onOpenSettings = { showQuickRevise = false; showAiSettings = true },
                    onRevised = { updated ->
                        aiHistory.add(project)
                        if (aiHistory.size > 10) aiHistory.removeAt(0)
                        project = updated
                        previewTick++
                        showQuickRevise = false
                    }
                )
            }
            if (showAiSettings) {
                AiSettingsOverlay(
                    activity = activity,
                    isLight = isLightGlass,
                    onDismiss = { showAiSettings = false }
                )
            }
            if (showMediaManager) {
                MediaAssetManagerDialog(
                    activity = activity,
                    isLight = isLightGlass,
                    onAssetsChanged = { previewTick++ },
                    onDismiss = { showMediaManager = false }
                )
            }
            if (showPromptWizard) {
                VisualPromptWizardDialog(
                    activity = activity,
                    isLight = isLightGlass,
                    defaultDurationSec = project.renderSettings.durationSeconds,
                    defaultAspect = project.renderSettings.aspect,
                    onDismiss = { showPromptWizard = false }
                )
            }
        }
    }
}

@Composable
private fun TopGlassHeader(
    projectName: String,
    status: String,
    webReady: Boolean,
    pal: GlassPalette,
    onToggleTheme: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        AppBrandLogo()
        Spacer(Modifier.width(11.dp))
        Column(Modifier.weight(1f)) {
            Text("Render Video Code", color = pal.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp, letterSpacing = (-0.2).sp)
            Text(projectName, color = pal.textSecondary, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(CircleShape)
                .background(Brush.verticalGradient(listOf(pal.panelTop, pal.panelBot)))
                .border(1.dp, pal.borderTop, CircleShape)
                .clickable(onClick = onToggleTheme),
            contentAlignment = Alignment.Center
        ) {
            Canvas(modifier = Modifier.size(16.dp)) {
                val c = pal.textPrimary
                if (pal.isLight) {
                    drawCircle(c, radius = size.minDimension * 0.40f)
                    drawCircle(pal.panelTop, radius = size.minDimension * 0.32f, center = Offset(size.width * 0.66f, size.height * 0.34f))
                } else {
                    drawCircle(c, radius = size.minDimension * 0.24f)
                    for (i in 0 until 8) {
                        val a = i * (Math.PI / 4.0)
                        val sx = center.x + (kotlin.math.cos(a) * size.minDimension * 0.34f).toFloat()
                        val sy = center.y + (kotlin.math.sin(a) * size.minDimension * 0.34f).toFloat()
                        val ex = center.x + (kotlin.math.cos(a) * size.minDimension * 0.46f).toFloat()
                        val ey = center.y + (kotlin.math.sin(a) * size.minDimension * 0.46f).toFloat()
                        drawLine(c, Offset(sx, sy), Offset(ex, ey), strokeWidth = 1.6.dp.toPx(), cap = StrokeCap.Round)
                    }
                }
            }
        }
        Spacer(Modifier.width(8.dp))
        val pillShape = RoundedCornerShape(50)
        Column(horizontalAlignment = Alignment.End) {
            Row(
                modifier = Modifier
                    .clip(pillShape)
                    .background(Brush.verticalGradient(listOf(pal.panelTop, pal.panelBot)))
                    .border(1.dp, pal.borderMid, pillShape)
                    .padding(horizontal = 9.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(Modifier.size(6.dp).background(if (webReady) pal.iosGreen else Color(0xFFFFC966), CircleShape))
                Spacer(Modifier.width(5.dp))
                Text("v4.0.0", color = pal.textPrimary, fontSize = 9.sp, fontWeight = FontWeight.Bold)
            }
            Text(status, color = pal.textMuted, fontSize = 8.5.sp)
        }
    }
}

@Composable
private fun PageColumn(
    scrollState: androidx.compose.foundation.ScrollState = rememberScrollState(),
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
        content = content
    )
}

@Composable
private fun SectionHeader(title: String, subtitle: String, pal: GlassPalette) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(title, color = pal.textPrimary, fontSize = 24.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.4).sp)
        Text(subtitle, color = pal.textSecondary, fontSize = 12.sp)
    }
}

@Composable
private fun SfxAuditionDialog(
    activity: MainActivity,
    pal: GlassPalette,
    onDismiss: () -> Unit
) {
    SfxStudioManagerDialog(activity = activity, isLight = pal.isLight, onDismiss = onDismiss)
}

@Composable
private fun EditorScreen(
    activity: MainActivity,
    project: StudioProject,
    pal: GlassPalette,
    runtimeError: RuntimeErrorInfo?,
    onDismissRuntimeError: () -> Unit,
    onOpenMedia: () -> Unit,
    onOpenWizard: () -> Unit,
    onProjectChange: (StudioProject) -> Unit,
    onImport: () -> Unit,
    onExport: () -> Unit
) {
    val parsed = remember(project.sourceBody) { runCatching { ProjectMetadataParser.parse(project.sourceBody) } }
    val clipboard = LocalClipboardManager.current
    var showTemplates by remember { mutableStateOf(false) }
    var showAudition by remember { mutableStateOf(false) }

    PageColumn {
        SectionHeader("Editor Pro v4.0", "Director's Cut OS · Auto Lip-Sync · Verlet Physics · 269 SFX + Procedural BGM · Smart Props 3D.", pal)
        GlassPanel(pal) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Column(Modifier.weight(1f)) {
                    Text("SOURCE.JS", color = pal.textPrimary, fontWeight = FontWeight.SemiBold, fontSize = 11.sp, letterSpacing = 0.8.sp)
                    Text("${project.sourceBody.length} / 524.288 karakter (512 KB)", color = pal.textMuted, fontSize = 10.sp)
                }
                GlassMiniPill("Templates v4.0", pal) { showTemplates = true }
                GlassMiniPill("🪄 Wizard", pal) { onOpenWizard() }
                GlassMiniPill("Reset", pal) {
                    onProjectChange(
                        project.copy(
                            sourceBody = app.codetovideo.studio.core.DEFAULT_SOURCE,
                            propsValues = emptyMap(),
                            audioCueOverrides = null,
                            subtitleConfig = StudioSubtitleConfig()
                        )
                    )
                }
            }
            // Bar aksi cepat Tempel / Salin / Media / Hapus
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                GlassMiniPill("Tempel", pal) {
                    val clip = clipboard.getText()?.text.orEmpty()
                    if (clip.isNotBlank()) {
                        val trimmed = clip.take(ProjectMetadataParser.MAX_SOURCE_CHARS)
                        val meta = runCatching { ProjectMetadataParser.parse(trimmed) }.getOrNull()
                        val nextDur = meta?.defaultDurationSeconds ?: project.renderSettings.durationSeconds
                        val nextGrade = meta?.colorGrade?.takeIf { it in StudioProject.COLOR_GRADE_PRESETS } ?: project.renderSettings.colorGradePreset
                        val nextBgm = meta?.audio?.bgmPreset?.takeIf { it != "none" } ?: project.renderSettings.bgmPreset
                        onProjectChange(
                            project.copy(
                                sourceBody = trimmed,
                                audioCueOverrides = null,
                                renderSettings = project.renderSettings.copy(
                                    durationSeconds = nextDur,
                                    colorGradePreset = nextGrade,
                                    bgmPreset = nextBgm
                                )
                            )
                        )
                        Toast.makeText(activity, "Kode ditempel (${trimmed.length} karakter)", Toast.LENGTH_SHORT).show()
                    } else {
                        Toast.makeText(activity, "Clipboard kosong", Toast.LENGTH_SHORT).show()
                    }
                }
                GlassMiniPill("Salin", pal) {
                    clipboard.setText(AnnotatedString(project.sourceBody))
                    Toast.makeText(activity, "SOURCE.JS disalin", Toast.LENGTH_SHORT).show()
                }
                GlassMiniPill("Media", pal) { onOpenMedia() }
                GlassMiniPill("Hapus", pal) {
                    onProjectChange(project.copy(sourceBody = ""))
                }
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(310.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(pal.wellBg)
                    .border(1.dp, pal.borderMid, RoundedCornerShape(16.dp))
                    .padding(14.dp)
            ) {
                BasicTextField(
                    value = project.sourceBody,
                    onValueChange = { value -> if (value.length <= ProjectMetadataParser.MAX_SOURCE_CHARS) onProjectChange(project.copy(sourceBody = value)) },
                    modifier = Modifier.fillMaxSize().testTag("source_code_editor"),
                    textStyle = TextStyle(color = pal.textPrimary, fontFamily = FontFamily.Monospace, fontSize = 11.sp, lineHeight = 16.sp),
                    cursorBrush = SolidColor(pal.iosBlue)
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                GlassSecondaryButton("Import JSON", pal, onClick = onImport, modifier = Modifier.weight(1f))
                GlassSecondaryButton("Export JSON", pal, onClick = onExport, modifier = Modifier.weight(1f))
            }
        }
        if (runtimeError != null) {
            CompactErrorPill(
                activity = activity,
                error = runtimeError,
                isLight = pal.isLight,
                onDismiss = onDismissRuntimeError
            )
        }
        if (parsed.isFailure) {
            val metaError = remember(parsed.exceptionOrNull()?.message, project.sourceBody) {
                WebCanvasRuntime.buildSmartError(
                    rawMessage = parsed.exceptionOrNull()?.message ?: "Metadata /*<studio-meta>*/ tidak valid.",
                    line = 2,
                    col = null,
                    sourceBody = project.sourceBody
                )
            }
            CompactErrorPill(
                activity = activity,
                error = metaError,
                isLight = pal.isLight,
                onDismiss = {}
            )
        } else {
            val metadata = parsed.getOrThrow()
            val effectiveAudio = project.effectiveAudioConfig(metadata)
            if (effectiveAudio.cues.isNotEmpty() || effectiveAudio.ambience != "none" || effectiveAudio.bgmPreset != "none") {
                GlassPanel(pal) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(8.dp).background(pal.iosGreen, CircleShape))
                        Spacer(Modifier.width(8.dp))
                        Text("STUDIO SOUND ENGINE v4.0 READY", color = pal.textPrimary, fontWeight = FontWeight.SemiBold, fontSize = 11.sp, letterSpacing = 0.8.sp)
                        Spacer(Modifier.weight(1f))
                        GlassMiniPill("▶ 269 SFX", pal) { showAudition = true }
                    }
                    Text(
                        "Bed: ${effectiveAudio.ambience} · BGM: ${effectiveAudio.bgmPreset} · ${effectiveAudio.cues.size} cues aktif · 4-Track Sidechain Auto-Ducking siap ke MP4.",
                        color = pal.textSecondary, fontSize = 12.sp
                    )
                }
            }
            PropsPanel(metadata = metadata, values = project.propsValues, pal = pal, onChange = { onProjectChange(project.copy(propsValues = it)) })
        }
    }

    if (showAudition) SfxAuditionDialog(activity = activity, pal = pal, onDismiss = { showAudition = false })

    if (showTemplates) {
        AlertDialog(
            onDismissRequest = { showTemplates = false },
            containerColor = pal.dialogBg,
            title = { Text("Template Showcase v4.0, v3.1, v2.1 & v1.1", color = pal.textPrimary, fontWeight = FontWeight.Bold) },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text("SHOWCASE v4.0 — DIRECTOR'S CUT OS (NEW!)", color = Color(0xFFFF9F0A), fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 0.8.sp)
                    GlassSecondaryButton("★ 1. v4.0 Director's Cut: Lip-Sync & Physics Toon 3D (15s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "v4.0 Director's Cut: Lip-Sync & Physics Toon 3D",
                                sourceBody = StudioTemplatesV30.V40_DIRECTORS_CUT_LIPSYNC_PHYSICS_3D,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 15, colorGradePreset = "none", bgmPreset = "playful_toon_plucks")
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("★ 2. v4.0 Beat-Sync Liquid Glass & 3D Device Showcase (12s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "v4.0 Beat-Sync Liquid Glass & 3D Device Showcase",
                                sourceBody = StudioTemplatesV30.V40_BEAT_SYNC_LIQUID_GLASS_DEVICE_3D,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 12, colorGradePreset = "apple_clean", bgmPreset = "upbeat_explainer_marimba")
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("★ 3. v4.0 Botanical Cutaway & ASMR Foley (12s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "v4.0 Botanical Cutaway & ASMR Foley",
                                sourceBody = StudioTemplatesV30.V40_BOTANICAL_CUTAWAY_ASMR_FOLEY_3D,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 12, colorGradePreset = "botanical_rich", bgmPreset = "lofi_warm_piano")
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())

                    Spacer(Modifier.height(4.dp))
                    Text("SHOWCASE v3.1 — TOON CINEMA PRO & REMOTION", color = pal.iosGreen, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 0.8.sp)
                    GlassSecondaryButton("Toon 3D Story Showcase · Cel-Shade + Actors + Comic HUD (15s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "Toon 3D Story Showcase",
                                sourceBody = StudioTemplatesV30.TOON_3D_STORY_SHOWCASE,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 15, colorGradePreset = "none")
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("1. Remotion Kinetic Motion Graphics · rm.spring + OKLab (10s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "Remotion Kinetic Motion Graphics",
                                sourceBody = StudioTemplatesV30.REMOTION_KINETIC_MGA,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 10, colorGradePreset = "apple_clean")
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("2. 3D Pixar/Diorama PBR + Volumetric Light (12s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "3D Pixar/Diorama PBR",
                                sourceBody = StudioTemplatesV30.PIXAR_DIORAMA_PBR_3D,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 12, colorGradePreset = "pixar_vibrant")
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("3. Botanical/Nature 3D Story · Simplex Wind + Moss PBR (12s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "Botanical/Nature 3D Story",
                                sourceBody = StudioTemplatesV30.BOTANICAL_NATURE_3D,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 12, colorGradePreset = "botanical_rich")
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("4. Liquid Glass & Color Grading Showcase · IOR + LUT (10s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "Liquid Glass & Color Grading",
                                sourceBody = StudioTemplatesV30.LIQUID_GLASS_COLOR_GRADE,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 10, colorGradePreset = "cinema_teal_orange")
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("5. Long-Form 90s Multi-Scene Explainer · 6 Adegan + Jump Bar (90s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "Long-Form 90s Multi-Scene Explainer",
                                sourceBody = StudioTemplatesV30.LONG_FORM_90S_EXPLAINER,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 90, colorGradePreset = "kodak_2383")
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())

                    Spacer(Modifier.height(6.dp))
                    Text("SHOWCASE v2.1 — CINEMA ENGINE PRO", color = pal.iosBlue, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 0.8.sp)
                    GlassSecondaryButton("2D Explainer & Produk · rig2D + Magnifier + Karaoke (8s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "2D Explainer & Produk Pro",
                                sourceBody = StudioTemplatesV21.EXPLAINER_2D_PRODUCT,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 8)
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("2D Cutaway & Swarm · world2D + Ant Colony (10s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "2D Cutaway & Ant Swarm",
                                sourceBody = StudioTemplatesV21.CUTAWAY_2D_SWARM,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 10)
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("3D Diorama Arsitektur · Three.js Villa + Pool (10s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "3D Diorama Arsitektur",
                                sourceBody = StudioTemplatesV21.DIORAMA_3D_ARCHITECTURE,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 10)
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("Liquid Glass Refraction · WebGL2 Shader + Editorial (6s)", pal, onClick = {
                        onProjectChange(
                            project.copy(
                                name = "Liquid Glass Refraction",
                                sourceBody = StudioTemplatesV21.LIQUID_GLASS_REFRACTION,
                                propsValues = emptyMap(),
                                audioCueOverrides = null,
                                subtitleConfig = StudioSubtitleConfig(),
                                renderSettings = project.renderSettings.copy(durationSeconds = 6)
                            )
                        )
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())

                    Spacer(Modifier.height(6.dp))
                    Text("TEMPLATE KLASIK v1.1 (KOMPATIBEL 100%)", color = pal.textMuted, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.8.sp)
                    GlassSecondaryButton("3D Pixar Garden Story · g3d Bloom + DoF (15s)", pal, onClick = {
                        onProjectChange(project.copy(name = "3D Pixar Garden Story", sourceBody = app.codetovideo.studio.core.StudioTemplates.PIXAR_GARDEN_3D, propsValues = emptyMap(), audioCueOverrides = null, renderSettings = project.renderSettings.copy(durationSeconds = 15)))
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("3D Anime Cel-Shaded · Toon + Outline (10s)", pal, onClick = {
                        onProjectChange(project.copy(name = "3D Anime Cel-Shaded", sourceBody = app.codetovideo.studio.core.StudioTemplates.ANIME_CEL_3D, propsValues = emptyMap(), audioCueOverrides = null, renderSettings = project.renderSettings.copy(durationSeconds = 10)))
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("3D Plant vs Pest · Creatures + AR Pins (15s)", pal, onClick = {
                        onProjectChange(project.copy(name = "3D Plant vs Pest Story", sourceBody = app.codetovideo.studio.core.StudioTemplates.PLANT_VS_PEST_3D, propsValues = emptyMap(), audioCueOverrides = null, renderSettings = project.renderSettings.copy(durationSeconds = 15)))
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("3D Apple Hardware · Live 2D→3D Screen (10s)", pal, onClick = {
                        onProjectChange(project.copy(name = "3D Apple Hardware", sourceBody = app.codetovideo.studio.core.StudioTemplates.APPLE_HARDWARE_3D, propsValues = emptyMap(), audioCueOverrides = null, renderSettings = project.renderSettings.copy(durationSeconds = 10)))
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                    GlassSecondaryButton("3D Liquid Glass · GPU Raymarch Shader (10s)", pal, onClick = {
                        onProjectChange(project.copy(name = "3D Liquid Glass Shader", sourceBody = app.codetovideo.studio.core.StudioTemplates.LIQUID_GLASS_SHADER, propsValues = emptyMap(), audioCueOverrides = null, renderSettings = project.renderSettings.copy(durationSeconds = 10)))
                        showTemplates = false
                    }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = { TextButton(onClick = { showTemplates = false }) { Text("Tutup", color = pal.iosBlue) } }
        )
    }
}

private fun parseComposeHexColor(hex: String, fallback: Color = Color(0xFF38BDF8)): Color {
    val clean = hex.trim().removePrefix("#")
    return runCatching {
        when (clean.length) {
            6 -> Color(("FF$clean").toLong(16))
            8 -> Color(clean.toLong(16))
            3 -> {
                val r = clean[0]; val g = clean[1]; val b = clean[2]
                Color(("FF$r$r$g$g$b$b").toLong(16))
            }
            else -> fallback
        }
    }.getOrDefault(fallback)
}

@Composable
private fun PropsPanel(
    metadata: StudioMetadata,
    values: Map<String, String>,
    pal: GlassPalette,
    onChange: (Map<String, String>) -> Unit
) {
    val colorSwatches = remember {
        listOf("#38BDF8", "#FF3B5C", "#F59E0B", "#38A169", "#818CF8", "#F4845F", "#FFD166", "#22D3EE", "#F8FAFC", "#0F172A")
    }
    GlassPanel(pal) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("PROPS", color = pal.textPrimary, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp, fontSize = 11.sp)
            Spacer(Modifier.weight(1f))
            Text("${metadata.props.size} controls", color = pal.iosGreen, fontSize = 10.sp, fontWeight = FontWeight.Bold)
        }
        if (metadata.props.isEmpty()) {
            Text("Tambahkan blok studio-meta atau gunakan variabel P.<nama> di skrip untuk membuat kontrol Props otomatis.", color = pal.textSecondary, fontSize = 12.sp)
        }
        metadata.props.forEach { prop ->
            val value = values[prop.key] ?: prop.defaultValue
            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text("${prop.label} (P.${prop.key})", color = pal.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                when (prop.type) {
                    PropType.TEXT -> OutlinedTextField(
                        value = value,
                        onValueChange = { next -> onChange(values + (prop.key to next.take(256))) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = pal.iosBlue,
                            unfocusedBorderColor = pal.borderMid,
                            focusedTextColor = pal.textPrimary,
                            unfocusedTextColor = pal.textPrimary,
                            focusedContainerColor = pal.wellBg,
                            unfocusedContainerColor = pal.wellBg
                        ),
                        textStyle = TextStyle(fontSize = 12.sp, fontFamily = FontFamily.Monospace),
                        label = { Text("Teks", fontSize = 10.sp, color = pal.textSecondary) }
                    )
                    PropType.COLOR -> {
                        val previewCol = parseComposeHexColor(value)
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Box(
                                modifier = Modifier
                                    .size(38.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(previewCol)
                                    .border(1.5.dp, Color.White.copy(alpha = 0.7f), RoundedCornerShape(12.dp))
                            )
                            OutlinedTextField(
                                value = value,
                                onValueChange = { next -> onChange(values + (prop.key to next.take(32))) },
                                modifier = Modifier.weight(1f),
                                singleLine = true,
                                shape = RoundedCornerShape(14.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = pal.iosBlue,
                                    unfocusedBorderColor = pal.borderMid,
                                    focusedTextColor = pal.textPrimary,
                                    unfocusedTextColor = pal.textPrimary,
                                    focusedContainerColor = pal.wellBg,
                                    unfocusedContainerColor = pal.wellBg
                                ),
                                textStyle = TextStyle(fontSize = 12.sp, fontFamily = FontFamily.Monospace),
                                label = { Text("Warna HEX", fontSize = 10.sp, color = pal.textSecondary) }
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(7.dp)
                        ) {
                            colorSwatches.forEach { swHex ->
                                val swCol = parseComposeHexColor(swHex)
                                val isSel = value.equals(swHex, ignoreCase = true)
                                Box(
                                    modifier = Modifier
                                        .size(26.dp)
                                        .clip(CircleShape)
                                        .background(swCol)
                                        .border(
                                            width = if (isSel) 2.5.dp else 1.dp,
                                            color = if (isSel) pal.iosBlue else Color.White.copy(alpha = 0.45f),
                                            shape = CircleShape
                                        )
                                        .clickable { onChange(values + (prop.key to swHex)) }
                                )
                            }
                        }
                    }
                    PropType.RANGE -> {
                        val number = value.toFloatOrNull()?.coerceIn(prop.min, prop.max) ?: prop.min
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            LiquidGlassSlider(
                                value = number,
                                onValueChange = { next ->
                                    val formatted = if (prop.step >= 1f) next.roundToInt().toString() else "%.2f".format(java.util.Locale.US, next)
                                    onChange(values + (prop.key to formatted))
                                },
                                valueRange = prop.min..prop.max,
                                pal = pal,
                                modifier = Modifier.weight(1f)
                            )
                            Box(
                                modifier = Modifier
                                    .width(64.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(pal.wellBg)
                                    .border(1.dp, pal.borderMid, RoundedCornerShape(10.dp))
                                    .padding(horizontal = 8.dp, vertical = 6.dp)
                            ) {
                                BasicTextField(
                                    value = value,
                                    onValueChange = { raw -> onChange(values + (prop.key to raw.take(12))) },
                                    singleLine = true,
                                    textStyle = TextStyle(color = pal.textPrimary, fontSize = 11.sp, fontFamily = FontFamily.Monospace),
                                    cursorBrush = SolidColor(pal.iosBlue),
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
                    PropType.BOOLEAN -> Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(if (value.equals("true", true)) "Aktif (true)" else "Nonaktif (false)", color = pal.textSecondary, fontSize = 11.sp, modifier = Modifier.weight(1f))
                        LiquidGlassSwitch(checked = value.equals("true", true), pal = pal) { onChange(values + (prop.key to it.toString())) }
                    }
                }
            }
        }
    }
}

@Composable
private fun RenderScreen(
    activity: MainActivity,
    project: StudioProject,
    pal: GlassPalette,
    onProjectChange: (StudioProject) -> Unit,
    runtime: app.codetovideo.studio.render.WebCanvasRuntime,
    ready: Boolean,
    engineInitializing: Boolean,
    initStageMessage: String,
    exportSupported: Boolean,
    threeLoaded: Boolean,
    fontsPreloaded: Boolean,
    isSoftwareGpu: Boolean,
    previewScale: Float,
    lastRenderMs: Double,
    runtimeError: RuntimeErrorInfo?,
    onDismissRuntimeError: () -> Unit,
    isRendering: Boolean,
    renderDone: Int,
    renderTotal: Int,
    renderStartMs: Long,
    liveBitmap: Bitmap?,
    renderMessage: String,
    externalRefreshTick: Int,
    onPickVoiceover: () -> Unit,
    onPickBgm: () -> Unit,
    onPreview: (Int) -> Unit,
    onRender: () -> Unit,
    onDraftRender: () -> Unit,
    onBatchRender: () -> Unit,
    onCancel: () -> Unit
) {
    var previewFrame by remember(project.projectId) {
        mutableIntStateOf(project.renderSettings.fps.coerceIn(0, (project.renderSettings.totalFrames() - 1).coerceAtLeast(0)))
    }
    var isPlayingPreview by remember { mutableStateOf(false) }
    var previewHalfSpeed by remember { mutableStateOf(false) }
    var capturingCover by remember { mutableStateOf(false) }
    val renderScroll = rememberScrollState()
    LaunchedEffect(isRendering) {
        if (isRendering) { isPlayingPreview = false; renderScroll.animateScrollTo(0) }
        else if (ready) onPreview(previewFrame)
    }
    var previewExpanded by remember { mutableStateOf(false) }
    var showAudition by remember { mutableStateOf(false) }
    val previewHeight by animateDpAsState(if (previewExpanded) 480.dp else 270.dp, spring(0.75f, 380f), label = "prev_h")

    val parsedMeta = remember(project.sourceBody) { runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull() }
    val effectiveAudio = remember(project.audioCueOverrides, parsedMeta) { project.effectiveAudioConfig(parsedMeta) }
    val effectiveSubtitles = remember(project.subtitleConfig, parsedMeta) { project.effectiveSubtitles(parsedMeta) }
    val cueCount = effectiveAudio.cues.size
    val ambienceName = effectiveAudio.ambience
    val activeBgmPreset = if (project.renderSettings.bgmPreset != "none") project.renderSettings.bgmPreset else effectiveAudio.bgmPreset
    val hasVoiceover = project.renderSettings.voiceoverUri.isNotBlank()
    val hasCustomBgm = project.renderSettings.bgmUri.isNotBlank()
    val hasAudioInCode = cueCount > 0 || ambienceName != "none" || activeBgmPreset != "none" || hasVoiceover || hasCustomBgm

    LaunchedEffect(project.renderSettings.totalFrames()) {
        previewFrame = previewFrame.coerceIn(0, (project.renderSettings.totalFrames() - 1).coerceAtLeast(0))
    }
    LaunchedEffect(
        project.projectId,
        project.sourceBody,
        project.propsValues,
        project.renderSettings,
        project.subtitleConfig,
        previewFrame,
        ready,
        externalRefreshTick
    ) {
        if (ready && !isRendering) onPreview(previewFrame)
    }
    LaunchedEffect(isPlayingPreview, isRendering, ready, previewHalfSpeed, project.renderSettings) {
        if (!isPlayingPreview || isRendering || !ready) return@LaunchedEffect
        val totalF = project.renderSettings.totalFrames().coerceAtLeast(1)
        val stepFrames = (project.renderSettings.fps / 10).coerceAtLeast(1)
        val tickMs = if (previewHalfSpeed) 200L else 100L
        while (isPlayingPreview && !isRendering && ready) {
            previewFrame = (previewFrame + stepFrames) % totalF
            delay(tickMs)
        }
    }

    // Telemetry kalkulasi live FPS & ETA selama rendering
    val pct = if (renderTotal > 0) ((renderDone * 100) / renderTotal).coerceIn(0, 100) else 0
    val elapsedSec = if (isRendering && renderStartMs > 0L) ((System.currentTimeMillis() - renderStartMs).coerceAtLeast(100L) / 1000.0) else 0.0
    val speedFps = if (isRendering && renderDone > 1 && elapsedSec > 0.2) (renderDone / elapsedSec) else 0.0
    val etaSec = if (speedFps > 0.1 && renderTotal > renderDone) ((renderTotal - renderDone) / speedFps).roundToInt() else 0
    val currentPlayheadSec = previewFrame.toDouble() / project.renderSettings.fps.coerceAtLeast(1).toDouble()
    val coroutineScope = rememberCoroutineScope()
    var manualDurationText by remember(project.renderSettings.durationSeconds) {
        mutableStateOf(project.renderSettings.durationSeconds.toString())
    }

    PageColumn(scrollState = renderScroll) {
        SectionHeader("Render Studio v4.0", "Director's Cut Mini-NLE · 4-Track Audio Mixer · Auto Lip-Sync · Physics · 269 SFX", pal)

        GlassPanel(pal) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    if (isRendering) "LIVE RENDER MONITOR" else "LIVE CANVAS PREVIEW",
                    color = pal.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp
                )
                Spacer(Modifier.weight(1f))
                // 1-Tap HD Cover/Thumbnail Snapshot button
                GlassMiniPill(if (capturingCover) "Saving…" else "📸 Cover HD", pal) {
                    if (!capturingCover && !isRendering && ready) {
                        capturingCover = true
                        activity.renderController.captureFrameToGallery(project, previewFrame) { res ->
                            capturingCover = false
                            res.onSuccess {
                                Toast.makeText(activity, "Cover Full HD (1080p PNG) disimpan ke Galeri Pictures!", Toast.LENGTH_LONG).show()
                            }.onFailure { err ->
                                Toast.makeText(activity, err.message ?: "Gagal menyimpan Cover HD", Toast.LENGTH_LONG).show()
                            }
                        }
                    }
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (project.renderSettings.showSafeZone) Color(0xCCFF3B5C) else pal.wellBg)
                        .border(1.dp, if (project.renderSettings.showSafeZone) Color(0xFFFF6B7A) else pal.borderMid, RoundedCornerShape(50))
                        .clickable {
                            onProjectChange(
                                project.copy(renderSettings = project.renderSettings.copy(showSafeZone = !project.renderSettings.showSafeZone))
                            )
                        }
                        .padding(horizontal = 9.dp, vertical = 4.dp)
                        .testTag("safe_zone_toggle")
                ) {
                    Text(
                        "Safe Zone",
                        color = if (project.renderSettings.showSafeZone) Color.White else pal.textSecondary,
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
                GlassMiniPill(if (previewExpanded) "Perkecil" else "Perbesar", pal) { previewExpanded = !previewExpanded }
                Text(
                    text = when {
                        !ready -> "LOADING"
                        engineInitializing -> "INIT 3D"
                        else -> "READY"
                    },
                    color = when {
                        !ready || engineInitializing -> Color(0xFF60B8FF)
                        else -> pal.iosGreen
                    },
                    fontSize = 9.sp,
                    fontWeight = FontWeight.Bold
                )
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(previewHeight)
                    .clip(RoundedCornerShape(18.dp))
                    .background(Color(0xFF06080D))
                    .border(1.dp, pal.borderMid, RoundedCornerShape(18.dp)),
                contentAlignment = Alignment.Center
            ) {
                AndroidView(
                    factory = { runtime.createWebView() },
                    modifier = Modifier.fillMaxSize(),
                    update = {}
                )
                if (isRendering && liveBitmap != null) {
                    Image(
                        bitmap = liveBitmap.asImageBitmap(),
                        contentDescription = "Live Render Frame",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxSize().background(Color(0xFF06080D))
                    )
                }
                if (project.renderSettings.showSafeZone && !isRendering) {
                    TikTokSafeZoneOverlay(modifier = Modifier.fillMaxSize())
                }
                if (!isRendering && (!ready || engineInitializing)) {
                    PreviewInitLoadingPill(
                        stageMessage = if (!ready) "Memuat Canvas…" else initStageMessage
                    )
                }

                // LIVE TELEMETRY HUD melayang di atas preview!
                if (isRendering) {
                    Row(
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(10.dp)
                            .clip(RoundedCornerShape(50))
                            .background(Color(0xCC0A0F18))
                            .border(1.dp, Color(0x55FFFFFF), RoundedCornerShape(50))
                            .padding(horizontal = 11.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(Modifier.size(7.dp).background(Color(0xFFFF453A), CircleShape))
                        Spacer(Modifier.width(6.dp))
                        val fpsTxt = String.format(java.util.Locale.US, "%.1f", speedFps)
                        val hudTxt = if (speedFps > 0.1) "LIVE · $pct% · $fpsTxt fps · ETA ${etaSec}s" else "LIVE · $pct%"
                        Text(hudTxt, color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                    }
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .padding(10.dp)
                            .clip(RoundedCornerShape(50))
                            .background(Color(0xB80A0F18))
                            .border(1.dp, Color(0x40FFFFFF), RoundedCornerShape(50))
                            .padding(horizontal = 10.dp, vertical = 4.dp)
                    ) {
                        Text("F $renderDone / $renderTotal", color = Color(0xFFE4ECF7), fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                    }
                } else if (ready && !engineInitializing) {
                    Row(
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(8.dp)
                            .clip(RoundedCornerShape(50))
                            .background(Color(0xB80A0F18))
                            .border(1.dp, Color(0x38FFFFFF), RoundedCornerShape(50))
                            .padding(horizontal = 9.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Box(Modifier.size(6.dp).background(pal.iosGreen, CircleShape))
                        val scaleLabel = String.format(java.util.Locale.US, "%.1f×", previewScale.coerceIn(0.2f, 1.0f))
                        val tags = buildString {
                            append("PREVIEW $scaleLabel")
                            if (lastRenderMs > 0.1) append(" · ${lastRenderMs.roundToInt()}ms")
                            if (isSoftwareGpu) append(" · FAST")
                            if (threeLoaded) append(" · 3D")
                            if (fontsPreloaded && !isSoftwareGpu) append(" · FONT")
                        }
                        Text(tags, color = Color(0xFFE4ECF7), fontSize = 9.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                    }
                }
            }
            val displayFrame = if (isRendering) renderDone else (previewFrame + 1)
            val totalF = project.renderSettings.totalFrames()
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Frame $displayFrame / $totalF", color = pal.textSecondary, fontSize = 11.sp)
                Spacer(Modifier.weight(1f))
                Text("%.2fs".format((displayFrame - 1).coerceAtLeast(0).toFloat() / project.renderSettings.fps.coerceAtLeast(1)), color = pal.textMuted, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
            }
            LiquidGlassSlider(
                value = if (isRendering) renderDone.toFloat() else previewFrame.toFloat(),
                onValueChange = { if (!isRendering) previewFrame = it.roundToInt() },
                valueRange = 0f..(totalF - 1).coerceAtLeast(1).toFloat(),
                pal = pal
            )

            // SCENE JUMP BAR v4.0 (Multi-Scene Preview Scrubber)
            val scenesList = parsedMeta?.scenes.orEmpty()
            if (scenesList.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("SCENE:", color = pal.textMuted, fontSize = 9.5.sp, fontWeight = FontWeight.Bold)
                    scenesList.forEach { scene ->
                        val isActiveScene = currentPlayheadSec >= scene.startSeconds && currentPlayheadSec < scene.endSeconds
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(if (isActiveScene) pal.iosBlue else pal.wellBg)
                                .border(1.dp, if (isActiveScene) Color.White.copy(alpha = 0.6f) else pal.borderMid, RoundedCornerShape(50))
                                .clickable(enabled = !isRendering) {
                                    isPlayingPreview = false
                                    val targetFrame = (scene.startSeconds * project.renderSettings.fps).roundToInt()
                                        .coerceIn(0, (totalF - 1).coerceAtLeast(0))
                                    previewFrame = targetFrame
                                }
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        ) {
                            Text(
                                text = "${scene.label} (${scene.startSeconds.roundToInt()}s)",
                                color = if (isActiveScene) Color.White else pal.textPrimary,
                                fontSize = 9.5.sp,
                                fontWeight = if (isActiveScene) FontWeight.Bold else FontWeight.Medium
                            )
                        }
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                GlassPrimaryButton(
                    text = if (isPlayingPreview) "⏸ Jeda" else "▶ Putar",
                    pal = pal,
                    onClick = { isPlayingPreview = !isPlayingPreview },
                    enabled = ready && !isRendering,
                    modifier = Modifier.weight(1.3f)
                )
                GlassSecondaryButton(
                    text = if (previewHalfSpeed) "0.5×" else "1×",
                    pal = pal,
                    onClick = { previewHalfSpeed = !previewHalfSpeed },
                    enabled = ready && !isRendering,
                    modifier = Modifier.weight(0.7f)
                )
                GlassSecondaryButton(
                    text = "Refresh",
                    pal = pal,
                    onClick = { isPlayingPreview = false; onPreview(previewFrame) },
                    enabled = ready && !isRendering,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        if (runtimeError != null) {
            CompactErrorPill(
                activity = activity,
                error = runtimeError,
                isLight = pal.isLight,
                onDismiss = onDismissRuntimeError
            )
        }

        // KARTU 4-TRACK AUDIO MIXER v4.0 + SIDECHAIN AUTO-DUCKING + MINI-NLE TIMELINE
        GlassPanel(pal) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("4-TRACK STUDIO SOUND ENGINE v4.0", color = pal.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
                    Text(
                        if (hasAudioInCode) "$cueCount SFX · BGM: $activeBgmPreset · Bed: $ambienceName" else "248 SFX + 21 Ambience + 6 Procedural BGM + VO",
                        color = if (hasAudioInCode) pal.iosGreen else pal.textMuted, fontSize = 10.sp
                    )
                }
                GlassMiniPill("▶ 269 SFX", pal) { showAudition = true }
                Spacer(Modifier.width(8.dp))
                LiquidGlassSwitch(
                    checked = project.renderSettings.includeAudio,
                    pal = pal,
                    onCheckedChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(includeAudio = it))) }
                )
            }

            if (project.renderSettings.includeAudio) {
                // TRACK 1: VOICEOVER (VO) + OFFSET + VOLUME
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(pal.wellBg)
                        .border(1.dp, pal.borderMid, RoundedCornerShape(14.dp))
                        .padding(horizontal = 11.dp, vertical = 9.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Column(Modifier.weight(1f)) {
                            Text("Track 1 · Voiceover (VO & Auto Lip-Sync)", color = pal.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            Text(
                                if (hasVoiceover) "${project.renderSettings.voiceoverName} (Offset +${"%.1f".format(java.util.Locale.US, project.renderSettings.voiceoverOffsetSec)}s)"
                                else "Sinergi `audio.react.vo(frame)` & `actor.enableAutoLipSync(true)`",
                                color = if (hasVoiceover) pal.iosBlue else pal.textMuted,
                                fontSize = 9.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                        }
                        GlassMiniPill(if (hasVoiceover) "Ganti VO" else "Impor VO", pal) { onPickVoiceover() }
                        if (hasVoiceover) {
                            GlassMiniPill("Hapus", pal) {
                                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(voiceoverUri = "", voiceoverName = "", voiceoverOffsetSec = 0f)))
                            }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Vol VO ${(project.renderSettings.voiceoverVolume * 100).roundToInt()}%", color = pal.textSecondary, fontSize = 10.sp, modifier = Modifier.width(68.dp))
                        LiquidGlassSlider(
                            value = project.renderSettings.voiceoverVolume,
                            onValueChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(voiceoverVolume = it))) },
                            valueRange = 0f..1.5f,
                            pal = pal,
                            modifier = Modifier.weight(1f)
                        )
                        GlassMiniPill("Offset +0.5s", pal) {
                            val nextOff = ((project.renderSettings.voiceoverOffsetSec + 0.5f) % 5.0f)
                            onProjectChange(project.copy(renderSettings = project.renderSettings.copy(voiceoverOffsetSec = nextOff)))
                        }
                    }
                }

                // TRACK 2: BGM / MUSIK (PROCEDURAL `music.bed` PRESETS OR CUSTOM MP3/WAV)
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(pal.wellBg)
                        .border(1.dp, pal.borderMid, RoundedCornerShape(14.dp))
                        .padding(horizontal = 11.dp, vertical = 9.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Column(Modifier.weight(1f)) {
                            Text("Track 2 · BGM / Musik (`music.bed` & Beat-Sync)", color = pal.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            Text(
                                if (hasCustomBgm) "Kustom: ${project.renderSettings.bgmName}"
                                else "Preset Aktif: $activeBgmPreset · `audio.react.bgm(frame)`",
                                color = if (hasCustomBgm || activeBgmPreset != "none") pal.iosGreen else pal.textMuted,
                                fontSize = 9.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                        }
                        if (activeBgmPreset != "none" && !hasCustomBgm) {
                            GlassMiniPill("▶ Tes BGM", pal) {
                                app.codetovideo.studio.render.AudioAuditionPlayer.playBgmPreset(activeBgmPreset)
                            }
                        }
                        GlassMiniPill(if (hasCustomBgm) "Ganti MP3" else "Impor MP3", pal) { onPickBgm() }
                        if (hasCustomBgm) {
                            GlassMiniPill("Hapus", pal) {
                                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(bgmUri = "", bgmName = "")))
                            }
                        }
                    }

                    // Horizontal Procedural BGM Selector
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        val allBgmChoices = listOf("none" to "Off") + app.codetovideo.studio.render.SfxCatalog.BGM_PRESETS.map { it.id to it.id }
                        allBgmChoices.forEach { (presetId, label) ->
                            val isSel = activeBgmPreset == presetId && !hasCustomBgm
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(if (isSel) pal.iosBlue else Color.Transparent)
                                    .border(1.dp, if (isSel) pal.iosBlue else pal.borderMid, RoundedCornerShape(50))
                                    .clickable {
                                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(bgmPreset = presetId, bgmUri = "", bgmName = "")))
                                        if (presetId != "none") {
                                            app.codetovideo.studio.render.AudioAuditionPlayer.playBgmPreset(presetId)
                                        } else {
                                            app.codetovideo.studio.render.AudioAuditionPlayer.stop()
                                        }
                                    }
                                    .padding(horizontal = 9.dp, vertical = 4.dp)
                            ) {
                                Text(label, color = if (isSel) Color.White else pal.textPrimary, fontSize = 9.5.sp, fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium)
                            }
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Vol BGM ${(project.renderSettings.bgmVolume * 100).roundToInt()}%", color = pal.textSecondary, fontSize = 10.sp, modifier = Modifier.width(68.dp))
                        LiquidGlassSlider(
                            value = project.renderSettings.bgmVolume,
                            onValueChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(bgmVolume = it))) },
                            valueRange = 0f..1.5f,
                            pal = pal,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                // TRACK 3 & 4: STUDIO SFX (265+) & AMBIENCE BED SLIDERS
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row {
                        Text("Track 3 · Volume Studio SFX & Spatial Foley", color = pal.textSecondary, fontSize = 11.sp)
                        Spacer(Modifier.weight(1f))
                        Text("${(project.renderSettings.sfxVolume * 100).roundToInt()}%", color = pal.textPrimary, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                    }
                    LiquidGlassSlider(
                        value = project.renderSettings.sfxVolume,
                        onValueChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(sfxVolume = it))) },
                        valueRange = 0f..1.5f,
                        pal = pal
                    )
                }

                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row {
                        Text("Track 4 · Volume Ambience Bed ($ambienceName)", color = pal.textSecondary, fontSize = 11.sp)
                        Spacer(Modifier.weight(1f))
                        Text("${(project.renderSettings.ambienceVolume * 100).roundToInt()}%", color = pal.textPrimary, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                    }
                    LiquidGlassSlider(
                        value = project.renderSettings.ambienceVolume,
                        onValueChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(ambienceVolume = it))) },
                        valueRange = 0f..1.5f,
                        pal = pal
                    )
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("True Sidechain Auto-Ducking (VO + Impact SFX)", color = pal.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.Medium)
                        Text("Turunkan volume BGM & Ambience otomatis dengan smooth attack/release saat VO berbicara", color = pal.textMuted, fontSize = 9.5.sp)
                    }
                    LiquidGlassSwitch(
                        checked = project.renderSettings.autoDucking,
                        pal = pal,
                        onCheckedChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(autoDucking = it))) }
                    )
                }

                AudioCueTimelineStrip(
                    activity = activity,
                    audioConfig = effectiveAudio,
                    durationSeconds = project.renderSettings.durationSeconds,
                    currentPlayheadSec = currentPlayheadSec,
                    hasUnsyncedOverrides = project.audioCueOverrides != null,
                    isLight = pal.isLight,
                    onCuesChanged = { newCues ->
                        onProjectChange(project.copy(audioCueOverrides = newCues))
                    },
                    onWriteBackToCode = {
                        val updatedSource = ProjectMetadataParser.writeBackMetadata(
                            source = project.sourceBody,
                            cues = effectiveAudio.cues
                        )
                        onProjectChange(project.copy(sourceBody = updatedSource, audioCueOverrides = null))
                        Toast.makeText(activity, "Pin SFX ditulis ke /*<studio-meta>*/!", Toast.LENGTH_SHORT).show()
                    },
                    scenes = parsedMeta?.scenes.orEmpty(),
                    subtitles = effectiveSubtitles,
                    bgmPreset = activeBgmPreset,
                    onSeekSeconds = { targetSec ->
                        if (!isRendering) {
                            isPlayingPreview = false
                            previewFrame = (targetSec * project.renderSettings.fps).roundToInt()
                                .coerceIn(0, (project.renderSettings.totalFrames() - 1).coerceAtLeast(0))
                        }
                    }
                )
            }
        }

        // KARTU VIRAL SUBTITLE / KARAOKE ENGINE
        GlassPanel(pal) {
            ViralSubtitlePanel(
                config = effectiveSubtitles,
                isLight = pal.isLight,
                onConfigChange = { nextSub ->
                    onProjectChange(project.copy(subtitleConfig = nextSub))
                },
                onWriteBackToCode = {
                    val updatedSource = ProjectMetadataParser.writeBackMetadata(
                        source = project.sourceBody,
                        subtitles = effectiveSubtitles
                    )
                    onProjectChange(project.copy(sourceBody = updatedSource, subtitleConfig = StudioSubtitleConfig()))
                    Toast.makeText(activity, "Subtitle ditulis ke /*<studio-meta>*/!", Toast.LENGTH_SHORT).show()
                }
            )
        }

        GlassPanel(pal) {
            Text("OUTPUT SETTINGS v4.0", color = pal.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
            GlassSegmentBar("Standar Resolusi (Sisi Pendek)", listOf("480", "720", "1080", "1440", "2160"), project.renderSettings.longEdge.toString(), pal) {
                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(longEdge = it.toInt())))
            }
            GlassSegmentBar("Aspect ratio", listOf("9:16", "16:9", "1:1", "4:5"), project.renderSettings.aspect, pal) {
                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(aspect = it)))
            }
            GlassSegmentBar("Frame rate (FPS)", listOf("24", "30", "60"), project.renderSettings.fps.toString(), pal) {
                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(fps = it.toInt())))
            }
            val blurSelected = when (project.renderSettings.motionBlurSamples) {
                4 -> "4x"
                2 -> "2x"
                else -> "Off"
            }
            GlassSegmentBar("Sub-Frame Motion Blur (Cinema Shutter)", listOf("Off", "2x", "4x"), blurSelected, pal) { pick ->
                val samples = when (pick) {
                    "4x" -> 4
                    "2x" -> 2
                    else -> 1
                }
                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(motionBlurSamples = samples)))
            }
            GlassSegmentBar("Quality (H.264 Bitrate)", listOf("low", "medium", "high", "ultra"), project.renderSettings.quality, pal) {
                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(quality = it)))
            }
            GlassSegmentBar(
                "Overlay Export Mode (CapCut / Alight Motion Blend)",
                StudioProject.OVERLAY_EXPORT_MODES,
                project.renderSettings.overlayExportMode,
                pal
            ) { mode ->
                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(overlayExportMode = mode)))
            }

            // CINEMA COLOR GRADING PRESET SELECTOR (fx.grade)
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Cinema Color Grading & Film Finish (fx.grade)", color = pal.textSecondary, fontSize = 11.sp)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    StudioProject.COLOR_GRADE_PRESETS.forEach { preset ->
                        val isSel = project.renderSettings.colorGradePreset == preset
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(if (isSel) pal.iosBlue else pal.wellBg)
                                .border(1.dp, if (isSel) Color.White.copy(alpha = 0.6f) else pal.borderMid, RoundedCornerShape(50))
                                .clickable {
                                    onProjectChange(project.copy(renderSettings = project.renderSettings.copy(colorGradePreset = preset)))
                                }
                                .padding(horizontal = 11.dp, vertical = 6.dp)
                        ) {
                            Text(
                                text = preset,
                                color = if (isSel) Color.White else pal.textPrimary,
                                fontSize = 10.sp,
                                fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium
                            )
                        }
                    }
                }
            }

            // CUSTOM DURATION PICKER v4.0 (1s - 180s / 03:00 + Presets + Manual Input + Quick Sync)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "Durasi Video (1s – 180s / 3 Menit)",
                        color = pal.textSecondary,
                        fontSize = 11.sp
                    )
                    Spacer(Modifier.weight(1f))
                    Text(
                        "${project.renderSettings.durationSeconds}s (${ProjectMetadataParser.formatDurationMmSs(project.renderSettings.durationSeconds)})",
                        color = pal.iosBlue,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                }

                val durationPresets = listOf(5, 10, 15, 30, 45, 60, 90, 120, 150, 180)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    durationPresets.forEach { sec ->
                        val isSel = project.renderSettings.durationSeconds == sec
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(if (isSel) pal.iosBlue else pal.wellBg)
                                .border(1.dp, if (isSel) Color.White.copy(alpha = 0.6f) else pal.borderMid, RoundedCornerShape(50))
                                .clickable {
                                    manualDurationText = sec.toString()
                                    onProjectChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = sec)))
                                }
                                .padding(horizontal = 11.dp, vertical = 6.dp)
                        ) {
                            Text(
                                text = "${sec}s",
                                color = if (isSel) Color.White else pal.textPrimary,
                                fontSize = 10.5.sp,
                                fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium
                            )
                        }
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .weight(1.1f)
                            .clip(RoundedCornerShape(12.dp))
                            .background(pal.wellBg)
                            .border(1.dp, pal.borderMid, RoundedCornerShape(12.dp))
                            .padding(horizontal = 10.dp, vertical = 8.dp)
                    ) {
                        BasicTextField(
                            value = manualDurationText,
                            onValueChange = { raw ->
                                manualDurationText = raw.take(8)
                                val parsed = ProjectMetadataParser.parseFlexibleDurationSeconds(manualDurationText)
                                if (parsed != null) {
                                    onProjectChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = parsed)))
                                }
                            },
                            singleLine = true,
                            textStyle = TextStyle(color = pal.textPrimary, fontSize = 11.5.sp, fontFamily = FontFamily.Monospace),
                            cursorBrush = SolidColor(pal.iosBlue),
                            modifier = Modifier.fillMaxWidth(),
                            decorationBox = { inner ->
                                Box {
                                    if (manualDurationText.isEmpty()) {
                                        Text("Detik / mm:ss (mis. 01:45)", color = pal.textMuted, fontSize = 10.5.sp)
                                    }
                                    inner()
                                }
                            }
                        )
                    }

                    GlassMiniPill("Ikuti Skrip", pal) {
                        val scriptSec = (parsedMeta?.defaultDurationSeconds ?: 10).coerceIn(1, ProjectMetadataParser.MAX_DURATION_SECONDS)
                        manualDurationText = scriptSec.toString()
                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = scriptSec)))
                        Toast.makeText(activity, "Durasi disamakan dengan skrip: ${scriptSec}s", Toast.LENGTH_SHORT).show()
                    }

                    GlassMiniPill("Ikuti Audio VO/BGM", pal) {
                        val targetUri = project.renderSettings.voiceoverUri.ifBlank { project.renderSettings.bgmUri }
                        if (targetUri.isBlank()) {
                            Toast.makeText(activity, "Pilih file Voiceover / BGM terlebih dahulu di panel Audio Mixer.", Toast.LENGTH_SHORT).show()
                        } else {
                            coroutineScope.launch {
                                val audioSec = withContext(Dispatchers.IO) {
                                    ProceduralAudioEngine.getAudioDurationSeconds(activity, targetUri)
                                }
                                if (audioSec != null) {
                                    manualDurationText = audioSec.toString()
                                    onProjectChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = audioSec)))
                                    Toast.makeText(activity, "Durasi disamakan dengan Audio VO/BGM: ${audioSec}s", Toast.LENGTH_SHORT).show()
                                } else {
                                    Toast.makeText(activity, "Gagal membaca durasi file audio.", Toast.LENGTH_SHORT).show()
                                }
                            }
                        }
                    }
                }
            }

            val (w, h) = project.renderSettings.dimensions()
            val codecLabel = if (project.renderSettings.includeAudio && hasAudioInCode) "H.264 + AAC / MP4" else "H.264 / MP4"
            val blurTag = if (project.renderSettings.motionBlurSamples > 1) " · Blur ${project.renderSettings.motionBlurSamples}x" else ""
            val gradeTag = if (project.renderSettings.colorGradePreset != "none") " · Grade ${project.renderSettings.colorGradePreset}" else ""
            val overlayTag = if (project.renderSettings.overlayExportMode != "normal") " · Overlay ${project.renderSettings.overlayExportMode}" else ""
            Text("Output: ${w}×${h} px · ${project.renderSettings.totalFrames()} frames$blurTag$gradeTag$overlayTag · $codecLabel", color = pal.textMuted, fontSize = 10.sp)
        }

        GlassPanel(pal) {
            Text("EXPORT & BATCH AUTO-REFRAME QUEUE v4.0", color = pal.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
            if (isRendering) {
                LinearProgressIndicator(
                    progress = { if (renderTotal > 0) renderDone.toFloat() / renderTotal else 0f },
                    modifier = Modifier.fillMaxWidth().height(7.dp).clip(RoundedCornerShape(50)),
                    color = pal.iosBlue,
                    trackColor = pal.wellBg
                )
                Text(renderMessage, color = pal.textSecondary, fontSize = 11.sp)
                GlassSecondaryButton("Batal Render", pal, onClick = onCancel, modifier = Modifier.fillMaxWidth())
            } else {
                GlassPrimaryButton(
                    "Render MP4 (${project.renderSettings.dimensions().first}×${project.renderSettings.dimensions().second})",
                    pal,
                    onClick = onRender,
                    enabled = ready && exportSupported,
                    modifier = Modifier.fillMaxWidth().testTag("render_mp4_button")
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    GlassSecondaryButton(
                        "⚡ Draft Kilat (480p)",
                        pal,
                        onClick = onDraftRender,
                        enabled = ready && exportSupported,
                        modifier = Modifier.weight(1f).testTag("render_draft_480p_button")
                    )
                    GlassSecondaryButton(
                        "📦 Batch (9:16 + 16:9)",
                        pal,
                        onClick = onBatchRender,
                        enabled = ready && exportSupported,
                        modifier = Modifier.weight(1f).testTag("render_batch_button")
                    )
                }
                if (renderMessage.isNotBlank()) Text(renderMessage, color = pal.textSecondary, fontSize = 11.sp)
            }
        }
    }

    if (showAudition) SfxAuditionDialog(activity = activity, pal = pal, onDismiss = { showAudition = false })
}

@Composable
private fun GalleryScreen(
    activity: MainActivity,
    pal: GlassPalette,
    keyRefresh: Int,
    onShare: (GalleryVideo) -> Unit,
    onRename: (GalleryVideo, String) -> Unit,
    onDelete: (GalleryVideo) -> Unit
) {
    var videos by remember { mutableStateOf<List<GalleryVideo>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var selectedVideo by remember { mutableStateOf<GalleryVideo?>(null) }
    var renameTarget by remember { mutableStateOf<GalleryVideo?>(null) }
    var renameValue by remember { mutableStateOf("") }

    LaunchedEffect(keyRefresh) {
        loading = true
        videos = withContext(Dispatchers.IO) { runCatching { GalleryRepository(activity).videos() }.getOrDefault(emptyList()) }
        loading = false
    }

    PageColumn {
        SectionHeader("Galeri Pro v4.0", "Hasil render MP4 di Movies/CodeToVideoStudio", pal)
        if (loading) {
            Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = pal.iosBlue, strokeWidth = 2.dp)
            }
        } else if (videos.isEmpty()) {
            GlassPanel(pal) {
                Text("Belum ada video", color = pal.textPrimary, fontWeight = FontWeight.SemiBold)
                Text("Hasil render MP4 akan muncul di sini setelah divalidasi.", color = pal.textSecondary, fontSize = 12.sp)
            }
        }
        videos.forEach { video ->
            var thumbnail by remember(video.uri) { mutableStateOf<Bitmap?>(null) }
            LaunchedEffect(video.uri) {
                thumbnail = withContext(Dispatchers.IO) {
                    GalleryRepository(activity).loadThumbnail(video.uri, video.durationMs)
                }
            }
            GlassPanel(pal) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(56.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(pal.wellBg)
                            .border(1.dp, pal.borderMid, RoundedCornerShape(14.dp))
                            .clickable { selectedVideo = video },
                        contentAlignment = Alignment.Center
                    ) {
                        val bmp = thumbnail
                        if (bmp != null) {
                            Image(
                                bitmap = bmp.asImageBitmap(),
                                contentDescription = video.name,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize()
                            )
                            Box(
                                modifier = Modifier
                                    .size(22.dp)
                                    .clip(CircleShape)
                                    .background(Color(0x99000000)),
                                contentAlignment = Alignment.Center
                            ) {
                                Text("▶", color = Color.White, fontSize = 10.sp)
                            }
                        } else {
                            Text("▶", color = pal.textPrimary, fontSize = 16.sp)
                        }
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(video.name, color = pal.textPrimary, fontWeight = FontWeight.SemiBold, fontSize = 12.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            "${video.resolutionLabel()} · ${video.durationLabel()} · ${GalleryRepository(activity).sizeLabel(video.sizeBytes)}",
                            color = pal.iosBlue,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(video.dateLabel(), color = pal.textMuted, fontSize = 9.sp)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    GlassPrimaryButton("Putar", pal, onClick = { selectedVideo = video }, modifier = Modifier.weight(1f))
                    GlassSecondaryButton("Bagikan", pal, onClick = { onShare(video) }, modifier = Modifier.weight(1f))
                    GlassMiniPill("Rename", pal) {
                        renameTarget = video
                        renameValue = video.name.removeSuffix(".mp4")
                    }
                    GlassMiniPill("Hapus", pal) { onDelete(video) }
                }
            }
        }
    }

    renameTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            containerColor = pal.dialogBg,
            title = { Text("Ubah Nama Video MP4", color = pal.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold) },
            text = {
                OutlinedTextField(
                    value = renameValue,
                    onValueChange = { renameValue = it.take(80) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    label = { Text("Nama file (.mp4)") }
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (renameValue.isNotBlank()) onRename(target, renameValue.trim())
                    renameTarget = null
                }) {
                    Text("Simpan", color = pal.iosBlue)
                }
            },
            dismissButton = {
                TextButton(onClick = { renameTarget = null }) {
                    Text("Batal", color = pal.textSecondary)
                }
            }
        )
    }

    selectedVideo?.let { video ->
        AlertDialog(
            onDismissRequest = { selectedVideo = null },
            containerColor = pal.dialogBg,
            title = { Text(video.name, color = pal.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 14.sp) },
            text = {
                AndroidView(
                    factory = { ctx ->
                        VideoView(ctx).apply {
                            setMediaController(MediaController(ctx))
                            setVideoURI(video.uri)
                            setOnPreparedListener { player -> player.isLooping = false; start() }
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(230.dp).clip(RoundedCornerShape(14.dp))
                )
            },
            confirmButton = { TextButton(onClick = { selectedVideo = null }) { Text("Tutup", color = pal.iosBlue) } }
        )
    }
}

@Composable
private fun ProjectsScreen(
    activity: MainActivity,
    pal: GlassPalette,
    keyRefresh: Int,
    currentProjectId: String,
    onOpen: (StudioProject) -> Unit,
    onNew: () -> Unit,
    onDuplicate: (StudioProject) -> Unit,
    onRename: (StudioProject, String) -> Unit,
    onDelete: (StudioProject) -> Unit,
    onImport: () -> Unit,
    onExportCurrent: () -> Unit
) {
    var projects by remember { mutableStateOf<List<StudioProject>>(emptyList()) }
    var renameTarget by remember { mutableStateOf<StudioProject?>(null) }
    var renameValue by remember { mutableStateOf("") }
    LaunchedEffect(keyRefresh) { projects = withContext(Dispatchers.IO) { activity.projects.list() } }

    PageColumn {
        SectionHeader("Simpan", "Proyek JSON tersimpan lokal di perangkat.", pal)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            GlassPrimaryButton("+ New Project", pal, onClick = onNew, modifier = Modifier.weight(1f))
            GlassSecondaryButton("Import JSON", pal, onClick = onImport, modifier = Modifier.weight(1f))
        }
        GlassSecondaryButton("Export proyek aktif sebagai JSON", pal, onClick = onExportCurrent, modifier = Modifier.fillMaxWidth())
        if (projects.isEmpty()) GlassPanel(pal) { Text("Belum ada proyek tersimpan.", color = pal.textSecondary, fontSize = 12.sp) }
        projects.forEach { item ->
            GlassPanel(pal) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(item.name, color = pal.textPrimary, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                        Text(
                            if (item.projectId == currentProjectId) "PROYEK AKTIF" else "${item.renderSettings.aspect} · ${item.renderSettings.fps} FPS · ${item.renderSettings.durationSeconds}s",
                            color = if (item.projectId == currentProjectId) pal.iosGreen else pal.textMuted,
                            fontSize = 10.sp
                        )
                    }
                    GlassMiniPill("Open", pal) { onOpen(item) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    GlassMiniPill("Duplicate", pal) { onDuplicate(item) }
                    GlassMiniPill("Rename", pal) { renameTarget = item; renameValue = item.name }
                    GlassMiniPill("Delete", pal) { onDelete(item) }
                }
            }
        }
    }

    renameTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            containerColor = pal.dialogBg,
            title = { Text("Rename Project", color = pal.textPrimary) },
            text = { OutlinedTextField(value = renameValue, onValueChange = { renameValue = it.take(80) }, singleLine = true, shape = RoundedCornerShape(14.dp)) },
            confirmButton = {
                TextButton(onClick = { if (renameValue.isNotBlank()) onRename(target, renameValue.trim()); renameTarget = null }) {
                    Text("Save", color = pal.iosBlue)
                }
            },
            dismissButton = { TextButton(onClick = { renameTarget = null }) { Text("Cancel", color = pal.textSecondary) } }
        )
    }
}

@Composable
private fun DocsScreen(
    activity: MainActivity,
    pal: GlassPalette,
    onOpenWizard: () -> Unit,
    onSave: () -> Unit
) {
    val content = remember { activity.assets.open("docs/skill.md").bufferedReader().use { it.readText() } }
    val clipboard = LocalClipboardManager.current
    PageColumn {
        SectionHeader("Docs v4.0", "Director's Cut OS · audio.react, Auto Lip-Sync, phys2D/3D, 269 SFX, music.bed & Smart Props 3D.", pal)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            GlassPrimaryButton(
                text = "✨ Salin Master Prompt v4.0",
                pal = pal,
                onClick = {
                    clipboard.setText(AnnotatedString(MasterPromptV30.buildCopyablePrompt()))
                    Toast.makeText(activity, "Master Prompt v4.0 disalin! Tempel ke Gemini.", Toast.LENGTH_LONG).show()
                },
                modifier = Modifier.weight(1.3f).testTag("docs_copy_master_prompt_button")
            )
            GlassSecondaryButton(
                text = "🪄 Prompt Wizard",
                pal = pal,
                onClick = onOpenWizard,
                modifier = Modifier.weight(1f).testTag("docs_open_wizard_button")
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            GlassSecondaryButton("Salin Docs Lengkap", pal, onClick = {
                clipboard.setText(AnnotatedString(content))
                Toast.makeText(activity, "Docs v4.0 disalin", Toast.LENGTH_SHORT).show()
            }, modifier = Modifier.weight(1f))
            GlassSecondaryButton("Unduh .md", pal, onClick = onSave, modifier = Modifier.weight(1f))
        }
        GlassPanel(pal) {
            Text(content, color = pal.textPrimary, fontFamily = FontFamily.Monospace, fontSize = 10.sp, lineHeight = 15.sp)
        }
    }
}

