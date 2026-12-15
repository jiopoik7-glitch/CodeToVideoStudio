package app.codetovideo.studio.core

import app.codetovideo.studio.render.BridgeProtocolV12
import app.codetovideo.studio.render.WebViewSandboxPolicy
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/**
 * CodeToVideo Studio v12.0 (Phase 3) Modular Multi-Scene Project Repository.
 *
 * Canonical directory layout per modular project:
 *   modular_projects/<projectId>/
 *     project.json
 *     lookdev.js
 *     overrides.json
 *     assets/manifest.json
 *     scenes/<scene_id>.js
 *
 * Strictly isolated from legacy single-file `projects/<id>.json` storage managed by [ProjectRepository],
 * preserving 100% compatibility with v1..v115 projects.
 */
data class RationalFpsV12(
    val numerator: Int = 30,
    val denominator: Int = 1
) {
    init {
        require(numerator > 0) { "fps.numerator must be > 0 (got $numerator)." }
        require(denominator > 0) { "fps.denominator must be > 0 (got $denominator)." }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("numerator", numerator)
        put("denominator", denominator)
    }

    companion object {
        fun fromJson(obj: JSONObject): RationalFpsV12 = RationalFpsV12(
            numerator = obj.optInt("numerator", 30),
            denominator = obj.optInt("denominator", 1)
        )
    }
}

data class SceneTransitionSpecV12(
    val type: String,
    val durationInFrames: Int
) {
    init {
        require(type in ALLOWED_TRANSITION_TYPES) {
            "Unsupported transition type '$type'. Allowed: ${ALLOWED_TRANSITION_TYPES.joinToString()}."
        }
        require(durationInFrames >= 1) {
            "Transition durationInFrames must be >= 1 (got $durationInFrames)."
        }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("type", type)
        put("durationInFrames", durationInFrames)
    }

    companion object {
        val ALLOWED_TRANSITION_TYPES = setOf(
            "crossfade",
            "whip_pan",
            "match_cut_zoom",
            "iris_wipe",
            "light_leak_flash"
        )

        fun fromJson(obj: JSONObject?): SceneTransitionSpecV12? {
            if (obj == null) return null
            val type = obj.optString("type", "").trim()
            if (type.isBlank()) return null
            val dur = obj.optInt("durationInFrames", 0)
            return SceneTransitionSpecV12(type = type, durationInFrames = dur)
        }
    }
}

data class ModularSceneEntryV12(
    val id: String,
    val source: String,
    val startFrame: Int,
    val durationInFrames: Int,
    val transitionOut: SceneTransitionSpecV12? = null
) {
    init {
        require(id.isNotBlank() && SAFE_ID_REGEX.matches(id)) { "Invalid scene id: '$id'." }
        require(WebViewSandboxPolicy.isSafeRelativePath(source)) { "Unsafe scene source path: '$source'." }
        require(startFrame >= 0) { "Scene '$id' startFrame must be >= 0 (got $startFrame)." }
        require(durationInFrames >= 1) { "Scene '$id' durationInFrames must be >= 1 (got $durationInFrames)." }
        if (transitionOut != null) {
            require(transitionOut.durationInFrames <= durationInFrames) {
                "Scene '$id' transitionOut duration (${transitionOut.durationInFrames}) exceeds scene duration ($durationInFrames)."
            }
        }
    }

    val endFrameExclusive: Int get() = startFrame + durationInFrames

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("source", source)
        put("startFrame", startFrame)
        put("durationInFrames", durationInFrames)
        if (transitionOut != null) {
            put("transitionOut", transitionOut.toJson())
        }
    }

    companion object {
        private val SAFE_ID_REGEX = Regex("""^[A-Za-z0-9._\-]{1,64}$""")

        fun fromJson(obj: JSONObject): ModularSceneEntryV12 = ModularSceneEntryV12(
            id = obj.optString("id", ""),
            source = obj.optString("source", ""),
            startFrame = obj.optInt("startFrame", -1),
            durationInFrames = obj.optInt("durationInFrames", 0),
            transitionOut = SceneTransitionSpecV12.fromJson(obj.optJSONObject("transitionOut"))
        )
    }
}

