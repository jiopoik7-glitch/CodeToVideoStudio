package app.codetovideo.studio.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.view.WindowManager
import android.widget.Toast
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.net.PreFlightFallbackNotice
import app.codetovideo.studio.net.PreFlightItemStatus
import app.codetovideo.studio.net.PreFlightPlan
import app.codetovideo.studio.net.PreFlightPlanItem
import app.codetovideo.studio.net.ProjectAssetLock
import app.codetovideo.studio.net.SecureAssetDownloader
import app.codetovideo.studio.net.VaultCacheManager
import app.codetovideo.studio.net.providers.StockPhotoCandidate
import app.codetovideo.studio.net.providers.StockPhotoProvider
import app.codetovideo.studio.security.ApiKeyProvider
import app.codetovideo.studio.security.KeyValidationResult
import app.codetovideo.studio.security.NetworkMode
import app.codetovideo.studio.security.NetworkModeManager
import app.codetovideo.studio.security.ScriptRiskStatus
import app.codetovideo.studio.security.ScriptScanReport
import app.codetovideo.studio.security.ScriptSecurityScanner
import app.codetovideo.studio.security.SecureKeyVault
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioPalette
import app.codetovideo.studio.ui.theme.StudioSansFamily
import app.codetovideo.studio.ui.theme.StudioSerifFamily
import app.codetovideo.studio.ui.theme.liquidGlass
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Locale

/**
 * Top Bar iOS Liquid Glass Pill Switcher for Hybrid Cloud-Asset Mode (Offline vs Online)
 * + 1-Tap Security Shield button to open [SecurityCenterModal].
 *
 * Strictly uses vector icons from [StudioIcon] with 0 emojis.
 */
