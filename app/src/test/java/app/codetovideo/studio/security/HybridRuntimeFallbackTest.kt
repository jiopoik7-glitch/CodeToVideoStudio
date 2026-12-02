package app.codetovideo.studio.security

import app.codetovideo.studio.net.PreFlightPlan
import app.codetovideo.studio.net.PreFlightResolver
import app.codetovideo.studio.net.ProjectAssetLock
import app.codetovideo.studio.net.VaultCacheManager
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * Phase 5 Verification Test Suite — Hybrid Runtime JS / Three.js / Remotion
 * `online.*` & `studio3D.online.*` + Pre-Flight Readiness Barrier + Fail-Soft Fallbacks.
 */
class HybridRuntimeFallbackTest {

    private lateinit var tempDir: File

    @Before
    fun setUp() {
        NetworkModeManager.forceOfflineKillSwitch()
        tempDir = File(System.getProperty("java.io.tmpdir"), "ctvs_phase5_test_${System.nanoTime()}").apply {
            mkdirs()
        }
    }

    @After
    fun tearDown() {
        NetworkModeManager.forceOfflineKillSwitch()
        tempDir.deleteRecursively()
    }

    private fun resolveProjectFile(relativePath: String): File {
        val candidates = listOf(
            File(relativePath),
            File("..", relativePath)
        )
        return candidates.firstOrNull { it.exists() }
            ?: error("Required project file not found: $relativePath (cwd=${File(".").absolutePath})")
    }

    @Test
    fun threeLoaders_bundledOfflineAndExportsRgbeGltfAndLottieLoaders() {
        val loadersFile = resolveProjectFile("app/src/main/assets/libs/three-loaders.min.js")
        assertTrue("three-loaders.min.js must exist", loadersFile.exists())
        val content = loadersFile.readText()

        assertTrue("Must define THREE.RGBELoader", content.contains("THREE.RGBELoader"))
        assertTrue("Must define THREE.HDRLoader alias", content.contains("THREE.HDRLoader"))
        assertTrue("Must define THREE.GLTFLoader", content.contains("THREE.GLTFLoader"))
        assertTrue("Must define StudioLottiePlayer.renderToCanvas", content.contains("StudioLottiePlayer"))
        assertTrue("Must support EquirectangularReflectionMapping for HDRI", content.contains("EquirectangularReflectionMapping"))
        assertTrue("Must support binary GLB magic header 0x46546C67", content.contains("0x46546C67"))

        val indexHtml = resolveProjectFile("app/src/main/assets/web/index.html").readText()
        assertTrue(
            "web/index.html must load /libs/three-loaders.min.js after three.min.js",
            indexHtml.contains("<script src=\"/libs/three-loaders.min.js\"></script>")
        )
    }

    @Test
    fun studioEngine_containsHybridOnlineApisAndPreFlightBarrierAndProceduralFallbacks() {
        val engineFile = resolveProjectFile("app/src/main/assets/web/studio-engine.js")
        assertTrue("studio-engine.js must exist", engineFile.exists())
        val content = engineFile.readText()

        // 1. Pre-Flight Readiness Barrier before Frame 0
        assertTrue("Must include prepareOnlineAssetsForJob barrier", content.contains("prepareOnlineAssetsForJob"))
        assertTrue("Must expose global __STUDIO_ONLINE_ASSET_MAP__", content.contains("__STUDIO_ONLINE_ASSET_MAP__"))

        // 2. 2D/Canvas online.* API
        assertTrue("Must expose makeOnline2DApi", content.contains("makeOnline2DApi"))
        assertTrue("Must implement online.drawPhoto", content.contains("function drawPhoto("))
        assertTrue("Must implement online.drawIcon", content.contains("function drawIcon("))
        assertTrue("Must implement online.font", content.contains("function font("))
        assertTrue("Must implement online.fontSpec", content.contains("function fontSpec("))
        assertTrue("Must implement online.drawLottie", content.contains("function drawLottie("))
        assertTrue("Must implement online.isReady", content.contains("function isReady("))

        // 3. 3D/Three.js studio3D.online.* API
        assertTrue("Must expose makeStudio3DOnlineApi", content.contains("makeStudio3DOnlineApi"))
        assertTrue("Must implement studio3D.online.setHDRI", content.contains("function setHDRI("))
        assertTrue("Must implement studio3D.online.loadPBR", content.contains("function loadPBR("))
        assertTrue("Must implement studio3D.online.addModel", content.contains("function addModel("))

        // 4. Fail-Soft Procedural Fallbacks (Invariant I4: zero black screen)
        assertTrue("Must implement procedural photo card fallback", content.contains("drawProceduralPhotoFallbackCard"))
        assertTrue("Must implement procedural vector icon fallback", content.contains("drawProceduralVectorIconFallback"))
        assertTrue("Must implement procedural Lottie fallback", content.contains("drawProceduralLottieFallback"))
        assertTrue("Must implement procedural 3D sculpture fallback", content.contains("createProcedural3DModelFallback"))
        assertTrue("Must implement procedural PBR preset inference", content.contains("inferOfflinePbrPresetName"))
    }

