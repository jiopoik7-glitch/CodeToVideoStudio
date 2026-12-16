package app.codetovideo.studio.ui.theme

import androidx.compose.animation.core.SpringSpec
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.R

/**
 * Single Source of Truth for App Version Synchronization across TopBar, Sound Engine,
 * Script Health Validator, Visual Prompt Wizard, Studio Hub, Onboarding, and SKILL.md.
 */
object AppVersion {
    const val DISPLAY = "v12.5"
    const val FULL = "v12.5.0"
    const val EDITION = "Aether Cinema Edition"
}

/**
 * CodeToVideoStudio v12.5.0 — Refined Deep Slate Liquid Glass Design System
 * Calm Obsidian-Slate Backdrop + Translucent Layered Liquid Glass + 1dp Specular Rim Light
 * + Custom Typography (StudioSans, StudioSerif, StudioMono) + Smooth Spring Physics.
 */
data class StudioPalette(
    val isDark: Boolean,
    val bgBase: Color,
    val bgGradientTop: Color,
    val bgGradientMid: Color,
    val bgGradientBottom: Color,
    val auroraTopLeft: Color,
    val auroraBottomRight: Color,
    val auroraCenter: Color,
    val surfaceTier1: Color,
    val surfaceTier2: Color,
    val glassFillTop: Color,
    val glassFillBottom: Color,
    val glassStrongFill: Color,
    val glassBorderTop: Color,
    val glassBorderBottom: Color,
    val glassInnerHighlight: Color,
    val hairlineBorder: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val accent: Color,
    val accentSoft: Color,
    val onAccent: Color,
    val readyGreen: Color,
    val warningAmber: Color,
    val errorRed: Color,
    val codeBg: Color,
    val codeInk: Color,
    val dockFill: Color,
    val dockSelectedFill: Color
) {
    /** High-opacity modal surface (96-98% alpha) so dialog/sheet cards never bleed through underlying UI. */
    val modalSurface: Color
        get() = if (isDark) Color(0xF60B1220) else Color(0xFAF8FAFC)

    /** Standard dark backdrop scrim behind all dialogs and bottom sheets. */
    val modalScrim: Color
        get() = Color.Black.copy(alpha = 0.72f)
}

val DarkStudioPalette = StudioPalette(
    isDark = true,
    bgBase = Color(0xFF070B14),               // Deep Obsidian Slate
    bgGradientTop = Color(0xFF070B14),
    bgGradientMid = Color(0xFF0B1220),
    bgGradientBottom = Color(0xFF070B14),
    auroraTopLeft = Color(0x281E3A8A),        // Restrained Deep Sapphire glow
    auroraBottomRight = Color(0x1E0F766E),    // Restrained Slate-Teal glow
    auroraCenter = Color(0x1426325C),         // Subtle Slate-Indigo core
    surfaceTier1 = Color(0x14FFFFFF),         // Translucent Liquid Glass Tier-1
    surfaceTier2 = Color(0x21FFFFFF),         // Translucent Liquid Glass Tier-2
    glassFillTop = Color(0x1CFFFFFF),         // Top frosted sheen
    glassFillBottom = Color(0x0DFFFFFF),      // Bottom frosted sheen
    glassStrongFill = Color(0x26FFFFFF),      // Elevated glass surface
    glassBorderTop = Color(0x3DFFFFFF),       // Crisp 1dp Specular Rim Light
    glassBorderBottom = Color(0x0DFFFFFF),    // Soft lower rim
    glassInnerHighlight = Color(0x2BFFFFFF),  // Top inner lens gloss
    hairlineBorder = Color(0x24FFFFFF),
    textPrimary = Color(0xFFF8FAFC),
    textSecondary = Color(0xFFA7B5C9),
    textMuted = Color(0xFF75859C),
    accent = Color(0xFF38BDF8),               // Luminous Sky-Cyan Studio Accent
    accentSoft = Color(0x2438BDF8),
    onAccent = Color(0xFF04101C),
    readyGreen = Color(0xFF34D399),
    warningAmber = Color(0xFFFBBF24),
    errorRed = Color(0xFFFB7185),
    codeBg = Color(0xE0070B14),
    codeInk = Color(0xFFEFF6FF),
    dockFill = Color(0xE60C1322),
    dockSelectedFill = Color(0x2E38BDF8)
)

