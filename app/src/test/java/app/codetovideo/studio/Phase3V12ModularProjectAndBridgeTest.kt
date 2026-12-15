package app.codetovideo.studio

import app.codetovideo.studio.core.ModularProjectBundleV12
import app.codetovideo.studio.core.ModularProjectManifestV12
import app.codetovideo.studio.core.ModularProjectRepository
import app.codetovideo.studio.core.ModularProjectSettingsV12
import app.codetovideo.studio.core.ModularSceneEntryV12
import app.codetovideo.studio.core.ProjectRepository
import app.codetovideo.studio.core.RationalFpsV12
import app.codetovideo.studio.core.SceneTransitionSpecV12
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.BridgeProtocolV12
import app.codetovideo.studio.render.ProjectRunnerEventV12
import app.codetovideo.studio.render.StudioLintCompletedEventV12
import app.codetovideo.studio.render.WebViewSandboxPolicy
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.file.Files

class Phase3V12ModularProjectAndBridgeTest {

    private fun sampleThreeSceneBundle(projectId: String = "aether_cinema_01"): ModularProjectBundleV12 {
        val manifest = ModularProjectManifestV12(
            projectId = projectId,
            projectRevision = 1,
            name = "Aether Cinema 3-Scene Test",
            settings = ModularProjectSettingsV12(
                width = 1080,
                height = 1920,
                fps = RationalFpsV12(30, 1),
                durationInFrames = 336
            ),
            entry = "scenes/scene_01.js",
            lookdev = "lookdev.js",
            scenes = listOf(
                ModularSceneEntryV12(
                    id = "scene_01",
                    source = "scenes/scene_01.js",
                    startFrame = 0,
                    durationInFrames = 120,
                    transitionOut = SceneTransitionSpecV12("crossfade", 12)
                ),
                ModularSceneEntryV12(
                    id = "scene_02",
                    source = "scenes/scene_02.js",
                    startFrame = 108,
                    durationInFrames = 120,
                    transitionOut = SceneTransitionSpecV12("match_cut_zoom", 12)
                ),
                ModularSceneEntryV12(
                    id = "scene_03",
                    source = "scenes/scene_03.js",
                    startFrame = 216,
                    durationInFrames = 120
                )
            )
        )
        return ModularProjectBundleV12(
            manifest = manifest,
            lookdevSource = "export function applyLookDev(sc) { sc.lookdev('chiaroscuro_cinema'); }",
            sceneSources = mapOf(
                "scene_01" to "export function setup(ctx) {} export function onFrame(s) {}",
                "scene_02" to "export function setup(ctx) {} export function onFrame(s) {}",
                "scene_03" to "export function setup(ctx) {} export function onFrame(s) {}"
            ),
            overridesJson = JSONObject().apply {
                put("projectId", projectId)
                put("projectRevision", 1)
                put("objects", JSONObject())
            },
            assetsManifestJson = JSONObject().apply {
                put("schemaVersion", 120)
                put("projectId", projectId)
                put("assets", JSONArray())
            }
        )
    }

    @Test
    fun modularProjectRepository_savesAndLoadsThreeSceneProject_andCoexistsWithLegacySingleFileProjects() {
        val tempRoot = Files.createTempDirectory("ctv_phase3_repo").toFile()
        try {
            val legacyRepo = ProjectRepository(tempRoot)
            val legacyProj = legacyRepo.save(StudioProject(name = "Legacy v11.5 Script"))

            val modularRepo = ModularProjectRepository(tempRoot)
            val saved = modularRepo.saveBundle(sampleThreeSceneBundle("cinema_story_v12"))
            val loaded = modularRepo.loadBundle("cinema_story_v12")

            assertEquals(saved.manifest.projectId, loaded.manifest.projectId)
            assertEquals(120, loaded.manifest.schemaVersion)
            assertEquals(3, loaded.manifest.scenes.size)
            assertEquals(108, loaded.manifest.scenes[1].startFrame)
            assertEquals(216, loaded.manifest.scenes[2].startFrame)
            assertEquals(saved.sceneSources["scene_02"], loaded.sceneSources["scene_02"])
            assertEquals(listOf("cinema_story_v12"), modularRepo.listProjectIds())

            // Legacy single-file project remains completely intact
            val reloadedLegacy = legacyRepo.loadById(legacyProj.projectId)
            assertNotNull(reloadedLegacy)
            assertEquals("Legacy v11.5 Script", reloadedLegacy?.name)
        } finally {
            tempRoot.deleteRecursively()
        }
    }

