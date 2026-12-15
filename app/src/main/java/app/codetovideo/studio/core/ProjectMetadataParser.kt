package app.codetovideo.studio.core

import org.json.JSONArray
import org.json.JSONObject

enum class PropType { TEXT, COLOR, RANGE, BOOLEAN }

data class StudioProp(
    val key: String,
    val label: String,
    val type: PropType,
    val defaultValue: String,
    val min: Float = 0f,
    val max: Float = 1f,
    val step: Float = 0.1f
)

data class StudioSceneMarker(
    val id: String,
    val label: String,
    val startSeconds: Double,
    val endSeconds: Double
)

data class AudioCue(
    val atSeconds: Double = 0.0,
    val atProgress: Double? = null,
    val sfx: String = "pop",
    val gain: Float = 0.8f,
    val pitch: Float = 1.0f,
    val pan: Float = 0.0f,
    val reverb: String = "room"
)

data class StudioAudioConfig(
    val ambience: String = "none",
    val ambienceVolume: Float = 0.22f,
    val bgmPreset: String = "none",
    val bgmVolume: Float = 0.34f,
    val cues: List<AudioCue> = emptyList()
)

data class SubtitleCue(
    val start: Double,
    val end: Double,
    val text: String
)

data class StudioSubtitleConfig(
    val enabled: Boolean = false,
    val preset: String = "pill_highlight", // pill_highlight | universe_bold | editorial_glass | toon_stroke | toon_stroke_yellow
    val accentColor: String = "#FF3B5C",
    val yRatio: Float = 0.82f,
    val rawSrt: String = "",
    val cues: List<SubtitleCue> = emptyList()
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("enabled", enabled)
        put("preset", preset)
        put("accentColor", accentColor)
        put("yRatio", yRatio.toDouble())
        put("rawSrt", rawSrt)
        put("cues", JSONArray().apply {
            cues.forEach { c ->
                put(JSONObject().apply {
                    put("start", c.start)
                    put("end", c.end)
                    put("text", c.text)
                })
            }
        })
    }

    companion object {
        fun fromJson(json: JSONObject?): StudioSubtitleConfig {
            if (json == null) return StudioSubtitleConfig()
            val arr = json.optJSONArray("cues")
            val cues = mutableListOf<SubtitleCue>()
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val start = o.optDouble("start", 0.0).coerceAtLeast(0.0)
                    val end = o.optDouble("end", start + 1.5).coerceAtLeast(start + 0.1)
                    val text = o.optString("text", "").trim()
                    if (text.isNotEmpty()) cues += SubtitleCue(start, end, text)
                }
            }
            val preset = json.optString("preset", "pill_highlight").let {
                if (it in setOf("pill_highlight", "universe_bold", "editorial_glass", "toon_stroke", "toon_stroke_yellow")) it else "pill_highlight"
            }
            return StudioSubtitleConfig(
                enabled = json.optBoolean("enabled", cues.isNotEmpty()),
                preset = preset,
                accentColor = json.optString("accentColor", "#FF3B5C").ifBlank { "#FF3B5C" },
                yRatio = json.optDouble("yRatio", 0.82).toFloat().coerceIn(0.12f, 0.94f),
                rawSrt = json.optString("rawSrt", ""),
                cues = cues
            )
        }
    }
}

data class OnlinePbrRequest(
    val id: String,
    val resolution: String = "1k"
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("resolution", resolution)
    }
}

data class OnlineModelRequest(
    val alias: String,
    val id: String,
    val resolution: String = "1k"
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("alias", alias)
        put("id", id)
        put("resolution", resolution)
    }
}

data class OnlinePhotoRequest(
    val alias: String,
    val query: String,
    val orientation: String = "portrait"
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("alias", alias)
        put("query", query)
        put("orientation", orientation)
    }
}

data class OnlineFontRequest(
    val family: String,
    val weights: List<Int> = listOf(400, 700)
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("family", family)
        put("weights", JSONArray(weights))
    }
}

data class OnlineLottieRequest(
    val alias: String,
    val urlOrId: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("alias", alias)
        put("url", urlOrId)
    }
}

