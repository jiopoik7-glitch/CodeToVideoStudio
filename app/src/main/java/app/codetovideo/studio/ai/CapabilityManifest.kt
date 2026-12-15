package app.codetovideo.studio.ai

import android.content.Context
import org.json.JSONObject

enum class PromptTrack {
    OMNI_FULL,
    CANVAS_2D,
    STUDIO_3D,
    REMOTION_TSX_OFFLINE
}

data class CapabilityMethod(
    val namespace: String,
    val name: String,
    val signature: String,
    val returns: String,
    val offline: Boolean = true,
    val deterministic: Boolean = true,
    val errorCodes: List<String> = emptyList()
)

data class CapabilityIssue(
    val line: Int,
    val symbol: String,
    val code: String,
    val message: String,
    val suggestion: String
)

/**
 * Schema-driven runtime capability manifest parsed directly from `runtime-api-contract.json` (v12.0.0).
 * Acts as the single source of truth for AI prompt signatures and pre-execution ghost-API detection.
 */
data class CapabilityManifest(
    val contractVersion: String,
    val targetRuntimeVersion: String,
    val threeRevision: String,
    val runtimeSchemaVersion: Int = 120,
    val v11Namespaces: Map<String, List<CapabilityMethod>>,
    val v12Namespaces: Map<String, List<CapabilityMethod>> = emptyMap(),
    val editorial2dNamespaces: Map<String, List<CapabilityMethod>> = emptyMap(),
    val legacyApis: Map<String, String>,
    val onlineMethods: List<String>,
    val studio3dOnlineMethods: List<String>,
    val audioReactApis: Map<String, String>,
    val verifiedRemotionModules: List<String> = VERIFIED_OFFLINE_REMOTION_MODULES,
    val forbiddenRemotionModules: List<String> = FORBIDDEN_OFFLINE_REMOTION_MODULES
) {
    /**
     * Renders a compact, atomic, non-truncatable contract signature block scoped to [track].
     */
    fun renderCompactSignatureBlock(track: PromptTrack = PromptTrack.OMNI_FULL): String = buildString {
        appendLine("=== VERIFIED RUNTIME CAPABILITY MANIFEST (contractVersion=$contractVersion | Three r$threeRevision | schemaVersion=$runtimeSchemaVersion) ===")
        appendLine("RULE: Call ONLY verified APIs listed below or standard ES2020/Canvas2D/Three r$threeRevision primitives. Never invent unverified sc.* or rm.* methods.")

        if (track == PromptTrack.REMOTION_TSX_OFFLINE) {
            appendLine("VERIFIED OFFLINE REMOTION TSX MODULES (Sucrase + React 18 + remotion_shim.js):")
            appendLine("  Allowed: ${verifiedRemotionModules.joinToString(", ")}")
            appendLine("  Forbidden: ${forbiddenRemotionModules.joinToString(", ")}, http(s):// URLs, ./relative imports")
            appendLine("  Local Fonts: 'Plus Jakarta Sans', 'Inter', 'Playfair Display', 'Instrument Serif', 'JetBrains Mono'")
            return@buildString
        }

        if (legacyApis.isNotEmpty()) {
            appendLine("LEGACY & CORE VERIFIED APIS:")
            legacyApis.forEach { (name, sig) ->
                appendLine("  - $name: $sig")
            }
        }

        if (track == PromptTrack.OMNI_FULL || track == PromptTrack.STUDIO_3D) {
            if (v12Namespaces.isNotEmpty()) {
                appendLine("V12.0 AETHER CINEMA NAMESPACES (schemaVersion=120 persistent setup()/onFrame() & modular scenes):")
                v12Namespaces.forEach { (ns, methods) ->
                    val sigs = methods.joinToString("; ") { it.signature }
                    appendLine("  - $ns: $sigs")
                }
            }
            appendLine("PRESERVED V11.5 CINEMA & AUTEUR 3D NAMESPACES (available on top-level `sc` and `studio3D.createScene()`):")
            v11Namespaces.forEach { (ns, methods) ->
                val sigs = methods.joinToString("; ") { it.signature }
                appendLine("  - sc.$ns: $sigs")
            }
        } else if (track == PromptTrack.CANVAS_2D) {
            val hudMethods = v11Namespaces["hud"].orEmpty()
            if (hudMethods.isNotEmpty()) {
                appendLine("HUD NAMESPACE:")
                appendLine("  - sc.hud: ${hudMethods.joinToString("; ") { it.signature }}")
            }
        }

        if (track != PromptTrack.REMOTION_TSX_OFFLINE && editorial2dNamespaces.isNotEmpty()) {
            appendLine("V11.5 PRO EDITORIAL & KINETIC 2D NAMESPACES:")
            editorial2dNamespaces.forEach { (ns, methods) ->
                val sigs = methods.joinToString("; ") { it.signature }
                appendLine("  - $ns: $sigs")
            }
        }

        if (audioReactApis.isNotEmpty()) {
            appendLine("AUDIO REACTIVE ENVELOPE (SoA v2):")
            audioReactApis.forEach { (_, sig) ->
                appendLine("  - $sig")
            }
        }

        if (onlineMethods.isNotEmpty()) {
            appendLine("HYBRID ONLINE VAULT APIS (fail-soft offline fallback required):")
            appendLine("  - online: ${onlineMethods.joinToString(", ") { "online.$it" }}")
            if (track != PromptTrack.CANVAS_2D && studio3dOnlineMethods.isNotEmpty()) {
                appendLine("  - sc.online / studio3D.online: ${studio3dOnlineMethods.joinToString(", ")}")
            }
        }
    }.trimEnd()

    /**
     * Renders exact signatures for a focused set of namespaces (used in Targeted Repair).
     */
    fun renderNamespaceSignatures(namespaces: Set<String>): String = buildString {
        appendLine("CANONICAL CONTRACT SIGNATURES (contractVersion=$contractVersion):")
        namespaces.sorted().forEach { ns ->
            val methods = v11Namespaces[ns]
            if (!methods.isNullOrEmpty()) {
                methods.forEach { m ->
                    appendLine("  - ${m.signature} -> ${m.returns}")
                }
            }
        }
    }.trimEnd()

    /**
     * Scans user or AI-generated script code against this manifest to detect hallucinated `sc.*` methods,
     * known ghost APIs, and forbidden offline Remotion imports before runtime execution.
     */
    fun validateScriptCapabilities(code: String): List<CapabilityIssue> {
        val issues = mutableListOf<CapabilityIssue>()
        val lines = code.split("\n")

        // Build allowed method sets per v11 + v12 sc.* namespace (including preserved legacy sc.post methods)
        val allowedByNs = mutableMapOf<String, MutableSet<String>>()
        v11Namespaces.forEach { (ns, methods) ->
            val names = allowedByNs.getOrPut(ns) { mutableSetOf() }
            methods.forEach { names.add(it.name) }
            if (ns == "post") {
                names.add("preset")
                names.add("getActive")
            }
        }
        v12Namespaces.forEach { (ns, methods) ->
            if (ns in setOf("ibl", "mat", "geo", "post", "place", "lookdev", "cam", "model")) {
                val names = allowedByNs.getOrPut(ns) { mutableSetOf() }
                methods.forEach { names.add(it.name) }
            }
        }

        val scCallRegex = Regex("""\bsc\.([a-zA-Z_][a-zA-Z0-9_]*)\.([a-zA-Z_][a-zA-Z0-9_]*)\s*\(""")
        val importRegex = Regex("""\b(?:import\s+[\s\S]*?from|require\s*\()\s*['"]([^'"]+)['"]""")

        lines.forEachIndexed { idx, lineText ->
            val lineNum = idx + 1
            val trimmed = lineText.trim()
            if (trimmed.startsWith("//")) return@forEachIndexed

            // 1. Check known ghost APIs
            KNOWN_GHOST_APIS.forEach { (ghost, replacement) ->
                if (lineText.contains(ghost)) {
                    issues.add(
                        CapabilityIssue(
                            line = lineNum,
                            symbol = ghost,
                            code = "E_CAPABILITY_GHOST_API",
                            message = "Hallucinated ghost API '$ghost' is not part of runtime-api-contract v$contractVersion.",
                            suggestion = "Replace with: $replacement"
                        )
                    )
                }
            }

            // 2. Check v11 sc.<ns>.<method>(...) against contract
            scCallRegex.findAll(lineText).forEach { m ->
                val ns = m.groupValues[1]
                val method = m.groupValues[2]
                val allowed = allowedByNs[ns]
                if (allowed != null && method !in allowed) {
                    val available = allowed.sorted().joinToString(", ") { "sc.$ns.$it" }
                    issues.add(
                        CapabilityIssue(
                            line = lineNum,
                            symbol = "sc.$ns.$method",
                            code = "W_UNKNOWN_SC_METHOD",
                            message = "Method 'sc.$ns.$method' is not defined in runtime-api-contract v$contractVersion.",
                            suggestion = "Use verified methods on sc.$ns: $available"
                        )
                    )
                }
            }

            // 3. Check forbidden offline Remotion TSX imports
            importRegex.findAll(lineText).forEach { m ->
                val modName = m.groupValues[1].trim()
                val isForbiddenPkg = modName in forbiddenRemotionModules
                val isExternalUrl = modName.startsWith("http://", ignoreCase = true) || modName.startsWith("https://", ignoreCase = true)
                val isRelative = modName.startsWith("./") || modName.startsWith("../")
                if (isForbiddenPkg || isExternalUrl || isRelative) {
                    issues.add(
                        CapabilityIssue(
                            line = lineNum,
                            symbol = modName,
                            code = "E_REMOTION_FORBIDDEN_IMPORT",
                            message = "Import '$modName' is blocked in offline single-file Remotion TSX runtime.",
                            suggestion = "Use only verified offline modules: ${verifiedRemotionModules.joinToString(", ")}"
                        )
                    )
                }
            }
        }

        return issues
    }

    companion object {
        val KNOWN_GHOST_APIS: Map<String, String> = linkedMapOf(
            "sc.addMesh" to "sc.scene.add(mesh) or sc.mesh.createDrapedSkirt(opts)",
            "rm.beatPump" to "audio.react.beatPump(frame)",
            "studio3D.buildToonMaterial" to "studio3D.mat.toon(opts)",
            "studio3D.setCameraRig" to "sc.cam.applyShot(sc.camera, shotConfig, t) or sc.cameraRig.orbitHero(opts)"
        )

        val VERIFIED_OFFLINE_REMOTION_MODULES: List<String> = listOf(
            "react",
            "react-dom",
            "remotion",
            "@remotion/transitions",
            "@remotion/transitions/fade",
            "@remotion/transitions/slide",
            "@remotion/transitions/wipe",
            "@remotion/transitions/flip",
            "@remotion/transitions/clock-wipe",
            "@remotion/shapes",
            "@remotion/paths",
            "@remotion/noise",
            "@remotion/layout-utils",
            "@remotion/motion-blur",
            "@remotion/google-fonts/*",
            "lucide-react",
            "three"
        )

        val FORBIDDEN_OFFLINE_REMOTION_MODULES: List<String> = listOf(
            "zod",
            "@remotion/media",
            "@remotion/effects",
            "@remotion/fonts",
            "@remotion/lottie",
            "@remotion/gif"
        )
    }
}