val LightStudioPalette = StudioPalette(
    isDark = false,
    bgBase = Color(0xFFF2F5FA),               // Frosted Pearl
    bgGradientTop = Color(0xFFF2F5FA),
    bgGradientMid = Color(0xFFEAF0F8),
    bgGradientBottom = Color(0xFFF2F5FA),
    auroraTopLeft = Color(0x59BAE6FD),        // Sky Ice radial glow
    auroraBottomRight = Color(0x42C7D2FE),    // Soft Periwinkle Ice radial glow
    auroraCenter = Color(0x33E0F2FE),
    surfaceTier1 = Color(0xC7FFFFFF),         // Translucent Frosted White (78%)
    surfaceTier2 = Color(0xE0FFFFFF),         // Translucent Frosted White (88%)
    glassFillTop = Color(0xD9FFFFFF),         // 85% white
    glassFillBottom = Color(0xB8FFFFFF),      // 72% white
    glassStrongFill = Color(0xEBFFFFFF),      // 92% white
    glassBorderTop = Color(0xE6FFFFFF),       // Crisp white specular rim top-left
    glassBorderBottom = Color(0x4094A3B8),    // Subtle cool rim bottom-right
    glassInnerHighlight = Color(0xFFFFFFFF),
    hairlineBorder = Color(0x3894A3B8),
    textPrimary = Color(0xFF0F172A),
    textSecondary = Color(0xFF475569),
    textMuted = Color(0xFF64748B),
    accent = Color(0xFF0284C7),               // Deep Sky Sapphire (Light mode high contrast)
    accentSoft = Color(0x1F0284C7),
    onAccent = Color(0xFFFFFFFF),
    readyGreen = Color(0xFF059669),
    warningAmber = Color(0xFFD97706),
    errorRed = Color(0xFFE11D48),
    codeBg = Color(0xFF0B101B),               // High-contrast dark studio code well
    codeInk = Color(0xFFEFF6FF),
    dockFill = Color(0xE6FFFFFF),
    dockSelectedFill = Color(0x220284C7)
)

val LocalStudioPalette = staticCompositionLocalOf { DarkStudioPalette }

/**
 * 1. StudioSans (Plus Jakarta Sans) — Primary UI, buttons, titles, body, tabs, and micro-labels.
 */
val StudioSansFamily = FontFamily(
    Font(R.font.plus_jakarta_sans, FontWeight.Normal),
    Font(R.font.plus_jakarta_sans, FontWeight.Medium),
    Font(R.font.plus_jakarta_sans, FontWeight.SemiBold),
    Font(R.font.plus_jakarta_sans, FontWeight.Bold)
)

/**
 * 2. StudioSerif (Playfair Display) — Editorial accents in Onboarding & Showcase Template Cards.
 */
val StudioSerifFamily = FontFamily(
    Font(R.font.playfair_display, FontWeight.Normal),
    Font(R.font.playfair_display, FontWeight.SemiBold),
    Font(R.font.playfair_display, FontWeight.Bold)
)

/**
 * Secondary clean sans backup alias pointing to StudioSansFamily for consistent Jakarta look.
 */
val StudioInterFamily = StudioSansFamily

/**
 * 3. StudioMono (JetBrains Mono) — STRICTLY for SOURCE.JS code editor, timecodes (01.00s / 15s), and FPS badges.
 */
val StudioMonoFamily = FontFamily(
    Font(R.font.jetbrains_mono, FontWeight.Normal),
    Font(R.font.jetbrains_mono, FontWeight.Medium),
    Font(R.font.jetbrains_mono, FontWeight.Bold)
)

/**
 * Universal iOS Liquid Glass Spring Physics (dampingRatio = 0.78f, stiffness = 420f).
 */
fun <T> studioSpring(): SpringSpec<T> = spring(
    dampingRatio = 0.78f,
    stiffness = 420f
)

