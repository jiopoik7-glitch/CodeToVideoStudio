package app.codetovideo.studio.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.ui.theme.AetherGlassActionPill
import app.codetovideo.studio.ui.theme.AetherGlassCard
import app.codetovideo.studio.ui.theme.AppVersion
import app.codetovideo.studio.ui.theme.LocalLiquidGlassTokens
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioSansFamily
import app.codetovideo.studio.ui.theme.StudioSerifFamily

/**
 * CodeToVideo Studio v12.5.0 — Non-Blocking In-Window Onboarding Overlay (Section 14).
 *
 * CRITICAL ARCHITECTURAL FIX FOR WELCOME DIALOG BLACK-SCREEN REGRESSION:
 * - Never spawns a separate Android `AlertDialog` / `DialogWindow` on top of the Activity window.
 * - Renders inside the same Compose Activity root `Box` so WebView hardware WebGL2 surface
 *   focus and swapchain are NEVER invalidated on cold start or dismissal.
 * - Fully decoupled from `WebCanvasRuntime` initialization.
 */
@Composable
fun StudioOnboardingOverlayV125(
    visible: Boolean,
    onStartCreating: (dontShowAgain: Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current

    AnimatedVisibility(
        visible = visible,
        enter = fadeIn() + scaleIn(initialScale = 0.96f),
        exit = fadeOut() + scaleOut(targetScale = 0.97f),
        modifier = modifier.fillMaxSize()
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xBD060A14))
                .statusBarsPadding()
                .navigationBarsPadding()
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = { onStartCreating(true) }
                )
                .padding(horizontal = 18.dp, vertical = 20.dp)
                .testTag("v125_non_blocking_onboarding_overlay"),
            contentAlignment = Alignment.Center
        ) {
            AetherGlassCard(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = {}
                    ),
                cornerRadius = 26.dp,
                elevated = true,
                enableBackdropBlur = true,
                contentPadding = PaddingValues(20.dp)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(glass.activeSelection)
                                .border(1.dp, glass.accent.copy(alpha = 0.5f), RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            StudioIcon(CraftIcon.WAND, tint = glass.accent, size = 20.dp)
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "CodeToVideo Studio ${AppVersion.DISPLAY}",
                                color = p.textPrimary,
                                fontFamily = StudioSerifFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 19.sp
                            )
                            Text(
                                text = "Navigasi 5-Tab Familiar × Mesin Aether 3D & 2.5D",
                                color = glass.accent,
                                fontFamily = StudioSansFamily,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 11.5.sp
                            )
                        }
                    }

                    Text(
                        text = "Buat video sinematik, diorama 3D PBR, animasi 2.5D, hingga motion grafis langsung di Android—semua bekerja cepat dan offline.",
                        color = p.textSecondary,
                        fontFamily = StudioSansFamily,
                        fontSize = 12.5.sp,
                        lineHeight = 18.sp
                    )

                    OnboardingFeatureRowV125(
                        icon = CraftIcon.WAND,
                        title = "1. Editor (Kreator & Pro)",
                        desc = "Tulis ide di mode Kreator tanpa kode, atau kelola skrip modular & AI Patch di mode Pro."
                    )
                    OnboardingFeatureRowV125(
                        icon = CraftIcon.FILM,
                        title = "2. Render & 4-Track Audio",
                        desc = "Live Preview 3D/2.5D, Atur Visual, Transform Gizmo, Auto-Ducking, -14 LUFS, hingga Export MP4 & Batch 9:16 + 16:9."
                    )
                    OnboardingFeatureRowV125(
                        icon = CraftIcon.GALLERY,
                        title = "3. Galeri, Simpan & Hub",
                        desc = "Putar hasil video di Galeri, kelola proyek lokal di Simpan, dan temukan demo serta Prompt Wizard di Hub."
                    )

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        AetherGlassActionPill(
                            label = "Nanti Saja",
                            onClick = { onStartCreating(false) },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("onboarding_later_btn")
                        )
                        AetherGlassActionPill(
                            label = "Mulai Berkarya",
                            icon = CraftIcon.PLAY,
                            active = true,
                            onClick = { onStartCreating(true) },
                            modifier = Modifier
                                .weight(1.35f)
                                .testTag("onboarding_start_btn")
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun OnboardingFeatureRowV125(
    icon: CraftIcon,
    title: String,
    desc: String
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(p.surfaceTier2)
            .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp))
            .padding(11.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.Top
    ) {
        Box(
            modifier = Modifier
                .size(30.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(glass.activeSelection),
            contentAlignment = Alignment.Center
        ) {
            StudioIcon(icon = icon, tint = glass.accent, size = 15.dp)
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = title,
                color = p.textPrimary,
                fontFamily = StudioSansFamily,
                fontWeight = FontWeight.Bold,
                fontSize = 12.5.sp
            )
            Text(
                text = desc,
                color = p.textSecondary,
                fontFamily = StudioSansFamily,
                fontSize = 11.5.sp,
                lineHeight = 16.sp
            )
        }
    }
}
