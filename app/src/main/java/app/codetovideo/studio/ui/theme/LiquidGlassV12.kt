package app.codetovideo.studio.ui.theme

import android.graphics.RenderEffect as AndroidRenderEffect
import android.graphics.Shader
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RenderEffect
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.ui.CraftIcon
import app.codetovideo.studio.ui.StudioIcon

/**
 * CodeToVideo Studio v12.0 (Phase 5) — Aether Cinema Liquid Glass Design System Tokens.
 *
 * Refined dark-first mobile cinema environment with translucent floating panels,
 * controlled API 31+ RenderEffect backdrop blur, subtle top-edge specular highlight,
 * and clean API 29-30 translucent fallback without software bitmap blur on the UI thread.
 */
@Immutable
data class LiquidGlassTokens(
    val isDark: Boolean,
    val background: Color,
    val elevatedSurface: Color,
    val glassSurface: Color,
    val glassSurfaceStrong: Color,
    val primaryText: Color,
    val secondaryText: Color,
    val accent: Color,
    val onAccent: Color,
    val borderHighlight: Color,
    val borderSubtle: Color,
    val specularHighlight: Color,
    val shadow: Color,
    val activeSelection: Color,
    val warning: Color,
    val error: Color,
    val success: Color,
    val radiusSm: Dp = 10.dp,
    val radiusMd: Dp = 16.dp,
    val radiusLg: Dp = 22.dp,
    val radiusPill: Dp = 999.dp,
    val spacingXs: Dp = 4.dp,
    val spacingSm: Dp = 8.dp,
    val spacingMd: Dp = 12.dp,
    val spacingLg: Dp = 16.dp,
    val blurRadiusDp: Dp = 18.dp,
    val animationFastMs: Int = 140,
    val animationStandardMs: Int = 220,
    val animationSlowMs: Int = 300
)

val DarkLiquidGlassTokens = LiquidGlassTokens(
    isDark = true,
    background = Color(0xFF060911),
    elevatedSurface = Color(0xE6101624),
    glassSurface = Color(0xB80E1422),
    glassSurfaceStrong = Color(0xD912192A),
    primaryText = Color(0xFFF5F7FB),
    secondaryText = Color(0xFFA7B4C9),
    accent = Color(0xFF38BDF8),
    onAccent = Color(0xFF04101C),
    borderHighlight = Color(0x3DFFFFFF),
    borderSubtle = Color(0x18FFFFFF),
    specularHighlight = Color(0x47FFFFFF),
    shadow = Color(0x8A000000),
    activeSelection = Color(0x3038BDF8),
    warning = Color(0xFFFBBF24),
    error = Color(0xFFFB7185),
    success = Color(0xFF34D399)
)

val LightLiquidGlassTokens = LiquidGlassTokens(
    isDark = false,
    background = Color(0xFFF1F5FA),
    elevatedSurface = Color(0xF0FFFFFF),
    glassSurface = Color(0xCCF7F9FC),
    glassSurfaceStrong = Color(0xE6FFFFFF),
    primaryText = Color(0xFF0E1726),
    secondaryText = Color(0xFF4B5B73),
    accent = Color(0xFF0284C7),
    onAccent = Color(0xFFFFFFFF),
    borderHighlight = Color(0xEBFFFFFF),
    borderSubtle = Color(0x2E64748B),
    specularHighlight = Color(0xFFFFFFFF),
    shadow = Color(0x260F172A),
    activeSelection = Color(0x240284C7),
    warning = Color(0xFFD97706),
    error = Color(0xFFE11D48),
    success = Color(0xFF059669)
)

val LocalLiquidGlassTokens = staticCompositionLocalOf { DarkLiquidGlassTokens }

@Composable
fun ProvideLiquidGlassTokens(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit
) {
    val tokens = if (darkTheme) DarkLiquidGlassTokens else LightLiquidGlassTokens
    CompositionLocalProvider(LocalLiquidGlassTokens provides tokens, content = content)
}