    @Test
    fun remotionShim_resolvesOnlineVaultAssetsAndGoogleFontsWithFailSoftFallbacks() {
        val shimFile = resolveProjectFile("app/src/main/assets/libs/remotion_shim.js")
        assertTrue("remotion_shim.js must exist", shimFile.exists())
        val content = shimFile.readText()

        assertTrue(
            "remotion_shim.js must consult __STUDIO_ONLINE_ASSET_MAP__ in resolveStaticFile",
            content.contains("__STUDIO_ONLINE_ASSET_MAP__")
        )
        assertTrue(
            "remotion_shim.js must resolve pre-fetched online Google Fonts when available",
            content.contains("onlineMap.fontFamilies")
        )
    }

    @Test
    fun preFlightResolver_offlineModeProducesFailSoftFallbackPayloadForAll7AssetCategories() {
        val offlineController = NetworkModeController(preferences = null).apply {
            setMode(NetworkMode.OFFLINE)
        }
        val vaultManager = VaultCacheManager(File(tempDir, "vault"))
        val resolver = PreFlightResolver(
            vaultCacheManager = vaultManager,
            networkModeController = offlineController
        )

        val script = """
            /*<studio-meta>
            {
              "schemaVersion": 90,
              "title": "Hybrid Offline Fallback Verification",
              "onlineAssets": {
                "hdri": "royal_esplanade:1k",
                "pbr": [{"id": "aerial_rocks_02", "resolution": "1k"}],
                "models": [{"alias": "helmet", "id": "damaged_helmet", "resolution": "1k"}],
                "photos": [{"alias": "city_bg", "query": "cyberpunk neon city", "orientation": "landscape"}],
                "fonts": [{"family": "Plus Jakarta Sans", "weights": [400, 700]}],
                "icons": ["lucide:sparkles", "mdi:shield-check"],
                "lotties": [{"alias": "confetti_burst", "url": "https://assets.lottiefiles.com/packages/lf20_confetti.json"}]
              }
            }
            </studio-meta>*/
            online.drawPhoto(ctx, "city_bg", 0, 0, W, H);
            online.drawIcon(ctx, "lucide:sparkles", 40, 40, 64, "#FFFFFF");
            studio3D.online.setHDRI(scene, "royal_esplanade");
            studio3D.online.loadPBR("aerial_rocks_02");
            studio3D.online.addModel(scene, "helmet");
        """.trimIndent()

        val plan: PreFlightPlan = resolver.buildPlan(script, ProjectAssetLock())
        assertEquals("Plan must contain 8 items across all 7 categories", 8, plan.items.size)

        val resolution = resolver.resolveAll(script, ProjectAssetLock())
        assertFalse("Offline mode must report isOnlineModeActive = false", resolution.isOnlineModeActive)
        assertTrue("Offline mode must record fallback notices for all 8 requested items", resolution.fallbackNotices.size >= 8)
        assertEquals("Vault must not return any HDRI URL in OFFLINE mode", null, resolution.hdriVaultUrl)

        val jsonObj = resolution.toWebRuntimeJson()
        assertNotNull(jsonObj)
        assertFalse(jsonObj.getBoolean("isOnlineModeActive"))
        assertTrue("Runtime JSON must include fallbacks array", jsonObj.getJSONArray("fallbacks").length() >= 8)
    }
}