private val CraftTypography = Typography(
    displayLarge = TextStyle(
        fontFamily = StudioSerifFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 26.sp,
        lineHeight = 32.sp,
        letterSpacing = (-0.02).em
    ),
    displayMedium = TextStyle(
        fontFamily = StudioSerifFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 21.sp,
        lineHeight = 27.sp,
        letterSpacing = (-0.02).em
    ),
    titleLarge = TextStyle(
        fontFamily = StudioSansFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 18.sp,
        lineHeight = 24.sp,
        letterSpacing = (-0.02).em
    ),
    titleMedium = TextStyle(
        fontFamily = StudioSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        lineHeight = 21.sp,
        letterSpacing = (-0.015).em
    ),
    titleSmall = TextStyle(
        fontFamily = StudioSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 13.sp,
        lineHeight = 18.sp,
        letterSpacing = (-0.01).em
    ),
    bodyLarge = TextStyle(
        fontFamily = StudioSansFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        letterSpacing = 0.em
    ),
    bodyMedium = TextStyle(
        fontFamily = StudioSansFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 13.sp,
        lineHeight = 19.sp,
        letterSpacing = 0.em
    ),
    bodySmall = TextStyle(
        fontFamily = StudioSansFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 11.5.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.em
    ),
    labelLarge = TextStyle(
        fontFamily = StudioSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 12.5.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.01.em
    ),
    labelMedium = TextStyle(
        fontFamily = StudioSansFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 11.5.sp,
        lineHeight = 15.sp,
        letterSpacing = 0.02.em
    ),
    labelSmall = TextStyle(
        fontFamily = StudioSansFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 10.5.sp,
        lineHeight = 14.sp,
        letterSpacing = 0.04.em
    )
)

private fun toMaterialScheme(p: StudioPalette): ColorScheme =
    if (p.isDark) {
        darkColorScheme(
            primary = p.accent,
            onPrimary = p.onAccent,
            secondary = p.accent,
            onSecondary = p.onAccent,
            background = p.bgBase,
            onBackground = p.textPrimary,
            surface = p.surfaceTier1,
            onSurface = p.textPrimary,
            surfaceVariant = p.surfaceTier2,
            onSurfaceVariant = p.textSecondary,
            outline = p.hairlineBorder,
            error = p.errorRed,
            onError = Color.White
        )
    } else {
        lightColorScheme(
            primary = p.accent,
            onPrimary = p.onAccent,
            secondary = p.accent,
            onSecondary = p.onAccent,
            background = p.bgBase,
            onBackground = p.textPrimary,
            surface = p.surfaceTier1,
            onSurface = p.textPrimary,
            surfaceVariant = p.surfaceTier2,
            onSurfaceVariant = p.textSecondary,
            outline = p.hairlineBorder,
            error = p.errorRed,
            onError = Color.White
        )
    }

@Composable
fun StudioTheme(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit
) {
    val palette = if (darkTheme) DarkStudioPalette else LightStudioPalette
    ProvideLiquidGlassTokens(darkTheme = darkTheme) {
        CompositionLocalProvider(LocalStudioPalette provides palette) {
            MaterialTheme(
                colorScheme = toMaterialScheme(palette),
                typography = CraftTypography,
                content = content
            )
        }
    }
}

/**
 * Ambient Aurora Mesh Backdrop (Anti-Ngantuk!)
 * Renders Deep Obsidian (#070A12) in Dark Mode or Frosted Pearl (#F2F5FA) in Light Mode
 * infused with 3 soft radial light blooms so liquid glass panels above look luminous and alive.
 */
@Composable
fun AmbientAuroraBackdrop(
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    val p = LocalStudioPalette.current
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(p.bgGradientTop, p.bgGradientMid, p.bgGradientBottom)
                )
            )
            .drawBehind {
                val w = size.width
                val h = size.height
                // Top-left Deep Sapphire / Sky Ice radial bloom
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(p.auroraTopLeft, Color.Transparent),
                        center = Offset(w * 0.16f, h * 0.12f),
                        radius = maxOf(w, h) * 0.58f
                    ),
                    radius = maxOf(w, h) * 0.58f,
                    center = Offset(w * 0.16f, h * 0.12f)
                )
                // Center soft indigo / pearl bloom
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(p.auroraCenter, Color.Transparent),
                        center = Offset(w * 0.78f, h * 0.42f),
                        radius = maxOf(w, h) * 0.48f
                    ),
                    radius = maxOf(w, h) * 0.48f,
                    center = Offset(w * 0.78f, h * 0.42f)
                )
                // Bottom-right Cool Indigo/Teal radial bloom
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(p.auroraBottomRight, Color.Transparent),
                        center = Offset(w * 0.84f, h * 0.88f),
                        radius = maxOf(w, h) * 0.55f
                    ),
                    radius = maxOf(w, h) * 0.55f,
                    center = Offset(w * 0.84f, h * 0.88f)
                )
            },
        content = content
    )
}

