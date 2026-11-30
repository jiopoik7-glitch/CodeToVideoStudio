package app.codetovideo.studio.ui.theme

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.R

/**
 * Studio Craft v5.0 — Anti-AI-Slop Pro Studio Design System
 * Inspired by Apple Final Cut Pro, Linear, and Leica precision hardware.
 * Calm, single-accent sapphire blue palette, hairline borders, zero neon gradients, zero card-in-card clutter.
 */
data class StudioPalette(
    val isDark: Boolean,
    val bgBase: Color,
    val bgGradientTop: Color,
    val bgGradientMid: Color,
    val bgGradientBottom: Color,
    val surfaceTier1: Color,
    val surfaceTier2: Color,
    val glassFillTop: Color,
    val glassFillBottom: Color,
    val glassStrongFill: Color,
    val glassBorderTop: Color,
    val glassBorderBottom: Color,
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
)

val DarkStudioPalette = StudioPalette(
    isDark = true,
    bgBase = Color(0xFF0B0D11),          // Deep Carbon
    bgGradientTop = Color(0xFF0B0D11),
    bgGradientMid = Color(0xFF0D1016),
    bgGradientBottom = Color(0xFF0B0D11),
    surfaceTier1 = Color(0xFF131720),    // Surface Tier-1
    surfaceTier2 = Color(0xFF1A202C),    // Surface Tier-2
    glassFillTop = Color(0xFF131720),
    glassFillBottom = Color(0xFF131720),
    glassStrongFill = Color(0xFF1A202C),
    glassBorderTop = Color(0x17FFFFFF),  // Crisp hairline
    glassBorderBottom = Color(0x10FFFFFF),
    hairlineBorder = Color(0x14FFFFFF),
    textPrimary = Color(0xFFF3F5F8),
    textSecondary = Color(0xFF8B95A7),
    textMuted = Color(0xFF647084),
    accent = Color(0xFF3B82F6),          // Sapphire Blue (Single Primary Accent)
    accentSoft = Color(0x1F3B82F6),
    onAccent = Color(0xFFFFFFFF),
    readyGreen = Color(0xFF22C55E),
    warningAmber = Color(0xFFF59E0B),
    errorRed = Color(0xFFEF4444),
    codeBg = Color(0xFF0D1017),
    codeInk = Color(0xFFE6EDF6),
    dockFill = Color(0xF5131720),
    dockSelectedFill = Color(0x243B82F6)
)

val LightStudioPalette = StudioPalette(
    isDark = false,
    bgBase = Color(0xFFF6F7F9),          // Warm Alabaster
    bgGradientTop = Color(0xFFF6F7F9),
    bgGradientMid = Color(0xFFF6F7F9),
    bgGradientBottom = Color(0xFFF3F5F8),
    surfaceTier1 = Color(0xFFFFFFFF),    // Pure White cards
    surfaceTier2 = Color(0xFFF0F2F6),    // Soft neutral inset
    glassFillTop = Color(0xFFFFFFFF),
    glassFillBottom = Color(0xFFFFFFFF),
    glassStrongFill = Color(0xFFF1F5F9),
    glassBorderTop = Color(0xFFE2E8F0),
    glassBorderBottom = Color(0xFFE2E8F0),
    hairlineBorder = Color(0xFFE2E8F0),
    textPrimary = Color(0xFF0F172A),
    textSecondary = Color(0xFF475569),
    textMuted = Color(0xFF64748B),
    accent = Color(0xFF2563EB),          // Sapphire Blue (Light)
    accentSoft = Color(0x182563EB),
    onAccent = Color(0xFFFFFFFF),
    readyGreen = Color(0xFF16A34A),
    warningAmber = Color(0xFFD97706),
    errorRed = Color(0xFFDC2626),
    codeBg = Color(0xFF0F141E),          // Crisp dark code canvas even in light mode for legibility
    codeInk = Color(0xFFE6EDF6),
    dockFill = Color(0xFAFFFFFF),
    dockSelectedFill = Color(0x1A2563EB)
)

val LocalStudioPalette = staticCompositionLocalOf { DarkStudioPalette }

val StudioSansFamily = FontFamily(
    Font(R.font.plus_jakarta_sans, FontWeight.Normal),
    Font(R.font.plus_jakarta_sans, FontWeight.Medium),
    Font(R.font.plus_jakarta_sans, FontWeight.SemiBold),
    Font(R.font.plus_jakarta_sans, FontWeight.Bold)
)

val StudioInterFamily = FontFamily(
    Font(R.font.inter, FontWeight.Normal),
    Font(R.font.inter, FontWeight.Medium),
    Font(R.font.inter, FontWeight.SemiBold)
)

val StudioMonoFamily = FontFamily(
    Font(R.font.jetbrains_mono, FontWeight.Normal),
    Font(R.font.jetbrains_mono, FontWeight.Medium),
    Font(R.font.jetbrains_mono, FontWeight.Bold)
)

private val CraftTypography = Typography(
    titleLarge = TextStyle(fontFamily = StudioSansFamily, fontWeight = FontWeight.Bold, fontSize = 18.sp, lineHeight = 24.sp),
    titleMedium = TextStyle(fontFamily = StudioSansFamily, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, lineHeight = 21.sp),
    titleSmall = TextStyle(fontFamily = StudioSansFamily, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, lineHeight = 18.sp),
    bodyLarge = TextStyle(fontFamily = StudioInterFamily, fontWeight = FontWeight.Normal, fontSize = 14.sp, lineHeight = 20.sp),
    bodyMedium = TextStyle(fontFamily = StudioInterFamily, fontWeight = FontWeight.Normal, fontSize = 13.sp, lineHeight = 19.sp),
    bodySmall = TextStyle(fontFamily = StudioInterFamily, fontWeight = FontWeight.Normal, fontSize = 11.5.sp, lineHeight = 16.sp),
    labelLarge = TextStyle(fontFamily = StudioSansFamily, fontWeight = FontWeight.SemiBold, fontSize = 12.5.sp, lineHeight = 16.sp),
    labelMedium = TextStyle(fontFamily = StudioSansFamily, fontWeight = FontWeight.Medium, fontSize = 11.5.sp, lineHeight = 15.sp),
    labelSmall = TextStyle(fontFamily = StudioMonoFamily, fontWeight = FontWeight.Medium, fontSize = 10.5.sp, lineHeight = 14.sp)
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
    CompositionLocalProvider(LocalStudioPalette provides palette) {
        MaterialTheme(
            colorScheme = toMaterialScheme(palette),
            typography = CraftTypography,
            content = content
        )
    }
}

/**
 * Clean single-surface Pro Studio panel container (max 1 surface tier, crisp hairline border, zero neon slop).
 * Kept named LiquidGlassPanel for clean source compatibility across studio screens.
 */
@Composable
fun LiquidGlassPanel(
    modifier: Modifier = Modifier,
    cornerRadius: Dp = 14.dp,
    strong: Boolean = false,
    padding: PaddingValues = PaddingValues(14.dp),
    content: @Composable BoxScope.() -> Unit
) {
    val p = LocalStudioPalette.current
    val shape = RoundedCornerShape(cornerRadius)
    val fill = if (strong) p.surfaceTier2 else p.surfaceTier1
    Box(
        modifier = modifier
            .clip(shape)
            .background(fill, shape)
            .border(BorderStroke(1.dp, p.hairlineBorder), shape)
            .padding(padding),
        content = content
    )
}
