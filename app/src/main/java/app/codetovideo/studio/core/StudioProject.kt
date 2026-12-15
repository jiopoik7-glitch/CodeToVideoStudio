package app.codetovideo.studio.core

import app.codetovideo.studio.net.ProjectAssetLock
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

val COLOR_GRADE_PRESETS = listOf(
    "none",
    "agx_cinema",
    "cinema_teal_orange",
    "kodak_2383",
    "fuji_warm_film",
    "pixar_vibrant",
    "kinfolk_editorial",
    "apple_clean",
    "moonlight_blue",
    "botanical_rich",
    "noir_gold"
)

val OVERLAY_EXPORT_MODES = listOf(
    "normal",
    "pure_black",
    "chroma_green"
)

val RUNTIME_MODES = listOf(
    "auto",
    "remotion-native",
    "html-sandbox",
    "web-creative",
    "p5-native",
    "glsl-shader",
    "studio-v6"
)

data class RenderSettings(
    val longEdge: Int = 1080, // Standard Short-Edge Tier: 480p, 720p, 1080p, 1440p, 2160p
    val aspect: String = "9:16",
    val fps: Int = 30,
    val durationSeconds: Int = 5,
    val quality: String = "high",
    val includeAudio: Boolean = true,
    val sfxVolume: Float = 1.0f,
    val ambienceVolume: Float = 0.85f,
    val voiceoverUri: String = "",
    val voiceoverName: String = "",
    val voiceoverVolume: Float = 1.0f,
    val voiceoverOffsetSec: Float = 0.0f,
    val bgmPreset: String = "none",
    val bgmUri: String = "",
    val bgmName: String = "",
    val bgmVolume: Float = 0.75f,
    val bgmLoop: Boolean = true,
    val autoDucking: Boolean = true,
    val duckingStrength: Float = 0.65f, // 0.0..1.0 -> mapped to 0..18 dB in AudioDuckingEngine & StreamingAudioMixer
    val autoMasterLufs: Boolean = true, // v12.5 -14 LUFS / -1.0 dBTP LoudnessMasterProcessor toggle
    val ambiencePreset: String = "none", // Optional UI override for Track 4 Ambience ("none" = follow script meta)
    val motionBlurSamples: Int = 1, // 1 = Off, 2 = 2x, 4 = 4x
    val showSafeZone: Boolean = false,
    val colorGradePreset: String = "none",
    val overlayExportMode: String = "normal", // normal | pure_black | chroma_green
    val runtimeMode: String = "auto", // auto | remotion-native | html-sandbox | web-creative | p5-native | glsl-shader | studio-v6
    val temporalSampleCount: Int = 1, // v12.0 Cinema Export temporal accumulation: 1, 2, 4, or 8
    val shutterAngle: Float = 180f, // v12.0 shutter angle in degrees (0..360)
    val fpsNumerator: Long = 0L, // Optional rational FPS numerator (e.g. 30000 for 29.97); 0 = use integer fps
    val fpsDenominator: Long = 1L // Optional rational FPS denominator (e.g. 1001 for 29.97)
) {
    /**
     * v3.0/v4.0 True Standard Video Resolution Tiers (Short-Edge Standard):
     * - 480p SD   -> 9:16 = 480x854   | 16:9 = 854x480   | 1:1 = 480x480   | 4:5 = 480x600
     * - 720p HD   -> 9:16 = 720x1280  | 16:9 = 1280x720  | 1:1 = 720x720   | 4:5 = 720x900
     * - 1080p FHD -> 9:16 = 1080x1920 | 16:9 = 1920x1080 | 1:1 = 1080x1080 | 4:5 = 1080x1350
     * - 1440p 2K  -> 9:16 = 1440x2560 | 16:9 = 2560x1440 | 1:1 = 1440x1440 | 4:5 = 1440x1800
     * - 2160p 4K  -> 9:16 = 2160x3840 | 16:9 = 3840x2160 | 1:1 = 2160x2160 | 4:5 = 2160x2700
     * All dimensions are strictly even integers for 100% H.264 hardware encoder compatibility.
     */
    fun dimensions(): Pair<Int, Int> {
        val shortEdge = longEdge.coerceIn(480, 2160)
        fun even(value: Double): Int = (kotlin.math.round(value / 2.0) * 2.0).toInt().coerceAtLeast(2)
        val s = even(shortEdge.toDouble())
        val long16x9 = when (s) {
            480 -> 854
            720 -> 1280
            1080 -> 1920
            1440 -> 2560
            2160 -> 3840
            else -> even(s * 16.0 / 9.0)
        }
        val long4x5 = when (s) {
            480 -> 600
            720 -> 900
            1080 -> 1350
            1440 -> 1800
            2160 -> 2700
            else -> even(s * 5.0 / 4.0)
        }
        return when (aspect) {
            "1:1" -> s to s
            "16:9" -> long16x9 to s
            "4:5" -> s to long4x5
            else -> s to long16x9 // "9:16"
        }
    }

    fun resolutionTierLabel(): String = when (longEdge) {
        480 -> "480p SD"
        720 -> "720p HD"
        1080 -> "1080p Full HD"
        1440 -> "1440p 2K"
        2160 -> "2160p 4K"
        else -> "${longEdge}p"
    }

    fun totalFrames(): Int = (durationSeconds.coerceIn(1, ProjectMetadataParser.MAX_DURATION_SECONDS) * fps.coerceIn(24, 60))
}