data class ModularProjectSettingsV12(
    val width: Int = 1080,
    val height: Int = 1920,
    val fps: RationalFpsV12 = RationalFpsV12(30, 1),
    val durationInFrames: Int = 300,
    val colorSpace: String = "srgb",
    val renderMode: String = "CINEMA_EXPORT",
    val qualityTier: String = "MOBILE_BALANCED"
) {
    init {
        require(width in 64..4096) { "Invalid width: $width" }
        require(height in 64..4096) { "Invalid height: $height" }
        require(durationInFrames >= 1) { "Invalid durationInFrames: $durationInFrames" }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("width", width)
        put("height", height)
        put("fps", fps.toJson())
        put("durationInFrames", durationInFrames)
        put("colorSpace", colorSpace)
        put("renderMode", renderMode)
        put("qualityTier", qualityTier)
    }

    companion object {
        fun fromJson(obj: JSONObject): ModularProjectSettingsV12 {
            val fpsObj = obj.optJSONObject("fps") ?: JSONObject().apply {
                put("numerator", 30)
                put("denominator", 1)
            }
            return ModularProjectSettingsV12(
                width = obj.optInt("width", 1080),
                height = obj.optInt("height", 1920),
                fps = RationalFpsV12.fromJson(fpsObj),
                durationInFrames = obj.optInt("durationInFrames", 300),
                colorSpace = obj.optString("colorSpace", "srgb"),
                renderMode = obj.optString("renderMode", "CINEMA_EXPORT"),
                qualityTier = obj.optString("qualityTier", "MOBILE_BALANCED")
            )
        }
    }
}

data class ModularProjectManifestV12(
    val format: String = FORMAT_ID,
    val schemaVersion: Int = BridgeProtocolV12.SCHEMA_VERSION_V12,
    val projectId: String,
    val projectRevision: Int = 1,
    val name: String,
    val timelineModel: String = TIMELINE_MODEL_OVERLAP_START,
    val settings: ModularProjectSettingsV12,
    val entry: String,
    val lookdev: String = "lookdev.js",
    val scenes: List<ModularSceneEntryV12>,
    val assetsManifest: String = "assets/manifest.json",
    val overrides: String = "overrides.json"
) {
    init {
        require(format == FORMAT_ID) { "Invalid format '$format' (expected '$FORMAT_ID')." }
        require(schemaVersion == BridgeProtocolV12.SCHEMA_VERSION_V12) {
            "Modular project requires schemaVersion 120 (got $schemaVersion)."
        }
        require(projectId.isNotBlank() && SAFE_PROJECT_ID_REGEX.matches(projectId)) {
            "Invalid projectId: '$projectId'."
        }
        require(projectRevision >= 1) { "projectRevision must be >= 1 (got $projectRevision)." }
        require(scenes.isNotEmpty()) { "Modular project must contain at least one scene." }
        require(WebViewSandboxPolicy.isSafeRelativePath(entry)) { "Unsafe entry path: '$entry'." }
        require(WebViewSandboxPolicy.isSafeRelativePath(lookdev)) { "Unsafe lookdev path: '$lookdev'." }
        require(WebViewSandboxPolicy.isSafeRelativePath(assetsManifest)) { "Unsafe assetsManifest path: '$assetsManifest'." }
        require(WebViewSandboxPolicy.isSafeRelativePath(overrides)) { "Unsafe overrides path: '$overrides'." }

        val seenIds = HashSet<String>()
        for (idx in scenes.indices) {
            val sc = scenes[idx]
            require(seenIds.add(sc.id)) { "Duplicate scene id '${sc.id}'." }
            if (idx > 0) {
                val prev = scenes[idx - 1]
                require(sc.startFrame >= prev.startFrame) {
                    "Scene '${sc.id}' startFrame (${sc.startFrame}) precedes previous scene '${prev.id}' (${prev.startFrame})."
                }
                val expectedOverlapStart = prev.endFrameExclusive - (prev.transitionOut?.durationInFrames ?: 0)
                if (prev.transitionOut != null) {
                    require(sc.startFrame == expectedOverlapStart) {
                        "OVERLAP_START mismatch between '${prev.id}' and '${sc.id}': expected startFrame=$expectedOverlapStart to prevent transition double-counting, got ${sc.startFrame}."
                    }
                    require(prev.transitionOut.durationInFrames <= sc.durationInFrames) {
                        "Transition duration (${prev.transitionOut.durationInFrames}) exceeds incoming scene '${sc.id}' duration (${sc.durationInFrames})."
                    }
                }
            }
        }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("format", format)
        put("schemaVersion", schemaVersion)
        put("projectId", projectId)
        put("projectRevision", projectRevision)
        put("name", name)
        put("timelineModel", timelineModel)
        put("settings", settings.toJson())
        put("entry", entry)
        put("lookdev", lookdev)
        put("scenes", JSONArray().apply { scenes.forEach { put(it.toJson()) } })
        put("assetsManifest", assetsManifest)
        put("overrides", overrides)
    }

    companion object {
        const val FORMAT_ID = "codetovideo-project"
        const val TIMELINE_MODEL_OVERLAP_START = "OVERLAP_START"
        private val SAFE_PROJECT_ID_REGEX = Regex("""^[A-Za-z0-9._\-]{1,64}$""")

        fun fromJson(obj: JSONObject): ModularProjectManifestV12 {
            val scenesArr = obj.optJSONArray("scenes") ?: JSONArray()
            val scenes = (0 until scenesArr.length()).map { ModularSceneEntryV12.fromJson(scenesArr.getJSONObject(it)) }
            return ModularProjectManifestV12(
                format = obj.optString("format", ""),
                schemaVersion = obj.optInt("schemaVersion", 0),
                projectId = obj.optString("projectId", ""),
                projectRevision = obj.optInt("projectRevision", 1),
                name = obj.optString("name", "Aether Cinema Project"),
                timelineModel = obj.optString("timelineModel", TIMELINE_MODEL_OVERLAP_START),
                settings = ModularProjectSettingsV12.fromJson(obj.getJSONObject("settings")),
                entry = obj.optString("entry", scenes.firstOrNull()?.source ?: ""),
                lookdev = obj.optString("lookdev", "lookdev.js"),
                scenes = scenes,
                assetsManifest = obj.optString("assetsManifest", "assets/manifest.json"),
                overrides = obj.optString("overrides", "overrides.json")
            )
        }
    }
}