object CapabilityManifestLoader {

    fun fromAssets(context: Context): CapabilityManifest {
        return runCatching {
            val raw = context.assets.open("docs/runtime-api-contract.json")
                .bufferedReader(Charsets.UTF_8)
                .use { it.readText() }
            fromJson(raw)
        }.getOrElse { defaultFallback() }
    }

    fun fromJson(rawJson: String): CapabilityManifest {
        val root = JSONObject(rawJson)
        val contractVersion = root.optString("contractVersion", "12.0.0")
        val runtimeSchemaVersion = root.optInt("runtimeSchemaVersion", 120)
        val compat = root.optJSONObject("runtimeCompatibility")
        val targetRuntimeVersion = compat?.optString("targetRuntimeVersion", contractVersion) ?: contractVersion
        val threeRevision = compat?.optString("threeRevision", "172") ?: "172"

        val legacyMap = linkedMapOf<String, String>()
        val onlineMethods = mutableListOf<String>()
        val studio3dOnlineMethods = mutableListOf<String>()
        val legacyObj = root.optJSONObject("legacyVerifiedApis")
        if (legacyObj != null) {
            val keys = legacyObj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                val entry = legacyObj.optJSONObject(key) ?: continue
                if (key == "online") {
                    val arr = entry.optJSONArray("methods")
                    if (arr != null) {
                        for (i in 0 until arr.length()) onlineMethods.add(arr.optString(i))
                    }
                } else if (key == "studio3D.online") {
                    val arr = entry.optJSONArray("methods")
                    if (arr != null) {
                        for (i in 0 until arr.length()) studio3dOnlineMethods.add(arr.optString(i))
                    }
                } else {
                    val sig = entry.optString("signature")
                    if (sig.isNotBlank()) legacyMap[key] = sig
                }
            }
        }