/**
 * Real iOS Liquid Glass Surface Modifier:
 * - Multi-stop translucent frosted fill (white 6-10% Dark Mode; white 72-85% Light Mode)
 * - 1dp Specular Rim Light gradient from top-left (white 26%) to bottom-right (white 4%)
 * - Subtle top inner gloss highlight so cards, pills, and floating docks feel like real liquid glass lenses.
 */
@Composable
fun Modifier.liquidGlass(
    cornerRadius: Dp = 22.dp,
    strong: Boolean = false,
    accentTint: Color? = null
): Modifier {
    val p = LocalStudioPalette.current
    val shape: Shape = RoundedCornerShape(cornerRadius)
    val topColor = when {
        accentTint != null -> accentTint.copy(alpha = if (p.isDark) 0.22f else 0.18f)
        strong -> p.glassStrongFill
        else -> p.glassFillTop
    }
    val bottomColor = when {
        accentTint != null -> accentTint.copy(alpha = if (p.isDark) 0.10f else 0.08f)
        strong -> p.surfaceTier2
        else -> p.glassFillBottom
    }
    val rimBrush = Brush.linearGradient(
        colors = listOf(
            if (accentTint != null) accentTint.copy(alpha = 0.55f) else p.glassBorderTop,
            p.glassBorderBottom
        )
    )
    val innerHighlight = p.glassInnerHighlight
    return this
        .clip(shape)
        .background(
            brush = Brush.verticalGradient(colors = listOf(topColor, bottomColor)),
            shape = shape
        )
        .border(BorderStroke(1.dp, rimBrush), shape)
        .drawWithContent {
            drawContent()
            // Top inner specular highlight line
            val rPx = cornerRadius.toPx()
            val inset = 1.5.dp.toPx()
            if (size.width > rPx * 2f) {
                drawLine(
                    brush = Brush.horizontalGradient(
                        colors = listOf(
                            Color.Transparent,
                            innerHighlight,
                            Color.Transparent
                        )
                    ),
                    start = Offset(rPx * 0.7f, inset),
                    end = Offset(size.width - rPx * 0.7f, inset),
                    strokeWidth = 1.dp.toPx()
                )
            }
        }
}

/**
 * True iOS Liquid Glass Container Panel (default 22.dp rounded corners, Specular Rim Light, inner gloss).
 */
@Composable
fun LiquidGlassPanel(
    modifier: Modifier = Modifier,
    cornerRadius: Dp = 22.dp,
    strong: Boolean = false,
    accentTint: Color? = null,
    padding: PaddingValues = PaddingValues(15.dp),
    content: @Composable BoxScope.() -> Unit
) {
    Box(
        modifier = modifier
            .liquidGlass(cornerRadius = cornerRadius, strong = strong, accentTint = accentTint)
            .padding(padding),
        content = content
    )
}

/**
 * Opaque-backed Liquid Glass surface strictly for modals, dialogs, and bottom sheets (96-98% alpha)
 * so underlying preview/editor controls NEVER bleed through or overlap.
 */
@Composable
fun Modifier.liquidGlassModal(
    cornerRadius: Dp = 22.dp
): Modifier {
    val p = LocalStudioPalette.current
    val shape: Shape = RoundedCornerShape(cornerRadius)
    val rimBrush = Brush.linearGradient(
        colors = listOf(p.glassBorderTop, p.glassBorderBottom)
    )
    return this
        .clip(shape)
        .background(p.modalSurface, shape)
        .border(BorderStroke(1.dp, rimBrush), shape)
}
