package app.codetovideo.studio

import app.codetovideo.studio.ai.CapabilityManifestLoader
import app.codetovideo.studio.core.ModularProjectManifestV12
import app.codetovideo.studio.ui.theme.AppVersion
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.security.MessageDigest

class Phase6V12ReleaseLockTest {

    private fun repoRoot(): File {
        val cwd = File(System.getProperty("user.dir") ?: ".")
        return if (File(cwd, "runtime-api-contract.json").isFile) cwd else cwd.parentFile
    }

    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(file.readBytes())
        return digest.joinToString("") { "%02x".format(it) }
    }

    @Test
    fun releaseMetadataIsLockedToV1200AndVersionCode120() {
        assertEquals("v12.0", AppVersion.DISPLAY)
        assertEquals("v12.0.0", AppVersion.FULL)
        assertTrue(AppVersion.EDITION.contains("Aether Cinema"))

        val root = repoRoot()
        val gradle = File(root, "app/build.gradle.kts").readText()
        assertTrue("Missing versionName 12.0.0", gradle.contains("""versionName = "12.0.0""""))
        assertTrue("Missing versionCode 120", gradle.contains("versionCode = 120"))
        assertTrue("Missing minSdk 29", gradle.contains("minSdk = 29"))
    }

    @Test
    fun contractAndSkillFilesHaveExactSha256Parity() {
        val root = repoRoot()
        val contractRoot = File(root, "runtime-api-contract.json")
        val contractAssets = File(root, "app/src/main/assets/docs/runtime-api-contract.json")
        assertEquals(sha256(contractRoot), sha256(contractAssets))

        val skillV12 = File(root, "render-video-code-skill-v12.0.md")
        val skillRoot = File(root, "SKILL.md")
        val skillAssets = File(root, "app/src/main/assets/docs/skill.md")
        assertEquals(sha256(skillV12), sha256(skillRoot))
        assertEquals(sha256(skillV12), sha256(skillAssets))

        val manifest = CapabilityManifestLoader.fromJson(contractRoot.readText())
        assertEquals("12.0.0", manifest.contractVersion)
        assertEquals("12.0.0", manifest.targetRuntimeVersion)
        assertEquals("172", manifest.threeRevision)
        assertEquals(120, manifest.runtimeSchemaVersion)
        assertTrue("Expected v12Namespaces to be parsed", manifest.v12Namespaces.size >= 10)
        assertTrue("Expected preserved v11Namespaces", manifest.v11Namespaces.size >= 12)
    }

    @Test
    fun allFiveV12GoldenExamplesValidateThroughKotlinModularManifestParser() {
        val root = repoRoot()
        val ids = listOf(
            "01_macro_botanical",
            "02_illustrated_25d_history",
            "03_persistent_living_world",
            "04_swiss_archival_editorial",
            "05_modular_affiliate_video"
        )
        for (id in ids) {
            val dir = File(root, "examples/v12/$id")
            val projectFile = File(dir, "project.json")
            assertTrue("Missing $projectFile", projectFile.isFile)
            val parsed = ModularProjectManifestV12.fromJson(JSONObject(projectFile.readText()))
            assertEquals(120, parsed.schemaVersion)
            assertTrue("Expected >= 1 scene in $id", parsed.scenes.isNotEmpty())
            if (id == "05_modular_affiliate_video") {
                assertEquals(3, parsed.scenes.size)
                assertTrue(File(dir, "assets/product_serum_cutout.png").isFile)
            }
            assertTrue("Missing README.md for $id", File(dir, "README.md").isFile)
        }
    }

    @Test
    fun proguardRulesPreserveV12BridgeAndDataContracts() {
        val root = repoRoot()
        val proguard = File(root, "app/proguard-rules.pro").readText()
        assertTrue("ProGuard must keep @JavascriptInterface methods", proguard.contains("@android.webkit.JavascriptInterface"))
        assertTrue("ProGuard must keep v12 render bridge contracts", proguard.contains("app.codetovideo.studio.render"))
    }
}