/**
 * Declarative `onlineAssets` configuration block inside `/*<studio-meta>*/` (Section 5 & 7.2).
 */
data class StudioOnlineAssetsConfig(
    val hdri: String = "",
    val hdriResolution: String = "1k",
    val pbr: List<OnlinePbrRequest> = emptyList(),
    val models: List<OnlineModelRequest> = emptyList(),
    val photos: List<OnlinePhotoRequest> = emptyList(),
    val fonts: List<OnlineFontRequest> = emptyList(),
    val icons: List<String> = emptyList(),
    val lotties: List<OnlineLottieRequest> = emptyList()
) {
    fun isEmpty(): Boolean {
        return hdri.isBlank() &&
            pbr.isEmpty() &&
            models.isEmpty() &&
            photos.isEmpty() &&
            fonts.isEmpty() &&
            icons.isEmpty() &&
            lotties.isEmpty()
    }

    fun totalAssetCount(): Int {
        var count = 0
        if (hdri.isNotBlank()) count++
        count += pbr.size
        count += models.size
        count += photos.size
        count += fonts.size
        count += icons.size
        count += lotties.size
        return count
    }

    fun toJson(): JSONObject = JSONObject().apply {
        if (hdri.isNotBlank()) {
            put("hdri", hdri)
            if (hdriResolution != "1k") {
                put("hdriResolution", hdriResolution)
            }
        }
        if (pbr.isNotEmpty()) {
            put("pbr", JSONArray().apply { pbr.forEach { put(it.toJson()) } })
        }
        if (models.isNotEmpty()) {
            put("models", JSONArray().apply { models.forEach { put(it.toJson()) } })
        }
        if (photos.isNotEmpty()) {
            put("photos", JSONArray().apply { photos.forEach { put(it.toJson()) } })
        }
        if (fonts.isNotEmpty()) {
            put("fonts", JSONArray().apply { fonts.forEach { put(it.toJson()) } })
        }
        if (icons.isNotEmpty()) {
            put("icons", JSONArray(icons))
        }
        if (lotties.isNotEmpty()) {
            put("lotties", JSONArray().apply { lotties.forEach { put(it.toJson()) } })
        }
    }

    companion object {
        val EMPTY = StudioOnlineAssetsConfig()
        private val SAFE_ID_REGEX = Regex("""^[A-Za-z0-9_\-./:]+$""")

        fun fromJson(json: JSONObject?): StudioOnlineAssetsConfig {
            if (json == null) return EMPTY

            var hdriId = ""
            var hdriRes = json.optString("hdriResolution", "1k").lowercase().let {
                if (it in setOf("1k", "2k")) it else "1k"
            }
            val hdriRaw = json.opt("hdri")
            when (hdriRaw) {
                is JSONObject -> {
                    hdriId = hdriRaw.optString("id", "").trim()
                    val r = hdriRaw.optString("resolution", hdriRaw.optString("res", hdriRes)).lowercase()
                    if (r in setOf("1k", "2k")) hdriRes = r
                }
                is String -> {
                    val trimmed = hdriRaw.trim()
                    if (trimmed.contains(":")) {
                        val parts = trimmed.split(":", limit = 2)
                        hdriId = parts[0].trim()
                        val r = parts[1].trim().lowercase()
                        if (r in setOf("1k", "2k")) hdriRes = r
                    } else {
                        hdriId = trimmed
                    }
                }
            }
            if (hdriId.isNotEmpty() && !SAFE_ID_REGEX.matches(hdriId)) {
                hdriId = ""
            }

            val pbrList = mutableListOf<OnlinePbrRequest>()
            json.optJSONArray("pbr")?.let { arr ->
                for (i in 0 until minOf(arr.length(), 12)) {
                    val item = arr.opt(i)
                    when (item) {
                        is String -> {
                            val id = item.trim()
                            if (id.isNotEmpty() && SAFE_ID_REGEX.matches(id)) {
                                pbrList += OnlinePbrRequest(id = id, resolution = "1k")
                            }
                        }
                        is JSONObject -> {
                            val id = item.optString("id", "").trim()
                            val res = item.optString("resolution", item.optString("res", "1k")).lowercase().let {
                                if (it in setOf("1k", "2k")) it else "1k"
                            }
                            if (id.isNotEmpty() && SAFE_ID_REGEX.matches(id)) {
                                pbrList += OnlinePbrRequest(id = id, resolution = res)
                            }
                        }
                    }
                }
            }

            val modelsList = mutableListOf<OnlineModelRequest>()
            json.optJSONArray("models")?.let { arr ->
                for (i in 0 until minOf(arr.length(), 12)) {
                    val item = arr.opt(i)
                    when (item) {
                        is String -> {
                            val id = item.trim()
                            if (id.isNotEmpty() && SAFE_ID_REGEX.matches(id)) {
                                modelsList += OnlineModelRequest(alias = id, id = id, resolution = "1k")
                            }
                        }
                        is JSONObject -> {
                            val id = item.optString("id", "").trim()
                            val alias = item.optString("alias", id).trim().ifBlank { id }
                            val res = item.optString("resolution", item.optString("res", "1k")).lowercase().let {
                                if (it in setOf("1k", "2k")) it else "1k"
                            }
                            if (id.isNotEmpty() && SAFE_ID_REGEX.matches(id) && SAFE_ID_REGEX.matches(alias)) {
                                modelsList += OnlineModelRequest(alias = alias, id = id, resolution = res)
                            }
                        }
                    }
                }
            }

            val photosList = mutableListOf<OnlinePhotoRequest>()
            val photosNode = json.opt("photos")
            when (photosNode) {
                is JSONArray -> {
                    for (i in 0 until minOf(photosNode.length(), 16)) {
                        val item = photosNode.optJSONObject(i) ?: continue
                        val alias = item.optString("alias", item.optString("id", "")).trim()
                        val query = item.optString("query", item.optString("q", "")).trim().take(120)
                        val orientation = item.optString("orientation", "portrait").trim().lowercase().let {
                            if (it in setOf("portrait", "landscape", "squarish", "square")) it else "portrait"
                        }
                        if (alias.isNotEmpty() && query.isNotEmpty() && SAFE_ID_REGEX.matches(alias)) {
                            photosList += OnlinePhotoRequest(alias = alias, query = query, orientation = orientation)
                        }
                    }
                }
                is JSONObject -> {
                    val keys = photosNode.keys()
                    while (keys.hasNext() && photosList.size < 16) {
                        val alias = keys.next().trim()
                        if (alias.isEmpty() || !SAFE_ID_REGEX.matches(alias)) continue
                        when (val v = photosNode.opt(alias)) {
                            is String -> {
                                val q = v.trim().take(120)
                                if (q.isNotEmpty()) {
                                    photosList += OnlinePhotoRequest(alias = alias, query = q)
                                }
                            }
                            is JSONObject -> {
                                val q = v.optString("query", v.optString("q", "")).trim().take(120)
                                val ori = v.optString("orientation", "portrait").trim().lowercase().let {
                                    if (it in setOf("portrait", "landscape", "squarish", "square")) it else "portrait"
                                }
                                if (q.isNotEmpty()) {
                                    photosList += OnlinePhotoRequest(alias = alias, query = q, orientation = ori)
                                }
                            }
                        }
                    }
                }
            }

            val fontsList = mutableListOf<OnlineFontRequest>()
            json.optJSONArray("fonts")?.let { arr ->
                for (i in 0 until minOf(arr.length(), 12)) {
                    when (val item = arr.opt(i)) {
                        is String -> {
                            val raw = item.trim()
                            if (raw.contains(":")) {
                                val parts = raw.split(":", limit = 2)
                                val fam = parts[0].trim()
                                val weights = parts[1].split(',', ';')
                                    .mapNotNull { it.trim().toIntOrNull()?.coerceIn(100, 900) }
                                    .ifEmpty { listOf(400, 700) }
                                if (fam.isNotEmpty()) {
                                    fontsList += OnlineFontRequest(family = fam.take(64), weights = weights)
                                }
                            } else if (raw.isNotEmpty()) {
                                fontsList += OnlineFontRequest(family = raw.take(64), weights = listOf(400, 700))
                            }
                        }
                        is JSONObject -> {
                            val fam = item.optString("family", item.optString("name", "")).trim().take(64)
                            val weightsArr = item.optJSONArray("weights")
                            val weights = mutableListOf<Int>()
                            if (weightsArr != null) {
                                for (wIdx in 0 until weightsArr.length()) {
                                    val w = weightsArr.optInt(wIdx, 0)
                                    if (w in 100..900) weights += w
                                }
                            } else if (item.has("weight")) {
                                val w = item.optInt("weight", 400).coerceIn(100, 900)
                                weights += w
                            }
                            if (fam.isNotEmpty()) {
                                fontsList += OnlineFontRequest(
                                    family = fam,
                                    weights = weights.ifEmpty { listOf(400, 700) }
                                )
                            }
                        }
                    }
                }
            }

            val iconsList = mutableListOf<String>()
            json.optJSONArray("icons")?.let { arr ->
                for (i in 0 until minOf(arr.length(), 32)) {
                    val iconId = arr.optString(i, "").trim()
                    if (iconId.contains(":") && SAFE_ID_REGEX.matches(iconId)) {
                        iconsList += iconId
                    }
                }
            }

            val lottiesList = mutableListOf<OnlineLottieRequest>()
            val lottiesNode = json.optJSONArray("lotties") ?: json.optJSONArray("lottie")
            lottiesNode?.let { arr ->
                for (i in 0 until minOf(arr.length(), 12)) {
                    when (val item = arr.opt(i)) {
                        is JSONObject -> {
                            val alias = item.optString("alias", item.optString("id", "")).trim()
                            val urlOrId = item.optString("url", item.optString("src", alias)).trim()
                            if (alias.isNotEmpty() && urlOrId.isNotEmpty() && SAFE_ID_REGEX.matches(alias)) {
                                lottiesList += OnlineLottieRequest(alias = alias, urlOrId = urlOrId)
                            }
                        }
                        is String -> {
                            val raw = item.trim()
                            if (raw.isNotEmpty()) {
                                val alias = raw.substringAfterLast('/').substringBeforeLast('.').ifBlank { "lottie_$i" }
                                lottiesList += OnlineLottieRequest(alias = alias, urlOrId = raw)
                            }
                        }
                    }
                }
            }

            return StudioOnlineAssetsConfig(
                hdri = hdriId,
                hdriResolution = hdriRes,
                pbr = pbrList,
                models = modelsList,
                photos = photosList,
                fonts = fontsList,
                icons = iconsList,
                lotties = lottiesList
            )
        }
    }
}

data class StudioMetadata(
    val title: String,
    val defaultDurationSeconds: Int,
    val seed: Int,
    val props: List<StudioProp>,
    val audio: StudioAudioConfig = StudioAudioConfig(),
    val subtitles: StudioSubtitleConfig = StudioSubtitleConfig(),
    val scenes: List<StudioSceneMarker> = emptyList(),
    val colorGrade: String = "none",
    val onlineAssets: StudioOnlineAssetsConfig = StudioOnlineAssetsConfig.EMPTY,
    val schemaVersion: Int = 115
)

object SrtSubtitleParser {
    private val SRT_TIME = Regex("""(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})""")
    private val SIMPLE_LINE = Regex("""^(\d+(?:\.\d+)?)\s*[-–>]\s*(\d+(?:\.\d+)?)\s*[:|]\s*(.+)$""")

    fun parse(input: String, totalDurationSeconds: Double = 10.0): List<SubtitleCue> {
        val text = input.replace("\r\n", "\n").trim()
        if (text.isEmpty()) return emptyList()
        val out = mutableListOf<SubtitleCue>()
        val blocks = text.split(Regex("\n\\s*\n"))
        for (block in blocks) {
            val lines = block.lines().map { it.trim() }.filter { it.isNotEmpty() }
            if (lines.isEmpty()) continue
            val timeIdx = lines.indexOfFirst { SRT_TIME.containsMatchIn(it) }
            if (timeIdx >= 0) {
                val m = SRT_TIME.find(lines[timeIdx]) ?: continue
                val start = toSec(m.groupValues[1], m.groupValues[2], m.groupValues[3], m.groupValues[4])
                val end = toSec(m.groupValues[5], m.groupValues[6], m.groupValues[7], m.groupValues[8])
                val caption = lines.drop(timeIdx + 1).joinToString(" ").trim()
                if (caption.isNotEmpty() && end > start) {
                    out += SubtitleCue(start, end, caption)
                }
            } else {
                for (line in lines) {
                    val m = SIMPLE_LINE.find(line) ?: continue
                    val start = m.groupValues[1].toDoubleOrNull() ?: continue
                    val end = m.groupValues[2].toDoubleOrNull() ?: continue
                    val caption = m.groupValues[3].trim()
                    if (caption.isNotEmpty() && end > start) {
                        out += SubtitleCue(start, end, caption)
                    }
                }
            }
        }
        if (out.isNotEmpty()) return out.sortedBy { it.start }

        // Fallback: plain text lines without timestamps -> auto-time evenly across totalDurationSeconds
        val plainLines = text.lines()
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.all { ch -> ch.isDigit() } }
        if (plainLines.isEmpty()) return emptyList()
        val safeDur = totalDurationSeconds.coerceIn(1.0, 180.0)
        val slot = (safeDur / plainLines.size.toDouble()).coerceAtLeast(0.4)
        return plainLines.mapIndexed { idx, line ->
            val st = (idx * slot).coerceAtMost(safeDur - 0.2)
            val en = ((idx + 1) * slot - 0.06).coerceAtLeast(st + 0.25).coerceAtMost(safeDur)
            SubtitleCue(st, en, line)
        }
    }

    fun formatToSrt(cues: List<SubtitleCue>): String = buildString {
        cues.forEachIndexed { idx, cue ->
            appendLine(idx + 1)
            appendLine("${formatTs(cue.start)} --> ${formatTs(cue.end)}")
            appendLine(cue.text)
            if (idx != cues.lastIndex) appendLine()
        }
    }

    private fun toSec(h: String, m: String, s: String, ms: String): Double {
        val msPad = ms.padEnd(3, '0').take(3).toDoubleOrNull() ?: 0.0
        return (h.toDoubleOrNull() ?: 0.0) * 3600.0 +
            (m.toDoubleOrNull() ?: 0.0) * 60.0 +
            (s.toDoubleOrNull() ?: 0.0) +
            msPad / 1000.0
    }

    private fun formatTs(sec: Double): String {
        val totalMs = (sec.coerceAtLeast(0.0) * 1000.0).toLong()
        val h = totalMs / 3_600_000
        val m = (totalMs % 3_600_000) / 60_000
        val s = (totalMs % 60_000) / 1000
        val ms = totalMs % 1000
        return "%02d:%02d:%02d,%03d".format(java.util.Locale.US, h, m, s, ms)
    }
}

object ProjectMetadataParser {
    private const val OPEN = "/*<studio-meta>"
    private const val CLOSE = "</studio-meta>*/"
    const val MAX_SOURCE_CHARS = 524_288 // 512 KiB for 3-minute multi-scene scripts
    const val MAX_DURATION_SECONDS = 180

    private val META_BLOCK_REGEX = Regex(
        """/\*\s*<studio-meta>\s*(?:\*/)?\s*([\s\S]*?)\s*(?:/\*)?\s*</studio-meta>\s*\*/""",
        RegexOption.IGNORE_CASE
    )
    private val HEX_COLOR_REGEX = Regex("""^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$""")
    private val CODE_PROP_FALLBACK_REGEX = Regex(
        """\b(?:P|rawProps|props)\s*(?:\?\.)?\.\s*([A-Za-z][A-Za-z0-9_]{0,31})(?:\s*(?:\|\||\?\?)\s*("([^"]*)"|'([^']*)'|(true|false)|(-?\d+(?:\.\d+)?)))?"""
    )
    private val SERIES_SCENE_REGEX = Regex(
        """\{\s*(?:name|title|label|id)\s*:\s*["']([^"']+)["'][^}]*?\bdurationInFrames\s*:\s*(\d+(?:\.\d+)?)\s*(?:\*\s*fps)?|\bdurationInSeconds\s*:\s*(\d+(?:\.\d+)?)""",
        RegexOption.IGNORE_CASE
    )

    private val SINGLE_LINE_META_REGEX = Regex(
        """(?://|/\*)\s*@studio-meta\s*(\{.+\})""",
        RegexOption.IGNORE_CASE
    )

    private fun extractMetaBlockJsonText(source: String): Pair<IntRange, String>? {
        val m = META_BLOCK_REGEX.find(source)
        if (m != null) {
            var inner = m.groupValues[1].trim()
            // Strip leading/trailing comment wrappers if someone wrote /*<studio-meta>*/ /* { ... } */ /*</studio-meta>*/
            if (inner.startsWith("/*") && inner.endsWith("*/")) {
                inner = inner.removePrefix("/*").removeSuffix("*/").trim()
            }
            val firstBrace = inner.indexOf('{')
            val lastBrace = inner.lastIndexOf('}')
            if (firstBrace >= 0 && lastBrace > firstBrace) {
                return m.range to inner.substring(firstBrace, lastBrace + 1)
            }
        }
        val singleMatch = SINGLE_LINE_META_REGEX.find(source)
        if (singleMatch != null) {
            var inner = singleMatch.groupValues[1].trim()
            if (inner.endsWith("*/")) inner = inner.removeSuffix("*/").trim()
            return singleMatch.range to inner
        }
        val start = source.indexOf(OPEN)
        val end = source.indexOf(CLOSE)
        if (start >= 0 && end > start) {
            var raw = source.substring(start + OPEN.length, end).trim()
            if (raw.startsWith("*/")) raw = raw.removePrefix("*/").trim()
            if (raw.endsWith("/*")) raw = raw.removeSuffix("/*").trim()
            val firstBrace = raw.indexOf('{')
            val lastBrace = raw.lastIndexOf('}')
            val jsonPart = if (firstBrace >= 0 && lastBrace > firstBrace) raw.substring(firstBrace, lastBrace + 1) else raw
            return (start until (end + CLOSE.length)) to jsonPart
        }
        return null
    }

    private fun humanizeKey(key: String): String {
        return key
            .replace(Regex("([a-z])([A-Z])"), "$1 $2")
            .replace('_', ' ')
            .trim()
            .replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }
            .take(60)
    }

    private fun inferPropFromValue(key: String, label: String, rawVal: Any?, minOpt: Double?, maxOpt: Double?, stepOpt: Double?, explicitType: String?): StudioProp {
        val strVal = rawVal?.toString()?.trim() ?: ""
        val typeNorm = explicitType?.trim()?.lowercase() ?: ""
        val type = when {
            typeNorm in setOf("color", "hex", "colour") -> PropType.COLOR
            typeNorm in setOf("boolean", "bool", "switch", "toggle") -> PropType.BOOLEAN
            typeNorm in setOf("range", "number", "float", "int", "slider", "num") -> PropType.RANGE
            typeNorm in setOf("text", "string", "str") -> {
                if (HEX_COLOR_REGEX.matches(strVal)) PropType.COLOR else PropType.TEXT
            }
            rawVal is Boolean || strVal.equals("true", true) || strVal.equals("false", true) -> PropType.BOOLEAN
            HEX_COLOR_REGEX.matches(strVal) -> PropType.COLOR
            rawVal is Number || strVal.toFloatOrNull() != null -> PropType.RANGE
            else -> PropType.TEXT
        }

        return when (type) {
            PropType.RANGE -> {
                val initial = strVal.toFloatOrNull() ?: (minOpt?.toFloat() ?: 0f)
                val autoMin = when {
                    minOpt != null && minOpt.isFinite() -> minOpt.toFloat()
                    initial < 0f -> initial * 2f
                    initial <= 1f -> 0f
                    else -> 0f
                }
                val autoMax = when {
                    maxOpt != null && maxOpt.isFinite() -> maxOpt.toFloat()
                    initial <= 0f -> 1f
                    initial <= 1f -> 1f
                    initial <= 10f -> 10f
                    else -> initial * 2.5f
                }
                val safeMin = minOf(autoMin, autoMax, initial)
                val safeMax = maxOf(autoMax, safeMin + 0.01f, initial)
                val span = (safeMax - safeMin).coerceAtLeast(0.01f)
                val safeStep = (stepOpt?.toFloat() ?: (span / 100f)).coerceAtLeast(0.001f)
                val clampedInitial = initial.coerceIn(safeMin, safeMax)
                val defaultFormatted = if (strVal.toFloatOrNull() != null) strVal else clampedInitial.toString()
                StudioProp(key, label.ifBlank { humanizeKey(key) }.take(60), PropType.RANGE, defaultFormatted, safeMin, safeMax, safeStep)
            }
            PropType.BOOLEAN -> {
                val b = strVal.equals("true", true) || strVal == "1"
                StudioProp(key, label.ifBlank { humanizeKey(key) }.take(60), PropType.BOOLEAN, b.toString())
            }
            PropType.COLOR -> {
                val cleanHex = if (HEX_COLOR_REGEX.matches(strVal)) strVal.uppercase() else "#7AC8FF"
                StudioProp(key, label.ifBlank { humanizeKey(key) }.take(60), PropType.COLOR, cleanHex)
            }
            PropType.TEXT -> {
                StudioProp(key, label.ifBlank { humanizeKey(key) }.take(60), PropType.TEXT, strVal)
            }
        }
    }

    private val IGNORED_INFERRED_PROP_KEYS = setOf("children", "style", "className", "key", "ref", "length", "prototype")

    private fun inferPropsFromCodeBody(source: String, existingKeys: MutableSet<String>): List<StudioProp> {
        val out = mutableListOf<StudioProp>()
        for (m in CODE_PROP_FALLBACK_REGEX.findAll(source)) {
            if (existingKeys.size >= 48) break
            val key = m.groupValues[1]
            if (key in IGNORED_INFERRED_PROP_KEYS) continue
            if (!existingKeys.add(key)) continue
            val strDouble = m.groupValues[3]
            val strSingle = m.groupValues[4]
            val boolLit = m.groupValues[5]
            val numLit = m.groupValues[6]
            val rawDefault: Any = when {
                boolLit.isNotEmpty() -> boolLit.equals("true", true)
                numLit.isNotEmpty() -> numLit.toDoubleOrNull() ?: 1.0
                strDouble.isNotEmpty() -> strDouble
                strSingle.isNotEmpty() -> strSingle
                key.contains("color", true) || key.contains("accent", true) || key.contains("tint", true) || key.contains("bg", true) -> "#7AC8FF"
                else -> humanizeKey(key)
            }
            out += inferPropFromValue(key, humanizeKey(key), rawDefault, null, null, null, null)
        }
        return out
    }

    private fun parseScenes(json: JSONObject, source: String, durationSeconds: Int): List<StudioSceneMarker> {
        val dur = durationSeconds.coerceIn(1, MAX_DURATION_SECONDS).toDouble()
        val out = mutableListOf<StudioSceneMarker>()
        val scenesArr = json.optJSONArray("scenes")
        if (scenesArr != null && scenesArr.length() > 0) {
            var cursorSec = 0.0
            for (i in 0 until minOf(scenesArr.length(), 36)) {
                val item = scenesArr.optJSONObject(i) ?: continue
                val label = item.optString("label")
                    .ifBlank { item.optString("title") }
                    .ifBlank { item.optString("name") }
                    .ifBlank { "Scene ${i + 1}" }
                    .take(48)
                val startSec = when {
                    item.has("start") -> item.optDouble("start", cursorSec)
                    item.has("from") -> item.optDouble("from", cursorSec)
                    item.has("startProgress") -> item.optDouble("startProgress", 0.0) * dur
                    item.has("p") -> item.optDouble("p", 0.0) * dur
                    else -> cursorSec
                }.coerceIn(0.0, dur)
                val endSec = when {
                    item.has("end") -> item.optDouble("end", startSec + 5.0)
                    item.has("to") -> item.optDouble("to", startSec + 5.0)
                    item.has("duration") -> startSec + item.optDouble("duration", 5.0)
                    item.has("durationSeconds") -> startSec + item.optDouble("durationSeconds", 5.0)
                    item.has("endProgress") -> item.optDouble("endProgress", 1.0) * dur
                    else -> (startSec + (dur / scenesArr.length().coerceAtLeast(1))).coerceAtMost(dur)
                }.coerceIn(startSec + 0.1, dur)
                cursorSec = endSec
                out += StudioSceneMarker(
                    id = item.optString("id", "scene_${i + 1}"),
                    label = label,
                    startSeconds = startSec,
                    endSeconds = endSec
                )
            }
        }
        if (out.isNotEmpty()) return out

        // Auto-detect scenes from rm.series / rm.transitionSeries / fx.scene in JS source code
        val fxSceneRegex = Regex("""fx\.scene\s*\(\s*p\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*\)""")
        val fxMatches = fxSceneRegex.findAll(source).toList()
        if (fxMatches.size >= 2) {
            fxMatches.take(24).forEachIndexed { idx, match ->
                val p0 = match.groupValues[1].toDoubleOrNull()?.coerceIn(0.0, 1.0) ?: 0.0
                val p1 = match.groupValues[2].toDoubleOrNull()?.coerceIn(p0, 1.0) ?: 1.0
                out += StudioSceneMarker(
                    id = "scene_${idx + 1}",
                    label = "Scene ${idx + 1}",
                    startSeconds = p0 * dur,
                    endSeconds = (p1 * dur).coerceAtLeast(p0 * dur + 0.2)
                )
            }
            return out
        }

        val seriesItemRegex = Regex(
            """\{\s*(?:label|title|name)\s*:\s*["']([^"']+)["']\s*,\s*(?:durationInSeconds|duration|sec)\s*:\s*(\d+(?:\.\d+)?)""",
            RegexOption.IGNORE_CASE
        )
        val seriesMatches = seriesItemRegex.findAll(source).toList()
        if (seriesMatches.isNotEmpty()) {
            var cursor = 0.0
            seriesMatches.take(24).forEachIndexed { idx, m ->
                val lbl = m.groupValues[1].take(40)
                val dSec = m.groupValues[2].toDoubleOrNull()?.coerceAtLeast(0.5) ?: 5.0
                val st = cursor.coerceAtMost(dur - 0.1)
                val en = (st + dSec).coerceAtMost(dur)
                cursor = en
                out += StudioSceneMarker("scene_${idx + 1}", lbl, st, en)
            }
        }
        return out
    }

    private fun sanitizeTrailingCommas(jsonText: String): String =
        jsonText.replace(Regex(""",(\s*[}\]])"""), "$1")

    fun parse(source: String): StudioMetadata {
        require(source.length <= MAX_SOURCE_CHARS) { "Source code melebihi batas 512 KiB." }
        val extracted = extractMetaBlockJsonText(source)
        if (extracted == null) {
            val inferred = inferPropsFromCodeBody(source, mutableSetOf())
            return StudioMetadata("Untitled Motion", 5, 17, inferred)
        }
        val jsonText = sanitizeTrailingCommas(extracted.second)
        return try {
            parseWithOrgJson(jsonText, source)
        } catch (e: IllegalArgumentException) {
            throw e
        } catch (_: Throwable) {
            parseFallbackWithoutOrgJson(jsonText, source)
        }
    }

    private fun parseCuesFromJsonArray(cuesArr: JSONArray?): List<AudioCue> {
        if (cuesArr == null) return emptyList()
        require(cuesArr.length() <= 256) { "Maksimal 256 Audio SFX cues." }
        val cues = mutableListOf<AudioCue>()
        for (i in 0 until cuesArr.length()) {
            val c = cuesArr.optJSONObject(i) ?: continue
            val rawSfx = c.optString("sfx", "")
                .ifBlank { c.optString("cue", "") }
                .ifBlank { c.optString("id", "haptic_tick") }
                .trim()
            val sfx = app.codetovideo.studio.render.SfxCatalog.resolveAlias(rawSfx)
            val atSec = when {
                c.has("atSeconds") -> c.optDouble("atSeconds", 0.0)
                c.has("at") -> c.optDouble("at", 0.0)
                c.has("time") -> c.optDouble("time", 0.0)
                c.has("t") -> c.optDouble("t", 0.0)
                else -> 0.0
            }.coerceAtLeast(0.0)
            val atProg = when {
                c.has("atProgress") -> c.optDouble("atProgress", 0.0).coerceIn(0.0, 1.0)
                c.has("p") -> c.optDouble("p", 0.0).coerceIn(0.0, 1.0)
                else -> null
            }
            val gain = when {
                c.has("intensity") -> c.optDouble("intensity", 0.8)
                c.has("volume") -> c.optDouble("volume", 0.8)
                else -> c.optDouble("gain", 0.8)
            }.toFloat().coerceIn(0f, 1.5f)
            val pitch = c.optDouble("pitch", 1.0).toFloat().coerceIn(0.5f, 2.0f)
            val pan = c.optDouble("pan", 0.0).toFloat().coerceIn(-1.0f, 1.0f)
            val reverb = c.optString("reverb", "room").trim().lowercase().let {
                if (it in setOf("none", "room", "hall", "underwater")) it else "room"
            }
            cues += AudioCue(
                atSeconds = atSec,
                atProgress = atProg,
                sfx = sfx,
                gain = gain,
                pitch = pitch,
                pan = pan,
                reverb = reverb
            )
        }
        return cues
    }

    private fun parseWithOrgJson(jsonText: String, source: String): StudioMetadata {
        val json = JSONObject(jsonText)
        val version = json.optInt("schemaVersion", 115)
        require(version in 1..120) { "Schema metadata tidak didukung (versi $version)." }

        val props = mutableListOf<StudioProp>()
        val keys = mutableSetOf<String>()

        val propsNode = json.opt("props")
        when (propsNode) {
            is JSONArray -> {
                require(propsNode.length() <= 48) { "Maksimal 48 Props." }
                for (i in 0 until propsNode.length()) {
                    val item = propsNode.optJSONObject(i) ?: continue
                    val rawKey = item.optString("key", item.optString("name", "")).trim()
                    if (rawKey.isEmpty()) continue
                    val key = rawKey.replace(Regex("[^A-Za-z0-9_]"), "_").let {
                        if (it.first().isDigit()) "p_$it" else it
                    }.take(32)
                    if (!keys.add(key)) continue
                    val label = item.optString("label", item.optString("title", key)).take(60)
                    val explicitType = if (item.has("type")) item.optString("type") else null
                    val rawDefault = when {
                        item.has("default") -> item.opt("default")
                        item.has("value") -> item.opt("value")
                        item.has("defaultValue") -> item.opt("defaultValue")
                        else -> ""
                    }
                    val minOpt = if (item.has("min")) item.optDouble("min") else null
                    val maxOpt = if (item.has("max")) item.optDouble("max") else null
                    val stepOpt = if (item.has("step")) item.optDouble("step") else null
                    props += inferPropFromValue(key, label, rawDefault, minOpt, maxOpt, stepOpt, explicitType)
                }
            }
            is JSONObject -> {
                val iter = propsNode.keys()
                while (iter.hasNext() && props.size < 48) {
                    val rawKey = iter.next().trim()
                    if (rawKey.isEmpty()) continue
                    val key = rawKey.replace(Regex("[^A-Za-z0-9_]"), "_").let {
                        if (it.first().isDigit()) "p_$it" else it
                    }.take(32)
                    if (!keys.add(key)) continue
                    val nodeVal = propsNode.opt(rawKey)
                    if (nodeVal is JSONObject) {
                        val label = nodeVal.optString("label", humanizeKey(key)).take(60)
                        val explicitType = if (nodeVal.has("type")) nodeVal.optString("type") else null
                        val rawDefault = when {
                            nodeVal.has("default") -> nodeVal.opt("default")
                            nodeVal.has("value") -> nodeVal.opt("value")
                            else -> ""
                        }
                        val minOpt = if (nodeVal.has("min")) nodeVal.optDouble("min") else null
                        val maxOpt = if (nodeVal.has("max")) nodeVal.optDouble("max") else null
                        val stepOpt = if (nodeVal.has("step")) nodeVal.optDouble("step") else null
                        props += inferPropFromValue(key, label, rawDefault, minOpt, maxOpt, stepOpt, explicitType)
                    } else {
                        props += inferPropFromValue(key, humanizeKey(key), nodeVal, null, null, null, null)
                    }
                }
            }
        }

        // Also infer any additional P.<key> or rawProps.<key> references used in the script body
        if (props.size < 48) {
            props += inferPropsFromCodeBody(source, keys)
        }

        val audioObj = json.optJSONObject("audio")
        val musicObj = json.optJSONObject("music")
        val topLevelSfxCues = json.optJSONArray("sfxCues") ?: json.optJSONArray("cues")
        val audioConfig = if (audioObj != null || musicObj != null || topLevelSfxCues != null) {
            val ambience = (audioObj?.optString("ambience", json.optString("ambience", "none")) ?: "none").trim().lowercase()
            val ambVol = (audioObj?.optDouble("ambienceVolume", 0.22) ?: 0.22).toFloat().coerceIn(0f, 1.5f)
            val bgmPreset = (
                audioObj?.optString("bgm", "")?.ifBlank { null }
                    ?: audioObj?.optString("bgmPreset", "")?.ifBlank { null }
                    ?: audioObj?.optString("musicBed", "")?.ifBlank { null }
                    ?: json.optString("bgmPreset", "").ifBlank { null }
                    ?: musicObj?.optString("bed", "")?.ifBlank { null }
                    ?: musicObj?.optString("preset", "")?.ifBlank { null }
                    ?: "none"
                ).trim().lowercase()
            val bgmVol = (
                if (audioObj?.has("bgmVolume") == true) audioObj.optDouble("bgmVolume", 0.34)
                else if (musicObj?.has("volume") == true) musicObj.optDouble("volume", 0.34)
                else 0.34
                ).toFloat().coerceIn(0f, 1.5f)

            val combinedCues = mutableListOf<AudioCue>()
            combinedCues += parseCuesFromJsonArray(audioObj?.optJSONArray("cues"))
            combinedCues += parseCuesFromJsonArray(audioObj?.optJSONArray("sfxCues"))
            if (combinedCues.isEmpty()) {
                combinedCues += parseCuesFromJsonArray(topLevelSfxCues)
            }
            require(combinedCues.size <= 256) { "Maksimal 256 Audio SFX cues." }

            StudioAudioConfig(
                ambience = ambience,
                ambienceVolume = ambVol,
                bgmPreset = bgmPreset,
                bgmVolume = bgmVol,
                cues = combinedCues
            )
        } else {
            StudioAudioConfig()
        }

        val subtitles = StudioSubtitleConfig.fromJson(json.optJSONObject("subtitles"))
        val durSec = json.optInt("defaultDurationSeconds", json.optInt("durationSeconds", 5)).coerceIn(1, MAX_DURATION_SECONDS)
        val scenes = parseScenes(json, source, durSec)
        val colorGrade = json.optString("colorGrade", json.optString("grade", "none")).trim().lowercase().ifBlank { "none" }
        val onlineAssets = StudioOnlineAssetsConfig.fromJson(json.optJSONObject("onlineAssets"))

        return StudioMetadata(
            title = json.optString("title", "Untitled Motion").take(80),
            defaultDurationSeconds = durSec,
            seed = json.optInt("seed", 17),
            props = props,
            audio = audioConfig,
            subtitles = subtitles,
            scenes = scenes,
            colorGrade = colorGrade,
            onlineAssets = onlineAssets,
            schemaVersion = version
        )
    }

    private fun extractBalancedSegment(text: String, openIdx: Int, openChar: Char, closeChar: Char): String? {
        if (openIdx < 0 || openIdx >= text.length || text[openIdx] != openChar) return null
        var depth = 0
        var inQuotes = false
        var escape = false
        for (i in openIdx until text.length) {
            val ch = text[i]
            if (escape) {
                escape = false
                continue
            }
            if (ch == '\\' && inQuotes) {
                escape = true
                continue
            }
            if (ch == '"') {
                inQuotes = !inQuotes
                continue
            }
            if (!inQuotes) {
                if (ch == openChar) depth++
                else if (ch == closeChar) {
                    depth--
                    if (depth == 0) return text.substring(openIdx + 1, i)
                }
            }
        }
        return null
    }

    private fun parseFallbackWithoutOrgJson(jsonText: String, source: String): StudioMetadata {
        fun strField(objText: String, name: String, default: String = ""): String {
            val m = Regex(""""$name"\s*:\s*"([^"]*)"""").find(objText)
            return m?.groupValues?.get(1) ?: default
        }
        fun numField(objText: String, name: String): Double? {
            val m = Regex(""""$name"\s*:\s*(-?\d+(?:\.\d+)?)""").find(objText)
            return m?.groupValues?.get(1)?.toDoubleOrNull()
        }
        fun rawField(objText: String, name: String): Any? {
            val mStr = Regex(""""$name"\s*:\s*"([^"]*)"""").find(objText)
            if (mStr != null) return mStr.groupValues[1]
            val mBool = Regex(""""$name"\s*:\s*(true|false)""", RegexOption.IGNORE_CASE).find(objText)
            if (mBool != null) return mBool.groupValues[1].equals("true", true)
            val mNum = Regex(""""$name"\s*:\s*(-?\d+(?:\.\d+)?)""").find(objText)
            if (mNum != null) return mNum.groupValues[1].toDoubleOrNull() ?: mNum.groupValues[1]
            return null
        }

        val version = numField(jsonText, "schemaVersion")?.toInt() ?: 115
        require(version in 1..120) { "Schema metadata tidak didukung (versi $version)." }

        val title = strField(jsonText, "title", "Untitled Motion").take(80)
        val durSec = (numField(jsonText, "defaultDurationSeconds") ?: numField(jsonText, "durationSeconds") ?: 5.0)
            .toInt()
            .coerceIn(1, MAX_DURATION_SECONDS)
        val seed = (numField(jsonText, "seed") ?: 17.0).toInt()
        val colorGrade = strField(jsonText, "colorGrade", strField(jsonText, "grade", "none")).trim().lowercase().ifBlank { "none" }

        val props = mutableListOf<StudioProp>()
        val keys = mutableSetOf<String>()

        val propsTagMatch = Regex(""""props"\s*:\s*([\[\{])""").find(jsonText)
        if (propsTagMatch != null) {
            val openChar = propsTagMatch.groupValues[1].first()
            val closeChar = if (openChar == '[') ']' else '}'
            val openIdx = propsTagMatch.range.last
            val propsBody = extractBalancedSegment(jsonText, openIdx, openChar, closeChar) ?: ""
            if (openChar == '[') {
                var idx = 0
                while (idx < propsBody.length && props.size < 48) {
                    val braceIdx = propsBody.indexOf('{', idx)
                    if (braceIdx < 0) break
                    val itemText = extractBalancedSegment(propsBody, braceIdx, '{', '}') ?: break
                    idx = braceIdx + itemText.length + 2
                    val rawKey = strField(itemText, "key", strField(itemText, "name", "")).trim()
                    if (rawKey.isEmpty()) continue
                    val key = rawKey.replace(Regex("[^A-Za-z0-9_]"), "_").let {
                        if (it.first().isDigit()) "p_$it" else it
                    }.take(32)
                    if (!keys.add(key)) continue
                    val label = strField(itemText, "label", strField(itemText, "title", key)).take(60)
                    val explicitType = strField(itemText, "type", "").ifBlank { null }
                    val rawDefault = rawField(itemText, "default") ?: rawField(itemText, "value") ?: rawField(itemText, "defaultValue") ?: ""
                    val minOpt = numField(itemText, "min")
                    val maxOpt = numField(itemText, "max")
                    val stepOpt = numField(itemText, "step")
                    props += inferPropFromValue(key, label, rawDefault, minOpt, maxOpt, stepOpt, explicitType)
                }
            } else {
                val entryRegex = Regex(""""([A-Za-z0-9_]+)"\s*:\s*""")
                var searchFrom = 0
                while (searchFrom < propsBody.length && props.size < 48) {
                    val m = entryRegex.find(propsBody, searchFrom) ?: break
                    val rawKey = m.groupValues[1].trim()
                    val valStart = m.range.last + 1
                    var cursor = valStart
                    while (cursor < propsBody.length && propsBody[cursor].isWhitespace()) cursor++
                    if (cursor >= propsBody.length) break
                    val key = rawKey.replace(Regex("[^A-Za-z0-9_]"), "_").let {
                        if (it.first().isDigit()) "p_$it" else it
                    }.take(32)
                    if (propsBody[cursor] == '{') {
                        val objBody = extractBalancedSegment(propsBody, cursor, '{', '}') ?: break
                        searchFrom = cursor + objBody.length + 2
                        if (keys.add(key)) {
                            val label = strField(objBody, "label", humanizeKey(key)).take(60)
                            val explicitType = strField(objBody, "type", "").ifBlank { null }
                            val rawDefault = rawField(objBody, "default") ?: rawField(objBody, "value") ?: ""
                            val minOpt = numField(objBody, "min")
                            val maxOpt = numField(objBody, "max")
                            val stepOpt = numField(objBody, "step")
                            props += inferPropFromValue(key, label, rawDefault, minOpt, maxOpt, stepOpt, explicitType)
                        }
                    } else {
                        val primMatch = Regex("""^("([^"]*)"|(true|false)|(-?\d+(?:\.\d+)?))""", RegexOption.IGNORE_CASE)
                            .find(propsBody.substring(cursor))
                        if (primMatch != null) {
                            searchFrom = cursor + primMatch.value.length
                            if (keys.add(key)) {
                                val rawVal: Any = when {
                                    primMatch.groupValues[3].isNotEmpty() -> primMatch.groupValues[3].equals("true", true)
                                    primMatch.groupValues[4].isNotEmpty() -> primMatch.groupValues[4].toDoubleOrNull() ?: 0.0
                                    else -> primMatch.groupValues[2]
                                }
                                props += inferPropFromValue(key, humanizeKey(key), rawVal, null, null, null, null)
                            }
                        } else {
                            searchFrom = cursor + 1
                        }
                    }
                }
            }
        }

        if (props.size < 48) {
            props += inferPropsFromCodeBody(source, keys)
        }

        // Parse dual-format audio cues (audio.cues or sfxCues) in fallback mode
        val fallbackCues = mutableListOf<AudioCue>()
        val cuesTagMatch = Regex(""""(?:sfxCues|cues)"\s*:\s*\[""").find(jsonText)
        if (cuesTagMatch != null) {
            val openIdx = cuesTagMatch.range.last
            val cuesBody = extractBalancedSegment(jsonText, openIdx, '[', ']') ?: ""
            var idx = 0
            while (idx < cuesBody.length && fallbackCues.size < 256) {
                val braceIdx = cuesBody.indexOf('{', idx)
                if (braceIdx < 0) break
                val itemText = extractBalancedSegment(cuesBody, braceIdx, '{', '}') ?: break
                idx = braceIdx + itemText.length + 2
                val rawSfx = strField(itemText, "sfx", strField(itemText, "cue", strField(itemText, "id", "haptic_tick")))
                val sfx = app.codetovideo.studio.render.SfxCatalog.resolveAlias(rawSfx)
                val atSec = (numField(itemText, "atSeconds") ?: numField(itemText, "at") ?: numField(itemText, "time") ?: numField(itemText, "t") ?: 0.0).coerceAtLeast(0.0)
                val atProg = (numField(itemText, "atProgress") ?: numField(itemText, "p"))?.coerceIn(0.0, 1.0)
                val gain = (numField(itemText, "intensity") ?: numField(itemText, "volume") ?: numField(itemText, "gain") ?: 0.8).toFloat().coerceIn(0f, 1.5f)
                val pitch = (numField(itemText, "pitch") ?: 1.0).toFloat().coerceIn(0.5f, 2.0f)
                val pan = (numField(itemText, "pan") ?: 0.0).toFloat().coerceIn(-1.0f, 1.0f)
                val reverb = strField(itemText, "reverb", "room").lowercase().let {
                    if (it in setOf("none", "room", "hall", "underwater")) it else "room"
                }
                fallbackCues += AudioCue(atSec, atProg, sfx, gain, pitch, pan, reverb)
            }
        }
        val bgmPreset = strField(jsonText, "bgmPreset", strField(jsonText, "bgm", "none")).lowercase().ifBlank { "none" }
        val ambience = strField(jsonText, "ambience", "none").lowercase().ifBlank { "none" }
        val fallbackAudio = StudioAudioConfig(
            ambience = ambience,
            bgmPreset = bgmPreset,
            cues = fallbackCues
        )

        val scenes = mutableListOf<StudioSceneMarker>()
        val scenesTagMatch = Regex(""""scenes"\s*:\s*\[""").find(jsonText)
        if (scenesTagMatch != null) {
            val openIdx = scenesTagMatch.range.last
            val scenesBody = extractBalancedSegment(jsonText, openIdx, '[', ']') ?: ""
            var idx = 0
            var cursorSec = 0.0
            val dur = durSec.toDouble()
            while (idx < scenesBody.length && scenes.size < 36) {
                val braceIdx = scenesBody.indexOf('{', idx)
                if (braceIdx < 0) break
                val itemText = extractBalancedSegment(scenesBody, braceIdx, '{', '}') ?: break
                idx = braceIdx + itemText.length + 2
                val id = strField(itemText, "id", "scene_${scenes.size + 1}")
                val label = strField(itemText, "label", strField(itemText, "title", strField(itemText, "name", "Scene ${scenes.size + 1}"))).take(48)
                val startSec = (numField(itemText, "start") ?: numField(itemText, "from") ?: cursorSec).coerceIn(0.0, dur)
                val endSec = (numField(itemText, "end") ?: numField(itemText, "to") ?: (startSec + 5.0)).coerceIn(startSec + 0.1, dur)
                cursorSec = endSec
                scenes += StudioSceneMarker(id, label, startSec, endSec)
            }
        }

        return StudioMetadata(
            title = title,
            defaultDurationSeconds = durSec,
            seed = seed,
            props = props,
            audio = fallbackAudio,
            scenes = scenes,
            colorGrade = colorGrade,
            schemaVersion = version
        )
    }

    /**
     * Parses manual duration input supporting seconds ("45", "120", "90s") and mm:ss ("01:45", "2:30", "3:00").
     * Clamps result into 1..180 seconds. Returns null if input is unparseable.
     */
    fun parseFlexibleDurationSeconds(rawInput: String): Int? {
        val text = rawInput.trim().lowercase().removeSuffix("detik").removeSuffix("sec").removeSuffix("s").trim()
        if (text.isEmpty()) return null
        if (":" in text) {
            val parts = text.split(":")
            if (parts.size == 2) {
                val mins = parts[0].trim().toIntOrNull() ?: return null
                val secs = parts[1].trim().toIntOrNull() ?: return null
                if (mins < 0 || secs < 0) return null
                return (mins * 60 + secs).coerceIn(1, MAX_DURATION_SECONDS)
            }
            return null
        }
        val numeric = text.toDoubleOrNull() ?: return null
        if (!numeric.isFinite() || numeric <= 0.0) return null
        return kotlin.math.round(numeric).toInt().coerceIn(1, MAX_DURATION_SECONDS)
    }

    fun formatDurationMmSs(seconds: Int): String {
        val s = seconds.coerceIn(1, MAX_DURATION_SECONDS)
        return "%02d:%02d".format(java.util.Locale.US, s / 60, s % 60)
    }

    /**
     * Syncs updated audio cues, subtitles, and/or props (both Array and Shorthand Object formats)
     * cleanly back into the /*<studio-meta>*/ JSON block without altering the user's code body.
     */
    fun writeBackMetadata(
        source: String,
        cues: List<AudioCue>? = null,
        subtitles: StudioSubtitleConfig? = null,
        propsDefaultsOverride: Map<String, String>? = null
    ): String {
        val extracted = extractMetaBlockJsonText(source)
        return try {
            writeBackMetadataWithOrgJson(source, extracted, cues, subtitles, propsDefaultsOverride)
        } catch (_: Throwable) {
            // Pure-JVM unit test fallback where Android's org.json.JSONObject is a stub
            if (extracted == null) return source
            var rawJson = extracted.second
            if (propsDefaultsOverride != null) {
                for ((k, v) in propsDefaultsOverride) {
                    val escapedK = Regex.escape(k)
                    val isNum = v.toDoubleOrNull() != null && !HEX_COLOR_REGEX.matches(v)
                    val isBool = v.equals("true", true) || v.equals("false", true)
                    val replacementVal = when {
                        isBool -> v.lowercase()
                        isNum -> v
                        else -> "\"${v.replace("\"", "\\\"")}\""
                    }
                    rawJson = rawJson.replace(
                        Regex("""("$escapedK"\s*:\s*)("[^"]*"|true|false|-?\d+(?:\.\d+)?)"""),
                        "$1$replacementVal"
                    )
                }
            }
            val block = "$OPEN\n$rawJson\n$CLOSE"
            val r = extracted.first
            source.substring(0, r.first) + block + source.substring(r.last + 1)
        }
    }

    private fun writeBackMetadataWithOrgJson(
        source: String,
        extracted: Pair<IntRange, String>?,
        cues: List<AudioCue>?,
        subtitles: StudioSubtitleConfig?,
        propsDefaultsOverride: Map<String, String>?
    ): String {
        val json = if (extracted != null) {
            runCatching { JSONObject(sanitizeTrailingCommas(extracted.second)) }.getOrElse { JSONObject() }
        } else {
            JSONObject().apply {
                put("schemaVersion", 115)
                put("title", "Studio Motion v11.5")
                put("defaultDurationSeconds", 8)
                put("seed", 115)
                put("props", JSONArray())
            }
        }
        if (json.optInt("schemaVersion", 1) < 21) {
            json.put("schemaVersion", 115)
        }
        if (propsDefaultsOverride != null && propsDefaultsOverride.isNotEmpty()) {
            val propsNode = json.opt("props")
            when (propsNode) {
                is JSONArray -> {
                    val seenKeys = mutableSetOf<String>()
                    for (i in 0 until propsNode.length()) {
                        val item = propsNode.optJSONObject(i) ?: continue
                        val k = item.optString("key", item.optString("name", ""))
                        if (k in propsDefaultsOverride) {
                            item.put("default", propsDefaultsOverride[k])
                            seenKeys.add(k)
                        }
                    }
                    for ((k, v) in propsDefaultsOverride) {
                        if (k !in seenKeys) {
                            propsNode.put(JSONObject().apply {
                                put("key", k)
                                put("label", humanizeKey(k))
                                put("type", if (HEX_COLOR_REGEX.matches(v)) "color" else "text")
                                put("default", v)
                            })
                        }
                    }
                }
                is JSONObject -> {
                    for ((k, v) in propsDefaultsOverride) {
                        val existing = propsNode.opt(k)
                        if (existing is JSONObject) {
                            existing.put("default", v)
                        } else {
                            val typedVal: Any = when {
                                v.equals("true", true) -> true
                                v.equals("false", true) -> false
                                v.toDoubleOrNull() != null && !HEX_COLOR_REGEX.matches(v) -> v.toDouble()
                                else -> v
                            }
                            propsNode.put(k, typedVal)
                        }
                    }
                }
            }
        }
        if (cues != null) {
            val usesTopLevelSfxCues = json.has("sfxCues") && !json.has("audio")
            if (usesTopLevelSfxCues) {
                val sfxArr = JSONArray()
                cues.forEach { cue ->
                    sfxArr.put(JSONObject().apply {
                        put("atSeconds", (kotlin.math.round(cue.atSeconds * 100.0) / 100.0))
                        put("cue", app.codetovideo.studio.render.SfxCatalog.resolveAlias(cue.sfx))
                        put("intensity", (kotlin.math.round(cue.gain * 100.0) / 100.0))
                    })
                }
                json.put("sfxCues", sfxArr)
            } else {
                val audioObj = json.optJSONObject("audio") ?: JSONObject().apply {
                    put("ambience", "none")
                    put("ambienceVolume", 0.18)
                }
                val arr = JSONArray()
                cues.forEach { cue ->
                    arr.put(JSONObject().apply {
                        if (cue.atProgress != null) {
                            put("p", (kotlin.math.round(cue.atProgress * 1000.0) / 1000.0))
                        } else {
                            put("at", (kotlin.math.round(cue.atSeconds * 100.0) / 100.0))
                        }
                        put("sfx", app.codetovideo.studio.render.SfxCatalog.resolveAlias(cue.sfx))
                        put("gain", (kotlin.math.round(cue.gain * 100.0) / 100.0))
                        if (kotlin.math.abs(cue.pitch - 1.0f) > 0.01f) {
                            put("pitch", (kotlin.math.round(cue.pitch * 100.0) / 100.0))
                        }
                        if (kotlin.math.abs(cue.pan) > 0.01f) {
                            put("pan", (kotlin.math.round(cue.pan * 100.0) / 100.0))
                        }
                        if (cue.reverb != "room" && cue.reverb.isNotBlank()) {
                            put("reverb", cue.reverb)
                        }
                    })
                }
                audioObj.put("cues", arr)
                json.put("audio", audioObj)
            }
        }
        if (subtitles != null) {
            json.put("subtitles", subtitles.toJson())
        }
        val block = "$OPEN\n${json.toString(2)}\n$CLOSE"
        return if (extracted != null) {
            val r = extracted.first
            source.substring(0, r.first) + block + source.substring(r.last + 1)
        } else {
            "$block\n\n$source"
        }
    }

    /**
     * Resolves synced project name whenever /*<studio-meta>*/ title is present and non-default.
     */
    fun resolveSyncedTitle(source: String, fallbackName: String): String {
        val parsed = runCatching { parse(source) }.getOrNull() ?: return fallbackName
        val candidate = parsed.title.trim()
        return if (candidate.isNotEmpty() && !candidate.equals("Untitled Motion", ignoreCase = true)) {
            candidate.take(80)
        } else {
            val compMeta = ScriptAutoSanitizer.extractRemotionCompositionMeta(source)
            if (compMeta?.id != null && compMeta.id.isNotBlank()) {
                compMeta.id.take(80)
            } else {
                fallbackName
            }
        }
    }
}

data class RemotionCompositionMeta(
    val id: String? = null,
    val durationInFrames: Int? = null,
    val fps: Int? = null,
    val width: Int? = null,
    val height: Int? = null
) {
    fun durationSeconds(): Int? {
        val f = durationInFrames ?: return null
        val r = (fps ?: 30).coerceAtLeast(1)
        return kotlin.math.ceil(f.toDouble() / r.toDouble()).toInt().coerceIn(1, ProjectMetadataParser.MAX_DURATION_SECONDS)
    }

    fun aspectRatio(): String? {
        val w = width ?: return null
        val h = height ?: return null
        if (w <= 0 || h <= 0) return null
        val ratio = w.toDouble() / h.toDouble()
        return when {
            kotlin.math.abs(ratio - 9.0 / 16.0) < 0.08 -> "9:16"
            kotlin.math.abs(ratio - 16.0 / 9.0) < 0.08 -> "16:9"
            kotlin.math.abs(ratio - 1.0) < 0.08 -> "1:1"
            kotlin.math.abs(ratio - 4.0 / 5.0) < 0.08 -> "4:5"
            w < h -> "9:16"
            w > h -> "16:9"
            else -> "1:1"
        }
    }
}

data class AutoFixResult(
    val code: String,
    val changed: Boolean,
    val fixesApplied: List<String>
)

/**
 * v6.0 Auto-Sanitizer Pre-Processor, OmniRouter Mode Detector & Stage-1 Instant Offline Auto-Fix (<50ms).
 */
object ScriptAutoSanitizer {
    private val FENCE_BLOCK_REGEX = Regex(
        """```(?:tsx|jsx|typescript|ts|javascript|js|html|glsl|shader|react|remotion)?\s*\n([\s\S]*?)```""",
        RegexOption.IGNORE_CASE
    )
    private val LEADING_FENCE_REGEX = Regex("""^\s*```[A-Za-z0-9_-]*\s*\n?""")
    private val TRAILING_FENCE_REGEX = Regex("""\n?\s*```\s*$""")

    /**
     * Automatically strips markdown code fences (```tsx, ```js, ```html) and stray AI prose outside fences.
     */
    fun sanitizeSourceCode(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return raw

        // Case 1: Contains one or more ```...``` blocks with prose outside or wrapping the whole file
        if (trimmed.contains("```")) {
            val blocks = FENCE_BLOCK_REGEX.findAll(trimmed).toList()
            if (blocks.size == 1) {
                val candidate = blocks[0].groupValues[1].trim()
                if (candidate.length >= 16) {
                    // Check if a /*<studio-meta>*/ block was placed outside the fence
                    val metaOutside = if (!candidate.contains("<studio-meta>") && trimmed.contains("<studio-meta>")) {
                        val mStart = trimmed.indexOf("/*<studio-meta>")
                        val mEnd = trimmed.indexOf("</studio-meta>*/")
                        if (mStart >= 0 && mEnd > mStart) trimmed.substring(mStart, mEnd + "</studio-meta>*/".length) + "\n\n" else ""
                    } else ""
                    return metaOutside + candidate
                }
            } else if (blocks.size > 1) {
                // Pick the largest code block (or merge if one is studio-meta and one is code)
                val largest = blocks.maxByOrNull { it.groupValues[1].length }?.groupValues?.get(1)?.trim() ?: ""
                if (largest.length >= 24) return largest
            }
            // Fallback: strip leading/trailing ``` lines directly
            var stripped = trimmed.replace(LEADING_FENCE_REGEX, "").replace(TRAILING_FENCE_REGEX, "")
            if (stripped != trimmed) return stripped.trim()
        }
        return raw
    }

    /**
     * Detects the intrinsic runtime mode of the script based purely on its syntax and structure
     * (ignoring any manual user mode override).
     * Modes: remotion-native | html-sandbox | web-creative | p5-native | glsl-shader | studio-v6
     */
    fun detectIntrinsicRuntimeMode(rawSource: String): String {
        val src = sanitizeSourceCode(rawSource).trim()
        if (src.isEmpty()) return "studio-v6"

        // Strip leading comments (including /*<studio-meta>*/) to inspect the first structural token
        val withoutComments = src
            .replace(Regex("""/\*[\s\S]*?\*/"""), "")
            .replace(Regex("""^\s*//.*$""", RegexOption.MULTILINE), "")
            .trim()

        // 1. HTML / SVG / CSS Document mode
        val startsWithHtmlOrSvg =
            src.startsWith("<!DOCTYPE", ignoreCase = true) ||
                src.startsWith("<html", ignoreCase = true) ||
                src.startsWith("<svg", ignoreCase = true) ||
                withoutComments.startsWith("<!DOCTYPE", ignoreCase = true) ||
                withoutComments.startsWith("<html", ignoreCase = true) ||
                withoutComments.startsWith("<svg", ignoreCase = true) ||
                (withoutComments.startsWith("<style", ignoreCase = true) && withoutComments.contains("</style>", ignoreCase = true)) ||
                (withoutComments.startsWith("<div", ignoreCase = true) && !withoutComments.contains("import ") && !withoutComments.contains("export "))
        if (startsWithHtmlOrSvg) {
            return "html-sandbox"
        }

        // 2. GLSL Shadertoy mode
        if (
            Regex("""\bvoid\s+mainImage\s*\(\s*out\s+vec4\b""").containsMatchIn(src) ||
            (Regex("""\bvoid\s+main\s*\(\s*\)""").containsMatchIn(src) && (src.contains("gl_FragColor") || src.contains("fragColor")) && !src.contains("function "))
        ) {
            return "glsl-shader"
        }

        // 3. Real Remotion React / TSX / JSX mode
        val hasRemotionImport = Regex("""from\s+['"](?:remotion|@remotion/|react|lucide-react)['"]""").containsMatchIn(src) ||
            Regex("""require\s*\(\s*['"](?:remotion|@remotion/|react)['"]\s*\)""").containsMatchIn(src)
        val hasJsxTags = Regex("""<(?:AbsoluteFill|Sequence|Series|TransitionSeries|Composition|Loop|Freeze|Img)\b""").containsMatchIn(src) ||
            (Regex("""export\s+(?:default\s+|const\s+|function\s+)""").containsMatchIn(src) && Regex("""<[A-Za-z][A-Za-z0-9.]*[\s/>]""").containsMatchIn(src)) ||
            Regex("""\buseCurrentFrame\s*\(""").containsMatchIn(src)
        if (hasRemotionImport || hasJsxTags) {
            return "remotion-native"
        }

        // 4. p5.js Sketch mode
        val hasP5Setup = Regex("""\bfunction\s+setup\s*\(\s*\)""").containsMatchIn(src) &&
            Regex("""\b(?:createCanvas|background|fill|stroke|noStroke|circle|rect|ellipse|noiseSeed)\s*\(""").containsMatchIn(src) &&
            !src.contains("ctx.")
        val hasInstanceP5 = Regex("""\bnew\s+p5\s*\(""").containsMatchIn(src)
        if (hasP5Setup || hasInstanceP5) {
            return "p5-native"
        }

        // 5. Vanilla Three.js / GSAP / Web Creative mode
        val hasRawThree = Regex("""\bnew\s+THREE\.(?:Scene|WebGLRenderer|PerspectiveCamera|Mesh)\b""").containsMatchIn(src) &&
            !src.contains("studio3D.") && !src.contains("g3d.")
        val hasGsap = Regex("""\bgsap\.(?:to|from|fromTo|timeline)\s*\(""").containsMatchIn(src)
        if (hasRawThree || hasGsap) {
            return "web-creative"
        }

        // 6. Default: Studio Native v1.1 - v7.0
        return "studio-v6"
    }

    /**
     * Checks whether a manual explicitOverride conflicts with the script's intrinsic syntax.
     */
    fun isRuntimeModeMismatch(rawSource: String, explicitOverride: String): Boolean {
        val cleanExplicit = explicitOverride.trim()
        if (cleanExplicit.isEmpty() || cleanExplicit == "auto" || cleanExplicit !in RUNTIME_MODES) {
            return false
        }
        val trimmed = sanitizeSourceCode(rawSource).trim()
        if (trimmed.isEmpty()) return false
        val intrinsic = detectIntrinsicRuntimeMode(trimmed)
        if (cleanExplicit == intrinsic) return false

        // web-creative and studio-v6 can share canvas/Three.js helpers, unless explicit is html-sandbox/glsl/p5/remotion
        if ((cleanExplicit == "web-creative" && intrinsic == "studio-v6") ||
            (cleanExplicit == "studio-v6" && intrinsic == "web-creative")
        ) {
            return false
        }
        return true
    }

    fun modeDisplayName(mode: String, uses3d: Boolean = false): String = when (mode) {
        "remotion-native" -> "Remotion TSX"
        "html-sandbox" -> "HTML/CSS/SVG"
        "web-creative" -> "Three/GSAP"
        "p5-native" -> "p5.js"
        "glsl-shader" -> "GLSL Shader"
        else -> if (uses3d) "Studio 3D" else "Studio JS"
    }

    /**
     * Detects which of the 6 Omni-Engine runtime modes matches the given script source.
     * Modes: remotion-native | html-sandbox | web-creative | p5-native | glsl-shader | studio-v6
     */
    fun detectRuntimeMode(rawSource: String, explicitOverride: String = "auto"): String {
        if (explicitOverride.isNotBlank() && explicitOverride != "auto" && explicitOverride in RUNTIME_MODES) {
            return explicitOverride
        }
        return detectIntrinsicRuntimeMode(rawSource)
    }

    /**
     * Extracts durationInFrames, fps, width, height, and id from <Composition ... /> in Remotion TSX scripts.
     */
    fun extractRemotionCompositionMeta(source: String): RemotionCompositionMeta? {
        val compMatch = Regex("""<Composition\b([\s\S]*?)/?>""").find(source)
        val target = compMatch?.groupValues?.get(1) ?: source
        val id = Regex("""\bid\s*=\s*["']([^"']+)["']""").find(target)?.groupValues?.get(1)
        val durFrames = Regex("""\bdurationInFrames\s*=\s*\{\s*(\d+)\s*\}""").find(target)?.groupValues?.get(1)?.toIntOrNull()
        val fps = Regex("""\bfps\s*=\s*\{\s*(\d+)\s*\}""").find(target)?.groupValues?.get(1)?.toIntOrNull()
        val width = Regex("""\bwidth\s*=\s*\{\s*(\d+)\s*\}""").find(target)?.groupValues?.get(1)?.toIntOrNull()
        val height = Regex("""\bheight\s*=\s*\{\s*(\d+)\s*\}""").find(target)?.groupValues?.get(1)?.toIntOrNull()
        if (id == null && durFrames == null && fps == null && width == null && height == null) return null
        return RemotionCompositionMeta(
            id = id,
            durationInFrames = durFrames,
            fps = fps,
            width = width,
            height = height
        )
    }

    /**
     * Stage 1 Instant Offline Auto-Fix (<50ms):
     * - Strips markdown code fences (```tsx, ```js, ```html) and leading/trailing AI chat prose
     * - Replaces smart quotes (“ ” ‘ ’) with ASCII quotes
     * - Fixes missing export/entry in Remotion TSX or uninvoked render() function
     * - Repairs unbalanced trailing braces/parens if truncated by 1-2 tokens
     */
    fun instantOfflineAutoFix(rawSource: String): AutoFixResult {
        val fixes = mutableListOf<String>()
        var code = rawSource

        // 1. Strip markdown code fences & stray chat text
        val sanitized = sanitizeSourceCode(code)
        if (sanitized != code) {
            code = sanitized
            fixes += "Membersihkan fence markdown (```)"
        }

        // 2. Strip leading conversational lines before import/meta/doctype/code
        val lines = code.lines()
        val firstCodeLineIdx = lines.indexOfFirst { ln ->
            val t = ln.trim()
            t.isEmpty() ||
                t.startsWith("/*") ||
                t.startsWith("//") ||
                t.startsWith("import ") ||
                t.startsWith("export ") ||
                t.startsWith("const ") ||
                t.startsWith("let ") ||
                t.startsWith("var ") ||
                t.startsWith("function ") ||
                t.startsWith("<!DOCTYPE", ignoreCase = true) ||
                t.startsWith("<html", ignoreCase = true) ||
                t.startsWith("<style", ignoreCase = true) ||
                t.startsWith("<div", ignoreCase = true) ||
                t.startsWith("<svg", ignoreCase = true) ||
                t.startsWith("ctx.") ||
                t.startsWith("ui.") ||
                t.startsWith("dkv.") ||
                t.startsWith("studio3D.") ||
                t.startsWith("rm.") ||
                t.startsWith("void ") ||
                t.startsWith("#version") ||
                t.startsWith("precision ") ||
                t.startsWith("uniform ")
        }
        if (firstCodeLineIdx > 0) {
            code = lines.drop(firstCodeLineIdx).joinToString("\n")
            fixes += "Menghapus teks pengantar AI di awal kode"
        }

        // 3. Normalize typographical smart quotes outside strings if accidentally pasted
        if (code.contains('\u201C') || code.contains('\u201D') || code.contains('\u2018') || code.contains('\u2019')) {
            code = code
                .replace('\u201C', '"')
                .replace('\u201D', '"')
                .replace('\u2018', '\'')
                .replace('\u2019', '\'')
            fixes += "Menormalisasi tanda kutip tipografi ke ASCII"
        }

        // 4. Remotion v8.0 Offline Auto-Fix: <OffthreadVideo> -> <Video>, @remotion/media -> remotion, forbidden imports
        val mode = detectIntrinsicRuntimeMode(code)
        if (mode == "remotion-native") {
            if (code.contains("OffthreadVideo")) {
                code = code
                    .replace(Regex("""<\s*OffthreadVideo\b"""), "<Video")
                    .replace(Regex("""</\s*OffthreadVideo\s*>"""), "</Video>")
                    .replace(Regex("""\bOffthreadVideo\b"""), "Video")
                fixes += "Mengubah <OffthreadVideo> menjadi <Video> (kompatibel 100% offline)"
            }
            if (code.contains("@remotion/media")) {
                code = code.replace(Regex("""['"]@remotion/media['"]"""), "'remotion'")
                fixes += "Mengalihkan import '@remotion/media' ke paket 'remotion' offline"
            }
            val forbiddenImportLineRegex = Regex("""^\s*import\s+[\s\S]*?from\s+['"](?:zod|@remotion/fonts|@remotion/effects|@remotion/lottie|@remotion/gif)['"]\s*;?\s*$""", RegexOption.MULTILINE)
            if (forbiddenImportLineRegex.containsMatchIn(code)) {
                code = code.replace(forbiddenImportLineRegex, "// [Auto-Fix Offline v8.0] Import paket non-offline dihapus")
                fixes += "Menghapus import paket non-offline (zod/@remotion/fonts/@remotion/effects)"
            }

            val hasExport = Regex("""\bexport\s+default\b""").containsMatchIn(code) ||
                Regex("""\bexport\s+(?:const|function)\s+[A-Z]""").containsMatchIn(code) ||
                Regex("""\bregisterRoot\s*\(""").containsMatchIn(code)
            if (!hasExport) {
                val compMatch = Regex("""\b(?:const|function)\s+([A-Z][A-Za-z0-9_]*)\b""").findAll(code).lastOrNull()
                if (compMatch != null) {
                    val compName = compMatch.groupValues[1]
                    code = "$code\nexport default $compName;\n"
                    fixes += "Menambahkan 'export default $compName;' otomatis"
                }
            }
        }

        // 5. Auto-close minor missing closing brace/paren at end of script (1-3 levels)
        if (mode == "studio-v6" || mode == "remotion-native" || mode == "web-creative" || mode == "p5-native") {
            val report = ScriptHealthValidator.validate(code, mode)
            val braceIssue = report.issues.firstOrNull { it.message.contains("Kurung kurawal") }
            if (braceIssue != null) {
                val diffMatch = Regex("""selisih (-?\d+)""").find(braceIssue.message)
                val diff = diffMatch?.groupValues?.get(1)?.toIntOrNull() ?: 0
                if (diff in 1..3) {
                    code = code.trimEnd() + "\n" + "}".repeat(diff) + "\n"
                    fixes += "Menutup $diff kurung kurawal '}' yang terpotong"
                }
            }
        }

        return AutoFixResult(
            code = code,
            changed = fixes.isNotEmpty() && code != rawSource,
            fixesApplied = fixes
        )
    }
}