data class StudioProject(
    val projectId: String = UUID.randomUUID().toString(),
    val name: String = "Omni-Engine DKV v6.0",
    val sourceBody: String = DEFAULT_SOURCE,
    val seed: Int = 60,
    val propsValues: Map<String, String> = emptyMap(),
    val renderSettings: RenderSettings = RenderSettings(),
    val audioCueOverrides: List<AudioCue>? = null,
    val subtitleConfig: StudioSubtitleConfig = StudioSubtitleConfig(),
    val assetLock: ProjectAssetLock = ProjectAssetLock.EMPTY,
    val createdAtEpochMs: Long = System.currentTimeMillis(),
    val updatedAtEpochMs: Long = System.currentTimeMillis()
) {
    fun effectiveAudioConfig(meta: StudioMetadata?): StudioAudioConfig {
        val base = meta?.audio ?: StudioAudioConfig()
        val cues = audioCueOverrides ?: base.cues
        val effBgm = if (renderSettings.bgmPreset != "none") renderSettings.bgmPreset else base.bgmPreset
        val effAmb = if (renderSettings.ambiencePreset != "none") renderSettings.ambiencePreset else base.ambience
        return base.copy(cues = cues, bgmPreset = effBgm, ambience = effAmb)
    }

    fun effectiveSubtitles(meta: StudioMetadata?): StudioSubtitleConfig {
        return if (subtitleConfig.enabled || subtitleConfig.cues.isNotEmpty() || subtitleConfig.rawSrt.isNotBlank()) {
            subtitleConfig
        } else {
            meta?.subtitles ?: StudioSubtitleConfig()
        }
    }

    fun effectiveColorGrade(meta: StudioMetadata?): String {
        if (renderSettings.colorGradePreset != "none" && renderSettings.colorGradePreset in COLOR_GRADE_PRESETS) {
            return renderSettings.colorGradePreset
        }
        val metaGrade = meta?.colorGrade ?: "none"
        return if (metaGrade in COLOR_GRADE_PRESETS) metaGrade else "none"
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("schemaVersion", 115)
        put("projectId", projectId)
        put("name", name)
        put("sourceBody", sourceBody)
        put("seed", seed)
        put("propsValues", JSONObject(propsValues))
        put("renderSettings", JSONObject().apply {
            put("longEdge", renderSettings.longEdge)
            put("aspect", renderSettings.aspect)
            put("fps", renderSettings.fps)
            put("durationSeconds", renderSettings.durationSeconds)
            put("quality", renderSettings.quality)
            put("includeAudio", renderSettings.includeAudio)
            put("sfxVolume", renderSettings.sfxVolume.toDouble())
            put("ambienceVolume", renderSettings.ambienceVolume.toDouble())
            put("voiceoverUri", renderSettings.voiceoverUri)
            put("voiceoverName", renderSettings.voiceoverName)
            put("voiceoverVolume", renderSettings.voiceoverVolume.toDouble())
            put("voiceoverOffsetSec", renderSettings.voiceoverOffsetSec.toDouble())
            put("bgmPreset", renderSettings.bgmPreset)
            put("bgmUri", renderSettings.bgmUri)
            put("bgmName", renderSettings.bgmName)
            put("bgmVolume", renderSettings.bgmVolume.toDouble())
            put("bgmLoop", renderSettings.bgmLoop)
            put("autoDucking", renderSettings.autoDucking)
            put("duckingStrength", renderSettings.duckingStrength.toDouble())
            put("autoMasterLufs", renderSettings.autoMasterLufs)
            put("ambiencePreset", renderSettings.ambiencePreset)
            put("motionBlurSamples", renderSettings.motionBlurSamples)
            put("temporalSampleCount", renderSettings.temporalSampleCount)
            put("shutterAngle", renderSettings.shutterAngle.toDouble())
            put("showSafeZone", renderSettings.showSafeZone)
            put("colorGradePreset", renderSettings.colorGradePreset)
            put("overlayExportMode", renderSettings.overlayExportMode)
            put("runtimeMode", renderSettings.runtimeMode)
        })
        if (audioCueOverrides != null) {
            put("audioCueOverrides", JSONArray().apply {
                audioCueOverrides.forEach { c ->
                    put(JSONObject().apply {
                        put("at", c.atSeconds)
                        if (c.atProgress != null) put("p", c.atProgress)
                        put("sfx", c.sfx)
                        put("gain", c.gain.toDouble())
                        put("pitch", c.pitch.toDouble())
                        put("pan", c.pan.toDouble())
                        put("reverb", c.reverb)
                    })
                }
            })
        }
        put("subtitleConfig", subtitleConfig.toJson())
        if (!assetLock.isEmpty()) {
            put("assetLock", assetLock.toJson())
        }
        put("createdAtEpochMs", createdAtEpochMs)
        put("updatedAtEpochMs", updatedAtEpochMs)
    }

    companion object {
        val COLOR_GRADE_PRESETS = app.codetovideo.studio.core.COLOR_GRADE_PRESETS
        val OVERLAY_EXPORT_MODES = app.codetovideo.studio.core.OVERLAY_EXPORT_MODES
        val RUNTIME_MODES = app.codetovideo.studio.core.RUNTIME_MODES

        fun fromJson(json: JSONObject): StudioProject {
            val settings = json.optJSONObject("renderSettings") ?: JSONObject()
            val props = mutableMapOf<String, String>()
            json.optJSONObject("propsValues")?.let { obj ->
                val keys = obj.keys()
                while (keys.hasNext()) {
                    val key = keys.next()
                    props[key] = obj.opt(key)?.toString().orEmpty()
                }
            }
            val cueOverrides = json.optJSONArray("audioCueOverrides")?.let { arr ->
                val list = mutableListOf<AudioCue>()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    list += AudioCue(
                        atSeconds = o.optDouble("at", 0.0).coerceAtLeast(0.0),
                        atProgress = if (o.has("p")) o.optDouble("p", 0.0).coerceIn(0.0, 1.0) else null,
                        sfx = o.optString("sfx", "pop").trim().lowercase(),
                        gain = o.optDouble("gain", 0.8).toFloat().coerceIn(0f, 1.5f),
                        pitch = o.optDouble("pitch", 1.0).toFloat().coerceIn(0.5f, 2.0f),
                        pan = o.optDouble("pan", 0.0).toFloat().coerceIn(-1.0f, 1.0f),
                        reverb = o.optString("reverb", "room").trim().lowercase().let {
                            if (it in setOf("none", "room", "hall", "underwater")) it else "room"
                        }
                    )
                }
                list
            }
            val subCfg = StudioSubtitleConfig.fromJson(json.optJSONObject("subtitleConfig"))
            val assetLock = ProjectAssetLock.fromJson(json.optJSONObject("assetLock"))
            val mb = settings.optInt("motionBlurSamples", 1).let { if (it in setOf(1, 2, 4)) it else 1 }
            val grade = settings.optString("colorGradePreset", "none").let { if (it in COLOR_GRADE_PRESETS) it else "none" }
            val overlay = settings.optString("overlayExportMode", "normal").let { if (it in OVERLAY_EXPORT_MODES) it else "normal" }
            val rtMode = settings.optString("runtimeMode", "auto").let { if (it in RUNTIME_MODES) it else "auto" }
            return StudioProject(
                projectId = json.optString("projectId").ifBlank { UUID.randomUUID().toString() },
                name = json.optString("name", "Imported Motion").take(80),
                sourceBody = json.optString("sourceBody", DEFAULT_SOURCE).take(ProjectMetadataParser.MAX_SOURCE_CHARS),
                seed = json.optInt("seed", 60),
                propsValues = props,
                renderSettings = RenderSettings(
                    longEdge = settings.optInt("longEdge", 1080).coerceIn(480, 2160),
                    aspect = settings.optString("aspect", "9:16").let { if (it in setOf("1:1", "16:9", "9:16", "4:5")) it else "9:16" },
                    fps = settings.optInt("fps", 30).let { if (it in setOf(24, 30, 60)) it else 30 },
                    durationSeconds = settings.optInt("durationSeconds", 5).coerceIn(1, ProjectMetadataParser.MAX_DURATION_SECONDS),
                    quality = settings.optString("quality", "high").let { if (it in setOf("low", "medium", "high", "ultra")) it else "high" },
                    includeAudio = settings.optBoolean("includeAudio", true),
                    sfxVolume = settings.optDouble("sfxVolume", 1.0).toFloat().coerceIn(0f, 1.5f),
                    ambienceVolume = settings.optDouble("ambienceVolume", 0.85).toFloat().coerceIn(0f, 1.5f),
                    voiceoverUri = settings.optString("voiceoverUri", ""),
                    voiceoverName = settings.optString("voiceoverName", ""),
                    voiceoverVolume = settings.optDouble("voiceoverVolume", 1.0).toFloat().coerceIn(0f, 1.5f),
                    voiceoverOffsetSec = settings.optDouble("voiceoverOffsetSec", 0.0).toFloat().coerceIn(0f, 175f),
                    bgmPreset = settings.optString("bgmPreset", "none").trim().lowercase().ifBlank { "none" },
                    bgmUri = settings.optString("bgmUri", ""),
                    bgmName = settings.optString("bgmName", ""),
                    bgmVolume = settings.optDouble("bgmVolume", 0.75).toFloat().coerceIn(0f, 1.5f),
                    bgmLoop = settings.optBoolean("bgmLoop", true),
                    autoDucking = settings.optBoolean("autoDucking", true),
                    duckingStrength = settings.optDouble("duckingStrength", 0.65).toFloat().coerceIn(0f, 1f),
                    autoMasterLufs = settings.optBoolean("autoMasterLufs", true),
                    ambiencePreset = settings.optString("ambiencePreset", "none").trim().lowercase().ifBlank { "none" },
                    motionBlurSamples = mb,
                    temporalSampleCount = settings.optInt("temporalSampleCount", mb).let { if (it in setOf(1, 2, 4, 8)) it else mb },
                    shutterAngle = settings.optDouble("shutterAngle", 180.0).toFloat().coerceIn(0f, 360f),
                    showSafeZone = settings.optBoolean("showSafeZone", false),
                    colorGradePreset = grade,
                    overlayExportMode = overlay,
                    runtimeMode = rtMode
                ),
                audioCueOverrides = cueOverrides,
                subtitleConfig = subCfg,
                assetLock = assetLock,
                createdAtEpochMs = json.optLong("createdAtEpochMs", System.currentTimeMillis()),
                updatedAtEpochMs = json.optLong("updatedAtEpochMs", System.currentTimeMillis())
            )
        }
    }
}

