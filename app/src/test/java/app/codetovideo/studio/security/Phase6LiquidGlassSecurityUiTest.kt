package app.codetovideo.studio.security

import app.codetovideo.studio.ui.CraftIcon
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Phase 6 Verification Suite — iOS Liquid Glass v9.0 UI:
 * - Vector icons (`CraftIcon.LOCK`, `CraftIcon.GLOBE`, `CraftIcon.KEY`, `CraftIcon.EYE`, `CraftIcon.EYE_OFF`, `CraftIcon.DATABASE`)
 * - Top Bar Offline/Online Pill Switcher (`NetworkModeTopBarPill`)
 * - 5-Layer Zero-Trust Security Center Modal (`SecurityCenterModal`) with `WindowManager.LayoutParams.FLAG_SECURE`
 * - BYOK API Key Vault UI (`ApiKeyVaultSection`) & 300 MB Cache Monitor (`VaultCacheManagerSection`)
 * - `ScriptSecurityScanModal` diff & quarantine workflow on paste/import
 * - `PreFlightApprovalModal` + Visual Picker 4 Thumbnail for Stock Photos
 */
class Phase6LiquidGlassSecurityUiTest {

    private fun resolveProjectFile(relativePath: String): File {
        val candidates = listOf(
            File(relativePath),
            File("..", relativePath)
        )
        return candidates.firstOrNull { it.exists() }
            ?: error("Required project file not found: $relativePath (cwd=${File(".").absolutePath})")
    }

    @Test
    fun craftIcons_includeAllSecurityAndHybridCloudVectorIcons() {
        val iconNames = CraftIcon.entries.map { it.name }.toSet()
        assertTrue(iconNames.contains("SHIELD_OK"))
        assertTrue(iconNames.contains("LOCK"))
        assertTrue(iconNames.contains("GLOBE"))
        assertTrue(iconNames.contains("KEY"))
        assertTrue(iconNames.contains("EYE"))
        assertTrue(iconNames.contains("EYE_OFF"))
        assertTrue(iconNames.contains("DATABASE"))
    }

    @Test
    fun securityCenterModal_implementsFlagSecure5LayerStatusVaultCacheAnd4ThumbnailPicker() {
        val modalFile = resolveProjectFile("app/src/main/java/app/codetovideo/studio/ui/SecurityCenterModal.kt")
        assertTrue("SecurityCenterModal.kt must exist", modalFile.exists())
        val content = modalFile.readText()

        // 1. Top Bar Offline/Online Pill Switcher
        assertTrue("Must define NetworkModeTopBarPill", content.contains("fun NetworkModeTopBarPill("))
        assertTrue("Must include testTag top_bar_network_mode_pill", content.contains("top_bar_network_mode_pill"))
        assertTrue("Must include testTag top_bar_security_center_btn", content.contains("top_bar_security_center_btn"))

        // 2. Security Center Modal + centralized ref-counted FLAG_SECURE protection (Threat T4 / Invariant I5)
        assertTrue("Must define SecurityCenterModal", content.contains("fun SecurityCenterModal("))
        assertTrue("Must enforce FLAG_SECURE via SecureWindowEffect while open", content.contains("SecureWindowEffect("))
        val guardFile = resolveProjectFile("app/src/main/java/app/codetovideo/studio/security/SecureWindowGuard.kt")
        assertTrue("SecureWindowGuard.kt must exist", guardFile.exists())
        assertTrue("SecureWindowGuard must enforce WindowManager.LayoutParams.FLAG_SECURE", guardFile.readText().contains("WindowManager.LayoutParams.FLAG_SECURE"))
        assertTrue("Must display all 5 Security Fortress Invariants I1-I5",
            content.contains("I1 •") &&
            content.contains("I2 •") &&
            content.contains("I3 •") &&
            content.contains("I4 •") &&
            content.contains("I5 •")
        )

        // 3. BYOK API Key Vault & 300 MB Cache Manager
        assertTrue("Must define ApiKeyVaultSection", content.contains("fun ApiKeyVaultSection("))
        assertTrue("Must use PasswordVisualTransformation by default for key inputs", content.contains("PasswordVisualTransformation()"))
        assertTrue("Must define VaultCacheManagerSection", content.contains("fun VaultCacheManagerSection("))

        // 4. ScriptSecurityScanModal for paste/import quarantine
        assertTrue("Must define ScriptSecurityScanModal", content.contains("fun ScriptSecurityScanModal("))
        assertTrue("Must use scanResult.cleanProposal.cleanedCode", content.contains("scanResult.cleanProposal.cleanedCode"))

        // 5. Pre-Flight Approval Sheet + Visual Picker 4 Thumbnail
        assertTrue("Must define PreFlightApprovalModal", content.contains("fun PreFlightApprovalModal("))
        assertTrue("Must support 4-thumbnail photo candidate picker", content.contains("load4CandidatesForPhoto"))
        assertTrue("Must fetch photo thumbnails via SecureAssetDownloader (Single Egress Gate I2)", content.contains("SecureAssetDownloader.getInstance().fetchBytes"))
    }

    @Test
    fun studioApp_wiresTopBarPillSecurityCenterPreFlightAndPasteScanner() {
        val studioAppFile = resolveProjectFile("app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt")
        val content = studioAppFile.readText()

        assertTrue("CraftTopBar must render NetworkModeTopBarPill", content.contains("NetworkModeTopBarPill("))
        assertTrue("StudioApp must wire SecurityCenterModal", content.contains("SecurityCenterModal("))
        assertTrue("StudioApp must wire PreFlightApprovalModal", content.contains("PreFlightApprovalModal("))
        assertTrue("StudioApp must wire ScriptSecurityScanModal", content.contains("ScriptSecurityScanModal("))
        assertTrue("EditorScreen & RenderScreen must wire HybridPreFlightBannerCard", content.contains("HybridPreFlightBannerCard("))
        assertTrue("Paste & Import must scan scripts via ScriptSecurityScanner.scan", content.contains("ScriptSecurityScanner.scan("))
    }
}