        val v11Map = linkedMapOf<String, List<CapabilityMethod>>()
        val v11Obj = root.optJSONObject("v11Namespaces")
        if (v11Obj != null) {
            val nsKeys = v11Obj.keys()
            while (nsKeys.hasNext()) {
                val ns = nsKeys.next()
                val nsObj = v11Obj.optJSONObject(ns) ?: continue
                val offline = nsObj.optBoolean("offline", true)
                val deterministic = nsObj.optBoolean("deterministic", true)
                val methodsObj = nsObj.optJSONObject("methods") ?: continue
                val list = mutableListOf<CapabilityMethod>()
                val mKeys = methodsObj.keys()
                while (mKeys.hasNext()) {
                    val mName = mKeys.next()
                    val mObj = methodsObj.optJSONObject(mName) ?: continue
                    val errArr = mObj.optJSONArray("errorCodes")
                    val errs = buildList {
                        if (errArr != null) {
                            for (i in 0 until errArr.length()) add(errArr.optString(i))
                        }
                    }
                    list.add(
                        CapabilityMethod(
                            namespace = ns,
                            name = mName,
                            signature = mObj.optString("signature", "sc.$ns.$mName()"),
                            returns = mObj.optString("returns", "any"),
                            offline = offline,
                            deterministic = deterministic,
                            errorCodes = errs
                        )
                    )
                }
                v11Map[ns] = list
            }
        }