const val DEFAULT_SOURCE = """/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Remotion & 3D Cinema Ultra v11.5",
  "defaultDurationSeconds": 8,
  "seed": 30,
  "colorGrade": "apple_clean",
  "scenes": [
    {"id": "s1", "label": "Scene 1: 3D PBR Reveal", "start": 0.0, "end": 4.2},
    {"id": "s2", "label": "Scene 2: Remotion Kinetic", "start": 4.2, "end": 8.0}
  ],
  "props": [
    {"key":"eyebrow","label":"Tag Atas","type":"text","default":"REMOTION · STUDIO3D V3.0"},
    {"key":"title","label":"Judul Utama","type":"text","default":"Cinema Ultra"},
    {"key":"highlight","label":"Kata Aksen","type":"text","default":"PBR & OKLab."},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#7AC8FF"},
    {"key":"glowBoost","label":"Intensitas Cahaya","type":"range","default":1.15,"min":0.4,"max":2.0,"step":0.05},
    {"key":"showGlassCard","label":"Tampilkan Kartu Kaca","type":"boolean","default":true}
  ],
  "audio": {
    "ambience": "ios_glass_chimes",
    "ambienceVolume": 0.16,
    "cues": [
      {"p": 0.02, "sfx": "silk_swoosh", "gain": 0.56, "pitch": 1.0},
      {"p": 0.18, "sfx": "glass_clink", "gain": 0.52, "pitch": 1.04},
      {"p": 0.48, "sfx": "cinema_boom", "gain": 0.64, "pitch": 1.0},
      {"p": 0.78, "sfx": "sparkle_chime", "gain": 0.58, "pitch": 1.0}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#7AC8FF");
const boost = Number(P.glowBoost || 1.15);
const pad = Math.min(W, H) * 0.068;
const innerW = W - pad * 2;

const sc = studio3D.createScene({
  fov: 40,
  lightingPreset: "apple_keynote",
  exposure: 1.12 * boost,
  shadows: true
});
sc.addTerrain({ size: 28, material: "marble", color: "#141C2B", grid: true, gridColor: "#25354D", gridCenter: accent });
sc.addRoundedBox([0, 1.35, 0], [2.4, 2.4, 2.4], { material: "gold", color: "#F6D365", radius: 0.32, rot: [t * 0.45, t * 0.75, 0] });
sc.addLathe([[0,0],[0.9,0.1],[0.65,1.2],[1.05,2.2],[0.8,2.6]], { pos: [-2.8, 0, -1.2], material: "clay", color: accent });
sc.addTubePath([[-3.2, 0.4, 1.8], [-1.0, 2.5, 1.4], [1.4, 0.8, 1.9], [3.2, 2.1, 0.8]], { radius: 0.14, material: "chrome", color: "#E2E8F0", progress: rm.spring({ frame, fps, config: rm.SPRINGS.smooth }) });
sc.addVolumetricBeam({ pos: [0, 7.5, -2], target: [0, 0, 0], color: accent, radiusTop: 0.8, radiusBottom: 4.8, height: 8.5, opacity: 0.18 * boost });
sc.addParticleField3D({ count: 48, type: "dust", color: "#CFE8FF", spread: 12 });
sc.cam3D.orbit(p, [0, 1.3, 0], [11.5, 9.2], [4.2, 3.2], -0.45, 0.65, { shake: 0.06 });
sc.renderTo(ctx);
// Grade the 3D scene BEFORE drawing crisp 2D kinetic HUD layers (Iron Rule #2 — zero [studio3D:E201])
fx.grade(ctx, "apple_clean", { halation: 0.18, grain: 0.02, vignette: 0.24 });

// Remotion kinetic typography & OKLab perceptual color interpolation
const dynamicCol = rm.interpolateColors(p, [0, 0.5, 1], [accent, "#F6D365", "#A78BFA"]);
const pillIn = rm.spring({ frame, fps, config: rm.SPRINGS.snappy });
ctx.save();
ctx.globalAlpha = ui.clamp(pillIn, 0, 1);
ctx.translate(0, (1 - pillIn) * 18 * S);
ui.drawPill(ctx, pad, H * 0.11, String(P.eyebrow || "REMOTION · STUDIO3D V3.0"), "rgba(255,255,255,0.14)", "#F5F7FA", Math.max(12, Math.round(20 * S)));
ctx.restore();

rm.drawKineticText(ctx, String(P.title || "Cinema Ultra"), pad, H * 0.17, innerW, {
  size: 86 * S,
  mode: "word_stagger",
  frame,
  fps,
  color: "#FFFFFF",
  font: "'Plus Jakarta Sans', sans-serif"
});
rm.drawKineticText(ctx, String(P.highlight || "PBR & OKLab."), pad, H * 0.26, innerW, {
  size: 88 * S,
  mode: "char_wave",
  frame,
  fps,
  color: dynamicCol,
  italic: true,
  font: "'Playfair Display', serif"
});

if (P.showGlassCard !== false) {
  const lensX = pad + innerW * (0.5 + rm.noise2D("cardX", t * 0.35, 0) * 0.08);
  const lensY = H * 0.72 + rm.noise2D("cardY", 0, t * 0.35) * 18 * S;
  fx.glass.refract(ctx, lensX - innerW * 0.46, lensY - 110 * S, innerW * 0.92, 220 * S, 38 * S, {
    ior: 1.48,
    chroma: 0.014,
    blur: 1.1,
    rimGlow: 0.88,
    tint: "rgba(220,238,255,0.12)",
    sweep: (p * 1.4) % 1
  });
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 " + Math.round(32 * S) + "px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("True 1080×1920 · 180s Render · PBR 3D", lensX, lensY - 20 * S, innerW * 0.84);
  ctx.fillStyle = "rgba(224,238,255,0.84)";
  ctx.font = "500 " + Math.round(21 * S) + "px 'JetBrains Mono', monospace";
  ctx.fillText("RM.SPRING · STUDIO3D.MAT · FX.GRADE", lensX, lensY + 30 * S, innerW * 0.84);
  ctx.restore();
}

ui.drawProgressBar(ctx, pad, H - pad - 8 * S, innerW, 8 * S, p, dynamicCol, "rgba(255,255,255,0.14)");
"""