@Composable
fun NetworkModeTopBarPill(
    networkMode: NetworkMode,
    onToggleMode: (NetworkMode) -> Unit,
    onOpenSecurityCenter: () -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val haptic = LocalHapticFeedback.current
    val isOnline = networkMode == NetworkMode.ONLINE
    val pillAccent = if (isOnline) p.readyGreen else p.textSecondary

    Row(
        modifier = modifier
            .liquidGlass(
                cornerRadius = 50.dp,
                strong = true,
                accentTint = if (isOnline) p.readyGreen else null
            )
            .testTag("top_bar_network_mode_pill"),
        verticalAlignment = Alignment.CenterVertically
    ) {
        // Left interactive area: 1-tap toggle Offline <-> Online
        Row(
            modifier = Modifier
                .clickable {
                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    val target = if (isOnline) NetworkMode.OFFLINE else NetworkMode.ONLINE
                    onToggleMode(target)
                }
                .padding(start = 10.dp, end = 7.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            StudioIcon(
                icon = if (isOnline) CraftIcon.GLOBE else CraftIcon.LOCK,
                tint = if (isOnline) p.readyGreen else p.textPrimary,
                size = 13.dp
            )
            Text(
                text = if (isOnline) "Online" else "Offline",
                color = if (isOnline) p.readyGreen else p.textPrimary,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioSansFamily,
                maxLines = 1,
                softWrap = false
            )
        }

        // Subtle vertical divider inside the pill
        Box(
            modifier = Modifier
                .width(1.dp)
                .height(16.dp)
                .background(p.hairlineBorder)
        )

        // Right interactive area: opens 5-Layer Zero-Trust Security Center & API Key Vault
        Box(
            modifier = Modifier
                .clickable {
                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onOpenSecurityCenter()
                }
                .padding(start = 7.dp, end = 9.dp, top = 6.dp, bottom = 6.dp)
                .testTag("top_bar_security_center_btn"),
            contentAlignment = Alignment.Center
        ) {
            StudioIcon(
                icon = CraftIcon.SHIELD_OK,
                tint = pillAccent,
                size = 14.dp
            )
        }
    }
}

/**
 * Compact Hybrid Cloud-Asset Pre-Flight Banner displayed in EditorScreen & RenderScreen
 * whenever a script declares `onlineAssets` in `/*<studio-meta>*/` or calls `online.*` / `studio3D.online.*`.
 */
@Composable
fun HybridPreFlightBannerCard(
    plan: PreFlightPlan,
    networkMode: NetworkMode,
    onSwitchToOnline: () -> Unit,
    onOpenPreFlightSheet: () -> Unit,
    onOpenSecurityCenter: () -> Unit,
    modifier: Modifier = Modifier
) {
    if (plan.items.isEmpty()) return
    val p = LocalStudioPalette.current
    val isOnline = networkMode == NetworkMode.ONLINE
    val estMb = String.format(Locale.US, "%.1f MB", plan.totalEstimatedBytes / (1024.0 * 1024.0))
    val allCached = plan.downloadNeededCount == 0

    val statusColor = when {
        allCached -> p.readyGreen
        isOnline -> p.accent
        else -> p.warningAmber
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .liquidGlass(cornerRadius = 18.dp, strong = true, accentTint = statusColor)
            .padding(13.dp)
            .testTag("hybrid_preflight_banner"),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(7.dp),
                modifier = Modifier.weight(1f)
            ) {
                StudioIcon(
                    icon = if (allCached) CraftIcon.SHIELD_OK else if (isOnline) CraftIcon.GLOBE else CraftIcon.LOCK,
                    tint = statusColor,
                    size = 16.dp
                )
                Column(Modifier.weight(1f)) {
                    Text(
                        text = when {
                            allCached -> "Hybrid Cloud Vault • ${plan.items.size} Aset Terkunci di /vault/"
                            isOnline -> "Pre-Flight Cloud Studio • ${plan.downloadNeededCount} Aset Perlu Diunduh (~$estMb)"
                            else -> "Mode Offline Aktif • ${plan.downloadNeededCount} Aset Menggunakan Fallback Prosedural"
                        },
                        color = p.textPrimary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "${plan.cachedCount} cache lokal • ${plan.downloadNeededCount} belum diunduh • 0 akses internet dari WebView",
                        color = p.textSecondary,
                        fontSize = 10.5.sp,
                        fontFamily = StudioSansFamily,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (!isOnline && !allCached) {
                SecuritySmallButton(
                    label = "Aktifkan Online & Pre-Flight",
                    icon = CraftIcon.GLOBE,
                    primary = true,
                    onClick = {
                        onSwitchToOnline()
                        onOpenPreFlightSheet()
                    },
                    modifier = Modifier.weight(1f)
                )
            } else {
                SecuritySmallButton(
                    label = if (allCached) "Inspeksi Aset & Pilih Foto" else "Buka Pre-Flight (~$estMb)",
                    icon = CraftIcon.DOWNLOAD,
                    primary = !allCached,
                    onClick = onOpenPreFlightSheet,
                    modifier = Modifier.weight(1f)
                )
            }
            SecuritySmallButton(
                label = "Benteng",
                icon = CraftIcon.SHIELD_OK,
                primary = false,
                onClick = onOpenSecurityCenter
            )
        }
    }
}

/**
 * Zero-Trust Security Center, Encrypted BYOK API Key Vault (`FLAG_SECURE`), and 300 MB `/vault/` Cache Manager Modal.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SecurityCenterModal(
    activity: MainActivity,
    project: StudioProject,
    onProjectUpdated: (StudioProject) -> Unit,
    onOpenPreFlightSheet: () -> Unit,
    onOpenAiSettings: () -> Unit,
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    val networkMode by NetworkModeManager.modeFlow.collectAsState()
    val keyVault = remember { SecureKeyVault.getInstance(activity) }
    val vaultCache = remember { activity.canvasRuntime.vaultCacheManager }

    // Threat T4 & Invariant I5: Enforce WindowManager.LayoutParams.FLAG_SECURE while Security Center / Key Vault is open
    DisposableEffect(activity) {
        val window = activity.window
        val hadSecureFlag = (window?.attributes?.flags ?: 0) and WindowManager.LayoutParams.FLAG_SECURE != 0
        runCatching {
            window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
        onDispose {
            if (!hadSecureFlag) {
                runCatching {
                    window?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                }
            }
        }
    }

    var selectedSection by remember { mutableIntStateOf(0) } // 0 = Fortress & Mode, 1 = API Key Vault, 2 = Cache 300 MB
    val initialStats = remember { vaultCache.getStats(project.assetLock) }
    var cacheBytes by remember { mutableLongStateOf(initialStats.totalBytes) }
    var cacheFileCount by remember { mutableIntStateOf(initialStats.fileCount) }
    var keyRefreshTick by remember { mutableIntStateOf(0) }

    fun refreshCacheStats() {
        val st = vaultCache.getStats(project.assetLock)
        cacheBytes = st.totalBytes
        cacheFileCount = st.fileCount
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xB3050811))
            .clickable(onClick = onDismiss)
            .testTag("security_center_modal"),
        contentAlignment = Alignment.BottomCenter
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 640.dp)
                .padding(horizontal = 12.dp, vertical = 14.dp)
                .liquidGlass(cornerRadius = 26.dp, strong = true)
                .clickable(enabled = false) {}
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(11.dp))
                            .background(
                                if (networkMode == NetworkMode.ONLINE) p.readyGreen.copy(alpha = 0.20f)
                                else p.accent.copy(alpha = 0.20f)
                            )
                            .border(
                                1.dp,
                                if (networkMode == NetworkMode.ONLINE) p.readyGreen else p.accent,
                                RoundedCornerShape(11.dp)
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(
                            icon = CraftIcon.SHIELD_OK,
                            tint = if (networkMode == NetworkMode.ONLINE) p.readyGreen else p.accent,
                            size = 18.dp
                        )
                    }
                    Column(Modifier.weight(1f)) {
                        Text(
                            text = "Zero-Trust Security Fortress",
                            color = p.textPrimary,
                            fontSize = 15.5.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioSerifFamily,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "5 Invarian Aktif • FLAG_SECURE • Isolasi WebView 100%",
                            color = p.textSecondary,
                            fontSize = 11.sp,
                            fontFamily = StudioSansFamily,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(RoundedCornerShape(9.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(9.dp))
                        .clickable(onClick = onDismiss),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.CLOSE, tint = p.textPrimary, size = 14.dp)
                }
            }

            // 3-Tab Segmented Switcher
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                    .padding(3.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                val tabs = listOf(
                    Triple(0, "Benteng & Mode", CraftIcon.SHIELD_OK),
                    Triple(1, "Vault API Key", CraftIcon.KEY),
                    Triple(2, "Cache 300 MB", CraftIcon.DATABASE)
                )
                tabs.forEach { (idx, title, ic) ->
                    val active = selectedSection == idx
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(9.dp))
                            .background(if (active) p.surfaceTier1 else Color.Transparent)
                            .border(
                                width = if (active) 1.dp else 0.dp,
                                color = if (active) p.accent.copy(alpha = 0.55f) else Color.Transparent,
                                shape = RoundedCornerShape(9.dp)
                            )
                            .clickable {
                                refreshCacheStats()
                                selectedSection = idx
                            }
                            .padding(vertical = 8.dp, horizontal = 6.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        StudioIcon(ic, tint = if (active) p.accent else p.textMuted, size = 13.dp)
                        Spacer(Modifier.width(5.dp))
                        Text(
                            text = title,
                            color = if (active) p.accent else p.textSecondary,
                            fontSize = 11.sp,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            fontFamily = StudioSansFamily,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                when (selectedSection) {
                    0 -> FortressAndModeSection(
                        p = p,
                        networkMode = networkMode,
                        onSelectMode = { target ->
                            NetworkModeManager.setMode(target)
                            val msg = if (target == NetworkMode.ONLINE) {
                                "Mode Online aktif: Pre-Flight Kotlin diizinkan; WebView tetap 0 internet."
                            } else {
                                "Mode Offline aktif: Hard Kill-Switch memutus seluruh koneksi jaringan."
                            }
                            Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show()
                        },
                        onEmergencyKillSwitch = {
                            NetworkModeManager.forceOfflineKillSwitch()
                            Toast.makeText(
                                activity,
                                "Kill-Switch Darurat diaktifkan: semua unduhan dibatalkan & dikunci ke Offline.",
                                Toast.LENGTH_SHORT
                            ).show()
                        },
                        onOpenPreFlightSheet = {
                            onDismiss()
                            onOpenPreFlightSheet()
                        }
                    )

                    1 -> ApiKeyVaultSection(
                        activity = activity,
                        p = p,
                        keyVault = keyVault,
                        refreshTick = keyRefreshTick,
                        onKeyChanged = { keyRefreshTick++ },
                        onOpenAiSettings = {
                            onDismiss()
                            onOpenAiSettings()
                        }
                    )

                    2 -> VaultCacheManagerSection(
                        activity = activity,
                        p = p,
                        project = project,
                        vaultCache = vaultCache,
                        usedBytes = cacheBytes,
                        fileCount = cacheFileCount,
                        onRefresh = { refreshCacheStats() },
                        onResetProjectLock = {
                            onProjectUpdated(project.copy(assetLock = ProjectAssetLock()))
                            Toast.makeText(activity, "Pin AssetLock proyek ini direset", Toast.LENGTH_SHORT).show()
                        },
                        onOpenPreFlightSheet = {
                            onDismiss()
                            onOpenPreFlightSheet()
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun FortressAndModeSection(
    p: StudioPalette,
    networkMode: NetworkMode,
    onSelectMode: (NetworkMode) -> Unit,
    onEmergencyKillSwitch: () -> Unit,
    onOpenPreFlightSheet: () -> Unit
) {
    val isOnline = networkMode == NetworkMode.ONLINE

    // Mode Selector Cards
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        // Offline Card
        Column(
            modifier = Modifier
                .weight(1f)
                .liquidGlass(
                    cornerRadius = 16.dp,
                    strong = true,
                    accentTint = if (!isOnline) p.accent else null
                )
                .clickable { onSelectMode(NetworkMode.OFFLINE) }
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                StudioIcon(CraftIcon.LOCK, tint = if (!isOnline) p.accent else p.textSecondary, size = 15.dp)
                Text(
                    text = "Mode Offline",
                    color = if (!isOnline) p.accent else p.textPrimary,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = StudioSansFamily
                )
            }
            Text(
                text = "Default • 0 byte trafik jaringan. Aset lokal & prosedural 100% identik v8.0.",
                color = p.textSecondary,
                fontSize = 10.5.sp,
                lineHeight = 14.5.sp,
                fontFamily = StudioSansFamily
            )
        }

        // Online Card
        Column(
            modifier = Modifier
                .weight(1f)
                .liquidGlass(
                    cornerRadius = 16.dp,
                    strong = true,
                    accentTint = if (isOnline) p.readyGreen else null
                )
                .clickable { onSelectMode(NetworkMode.ONLINE) }
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                StudioIcon(CraftIcon.GLOBE, tint = if (isOnline) p.readyGreen else p.textSecondary, size = 15.dp)
                Text(
                    text = "Mode Online",
                    color = if (isOnline) p.readyGreen else p.textPrimary,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = StudioSansFamily
                )
            }
            Text(
                text = "Pre-Flight Kotlin mengunduh Poly Haven, Foto, Font, Ikon & Lottie ke /vault/.",
                color = p.textSecondary,
                fontSize = 10.5.sp,
                lineHeight = 14.5.sp,
                fontFamily = StudioSansFamily
            )
        }
    }

    // Emergency Kill-Switch & Pre-Flight actions
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        SecuritySmallButton(
            label = "Kill-Switch (Paksa Offline)",
            icon = CraftIcon.LOCK,
            primary = false,
            onClick = onEmergencyKillSwitch,
            modifier = Modifier.weight(1f)
        )
        SecuritySmallButton(
            label = "Inspeksi Pre-Flight",
            icon = CraftIcon.DOWNLOAD,
            primary = true,
            onClick = onOpenPreFlightSheet,
            modifier = Modifier.weight(1f)
        )
    }

    // 5 Hard Invariants Real-Time Status List
    Text(
        text = "STATUS 5 LAPIS BENTENG KEAMANAN (INVARIAN I1-I5)",
        color = p.textMuted,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        fontFamily = StudioMonoFamily
    )

    val layers = listOf(
        Triple(
            "I1 • Zero Direct WebView Egress",
            "WebView dikunci dengan blockNetworkLoads=true, CSP default-src 'self', dan penolakan semua request non-appassets.",
            "TERKUNCI"
        ),
        Triple(
            "I2 • Single Egress Gate & Anti-SSRF",
            "Hanya modul Kotlin net/ yang dapat mengakses 14 domain HTTPS allowlist dengan validasi IP publik DNS per-hop.",
            if (isOnline) "ONLINE GATE" else "OFFLINE KILL"
        ),
        Triple(
            "I3 • Deterministic Pre-Flight Barrier",
            "Seluruh HDRI, PBR, GLTF, Foto, Font, Ikon & Lottie diunduh dan dipin SHA-256 ke /vault/ sebelum Frame 0.",
            "AKTIF"
        ),
        Triple(
            "I4 • Anti-Malware & Fail-Soft Fallback",
            "Validasi Magic Bytes, blokir PE/ELF/DEX/ZIP, sanitasi SVG/Lottie, dan fallback prosedural anti-layar-hitam.",
            "AKTIF"
        ),
        Triple(
            "I5 • Zero-Secret Vault (AES-256-GCM)",
            "Enkripsi Android Keystore, proteksi layar FLAG_SECURE, redaksi otomatis Logcat, dan 0 kunci di Export JSON.",
            "TERENKRIPSI"
        )
    )

    layers.forEach { (title, desc, badge) ->
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(p.surfaceTier1)
                .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp))
                .padding(11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            StudioIcon(CraftIcon.SHIELD_OK, tint = p.readyGreen, size = 16.dp)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = title,
                        color = p.textPrimary,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily
                    )
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(p.readyGreen.copy(alpha = 0.16f))
                            .padding(horizontal = 7.dp, vertical = 2.dp)
                    ) {
                        Text(
                            text = badge,
                            color = p.readyGreen,
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioMonoFamily
                        )
                    }
                }
                Text(
                    text = desc,
                    color = p.textSecondary,
                    fontSize = 10.5.sp,
                    lineHeight = 14.sp,
                    fontFamily = StudioSansFamily
                )
            }
        }
    }
}

@Composable
private fun ApiKeyVaultSection(
    activity: MainActivity,
    p: StudioPalette,
    keyVault: SecureKeyVault,
    refreshTick: Int,
    onKeyChanged: () -> Unit,
    onOpenAiSettings: () -> Unit
) {
    // Keyless Info Card
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(p.readyGreen.copy(alpha = 0.12f))
            .border(1.dp, p.readyGreen.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
            .padding(11.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            StudioIcon(CraftIcon.CHECK, tint = p.readyGreen, size = 14.dp)
            Text(
                text = "Provider Tanpa API Key (100% Keyless & Gratis)",
                color = p.readyGreen,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioSansFamily
            )
        }
        Text(
            text = "Poly Haven CC0 (HDRI, PBR, Model 3D), Wikimedia Commons, Openverse Stock, Google Fonts, Iconify SVG, dan Lottie langsung berjalan di Mode Online tanpa API Key.",
            color = p.textSecondary,
            fontSize = 10.5.sp,
            lineHeight = 14.5.sp,
            fontFamily = StudioSansFamily
        )
    }

    Text(
        text = "BRING-YOUR-OWN-KEY (OPSIONAL • AES-256-GCM KEYSTORE)",
        color = p.textMuted,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        fontFamily = StudioMonoFamily
    )

    val providers = remember {
        listOf(
            ApiKeyProvider.PEXELS to "Foto stok HD Pexels (Header: Authorization)",
            ApiKeyProvider.UNSPLASH to "Foto stok editorial Unsplash (Header: Client-ID)",
            ApiKeyProvider.PIXABAY to "Foto stok Pixabay (Header: X-Pixabay-Key)",
            ApiKeyProvider.GEMINI to "Google Gemini AI Director & Revisi Kilat",
            ApiKeyProvider.OPENROUTER to "OpenRouter Multi-Model AI Director"
        )
    }

    providers.forEach { (provider, subtitle) ->
        val hasSaved = remember(provider, refreshTick) { keyVault.hasKey(provider) }
        val masked = remember(provider, refreshTick) { keyVault.getMaskedPreview(provider) }
        var draftInput by remember(provider, refreshTick) { mutableStateOf("") }
        var revealInput by remember(provider) { mutableStateOf(false) }
        var validationError by remember(provider, refreshTick) { mutableStateOf<String?>(null) }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(p.surfaceTier1)
                .border(1.dp, if (hasSaved) p.readyGreen.copy(alpha = 0.45f) else p.hairlineBorder, RoundedCornerShape(14.dp))
                .padding(11.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f)) {
                    Text(
                        text = provider.displayName,
                        color = p.textPrimary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily
                    )
                    Text(
                        text = subtitle,
                        color = p.textSecondary,
                        fontSize = 10.5.sp,
                        fontFamily = StudioSansFamily
                    )
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (hasSaved) p.readyGreen.copy(alpha = 0.16f) else p.surfaceTier2)
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = if (hasSaved) (masked ?: "Tersimpan") else "Kosong",
                        color = if (hasSaved) p.readyGreen else p.textMuted,
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioMonoFamily
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.codeBg)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                        .padding(horizontal = 10.dp, vertical = 8.dp)
                ) {
                    BasicTextField(
                        value = draftInput,
                        onValueChange = {
                            draftInput = it.take(SecureKeyVault.MAX_KEY_LENGTH)
                            validationError = null
                        },
                        singleLine = true,
                        visualTransformation = if (revealInput) VisualTransformation.None else PasswordVisualTransformation(),
                        textStyle = TextStyle(
                            color = p.codeInk,
                            fontSize = 11.5.sp,
                            fontFamily = StudioMonoFamily
                        ),
                        cursorBrush = SolidColor(p.accent),
                        modifier = Modifier.fillMaxWidth(),
                        decorationBox = { inner ->
                            if (draftInput.isEmpty()) {
                                Text(
                                    text = if (hasSaved) "Ganti kunci ${provider.displayName}..." else "Tempel kunci ${provider.displayName}...",
                                    color = p.textMuted,
                                    fontSize = 11.sp,
                                    fontFamily = StudioSansFamily
                                )
                            }
                            inner()
                        }
                    )
                }

                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(RoundedCornerShape(9.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(9.dp))
                        .clickable { revealInput = !revealInput },
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(
                        icon = if (revealInput) CraftIcon.EYE_OFF else CraftIcon.EYE,
                        tint = p.textSecondary,
                        size = 15.dp
                    )
                }

                SecuritySmallButton(
                    label = "Simpan",
                    icon = CraftIcon.CHECK,
                    primary = true,
                    onClick = {
                        when (val res = keyVault.saveKey(provider, draftInput)) {
                            is KeyValidationResult.Valid -> {
                                draftInput = ""
                                validationError = null
                                onKeyChanged()
                                Toast.makeText(
                                    activity,
                                    "Kunci ${provider.displayName} dienkripsi ke SecureKeyVault",
                                    Toast.LENGTH_SHORT
                                ).show()
                            }
                            is KeyValidationResult.Invalid -> {
                                validationError = res.reasonIndonesian
                            }
                        }
                    }
                )

                if (hasSaved) {
                    Box(
                        modifier = Modifier
                            .size(34.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(p.errorRed.copy(alpha = 0.14f))
                            .border(1.dp, p.errorRed.copy(alpha = 0.45f), RoundedCornerShape(9.dp))
                            .clickable {
                                keyVault.deleteKey(provider)
                                draftInput = ""
                                validationError = null
                                onKeyChanged()
                                Toast.makeText(activity, "Kunci ${provider.displayName} dihapus", Toast.LENGTH_SHORT).show()
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(CraftIcon.TRASH, tint = p.errorRed, size = 14.dp)
                    }
                }
            }

            if (!validationError.isNullOrBlank()) {
                Text(
                    text = validationError.orEmpty(),
                    color = p.errorRed,
                    fontSize = 10.5.sp,
                    fontFamily = StudioSansFamily
                )
            }
        }
    }

    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        SecuritySmallButton(
            label = "Pengaturan AI Director",
            icon = CraftIcon.SETTINGS,
            primary = false,
            onClick = onOpenAiSettings,
            modifier = Modifier.weight(1f)
        )
        SecuritySmallButton(
            label = "Hapus Semua Kunci",
            icon = CraftIcon.TRASH,
            primary = false,
            onClick = {
                keyVault.clearAllKeys()
                onKeyChanged()
                Toast.makeText(activity, "Seluruh API Key dihapus dari SecureKeyVault", Toast.LENGTH_SHORT).show()
            },
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun VaultCacheManagerSection(
    activity: MainActivity,
    p: StudioPalette,
    project: StudioProject,
    vaultCache: VaultCacheManager,
    usedBytes: Long,
    fileCount: Int,
    onRefresh: () -> Unit,
    onResetProjectLock: () -> Unit,
    onOpenPreFlightSheet: () -> Unit
) {
    val maxBytes = VaultCacheManager.DEFAULT_MAX_QUOTA_BYTES
    val usedMb = usedBytes / (1024.0 * 1024.0)
    val maxMb = maxBytes / (1024.0 * 1024.0)
    val progress = (usedBytes.toFloat() / maxBytes.toFloat()).coerceIn(0f, 1f)
    val pinnedCount = project.assetLock.entries.size

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(p.surfaceTier1)
            .border(1.dp, p.hairlineBorder, RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StudioIcon(CraftIcon.DATABASE, tint = p.accent, size = 17.dp)
                Column {
                    Text(
                        text = "Vault Cache Lokal (/vault/)",
                        color = p.textPrimary,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily
                    )
                    Text(
                        text = "Batas LRU Otomatis 300 MB • Penamaan Konten SHA-256",
                        color = p.textSecondary,
                        fontSize = 10.5.sp,
                        fontFamily = StudioSansFamily
                    )
                }
            }
            Text(
                text = String.format(Locale.US, "%.1f / %.0f MB", usedMb, maxMb),
                color = p.accent,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioMonoFamily
            )
        }

        LinearProgressIndicator(
            progress = { progress },
            modifier = Modifier
                .fillMaxWidth()
                .height(7.dp)
                .clip(CircleShape),
            color = if (progress > 0.85f) p.warningAmber else p.accent,
            trackColor = p.surfaceTier2
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "$fileCount file terverifikasi di /vault/",
                color = p.textSecondary,
                fontSize = 11.sp,
                fontFamily = StudioSansFamily
            )
            Text(
                text = "$pinnedCount aset dipin di proyek ini",
                color = p.readyGreen,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                fontFamily = StudioSansFamily
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            SecuritySmallButton(
                label = "Bersihkan Cache /vault/",
                icon = CraftIcon.TRASH,
                primary = false,
                onClick = {
                    vaultCache.clearAll()
                    onRefresh()
                    Toast.makeText(activity, "Cache /vault/ dibersihkan (0.0 MB)", Toast.LENGTH_SHORT).show()
                },
                modifier = Modifier.weight(1f)
            )
            SecuritySmallButton(
                label = "Reset Pin Proyek",
                icon = CraftIcon.REFRESH,
                primary = false,
                onClick = onResetProjectLock,
                modifier = Modifier.weight(1f)
            )
        }
    }

    SecuritySmallButton(
        label = "Buka Pre-Flight Resolver & Pilih Foto Proyek Ini",
        icon = CraftIcon.GLOBE,
        primary = true,
        onClick = onOpenPreFlightSheet,
        modifier = Modifier.fillMaxWidth()
    )
}

/**
 * Interactive `ScriptSecurityScanner` Diff & Quarantine Modal (Threat T1 Mitigation).
 * Shown when user pastes or imports a script containing suspicious patterns (`fetch`, `eval`,
 * `XMLHttpRequest`, `WebSocket`, `localStorage`, external URLs, etc.).
 */
@Composable
fun ScriptSecurityScanModal(
    rawScript: String,
    scanResult: ScriptScanReport,
    onApplySanitized: (String) -> Unit,
    onApplyOriginalSandboxed: (String) -> Unit,
    onCancel: () -> Unit
) {
    val p = LocalStudioPalette.current
    val sanitizedCode = remember(rawScript, scanResult) {
        scanResult.cleanProposal.cleanedCode
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xB8050811))
            .clickable(onClick = onCancel)
            .testTag("script_security_scan_modal"),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 600.dp)
                .padding(horizontal = 16.dp)
                .liquidGlass(cornerRadius = 24.dp, strong = true, accentTint = p.warningAmber)
                .clickable(enabled = false) {}
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.warningAmber.copy(alpha = 0.20f))
                        .border(1.dp, p.warningAmber, RoundedCornerShape(10.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.WARNING, tint = p.warningAmber, size = 18.dp)
                }
                Column(Modifier.weight(1f)) {
                    Text(
                        text = "Peringatan Keamanan Skrip (${scanResult.findings.size} Temuan)",
                        color = p.textPrimary,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSerifFamily
                    )
                    Text(
                        text = "ScriptSecurityScanner mendeteksi API jaringan/penyimpanan/eval pada skrip tempelan.",
                        color = p.textSecondary,
                        fontSize = 11.sp,
                        fontFamily = StudioSansFamily
                    )
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                scanResult.findings.forEach { finding ->
                    val sevColor = when (finding.severity) {
                        ScriptRiskStatus.BLOCKED -> p.errorRed
                        ScriptRiskStatus.WARNING -> p.warningAmber
                        ScriptRiskStatus.SAFE -> p.accent
                    }
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(p.surfaceTier1)
                            .border(1.dp, sevColor.copy(alpha = 0.50f), RoundedCornerShape(12.dp))
                            .padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Baris ${finding.lineNumber} • ${finding.titleIndonesian}",
                                color = sevColor,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = StudioSansFamily
                            )
                            Text(
                                text = finding.severity.name,
                                color = sevColor,
                                fontSize = 9.5.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = StudioMonoFamily
                            )
                        }
                        Text(
                            text = finding.explanationIndonesian,
                            color = p.textSecondary,
                            fontSize = 10.5.sp,
                            lineHeight = 14.sp,
                            fontFamily = StudioSansFamily
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(p.codeBg)
                                .padding(horizontal = 8.dp, vertical = 5.dp)
                        ) {
                            Text(
                                text = finding.matchedSnippet,
                                color = p.codeInk,
                                fontSize = 10.sp,
                                fontFamily = StudioMonoFamily,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                SecuritySmallButton(
                    label = "Sanitasi & Terapkan Aman (Direkomendasikan)",
                    icon = CraftIcon.SHIELD_OK,
                    primary = true,
                    onClick = { onApplySanitized(sanitizedCode) },
                    modifier = Modifier.fillMaxWidth()
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    SecuritySmallButton(
                        label = "Tetap Tempel (Isolasi Sandbox)",
                        icon = CraftIcon.LOCK,
                        primary = false,
                        onClick = { onApplyOriginalSandboxed(rawScript) },
                        modifier = Modifier.weight(1f)
                    )
                    SecuritySmallButton(
                        label = "Batal",
                        icon = CraftIcon.CLOSE,
                        primary = false,
                        onClick = onCancel
                    )
                }
            }
        }
    }
}

/**
 * Pre-Flight Approval Sheet + Visual Picker 4 Thumbnail for Stock Photos (Sections 5 & 8.4).
 * Resolves and pins all online assets into `/vault/` BEFORE Frame 0 begins (Invariant I3).
 */
@Composable
fun PreFlightApprovalModal(
    activity: MainActivity,
    project: StudioProject,
    onProjectUpdated: (StudioProject) -> Unit,
    onOpenSecurityCenter: () -> Unit,
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    val scope = rememberCoroutineScope()
    val networkMode by NetworkModeManager.modeFlow.collectAsState()

    var plan by remember(project.sourceBody, project.assetLock) {
        mutableStateOf(activity.canvasRuntime.buildPreFlightPlan(project))
    }
    var isDownloading by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf("") }
    var fallbackNotices by remember { mutableStateOf<List<PreFlightFallbackNotice>>(emptyList()) }

    // Visual Picker 4 Thumbnails state per photo alias
    val selectedCandidates = remember { mutableStateMapOf<String, StockPhotoCandidate>() }
    val photoCandidatesByAlias = remember { mutableStateMapOf<String, List<StockPhotoCandidate>>() }
    val candidateBitmapsByUrl = remember { mutableStateMapOf<String, Bitmap>() }
    var activePickerPhotoAlias by remember { mutableStateOf<String?>(null) }
    var loadingCandidatesForAlias by remember { mutableStateOf<String?>(null) }

    val estMb = String.format(Locale.US, "%.2f MB", plan.totalEstimatedBytes / (1024.0 * 1024.0))

    fun load4CandidatesForPhoto(item: PreFlightPlanItem) {
        val alias = item.aliasOrId
        val photoReq = plan.mergedConfig.photos.firstOrNull { it.alias == alias }
        val query = photoReq?.query ?: alias
        val orientation = photoReq?.orientation ?: "portrait"

        if (NetworkModeManager.currentMode != NetworkMode.ONLINE) {
            NetworkModeManager.setMode(NetworkMode.ONLINE)
        }

        activePickerPhotoAlias = alias
        loadingCandidatesForAlias = alias
        scope.launch {
            val list = withContext(Dispatchers.IO) {
                runCatching {
                    val provider = StockPhotoProvider(
                        downloader = SecureAssetDownloader.getInstance(),
                        keyVault = runCatching { SecureKeyVault.getInstance(activity) }.getOrNull()
                    )
                    provider.searchCandidates(
                        query = query,
                        orientation = orientation,
                        limit = StockPhotoProvider.MAX_CANDIDATES
                    )
                }.getOrDefault(emptyList())
            }
            photoCandidatesByAlias[alias] = list
            loadingCandidatesForAlias = null

            // Pre-decode small thumbnails in memory via SecureAssetDownloader (Single Egress Gate I2)
            list.forEach { cand ->
                val thumbUrl = cand.previewImageUrl
                if (!candidateBitmapsByUrl.containsKey(thumbUrl)) {
                    withContext(Dispatchers.IO) {
                        runCatching {
                            val bytes = SecureAssetDownloader.getInstance().fetchBytes(url = thumbUrl)
                            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                        }.getOrNull()
                    }?.let { bmp ->
                        candidateBitmapsByUrl[thumbUrl] = bmp
                    }
                }
            }
        }
    }

    fun executePreFlightDownload() {
        if (NetworkModeManager.currentMode != NetworkMode.ONLINE) {
            NetworkModeManager.setMode(NetworkMode.ONLINE)
        }
        isDownloading = true
        statusMessage = "Menjalankan Pre-Flight: validasi domain, magic bytes, sanitasi & pinning SHA-256 ke /vault/..."
        scope.launch {
            val result = withContext(Dispatchers.IO) {
                activity.canvasRuntime.executePreFlightResolution(
                    project = project,
                    photoCandidateOverrides = selectedCandidates.toMap()
                )
            }
            isDownloading = false
            fallbackNotices = result.fallbackNotices
            val updatedProject = project.copy(assetLock = result.updatedAssetLock)
            onProjectUpdated(updatedProject)
            plan = activity.canvasRuntime.buildPreFlightPlan(updatedProject)
            statusMessage = if (result.fallbackNotices.isEmpty()) {
                "Pre-Flight selesai: seluruh aset terverifikasi di /vault/ dan siap dirender deterministik."
            } else {
                "Pre-Flight selesai dengan ${result.fallbackNotices.size} fallback prosedural lokal."
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xB8050811))
            .clickable(enabled = !isDownloading, onClick = onDismiss)
            .testTag("preflight_approval_modal"),
        contentAlignment = Alignment.BottomCenter
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 650.dp)
                .padding(horizontal = 12.dp, vertical = 14.dp)
                .liquidGlass(cornerRadius = 26.dp, strong = true)
                .clickable(enabled = false) {}
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(11.dp)
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(11.dp))
                            .background(p.accent.copy(alpha = 0.20f))
                            .border(1.dp, p.accent, RoundedCornerShape(11.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(CraftIcon.GLOBE, tint = p.accent, size = 18.dp)
                    }
                    Column(Modifier.weight(1f)) {
                        Text(
                            text = "Pre-Flight Cloud-Asset Resolver",
                            color = p.textPrimary,
                            fontSize = 15.5.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioSerifFamily
                        )
                        Text(
                            text = "${plan.items.size} aset terdeteksi • ${plan.cachedCount} di /vault/ • Estimasi unduh ~$estMb",
                            color = p.textSecondary,
                            fontSize = 11.sp,
                            fontFamily = StudioSansFamily
                        )
                    }
                }
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(RoundedCornerShape(9.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(9.dp))
                        .clickable(enabled = !isDownloading, onClick = onDismiss),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.CLOSE, tint = p.textPrimary, size = 14.dp)
                }
            }

            if (plan.items.isEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(p.surfaceTier1)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(16.dp))
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    StudioIcon(CraftIcon.CHECK, tint = p.readyGreen, size = 22.dp)
                    Text(
                        text = "Skrip ini 100% Prosedural / Lokal (0 Aset Online)",
                        color = p.textPrimary,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily
                    )
                    Text(
                        text = "Tambahkan blok onlineAssets di /*<studio-meta>*/ atau panggil online.drawPhoto / online.drawIcon / studio3D.online.* untuk memanfaatkan aset cloud.",
                        color = p.textSecondary,
                        fontSize = 11.sp,
                        fontFamily = StudioSansFamily
                    )
                }
            } else {
                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    plan.items.forEach { item ->
                        val isCached = item.status == PreFlightItemStatus.CACHED
                        val itemKb = String.format(Locale.US, "%.0f KB", item.estimatedBytes / 1024.0)
                        val chosenPhoto = selectedCandidates[item.aliasOrId]

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(p.surfaceTier1)
                                .border(
                                    1.dp,
                                    if (isCached) p.readyGreen.copy(alpha = 0.45f) else p.hairlineBorder,
                                    RoundedCornerShape(14.dp)
                                )
                                .padding(11.dp),
                            verticalArrangement = Arrangement.spacedBy(7.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(6.dp))
                                                .background(p.accent.copy(alpha = 0.16f))
                                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                text = item.assetType,
                                                color = p.accent,
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.Bold,
                                                fontFamily = StudioMonoFamily
                                            )
                                        }
                                        Text(
                                            text = item.aliasOrId,
                                            color = p.textPrimary,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            fontFamily = StudioSansFamily,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Text(
                                        text = "${item.providerName} • Lisensi ${item.licenseLabel} • ~$itemKb",
                                        color = p.textSecondary,
                                        fontSize = 10.5.sp,
                                        fontFamily = StudioSansFamily
                                    )
                                }

                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(
                                            if (isCached) p.readyGreen.copy(alpha = 0.16f)
                                            else p.warningAmber.copy(alpha = 0.16f)
                                        )
                                        .padding(horizontal = 8.dp, vertical = 3.dp)
                                ) {
                                    Text(
                                        text = if (isCached) "Di /vault/" else "Perlu Unduh",
                                        color = if (isCached) p.readyGreen else p.warningAmber,
                                        fontSize = 9.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        fontFamily = StudioMonoFamily
                                    )
                                }
                            }

                            // Visual Picker 4 Thumbnail for Stock Photos
                            if (item.assetType == "PHOTO") {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = if (chosenPhoto != null) {
                                            "Pilihan: ${chosenPhoto.attribution} (${chosenPhoto.provider})"
                                        } else {
                                            "Otomatis kandidat #1 atau pilih dari 4 thumbnail"
                                        },
                                        color = if (chosenPhoto != null) p.readyGreen else p.textMuted,
                                        fontSize = 10.5.sp,
                                        fontFamily = StudioSansFamily,
                                        modifier = Modifier.weight(1f)
                                    )
                                    SecuritySmallButton(
                                        label = if (activePickerPhotoAlias == item.aliasOrId) "Tutup Picker" else "Pilih 4 Thumbnail",
                                        icon = CraftIcon.IMAGE,
                                        primary = false,
                                        onClick = {
                                            if (activePickerPhotoAlias == item.aliasOrId) {
                                                activePickerPhotoAlias = null
                                            } else {
                                                load4CandidatesForPhoto(item)
                                            }
                                        }
                                    )
                                }

                                if (activePickerPhotoAlias == item.aliasOrId) {
                                    val candidates = photoCandidatesByAlias[item.aliasOrId].orEmpty()
                                    if (loadingCandidatesForAlias == item.aliasOrId) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(vertical = 8.dp),
                                            horizontalArrangement = Arrangement.Center,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(16.dp),
                                                strokeWidth = 2.dp,
                                                color = p.accent
                                            )
                                            Spacer(Modifier.width(8.dp))
                                            Text(
                                                text = "Mencari 4 kandidat foto terbaik...",
                                                color = p.textSecondary,
                                                fontSize = 11.sp,
                                                fontFamily = StudioSansFamily
                                            )
                                        }
                                    } else if (candidates.isEmpty()) {
                                        Text(
                                            text = "Tidak ada kandidat ditemukan atau koneksi ditolak. Render akan menggunakan kartu gradien prosedural.",
                                            color = p.warningAmber,
                                            fontSize = 10.5.sp,
                                            fontFamily = StudioSansFamily
                                        )
                                    } else {
                                        // 2x2 Grid of 4 Thumbnail Cards
                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            candidates.chunked(2).forEach { rowItems ->
                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                                ) {
                                                    rowItems.forEach { cand ->
                                                        val isPicked = chosenPhoto?.id == cand.id
                                                        val bmp = candidateBitmapsByUrl[cand.previewImageUrl]
                                                        Column(
                                                            modifier = Modifier
                                                                .weight(1f)
                                                                .clip(RoundedCornerShape(10.dp))
                                                                .background(p.surfaceTier2)
                                                                .border(
                                                                    width = if (isPicked) 1.5.dp else 1.dp,
                                                                    color = if (isPicked) p.readyGreen else p.hairlineBorder,
                                                                    shape = RoundedCornerShape(10.dp)
                                                                )
                                                                .clickable {
                                                                    selectedCandidates[item.aliasOrId] = cand
                                                                }
                                                                .padding(6.dp),
                                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                                        ) {
                                                            Box(
                                                                modifier = Modifier
                                                                    .fillMaxWidth()
                                                                    .height(68.dp)
                                                                    .clip(RoundedCornerShape(7.dp))
                                                                    .background(p.codeBg),
                                                                contentAlignment = Alignment.Center
                                                            ) {
                                                                if (bmp != null) {
                                                                    Image(
                                                                        bitmap = bmp.asImageBitmap(),
                                                                        contentDescription = cand.attribution,
                                                                        modifier = Modifier.fillMaxSize(),
                                                                        contentScale = ContentScale.Crop
                                                                    )
                                                                } else {
                                                                    StudioIcon(CraftIcon.IMAGE, tint = p.textMuted, size = 18.dp)
                                                                }
                                                            }
                                                            Text(
                                                                text = "${cand.provider.uppercase()} • ${cand.attribution}",
                                                                color = if (isPicked) p.readyGreen else p.textSecondary,
                                                                fontSize = 9.5.sp,
                                                                fontWeight = if (isPicked) FontWeight.Bold else FontWeight.Medium,
                                                                fontFamily = StudioSansFamily,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis
                                                            )
                                                        }
                                                    }
                                                    if (rowItems.size == 1) {
                                                        Spacer(Modifier.weight(1f))
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Show any Fail-Soft Fallback Notices if any asset fell back
                    if (fallbackNotices.isNotEmpty()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(p.warningAmber.copy(alpha = 0.12f))
                                .border(1.dp, p.warningAmber.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                text = "Fail-Soft Procedural Fallback Aktif (${fallbackNotices.size} aset):",
                                color = p.warningAmber,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = StudioSansFamily
                            )
                            fallbackNotices.take(4).forEach { fb ->
                                Text(
                                    text = "• ${fb.logicalKey}: ${fb.reasonIndonesian}",
                                    color = p.textSecondary,
                                    fontSize = 10.sp,
                                    fontFamily = StudioSansFamily
                                )
                            }
                        }
                    }
                }
            }

            if (statusMessage.isNotBlank()) {
                Text(
                    text = statusMessage,
                    color = p.accent,
                    fontSize = 11.sp,
                    fontFamily = StudioSansFamily
                )
            }

            // Action Footer
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (isDownloading) {
                    SecuritySmallButton(
                        label = "Batal & Paksa Offline",
                        icon = CraftIcon.LOCK,
                        primary = false,
                        onClick = {
                            NetworkModeManager.forceOfflineKillSwitch()
                            isDownloading = false
                            statusMessage = "Pre-Flight dibatalkan oleh Hard Kill-Switch (Mode Offline)."
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                } else {
                    SecuritySmallButton(
                        label = if (networkMode == NetworkMode.ONLINE) {
                            "Unduh & Pin ke /vault/ (~$estMb)"
                        } else {
                            "Aktifkan Online & Unduh (~$estMb)"
                        },
                        icon = CraftIcon.DOWNLOAD,
                        primary = true,
                        onClick = { executePreFlightDownload() },
                        modifier = Modifier.weight(1f)
                    )
                    SecuritySmallButton(
                        label = "Vault Key",
                        icon = CraftIcon.KEY,
                        primary = false,
                        onClick = {
                            onDismiss()
                            onOpenSecurityCenter()
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun SecuritySmallButton(
    label: String,
    icon: CraftIcon,
    primary: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val shape = RoundedCornerShape(50)
    Box(
        modifier = modifier
            .height(36.dp)
            .clip(shape)
            .background(if (primary) p.accent else p.surfaceTier2, shape)
            .border(1.dp, if (primary) p.glassBorderTop else p.hairlineBorder, shape)
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            StudioIcon(
                icon = icon,
                tint = if (primary) p.onAccent else p.textPrimary,
                size = 13.dp
            )
            Text(
                text = label,
                color = if (primary) p.onAccent else p.textPrimary,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioSansFamily,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