/**
 * Runtime API-level capability descriptor and RenderEffect compatibility guard (Section 1.2).
 *
 * - Android API 31+ (Android 12 / S): Uses real hardware-accelerated `android.graphics.RenderEffect.createBlurEffect`
 *   on dedicated ambient glass layers (NEVER applied directly to the WebView rendering surface).
 * - Android API 29-30 (Android 10-11): Safely bypasses `RenderEffect` (which does not exist below API 31)
 *   and renders calibrated translucent surfaces with specular top-edge highlights and subtle rim borders.
 */
enum class GlassBlurBackend {
    RENDER_EFFECT_API_31,
    TRANSLUCENT_SPECULAR_FALLBACK
}

data class GlassRenderCapability(
    val sdkInt: Int,
    val supportsRenderEffect: Boolean,
    val backend: GlassBlurBackend,
    val fallbackNote: String
)

object LiquidGlassBlurCompat {
    const val MIN_RENDER_EFFECT_SDK = Build.VERSION_CODES.S // 31

    fun evaluateCapability(sdkInt: Int = Build.VERSION.SDK_INT): GlassRenderCapability {
        val supported = sdkInt >= MIN_RENDER_EFFECT_SDK
        return if (supported) {
            GlassRenderCapability(
                sdkInt = sdkInt,
                supportsRenderEffect = true,
                backend = GlassBlurBackend.RENDER_EFFECT_API_31,
                fallbackNote = "Hardware android.graphics.RenderEffect blur active on ambient glass chrome (API $sdkInt)."
            )
        } else {
            GlassRenderCapability(
                sdkInt = sdkInt,
                supportsRenderEffect = false,
                backend = GlassBlurBackend.TRANSLUCENT_SPECULAR_FALLBACK,
                fallbackNote = "API $sdkInt < 31: using translucent surface + specular highlight fallback (no RenderEffect or UI-thread software blur)."
            )
        }
    }