enum class HealthSeverity { OK, WARNING, ERROR }

data class ScriptHealthIssue(
    val severity: HealthSeverity,
    val message: String,
    val line: Int? = null
) {
    val lineNumber: Int? get() = line
    val title: String
        get() = when (severity) {
            HealthSeverity.ERROR -> "Error Sintaks"
            HealthSeverity.WARNING -> "Peringatan"
            HealthSeverity.OK -> "Info"
        }
    val detail: String get() = message
}

data class ScriptHealthReport(
    val status: HealthSeverity,
    val issues: List<ScriptHealthIssue>,
    val uses3d: Boolean,
    val lineCount: Int,
    val charCount: Int,
    val detectedMode: String = "studio-v6",
    val intrinsicMode: String = detectedMode,
    val isModeMismatch: Boolean = false
) {
    val hasErrors: Boolean get() = status == HealthSeverity.ERROR
    val hasWarnings: Boolean get() = status == HealthSeverity.WARNING
    val isHealthy: Boolean get() = status == HealthSeverity.OK
    val modeShortLabel: String
        get() = when (detectedMode) {
            "remotion-native" -> "Remotion TSX"
            "html-sandbox" -> "HTML/CSS/SVG"
            "web-creative" -> "Three/GSAP"
            "p5-native" -> "p5.js"
            "glsl-shader" -> "GLSL Shader"
            else -> if (uses3d) "Studio 3D" else "Studio 2D"
        }
    val intrinsicShortLabel: String
        get() = ScriptAutoSanitizer.modeDisplayName(intrinsicMode, uses3d)
    val summaryLabel: String
        get() = when {
            status == HealthSeverity.ERROR -> "${issues.count { it.severity == HealthSeverity.ERROR }} Error Sintaks"
            isModeMismatch -> "Mode Tidak Cocok — Skrip ini format $intrinsicShortLabel"
            status == HealthSeverity.WARNING -> "${issues.size} Peringatan • $modeShortLabel"
            else -> "Skrip Sehat • $modeShortLabel"
        }
}