    @Test
    fun modularProjectRepository_updateOverrides_isNonDestructive_andRejectsStaleRevision() {
        val tempRoot = Files.createTempDirectory("ctv_phase3_overrides").toFile()
        try {
            val modularRepo = ModularProjectRepository(tempRoot)
            val initial = sampleThreeSceneBundle("rev_proj")
            modularRepo.saveBundle(initial)

            val updatedManifest = modularRepo.updateOverrides(
                projectId = "rev_proj",
                expectedProjectRevision = 1,
                newOverridesPayload = JSONObject().apply {
                    put("objects", JSONObject().apply {
                        put("hero_cube", JSONObject().apply { put("visible", true) })
                    })
                }
            )
            assertEquals(2, updatedManifest.projectRevision)

            // Scene source untouched
            val after = modularRepo.loadBundle("rev_proj")
            assertEquals(initial.sceneSources["scene_01"], after.sceneSources["scene_01"])
            assertEquals(2, after.overridesJson.getInt("projectRevision"))

            // Stale revision rejected
            val staleThrew = runCatching {
                modularRepo.updateOverrides("rev_proj", 1, JSONObject())
            }.isFailure
            assertTrue("Stale projectRevision must be rejected", staleThrew)
        } finally {
            tempRoot.deleteRecursively()
        }
    }

    @Test
    fun modularManifest_rejectsPathTraversal_andRejectsTransitionOverlapDoubleCounting() {
        val traversalRejected = runCatching {
            ModularSceneEntryV12(
                id = "evil",
                source = "../secrets.js",
                startFrame = 0,
                durationInFrames = 60
            )
        }.isFailure
        assertTrue("Path traversal in scene source must be rejected", traversalRejected)

        // Mismatched OVERLAP_START (startFrame=120 when transitionOut is 12 -> would skip overlap)
        val overlapMismatchRejected = runCatching {
            ModularProjectManifestV12(
                projectId = "bad_overlap",
                name = "Bad Overlap",
                settings = ModularProjectSettingsV12(durationInFrames = 240),
                entry = "scenes/scene_01.js",
                scenes = listOf(
                    ModularSceneEntryV12("scene_01", "scenes/scene_01.js", 0, 120, SceneTransitionSpecV12("crossfade", 12)),
                    ModularSceneEntryV12("scene_02", "scenes/scene_02.js", 120, 120)
                )
            )
        }.isFailure
        assertTrue("OVERLAP_START mismatch must be rejected", overlapMismatchRejected)
    }

    @Test
    fun bridgeProtocolV12_phase3ProjectRunnerAndLinterEvents_conformToProtocol120_andAreAllowlisted() {
        val events = listOf(
            ProjectRunnerEventV12.LoadRequest("req-1", "proj-1", 1, "modular_projects/proj-1").toEnvelopeJson(),
            ProjectRunnerEventV12.LoadStarted("req-1", "proj-1", 1, 3).toEnvelopeJson(),
            ProjectRunnerEventV12.LoadProgress("req-1", "proj-1", 1, 1, 3, "scene_01").toEnvelopeJson(),
            ProjectRunnerEventV12.LoadCompleted("req-1", "proj-1", 1, 3, 336).toEnvelopeJson(),
            ProjectRunnerEventV12.LoadFailed("req-1", "proj-1", 1, "SCENE_MISSING", "Missing scene_02").toEnvelopeJson(),
            ProjectRunnerEventV12.SceneChanged(null, "proj-1", 1, "scene_02", 110, 2, true).toEnvelopeJson(),
            ProjectRunnerEventV12.UnloadCompleted(null, "proj-1", 1, 14).toEnvelopeJson(),
            StudioLintCompletedEventV12(
                requestId = "lint-1",
                projectId = "proj-1",
                projectRevision = 2,
                lintResult = JSONObject().apply {
                    put("ok", true)
                    put("summary", JSONObject().apply { put("errorCount", 0) })
                }
            ).toEnvelopeJson()
        )

        for (env in events) {
            assertEquals(BridgeProtocolV12.PROTOCOL_VERSION, env.getInt("protocolVersion"))
            assertEquals("proj-1", env.getString("projectId"))
            val validated = WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = "https",
                sourceHost = WebViewSandboxPolicy.ALLOWED_HOST,
                rawPayload = env.toString()
            )
            assertNotNull("Bridge message ${env.getString("type")} must pass sandbox allowlist", validated)
        }

        val failedEnv = events[4]
        assertEquals("SCENE_MISSING", failedEnv.getJSONObject("error").getString("code"))
        assertNull(
            WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = "https",
                sourceHost = "evil.example.com",
                rawPayload = events[0].toString()
            )
        )
    }
}