    /**
     * Safely builds a Compose [RenderEffect] blur on API 31+, or returns null below API 31 or for radius <= 0.
     * Callers MUST remember the returned object keyed by `blurRadiusPx` so effects are not recreated on recomposition.
     */
    fun createBlurRenderEffectOrNull(
        blurRadiusPx: Float,
        sdkInt: Int = Build.VERSION.SDK_INT
    ): RenderEffect? {
        if (sdkInt < MIN_RENDER_EFFECT_SDK || !blurRadiusPx.isFinite() || blurRadiusPx <= 0.5f) {
            return null
        }
        return Api31RenderEffectFactory.createBlur(blurRadiusPx)
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private object Api31RenderEffectFactory {
        fun createBlur(radiusPx: Float): RenderEffect {
            val clamped = radiusPx.coerceIn(1f, 64f)
            return AndroidRenderEffect
                .createBlurEffect(clamped, clamped, Shader.TileMode.CLAMP)
                .asComposeRenderEffect()
        }
    }
}

/**
 * Remembers a cached Compose [RenderEffect] on API 31+ without allocating on every recomposition.
 * Returns null below API 31 or when [enabled] is false.
 */
@Composable
fun rememberLiquidGlassBlurEffect(
    blurRadius: Dp = LocalLiquidGlassTokens.current.blurRadiusDp,
    enabled: Boolean = true
): RenderEffect? {
    val density = LocalDensity.current
    val radiusPx = with(density) { blurRadius.toPx() }
    val quantizedPx = (radiusPx * 2f).toInt() / 2f
    return remember(quantizedPx, enabled) {
        if (!enabled) null else LiquidGlassBlurCompat.createBlurRenderEffectOrNull(quantizedPx)
    }
}

/**
 * Applies the Aether Cinema Liquid Glass surface styling:
 * - Refined translucent fill calibrated for legibility over dark cinema viewports
 * - Subtle top-edge specular rim highlight (1dp) and restrained outer border
 * - Optional API 31+ RenderEffect soft backdrop layer strictly isolated behind foreground text so
 *   labels remain crisp and readable at all times.
 */
@Composable
fun Modifier.aetherLiquidGlass(
    cornerRadius: Dp = LocalLiquidGlassTokens.current.radiusMd,
    elevated: Boolean = false,
    accentTint: Color? = null,
    shadowElevation: Dp = if (elevated) 10.dp else 4.dp
): Modifier {
    val tokens = LocalLiquidGlassTokens.current
    val shape = remember(cornerRadius) { RoundedCornerShape(cornerRadius) }
    val baseFill = remember(tokens, elevated, accentTint) {
        when {
            accentTint != null -> accentTint.copy(alpha = if (tokens.isDark) 0.24f else 0.16f)
            elevated -> tokens.glassSurfaceStrong
            else -> tokens.glassSurface
        }
    }
    val bottomFill = remember(tokens, elevated, accentTint) {
        when {
            accentTint != null -> accentTint.copy(alpha = if (tokens.isDark) 0.14f else 0.10f)
            elevated -> tokens.elevatedSurface
            else -> tokens.glassSurface.copy(alpha = if (tokens.isDark) 0.68f else 0.78f)
        }
    }
    val borderBrush = remember(tokens, accentTint) {
        Brush.verticalGradient(
            colors = listOf(
                accentTint?.copy(alpha = 0.55f) ?: tokens.borderHighlight,
                tokens.borderSubtle
            )
        )
    }
    val fillBrush = remember(baseFill, bottomFill) {
        Brush.verticalGradient(colors = listOf(baseFill, bottomFill))
    }
    val specular = tokens.specularHighlight
    return this
        .shadow(
            elevation = shadowElevation,
            shape = shape,
            ambientColor = tokens.shadow,
            spotColor = tokens.shadow,
            clip = false
        )
        .clip(shape)
        .background(brush = fillBrush, shape = shape)
        .border(BorderStroke(1.dp, borderBrush), shape)
        .drawWithContent {
            drawContent()
            val inset = 1.dp.toPx()
            val margin = (cornerRadius.toPx() * 0.65f).coerceAtMost(size.width * 0.3f)
            if (size.width > margin * 2f + 4f) {
                drawLine(
                    brush = Brush.horizontalGradient(
                        colors = listOf(Color.Transparent, specular, Color.Transparent)
                    ),
                    start = Offset(margin, inset),
                    end = Offset(size.width - margin, inset),
                    strokeWidth = 1.dp.toPx()
                )
            }
        }
}

/**
 * Floating translucent cinema panel with optional API 31+ RenderEffect backdrop underlay.
 * Foreground content is NEVER blurred — only the translucent ambient glass layer receives RenderEffect.
 */
@Composable
fun AetherGlassCard(
    modifier: Modifier = Modifier,
    cornerRadius: Dp = LocalLiquidGlassTokens.current.radiusMd,
    elevated: Boolean = true,
    accentTint: Color? = null,
    enableBackdropBlur: Boolean = true,
    contentPadding: PaddingValues = PaddingValues(12.dp),
    content: @Composable BoxScope.() -> Unit
) {
    val tokens = LocalLiquidGlassTokens.current
    val shape = remember(cornerRadius) { RoundedCornerShape(cornerRadius) }
    val blurEffect = rememberLiquidGlassBlurEffect(
        blurRadius = tokens.blurRadiusDp,
        enabled = enableBackdropBlur
    )

    Box(
        modifier = modifier.aetherLiquidGlass(
            cornerRadius = cornerRadius,
            elevated = elevated,
            accentTint = accentTint
        )
    ) {
        if (blurEffect != null) {
            Box(
                modifier = Modifier
                    .matchParentSize()
                    .clip(shape)
                    .graphicsLayer { renderEffect = blurEffect }
                    .background(
                        (accentTint ?: tokens.accent).copy(alpha = if (tokens.isDark) 0.06f else 0.05f)
                    )
            )
        }
        Box(
            modifier = Modifier.padding(contentPadding),
            content = content
        )
    }
}

/**
 * Tactile 48dp-accessible Liquid Glass pill action button/chip.
 */
@Composable
fun AetherGlassActionPill(
    label: String,
    icon: CraftIcon? = null,
    active: Boolean = false,
    enabled: Boolean = true,
    accentTint: Color? = null,
    testTagName: String? = null,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = LocalLiquidGlassTokens.current
    val haptic = LocalHapticFeedback.current
    val effectiveAccent = accentTint ?: tokens.accent
    val bgTint by animateColorAsState(
        targetValue = when {
            !enabled -> tokens.glassSurface.copy(alpha = 0.45f)
            active -> effectiveAccent
            else -> tokens.glassSurfaceStrong
        },
        animationSpec = tween(tokens.animationFastMs),
        label = "pill_bg"
    )
    val contentColor by animateColorAsState(
        targetValue = when {
            !enabled -> tokens.secondaryText.copy(alpha = 0.55f)
            active -> tokens.onAccent
            else -> tokens.primaryText
        },
        animationSpec = tween(tokens.animationFastMs),
        label = "pill_fg"
    )
    val shape = RoundedCornerShape(tokens.radiusPill)
    val tagMod = if (testTagName != null) Modifier.testTag(testTagName) else Modifier

    Row(
        modifier = modifier
            .then(tagMod)
            .minimumInteractiveComponentSize()
            .defaultMinSize(minHeight = 36.dp)
            .clip(shape)
            .background(bgTint, shape)
            .border(
                width = 1.dp,
                color = if (active) effectiveAccent.copy(alpha = 0.75f) else tokens.borderHighlight,
                shape = shape
            )
            .clickable(
                enabled = enabled,
                role = Role.Button,
                onClick = {
                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onClick()
                }
            )
            .padding(horizontal = 12.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        if (icon != null) {
            StudioIcon(icon = icon, tint = contentColor, size = 14.dp)
        }
        Text(
            text = label,
            color = contentColor,
            fontSize = 11.5.sp,
            fontWeight = if (active) FontWeight.Bold else FontWeight.SemiBold,
            fontFamily = StudioSansFamily,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/**
 * Three-Mode Floating Pill Navigation Bar (Section 2):
 * Exactly three primary workspaces: STAGE, TIMELINE, STUDIO BRIDGE.
 * Respects `WindowInsets.navigationBars` and 48dp minimum touch targets.
 */
enum class AetherWorkspaceMode(
    val id: String,
    val label: String,
    val shortLabel: String,
    val icon: CraftIcon
) {
    STAGE("stage", "Stage", "Stage", CraftIcon.FILM),
    TIMELINE("timeline", "Timeline", "Timeline", CraftIcon.TIMELINE),
    STUDIO_BRIDGE("studio_bridge", "Studio Bridge", "Bridge", CraftIcon.CODE);

    companion object {
        fun fromIndex(index: Int): AetherWorkspaceMode =
            entries.getOrElse(index) { STAGE }
    }
}

@Composable
fun AetherFloatingWorkspacePill(
    selectedMode: AetherWorkspaceMode,
    onSelectMode: (AetherWorkspaceMode) -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = LocalLiquidGlassTokens.current
    val haptic = LocalHapticFeedback.current
    val pillShape = RoundedCornerShape(tokens.radiusPill)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        AetherGlassCard(
            modifier = Modifier.testTag("workspace_floating_pill"),
            cornerRadius = tokens.radiusPill,
            elevated = true,
            enableBackdropBlur = true,
            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 5.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                AetherWorkspaceMode.entries.forEach { mode ->
                    val isSelected = mode == selectedMode
                    val itemBg by animateColorAsState(
                        targetValue = if (isSelected) tokens.activeSelection else Color.Transparent,
                        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
                        label = "nav_item_bg_${mode.id}"
                    )
                    val itemFg by animateColorAsState(
                        targetValue = if (isSelected) tokens.accent else tokens.secondaryText,
                        animationSpec = tween(tokens.animationFastMs),
                        label = "nav_item_fg_${mode.id}"
                    )
                    val borderCol = if (isSelected) tokens.accent.copy(alpha = 0.45f) else Color.Transparent

                    Row(
                        modifier = Modifier
                            .testTag("workspace_tab_${mode.id}")
                            .minimumInteractiveComponentSize()
                            .defaultMinSize(minHeight = 44.dp)
                            .clip(pillShape)
                            .background(itemBg, pillShape)
                            .border(1.dp, borderCol, pillShape)
                            .semantics { selected = isSelected }
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                                role = Role.Tab,
                                onClick = {
                                    if (!isSelected) {
                                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                        onSelectMode(mode)
                                    }
                                }
                            )
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        StudioIcon(icon = mode.icon, tint = itemFg, size = 15.dp)
                        Text(
                            text = mode.label,
                            color = itemFg,
                            fontFamily = StudioSansFamily,
                            fontSize = 12.sp,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}