object ScriptHealthValidator {
    private val DRAW_CALL_REGEX = Regex("""\b(ctx|ui|rm|fx|dkv|studio3D|g3d|d3|assets|world2D|rig2D|online)\s*\.""")
    private val NETWORK_API_REGEX = Regex("""\b(fetch|XMLHttpRequest|WebSocket)\b""")
    private val STUDIO_V6_DOM_API_REGEX = Regex("""\b(window|document|setTimeout|setInterval|requestAnimationFrame)\s*\.""")
    private val HTML_TAG_REGEX = Regex("""<\s*(?:!DOCTYPE|html|head|body|style|svg|div|section|main|canvas|span|p|h[1-6])\b""", RegexOption.IGNORE_CASE)
    private val REMOTION_IMPORT_REGEX = Regex("""(?:import\s+[\s\S]*?\bfrom\s+|require\s*\(\s*)['"]([^'"]+)['"]""")

    private val ALLOWED_REMOTION_PACKAGES = setOf(
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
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
        "lucide-react",
        "three"
    )

    fun validate(rawSource: String, explicitMode: String = "auto"): ScriptHealthReport {
        val source = ScriptAutoSanitizer.sanitizeSourceCode(rawSource)
        val trimmed = source.trim()
        val lineCount = if (source.isEmpty()) 0 else source.count { it == '\n' } + 1
        val charCount = source.length
        val issues = mutableListOf<ScriptHealthIssue>()
        val intrinsicMode = ScriptAutoSanitizer.detectIntrinsicRuntimeMode(source)
        val detectedMode = ScriptAutoSanitizer.detectRuntimeMode(source, explicitMode)
        val isModeMismatch = ScriptAutoSanitizer.isRuntimeModeMismatch(source, explicitMode)

        if (trimmed.isEmpty()) {
            return ScriptHealthReport(
                status = HealthSeverity.ERROR,
                issues = listOf(ScriptHealthIssue(HealthSeverity.ERROR, "Kode skrip masih kosong. Tempel kode animasi atau pilih template.", 1)),
                uses3d = false,
                lineCount = lineCount,
                charCount = charCount,
                detectedMode = detectedMode,
                intrinsicMode = intrinsicMode,
                isModeMismatch = false
            )
        }

        if (charCount > ProjectMetadataParser.MAX_SOURCE_CHARS) {
            issues += ScriptHealthIssue(HealthSeverity.ERROR, "Ukuran kode melebihi batas 512 KiB.")
        }

        // 1. Validate /*<studio-meta>*/ block if present
        if (source.contains("<studio-meta>", ignoreCase = true)) {
            runCatching { ProjectMetadataParser.parse(source) }.onFailure { err ->
                issues += ScriptHealthIssue(HealthSeverity.ERROR, err.message ?: "Blok /*<studio-meta>*/ tidak valid.", 1)
            }
        }

        val preliminaryUses3d = source.contains("studio3D.") || source.contains("g3d.") || source.contains("THREE.") || intrinsicMode == "glsl-shader"
        if (isModeMismatch) {
            val intrinsicLabel = ScriptAutoSanitizer.modeDisplayName(intrinsicMode, preliminaryUses3d)
            val explicitLabel = ScriptAutoSanitizer.modeDisplayName(detectedMode, preliminaryUses3d)
            issues += ScriptHealthIssue(
                severity = HealthSeverity.WARNING,
                message = "Mode Tidak Cocok — Skrip ini format $intrinsicLabel, tetapi mode manual '$explicitLabel' sedang dipilih. Ketuk 'Pindah ke Auto (Studio)' atau engine akan otomatis menyesuaikan ke $intrinsicLabel.",
                line = 1
            )
        }

        // HTML/SVG Sandbox mode has its own tag structure rather than JS bracket balance (ONLY when truly an HTML/SVG script)
        if (intrinsicMode == "html-sandbox" && !isModeMismatch) {
            if (!HTML_TAG_REGEX.containsMatchIn(source)) {
                issues += ScriptHealthIssue(
                    HealthSeverity.WARNING,
                    "Tag HTML/SVG (<svg>, <div>, <style>, <!DOCTYPE html>) tidak ditemukan.",
                    1
                )
            }
            val status = when {
                issues.any { it.severity == HealthSeverity.ERROR } -> HealthSeverity.ERROR
                issues.any { it.severity == HealthSeverity.WARNING } -> HealthSeverity.WARNING
                else -> HealthSeverity.OK
            }
            return ScriptHealthReport(
                status = status,
                issues = issues,
                uses3d = source.contains("THREE.") || source.contains("webgl", ignoreCase = true),
                lineCount = lineCount,
                charCount = charCount,
                detectedMode = detectedMode,
                intrinsicMode = intrinsicMode,
                isModeMismatch = false
            )
        }

        // 2. Scan balanced brackets outside strings/comments
        var braces = 0
        var parens = 0
        var brackets = 0
        var inSingle = false
        var inDouble = false
        var inTemplate = false
        var inLineComment = false
        var inBlockComment = false
        var escape = false
        var curLine = 1
        var firstNegativeLine: Int? = null

        val codeWithoutComments = StringBuilder(source.length)
        var i = 0
        while (i < source.length) {
            val ch = source[i]
            val next = if (i + 1 < source.length) source[i + 1] else '\u0000'
            if (ch == '\n') {
                curLine++
                inLineComment = false
                codeWithoutComments.append('\n')
                i++
                continue
            }
            if (inLineComment) { i++; continue }
            if (inBlockComment) {
                if (ch == '*' && next == '/') { inBlockComment = false; i += 2; continue }
                i++; continue
            }
            if (escape) { escape = false; i++; continue }
            if (inSingle) {
                if (ch == '\\') escape = true else if (ch == '\'') inSingle = false
                i++; continue
            }
            if (inDouble) {
                if (ch == '\\') escape = true else if (ch == '"') inDouble = false
                i++; continue
            }
            if (inTemplate) {
                if (ch == '\\') escape = true else if (ch == '`') inTemplate = false
                i++; continue
            }

            if (ch == '/' && next == '/') { inLineComment = true; i += 2; continue }
            if (ch == '/' && next == '*') { inBlockComment = true; i += 2; continue }
            // In JSX/TSX mode, an apostrophe inside JSX text (e.g. <div>Director's Cut</div>) is not a JS string literal.
            if (ch == '\'' && intrinsicMode != "remotion-native") { inSingle = true; i++; continue }
            if (ch == '"') { inDouble = true; i++; continue }
            if (ch == '`') { inTemplate = true; i++; continue }

            codeWithoutComments.append(ch)
            when (ch) {
                '{' -> braces++
                '}' -> { braces--; if (braces < 0 && firstNegativeLine == null) firstNegativeLine = curLine }
                '(' -> parens++
                ')' -> { parens--; if (parens < 0 && firstNegativeLine == null) firstNegativeLine = curLine }
                '[' -> brackets++
                ']' -> { brackets--; if (brackets < 0 && firstNegativeLine == null) firstNegativeLine = curLine }
            }
            i++
        }

        if (braces != 0) {
            issues += ScriptHealthIssue(HealthSeverity.ERROR, "Kurung kurawal { } tidak seimbang (selisih $braces).", firstNegativeLine ?: lineCount)
        }
        if (parens != 0) {
            issues += ScriptHealthIssue(HealthSeverity.ERROR, "Tanda kurung ( ) tidak seimbang (selisih $parens).", firstNegativeLine ?: lineCount)
        }
        if (brackets != 0) {
            issues += ScriptHealthIssue(HealthSeverity.ERROR, "Kurung siku [ ] tidak seimbang (selisih $brackets).", firstNegativeLine ?: lineCount)
        }

        val cleanCode = codeWithoutComments.toString()
        val uses3d = cleanCode.contains("studio3D.") || cleanCode.contains("g3d.") || cleanCode.contains("THREE.") || intrinsicMode == "glsl-shader"

        // 3. Remotion v8.0 Offline Package Allowlist & Forbidden-Import Diagnostic Guard
        if (intrinsicMode == "remotion-native") {
            for (m in REMOTION_IMPORT_REGEX.findAll(source)) {
                val pkg = m.groupValues[1].trim()
                val ln = source.substring(0, m.range.first).count { it == '\n' } + 1
                val isAllowed = pkg in ALLOWED_REMOTION_PACKAGES || pkg.startsWith("@remotion/google-fonts/")
                if (!isAllowed) {
                    val explanation = when {
                        pkg == "zod" -> "Import 'zod' tidak didukung di Mode Offline v8.0. Gunakan plain TypeScript interface & default props di MainVideo(props)."
                        pkg == "@remotion/media" -> "Import '@remotion/media' tidak didukung di Mode Offline v8.0. Gunakan <Video>, <Img>, atau <Audio> dari paket 'remotion' (ketuk 'Perbaiki Otomatis')."
                        pkg == "@remotion/fonts" -> "Import '@remotion/fonts' tidak diperlukan; font offline ('Plus Jakarta Sans', 'Inter', 'Playfair Display', 'Instrument Serif', 'JetBrains Mono') sudah aktif otomatis."
                        pkg == "@remotion/effects" -> "Import '@remotion/effects' tidak tersedia offline; gunakan '@remotion/transitions' atau filter CSS/SVG."
                        pkg.startsWith("./") || pkg.startsWith("../") -> "Relative import '$pkg' dilarang. Gabungkan seluruh komponen ke dalam satu file TSX mandiri (Single-File)."
                        pkg.startsWith("http://") || pkg.startsWith("https://") -> "Import URL eksternal '$pkg' dilarang karena engine berjalan 100% offline."
                        else -> "Paket '$pkg' tidak ada di Allowlist Offline v8.0. Gunakan: react, remotion, @remotion/transitions, @remotion/shapes, @remotion/paths, @remotion/noise, lucide-react, atau three."
                    }
                    issues += ScriptHealthIssue(HealthSeverity.ERROR, explanation, ln)
                }
            }
        }

        if (intrinsicMode == "studio-v6" && !DRAW_CALL_REGEX.containsMatchIn(cleanCode)) {
            issues += ScriptHealthIssue(HealthSeverity.WARNING, "Tidak terdeteksi panggilan gambar ke ctx / dkv / ui / rm / studio3D — layar bisa kosong.")
        }

        val netBlocked = NETWORK_API_REGEX.find(cleanCode)
        if (netBlocked != null) {
            val idx = netBlocked.range.first
            val ln = cleanCode.substring(0, idx).count { it == '\n' } + 1
            issues += ScriptHealthIssue(HealthSeverity.WARNING, "API jaringan '${netBlocked.value}' diblokir karena runtime berjalan 100% offline.", ln)
        }

        if (intrinsicMode == "studio-v6") {
            val blockedDom = STUDIO_V6_DOM_API_REGEX.find(cleanCode)
            if (blockedDom != null) {
                val idx = blockedDom.range.first
                val ln = cleanCode.substring(0, idx).count { it == '\n' } + 1
                issues += ScriptHealthIssue(HealthSeverity.WARNING, "Hindari '${blockedDom.value}' di mode Studio Native; gunakan API kanvas deterministik.", ln)
            }
        }

        val status = when {
            issues.any { it.severity == HealthSeverity.ERROR } -> HealthSeverity.ERROR
            issues.any { it.severity == HealthSeverity.WARNING } -> HealthSeverity.WARNING
            else -> HealthSeverity.OK
        }
        return ScriptHealthReport(
            status = status,
            issues = issues,
            uses3d = uses3d,
            lineCount = lineCount,
            charCount = charCount,
            detectedMode = detectedMode,
            intrinsicMode = intrinsicMode,
            isModeMismatch = isModeMismatch
        )
    }
}