data class ModularProjectBundleV12(
    val manifest: ModularProjectManifestV12,
    val lookdevSource: String,
    val sceneSources: Map<String, String>,
    val overridesJson: JSONObject,
    val assetsManifestJson: JSONObject
)

class ModularProjectRepository(private val root: File) {
    private val modularRoot = File(root, "modular_projects")

    init {
        modularRoot.mkdirs()
    }

    private fun projectDir(projectId: String): File {
        require(WebViewSandboxPolicy.isSafeRelativePath(projectId) && !projectId.contains('/')) {
            "Unsafe modular projectId: '$projectId'."
        }
        return File(modularRoot, projectId)
    }

    private fun resolveProjectChild(dir: File, relativePath: String): File {
        require(WebViewSandboxPolicy.isSafeRelativePath(relativePath)) {
            "Rejected unsafe project-relative path: '$relativePath'."
        }
        val canonicalRoot = dir.canonicalFile
        val candidate = File(canonicalRoot, relativePath).canonicalFile
        require(candidate.toPath().startsWith(canonicalRoot.toPath()) && candidate != canonicalRoot) {
            "Path escapes modular project boundary: '$relativePath'."
        }
        return candidate
    }

    private fun writeAtomically(target: File, content: String) {
        target.parentFile?.mkdirs()
        val temp = File(target.parentFile, "${target.name}.tmp.${System.nanoTime()}")
        try {
            FileOutputStream(temp).use { fos ->
                fos.write(content.toByteArray(Charsets.UTF_8))
                fos.fd.sync()
            }
            try {
                Files.move(temp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
            } catch (_: Throwable) {
                Files.move(temp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
            }
        } catch (err: Throwable) {
            runCatching { if (temp.exists()) temp.delete() }
            throw IllegalStateException("Failed to write modular project file '${target.name}': ${err.message}", err)
        }
    }

    @Synchronized
    fun saveBundle(bundle: ModularProjectBundleV12): ModularProjectBundleV12 {
        val dir = projectDir(bundle.manifest.projectId).apply { mkdirs() }
        writeAtomically(resolveProjectChild(dir, "project.json"), bundle.manifest.toJson().toString(2))
        writeAtomically(resolveProjectChild(dir, bundle.manifest.lookdev), bundle.lookdevSource)
        writeAtomically(resolveProjectChild(dir, bundle.manifest.overrides), bundle.overridesJson.toString(2))
        writeAtomically(resolveProjectChild(dir, bundle.manifest.assetsManifest), bundle.assetsManifestJson.toString(2))

        for (scene in bundle.manifest.scenes) {
            val src = bundle.sceneSources[scene.id]
                ?: throw IllegalArgumentException("Missing scene source for scene '${scene.id}'.")
            writeAtomically(resolveProjectChild(dir, scene.source), src)
        }
        return bundle
    }

    fun loadBundle(projectId: String): ModularProjectBundleV12 {
        val dir = projectDir(projectId)
        val manifestFile = resolveProjectChild(dir, "project.json")
        require(manifestFile.isFile) { "Modular project '$projectId' not found." }
        val manifest = ModularProjectManifestV12.fromJson(JSONObject(manifestFile.readText(Charsets.UTF_8)))

        val lookdevFile = resolveProjectChild(dir, manifest.lookdev)
        val lookdevSource = if (lookdevFile.isFile) lookdevFile.readText(Charsets.UTF_8) else ""

        val overridesFile = resolveProjectChild(dir, manifest.overrides)
        val overridesJson = if (overridesFile.isFile) {
            JSONObject(overridesFile.readText(Charsets.UTF_8))
        } else {
            JSONObject().apply {
                put("projectId", manifest.projectId)
                put("projectRevision", manifest.projectRevision)
                put("objects", JSONObject())
            }
        }

        val assetsManifestFile = resolveProjectChild(dir, manifest.assetsManifest)
        val assetsManifestJson = if (assetsManifestFile.isFile) {
            JSONObject(assetsManifestFile.readText(Charsets.UTF_8))
        } else {
            JSONObject().apply {
                put("schemaVersion", BridgeProtocolV12.SCHEMA_VERSION_V12)
                put("projectId", manifest.projectId)
                put("assets", JSONArray())
            }
        }

        val sceneSources = LinkedHashMap<String, String>()
        for (scene in manifest.scenes) {
            val sceneFile = resolveProjectChild(dir, scene.source)
            require(sceneFile.isFile) { "Missing scene file '${scene.source}' for scene '${scene.id}'." }
            sceneSources[scene.id] = sceneFile.readText(Charsets.UTF_8)
        }

        return ModularProjectBundleV12(
            manifest = manifest,
            lookdevSource = lookdevSource,
            sceneSources = sceneSources,
            overridesJson = overridesJson,
            assetsManifestJson = assetsManifestJson
        )
    }

    /**
     * Non-destructive overrides update: preserves all scene scripts and lookdev.js untouched,
     * validates projectRevision against stale writes, and atomically updates overrides.json + project.json revision.
     */
    @Synchronized
    fun updateOverrides(
        projectId: String,
        expectedProjectRevision: Int,
        newOverridesPayload: JSONObject
    ): ModularProjectManifestV12 {
        val bundle = loadBundle(projectId)
        require(expectedProjectRevision == bundle.manifest.projectRevision) {
            "STALE_OVERRIDE_REVISION: expected revision ${bundle.manifest.projectRevision}, got $expectedProjectRevision."
        }
        val nextRevision = bundle.manifest.projectRevision + 1
        val stampedOverrides = JSONObject(newOverridesPayload.toString()).apply {
            put("projectId", projectId)
            put("projectRevision", nextRevision)
        }
        val updatedManifest = bundle.manifest.copy(projectRevision = nextRevision)
        val dir = projectDir(projectId)
        writeAtomically(resolveProjectChild(dir, updatedManifest.overrides), stampedOverrides.toString(2))
        writeAtomically(resolveProjectChild(dir, "project.json"), updatedManifest.toJson().toString(2))
        return updatedManifest
    }

    fun listProjectIds(): List<String> = modularRoot.listFiles { f -> f.isDirectory && File(f, "project.json").isFile }
        ?.map { it.name }
        ?.sorted()
        ?: emptyList()
}