        val editorialMap = linkedMapOf<String, List<CapabilityMethod>>()
        val edObj = root.optJSONObject("editorial2dNamespaces")
        if (edObj != null) {
            val nsKeys = edObj.keys()
            while (nsKeys.hasNext()) {
                val ns = nsKeys.next()
                val nsObj = edObj.optJSONObject(ns) ?: continue
                val offline = nsObj.optBoolean("offline", true)
                val deterministic = nsObj.optBoolean("deterministic", true)
                val methodsObj = nsObj.optJSONObject("methods") ?: continue
                val list = mutableListOf<CapabilityMethod>()
                val mKeys = methodsObj.keys()
                while (mKeys.hasNext()) {
                    val mName = mKeys.next()
                    val mObj = methodsObj.optJSONObject(mName) ?: continue
                    val errArr = mObj.optJSONArray("errorCodes")
                    val errs = buildList {
                        if (errArr != null) {
                            for (i in 0 until errArr.length()) add(errArr.optString(i))
                        }
                    }
                    list.add(
                        CapabilityMethod(
                            namespace = ns,
                            name = mName,
                            signature = mObj.optString("signature", "$ns.$mName()"),
                            returns = mObj.optString("returns", "any"),
                            offline = offline,
                            deterministic = deterministic,
                            errorCodes = errs
                        )
                    )
                }
                editorialMap[ns] = list
            }
        }

        val audioReactMap = linkedMapOf<String, String>()
        val audioRuntime = root.optJSONObject("audioEnvelopeSoaV2")?.optJSONObject("runtimeApi")
        if (audioRuntime != null) {
            val aKeys = audioRuntime.keys()
            while (aKeys.hasNext()) {
                val k = aKeys.next()
                val sig = audioRuntime.optString(k)
                if (sig.isNotBlank()) audioReactMap[k] = sig
            }
        }

        val v12Map = linkedMapOf<String, List<CapabilityMethod>>()
        val v12Obj = root.optJSONObject("v12Namespaces")
        if (v12Obj != null) {
            val nsKeys = v12Obj.keys()
            while (nsKeys.hasNext()) {
                val ns = nsKeys.next()
                val nsObj = v12Obj.optJSONObject(ns) ?: continue
                val offline = nsObj.optBoolean("offline", true)
                val deterministic = nsObj.optBoolean("deterministic", true)
                val methodsObj = nsObj.optJSONObject("methods") ?: continue
                val list = mutableListOf<CapabilityMethod>()
                val mKeys = methodsObj.keys()
                while (mKeys.hasNext()) {
                    val mName = mKeys.next()
                    val mObj = methodsObj.optJSONObject(mName) ?: continue
                    val errArr = mObj.optJSONArray("errorCodes")
                    val errs = buildList {
                        if (errArr != null) {
                            for (i in 0 until errArr.length()) add(errArr.optString(i))
                        }
                    }
                    list.add(
                        CapabilityMethod(
                            namespace = ns,
                            name = mName,
                            signature = mObj.optString("signature", "$ns.$mName()"),
                            returns = mObj.optString("returns", "any"),
                            offline = offline,
                            deterministic = deterministic,
                            errorCodes = errs
                        )
                    )
                }
                v12Map[ns] = list
            }
        }

        return CapabilityManifest(
            contractVersion = contractVersion,
            targetRuntimeVersion = targetRuntimeVersion,
            threeRevision = threeRevision,
            runtimeSchemaVersion = runtimeSchemaVersion,
            v11Namespaces = v11Map,
            v12Namespaces = v12Map,
            editorial2dNamespaces = editorialMap,
            legacyApis = legacyMap,
            onlineMethods = onlineMethods,
            studio3dOnlineMethods = studio3dOnlineMethods,
            audioReactApis = audioReactMap
        )
    }

    fun defaultFallback(): CapabilityManifest = CapabilityManifest(
        contractVersion = "12.0.0",
        targetRuntimeVersion = "12.0.0",
        threeRevision = "172",
        runtimeSchemaVersion = 120,
        v11Namespaces = linkedMapOf(
            "ik" to listOf(
                CapabilityMethod("ik", "solve2Bone", "sc.ik.solve2Bone(rootPos, targetPos, len1, len2, poleVector, out)", "IKResult"),
                CapabilityMethod("ik", "worldToLocalQuaternion", "sc.ik.worldToLocalQuaternion(parentWorldQuat, childWorldQuat, out)", "THREE.Quaternion")
            ),
            "rig" to listOf(
                CapabilityMethod("rig", "createMannequin", "sc.rig.createMannequin(options)", "MannequinRig"),
                CapabilityMethod("rig", "createSculptedMannequin", "sc.rig.createSculptedMannequin(options)", "SculptedMannequinRig"),
                CapabilityMethod("rig", "lockFootToGround", "sc.rig.lockFootToGround(rig, side, groundYOrFn, frame)", "FootLockResult")
            ),
            "scatter" to listOf(
                CapabilityMethod("scatter", "distribute", "sc.scatter.distribute(options)", "ScatterResult")
            ),
            "mesh" to listOf(
                CapabilityMethod("mesh", "createDrapedSkirt", "sc.mesh.createDrapedSkirt(options)", "THREE.Mesh")
            ),
            "fx" to listOf(
                CapabilityMethod("fx", "createGlassFractureMaterial", "sc.fx.createGlassFractureMaterial(options)", "THREE.Material"),
                CapabilityMethod("fx", "createLightShaft", "sc.fx.createLightShaft(options)", "THREE.Mesh")
            ),
            "cam" to listOf(
                CapabilityMethod("cam", "applyShot", "sc.cam.applyShot(camera, shotConfig, t)", "ShotState"),
                CapabilityMethod("cam", "createSplineTrack", "sc.cam.createSplineTrack(options)", "CameraSplineTrack"),
                CapabilityMethod("cam", "applySpline", "sc.cam.applySpline(camera, track, frame, config)", "SplineShotState")
            ),
            "post" to listOf(
                CapabilityMethod("post", "configure", "sc.post.configure(options)", "PostConfig"),
                CapabilityMethod("post", "getConfig", "sc.post.getConfig()", "PostConfig")
            ),
            "hud" to listOf(
                CapabilityMethod("hud", "getSafeZone", "sc.hud.getSafeZone(aspectRatio, width, height)", "SafeZone"),
                CapabilityMethod("hud", "title", "sc.hud.title(ctx, text, opts)", "HudDrawResult"),
                CapabilityMethod("hud", "subtitle", "sc.hud.subtitle(ctx, text, opts)", "HudDrawResult")
            ),
            "ground" to listOf(
                CapabilityMethod("ground", "createHeightfield", "sc.ground.createHeightfield(options)", "HeightfieldSurface"),
                CapabilityMethod("ground", "createStairSurface", "sc.ground.createStairSurface(options)", "StairSurface"),
                CapabilityMethod("ground", "heightAt", "sc.ground.heightAt(surface, x, z)", "number"),
                CapabilityMethod("ground", "normalAt", "sc.ground.normalAt(surface, x, z)", "Vec3"),
                CapabilityMethod("ground", "snapObject", "sc.ground.snapObject(obj, surface, x, z, opts)", "SnapResult"),
                CapabilityMethod("ground", "resolveCameraClearance", "sc.ground.resolveCameraClearance(camPos, surface, minHeight, opts)", "ClearanceResult")
            ),
            "mat" to listOf(
                CapabilityMethod("mat", "createProceduralPBR", "sc.mat.createProceduralPBR(kind, options)", "THREE.MeshStandardMaterial"),
                CapabilityMethod("mat", "getCacheStats", "sc.mat.getCacheStats()", "PbrCacheStats"),
                CapabilityMethod("mat", "invalidateCache", "sc.mat.invalidateCache()", "number")
            ),
            "light" to listOf(
                CapabilityMethod("light", "createAtmosphereRig", "sc.light.createAtmosphereRig(preset, options)", "AtmosphereRig")
            ),
            "foliage" to listOf(
                CapabilityMethod("foliage", "createGroundedMeadow", "sc.foliage.createGroundedMeadow(surface, options)", "GroundedMeadow")
            ),
            "cloth" to listOf(
                CapabilityMethod("cloth", "createDeterministicRibbon", "sc.cloth.createDeterministicRibbon(anchorFn, options)", "DeterministicRibbon")
            )
        ),
        editorial2dNamespaces = linkedMapOf(
            "ktype" to listOf(
                CapabilityMethod("ktype", "renderBlock", "ktype.renderBlock(ctx, opts)", "KtypeResult")
            ),
            "layout" to listOf(
                CapabilityMethod("layout", "createGrid", "layout.createGrid(W, H, opts)", "SwissGrid"),
                CapabilityMethod("layout", "drawBlueprintGuides", "layout.drawBlueprintGuides(ctx, grid, opts)", "DrawResult"),
                CapabilityMethod("layout", "drawSpecimenCaption", "layout.drawSpecimenCaption(ctx, grid, opts)", "CaptionResult")
            ),
            "vec2d" to listOf(
                CapabilityMethod("vec2d", "drawTrimPath", "vec2d.drawTrimPath(ctx, points, startU, endU, opts)", "TrimResult"),
                CapabilityMethod("vec2d", "morphPaths", "vec2d.morphPaths(pathA, pathB, t, opts)", "MorphResult"),
                CapabilityMethod("vec2d", "drawOrganicInkStroke", "vec2d.drawOrganicInkStroke(ctx, points, opts)", "InkResult")
            ),
            "fx" to listOf(
                CapabilityMethod("fx", "motionBlurPass", "fx.motionBlurPass(ctx, drawFn, opts)", "MotionBlurResult"),
                CapabilityMethod("fx", "prismEdge", "fx.prismEdge(ctx, drawFn, opts)", "PrismResult"),
                CapabilityMethod("fx", "liquidGlassCard", "fx.liquidGlassCard(ctx, x, y, w, h, opts)", "GlassCardResult")
            )
        ),
        legacyApis = linkedMapOf(
            "fx.timeline" to "fx.timeline(tSec, defs)",
            "ui.safeRect" to "ui.safeRect(w, h, ratio)",
            "studio3D.createScene" to "studio3D.createScene(opts)",
            "sc.post.preset" to "sc.post.preset(name, postOpts)",
            "sc.post.getActive" to "sc.post.getActive()",
            "sc.addStagePedestal" to "sc.addStagePedestal(opts)",
            "sc.setCamera" to "sc.setCamera(pos, target, fov)",
            "sc.cameraRig.orbitHero" to "sc.cameraRig.orbitHero(opts)"
        ),
        onlineMethods = listOf("photo", "drawPhoto", "font", "fontSpec", "icon", "drawIcon", "lottie", "drawLottie", "isReady", "isOnlineMode", "getFallbacks"),
        studio3dOnlineMethods = listOf("loadHDRI", "setHDRI", "loadModel", "addModel", "loadPBR"),
        audioReactApis = linkedMapOf(
            "vo" to "audio.react.vo(frame)",
            "bgm" to "audio.react.bgm(frame)",
            "energy" to "audio.react.energy(frame)",
            "beatPump" to "audio.react.beatPump(frame)"
        )
    )
}
