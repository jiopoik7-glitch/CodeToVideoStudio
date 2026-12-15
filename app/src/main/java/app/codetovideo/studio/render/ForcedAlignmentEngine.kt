package app.codetovideo.studio.render

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.text.Normalizer
import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * CodeToVideo Studio v12.0 (Phase 4) — Offline Word-Level Alignment Pipeline & `wordTimestamps.json`.
 *
 * CRITICAL ACCURACY DISCLOSURE:
 * - No offline neural acoustic / phoneme forced-alignment model is bundled in this APK
 *   ([BUNDLED_ACOUSTIC_MODEL_AVAILABLE] = false).
 * - Consequently, local alignment uses [AlignmentMethod.TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT],
 *   combining short-time RMS energy, adaptive noise-floor estimation, voiced-region VAD,
 *   pause segmentation, syllabic energy onsets, and syllable-weighted token allocation.
 * - [AlignmentMethod.TRUE_FORCED_ALIGNMENT] is NEVER claimed unless an actual acoustic aligner
 *   is bundled and verified.
 */
enum class AlignmentMethod(val wireName: String) {
    TRUE_FORCED_ALIGNMENT("TRUE_FORCED_ALIGNMENT"),
    TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT("TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT"),
    SPEECH_RECOGNITION_THEN_ALIGNMENT("SPEECH_RECOGNITION_THEN_ALIGNMENT");

    companion object {
        fun fromWireName(raw: String?): AlignmentMethod? =
            entries.firstOrNull { it.wireName.equals(raw?.trim(), ignoreCase = true) }
    }
}

enum class AlignmentStatus(val wireName: String) {
    READY("READY"),
    READY_WITH_LOW_CONFIDENCE("READY_WITH_LOW_CONFIDENCE"),
    NEEDS_TRANSCRIPT_OR_PROVIDER("NEEDS_TRANSCRIPT_OR_PROVIDER"),
    PROCESSING("PROCESSING"),
    FAILED("FAILED");

    companion object {
        fun fromWireName(raw: String?): AlignmentStatus? =
            entries.firstOrNull { it.wireName.equals(raw?.trim(), ignoreCase = true) }
    }
}

enum class TranscriptSource(val wireName: String) {
    USER_SCRIPT("USER_SCRIPT"),
    ON_DEVICE_RECOGNITION("ON_DEVICE_RECOGNITION"),
    BYOK_PROVIDER("BYOK_PROVIDER");

    companion object {
        fun fromWireName(raw: String?): TranscriptSource? =
            entries.firstOrNull { it.wireName.equals(raw?.trim(), ignoreCase = true) }
    }
}

data class DecodedAudioPcm(
    val sampleRate: Int,
    val channels: Int,
    val monoSamples: FloatArray,
    val interleavedSamples: FloatArray,
    val formatLabel: String = "PCM"
) {
    val frameCount: Int get() = monoSamples.size
    val durationSec: Double get() = if (sampleRate > 0) frameCount.toDouble() / sampleRate.toDouble() else 0.0
}

data class TranscriptToken(
    val index: Int,
    val originalWord: String,
    val normalized: String,
    val punctuation: String,
    val syllableWeight: Double,
    val hasPausePunctuationAfter: Boolean
)

data class WordTimestampEntry(
    val index: Int,
    val word: String,
    val normalized: String,
    val punctuation: String = "",
    val startSec: Double,
    val endSec: Double,
    val confidence: Double,
    val confidenceType: String = CONFIDENCE_TYPE_HEURISTIC,
    val method: String = METHOD_ENERGY_BOUNDARY_ESTIMATE,
    val manualOverride: Boolean = false,
    val uncertain: Boolean = false
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("index", index)
        put("word", word)
        put("normalized", normalized)
        put("punctuation", punctuation)
        put("startSec", roundSec(startSec))
        put("endSec", roundSec(endSec))
        put("confidence", roundConf(confidence))
        put("confidenceType", confidenceType)
        put("method", method)
        put("manualOverride", manualOverride)
        put("uncertain", uncertain)
    }

    companion object {
        const val CONFIDENCE_TYPE_HEURISTIC = "HEURISTIC"
        const val CONFIDENCE_TYPE_PROVIDER = "PROVIDER_REPORTED"
        const val CONFIDENCE_TYPE_ON_DEVICE = "ON_DEVICE_RECOGNIZER"
        const val CONFIDENCE_TYPE_MANUAL = "MANUAL"

        const val METHOD_ENERGY_BOUNDARY_ESTIMATE = "ENERGY_BOUNDARY_ESTIMATE"
        const val METHOD_DURATION_DISTRIBUTION_FALLBACK = "DURATION_DISTRIBUTION_FALLBACK"
        const val METHOD_BYOK_PROVIDER_WORD_TIMING = "BYOK_PROVIDER_WORD_TIMING"
        const val METHOD_ON_DEVICE_RECOGNIZER = "ON_DEVICE_RECOGNIZER"
        const val METHOD_MANUAL_USER_OVERRIDE = "MANUAL_USER_OVERRIDE"

        private fun roundSec(v: Double): Double = (v * 10_000.0).roundToInt() / 10_000.0
        private fun roundConf(v: Double): Double = (v.coerceIn(0.0, 1.0) * 1000.0).roundToInt() / 1000.0

        fun fromJson(obj: JSONObject): WordTimestampEntry = WordTimestampEntry(
            index = obj.optInt("index", -1),
            word = obj.optString("word", ""),
            normalized = obj.optString("normalized", ""),
            punctuation = obj.optString("punctuation", ""),
            startSec = obj.optDouble("startSec", Double.NaN),
            endSec = obj.optDouble("endSec", Double.NaN),
            confidence = obj.optDouble("confidence", Double.NaN),
            confidenceType = obj.optString("confidenceType", CONFIDENCE_TYPE_HEURISTIC),
            method = obj.optString("method", METHOD_ENERGY_BOUNDARY_ESTIMATE),
            manualOverride = obj.optBoolean("manualOverride", false),
            uncertain = obj.optBoolean("uncertain", false)
        )
    }
}

data class WordTimestampsMetadata(
    val modelId: String? = null,
    val modelVersion: String? = null,
    val alignmentParameters: Map<String, Any> = emptyMap(),
    val warnings: List<String> = emptyList(),
    val bundledAcousticModelAvailable: Boolean = ForcedAlignmentEngine.BUNDLED_ACOUSTIC_MODEL_AVAILABLE,
    val providerName: String? = null,
    val providerRequestId: String? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("modelId", modelId ?: JSONObject.NULL)
        put("modelVersion", modelVersion ?: JSONObject.NULL)
        put("alignmentParameters", JSONObject().apply {
            for ((k, v) in alignmentParameters) {
                put(k, v)
            }
        })
        put("warnings", JSONArray().apply { warnings.forEach { put(it) } })
        put("bundledAcousticModelAvailable", bundledAcousticModelAvailable)
        if (!providerName.isNullOrBlank()) put("providerName", providerName)
        if (!providerRequestId.isNullOrBlank()) put("providerRequestId", providerRequestId)
    }

    companion object {
        fun fromJson(obj: JSONObject?): WordTimestampsMetadata {
            if (obj == null) return WordTimestampsMetadata()
            val paramsObj = obj.optJSONObject("alignmentParameters")
            val params = LinkedHashMap<String, Any>()
            if (paramsObj != null) {
                val keys = paramsObj.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    val v = paramsObj.opt(k)
                    if (v != null && v != JSONObject.NULL) params[k] = v
                }
            }
            val warnArr = obj.optJSONArray("warnings")
            val warnings = mutableListOf<String>()
            if (warnArr != null) {
                for (i in 0 until warnArr.length()) {
                    val w = warnArr.optString(i, "")
                    if (w.isNotBlank()) warnings += w
                }
            }
            return WordTimestampsMetadata(
                modelId = obj.optString("modelId", "").takeIf { it.isNotBlank() && !obj.isNull("modelId") },
                modelVersion = obj.optString("modelVersion", "").takeIf { it.isNotBlank() && !obj.isNull("modelVersion") },
                alignmentParameters = params,
                warnings = warnings,
                bundledAcousticModelAvailable = obj.optBoolean("bundledAcousticModelAvailable", false),
                providerName = obj.optString("providerName", "").takeIf { it.isNotBlank() },
                providerRequestId = obj.optString("providerRequestId", "").takeIf { it.isNotBlank() }
            )
        }
    }
}

data class WordTimestampsDocument(
    val format: String = FORMAT_ID,
    val schemaVersion: Int = SCHEMA_VERSION,
    val projectId: String,
    val audioAssetId: String,
    val transcriptSource: TranscriptSource,
    val alignmentMethod: AlignmentMethod,
    val alignmentStatus: AlignmentStatus,
    val language: String,
    val sampleRate: Int,
    val durationSec: Double,
    val words: List<WordTimestampEntry>,
    val metadata: WordTimestampsMetadata = WordTimestampsMetadata()
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("format", format)
        put("schemaVersion", schemaVersion)
        put("projectId", projectId)
        put("audioAssetId", audioAssetId)
        put("transcriptSource", transcriptSource.wireName)
        put("alignmentMethod", alignmentMethod.wireName)
        put("alignmentStatus", alignmentStatus.wireName)
        put("language", language)
        put("sampleRate", sampleRate)
        put("durationSec", (durationSec * 10_000.0).roundToInt() / 10_000.0)
        put("words", JSONArray().apply { words.forEach { put(it.toJson()) } })
        put("metadata", metadata.toJson())
    }

    companion object {
        const val FORMAT_ID = "codetovideo-word-timestamps"
        const val SCHEMA_VERSION = 120
        const val DURATION_TOLERANCE_SEC = 0.02

        fun fromJson(obj: JSONObject): WordTimestampsDocument {
            val wordsArr = obj.optJSONArray("words") ?: JSONArray()
            val words = ArrayList<WordTimestampEntry>(wordsArr.length())
            for (i in 0 until wordsArr.length()) {
                words += WordTimestampEntry.fromJson(wordsArr.getJSONObject(i))
            }
            val src = TranscriptSource.fromWireName(obj.optString("transcriptSource", ""))
                ?: throw IllegalArgumentException("Invalid transcriptSource: '${obj.optString("transcriptSource")}'")
            val method = AlignmentMethod.fromWireName(obj.optString("alignmentMethod", ""))
                ?: throw IllegalArgumentException("Invalid alignmentMethod: '${obj.optString("alignmentMethod")}'")
            val status = AlignmentStatus.fromWireName(obj.optString("alignmentStatus", ""))
                ?: throw IllegalArgumentException("Invalid alignmentStatus: '${obj.optString("alignmentStatus")}'")
            return WordTimestampsDocument(
                format = obj.optString("format", ""),
                schemaVersion = obj.optInt("schemaVersion", 0),
                projectId = obj.optString("projectId", ""),
                audioAssetId = obj.optString("audioAssetId", ""),
                transcriptSource = src,
                alignmentMethod = method,
                alignmentStatus = status,
                language = obj.optString("language", "en-US"),
                sampleRate = obj.optInt("sampleRate", 0),
                durationSec = obj.optDouble("durationSec", Double.NaN),
                words = words,
                metadata = WordTimestampsMetadata.fromJson(obj.optJSONObject("metadata"))
            )
        }
    }
}

data class WordTimestampsValidationResult(
    val valid: Boolean,
    val errors: List<String> = emptyList(),
    val warnings: List<String> = emptyList()
)

data class SpeechActivityRegion(
    val startSec: Double,
    val endSec: Double,
    val meanRms: Double,
    val peakRms: Double,
    val onsetClarity: Double,
    val syllablePeakTimesSec: List<Double>
) {
    val durationSec: Double get() = (endSec - startSec).coerceAtLeast(0.0)
}

data class AudioActivityAnalysis(
    val sampleRate: Int,
    val durationSec: Double,
    val windowMs: Double,
    val hopMs: Double,
    val noiseFloorRms: Double,
    val noiseFloorDbfs: Double,
    val peakRms: Double,
    val speechRegions: List<SpeechActivityRegion>,
    val isMostlySilent: Boolean
)

data class BoundaryErrorReport(
    val evaluatedWordCount: Int,
    val meanAbsStartErrorMs: Double,
    val meanAbsEndErrorMs: Double,
    val maxBoundaryErrorMs: Double,
    val within150msRatio: Double
)

object ForcedAlignmentEngine {
    const val BUNDLED_ACOUSTIC_MODEL_AVAILABLE = false
    const val DEFAULT_WINDOW_MS = 25.0
    const val DEFAULT_HOP_MS = 10.0
    const val UNCERTAIN_CONFIDENCE_THRESHOLD = 0.65
    const val MIN_WORD_DURATION_SEC = 0.04

    private val LEADING_PUNCT_REGEX = Regex("""^[\p{Ps}\p{Pi}"'“‘«(\[{¡¿—–\-]+""")
    private val TRAILING_PUNCT_REGEX = Regex("""[\p{Pe}\p{Pf}"'”’»)\]}.,!?;:…—–]+$""")
    private val PAUSE_PUNCT_REGEX = Regex("""[.,!?;:…—–]""")
    private val VOWEL_GROUP_REGEX = Regex("""[aeiouyàáâãäåèéêëìíîïòóôõöùúûü]+""", RegexOption.IGNORE_CASE)

    /**
     * Normalizes a word token for case/diacritic/punctuation-insensitive comparison while
     * preserving numbers, internal apostrophes, and internal hyphens.
     */
    fun normalizeComparisonKey(rawWord: String): String {
        val stripped = rawWord.trim()
            .replace(LEADING_PUNCT_REGEX, "")
            .replace(TRAILING_PUNCT_REGEX, "")
        val decomposed = Normalizer.normalize(stripped, Normalizer.Form.NFKD)
        val noMarks = buildString(decomposed.length) {
            for (ch in decomposed) {
                val type = Character.getType(ch)
                if (type != Character.NON_SPACING_MARK.toInt() &&
                    type != Character.COMBINING_SPACING_MARK.toInt()
                ) {
                    append(ch)
                }
            }
        }
        return noMarks
            .replace('\u2019', '\'')
            .replace('\u2018', '\'')
            .lowercase()
            .trim()
    }

    /**
     * Language-aware (Indonesian + English + mixed Unicode) word tokenizer that preserves:
     * - Original word text and punctuation
     * - Hyphenated words (`co-founder`, `berjalan-jalan`)
     * - Apostrophes and English contractions (`don't`, `it's`)
     * - Numbers and numeric formats (`2026`, `14.5%`, `Rp50.000`)
     * - Abbreviations (`Dr.`, `U.S.A.`, `v12.0`)
     * Never silently merges or deletes non-empty words.
     */
    fun tokenizeTranscript(transcript: String, language: String = "id-ID"): List<TranscriptToken> {
        val trimmed = transcript.trim()
        if (trimmed.isEmpty()) return emptyList()
        val rawTokens = trimmed.split(Regex("""\s+""")).filter { it.isNotBlank() }
        val result = ArrayList<TranscriptToken>(rawTokens.size)
        for (i in rawTokens.indices) {
            val raw = rawTokens[i]
            val leadMatch = LEADING_PUNCT_REGEX.find(raw)?.value.orEmpty()
            val trailMatch = TRAILING_PUNCT_REGEX.find(raw)?.value.orEmpty()
            val punct = leadMatch + trailMatch
            val norm = normalizeComparisonKey(raw).ifBlank { raw.lowercase() }
            val hasPause = PAUSE_PUNCT_REGEX.containsMatchIn(trailMatch)
            val weight = estimateSyllableWeight(norm, language)
            result += TranscriptToken(
                index = i,
                originalWord = raw,
                normalized = norm,
                punctuation = punct,
                syllableWeight = weight,
                hasPausePunctuationAfter = hasPause
            )
        }
        return result
    }

    private fun estimateSyllableWeight(normalizedWord: String, language: String): Double {
        if (normalizedWord.isEmpty()) return 1.0
        val isIndonesian = language.lowercase().startsWith("id")
        // Numbers tend to be spoken as multi-syllable words (e.g. "2026", "14.5%")
        val digitCount = normalizedWord.count { it.isDigit() }
        if (digitCount > 0 && digitCount >= normalizedWord.count { it.isLetter() }) {
            return (1.2 + digitCount * 0.85).coerceIn(1.2, 7.0)
        }
        val vowelGroups = VOWEL_GROUP_REGEX.findAll(normalizedWord).count()
        val baseSyl = if (vowelGroups > 0) {
            var s = vowelGroups.toDouble()
            // English silent trailing 'e' adjustment
            if (!isIndonesian && normalizedWord.length > 3 && normalizedWord.endsWith("e") && !normalizedWord.endsWith("le")) {
                s = max(1.0, s - 0.6)
            }
            // Indonesian affixes & reduplications (`berjalan-jalan`, `memperkenalkan`)
            if (normalizedWord.contains('-')) s += 0.35
            s
        } else {
            // Abbreviations like "FPS", "AI", "TV" are pronounced letter-by-letter
            max(1.0, normalizedWord.count { it.isLetterOrDigit() } * 0.85)
        }
        val charBonus = (normalizedWord.length.coerceAtMost(18)) * 0.12
        return (baseSyl + charBonus).coerceIn(0.8, 9.0)
    }

    /**
     * Pure-JVM & Android deterministic WAV PCM decoder supporting 8/16/24/32-bit PCM and 32-bit IEEE float.
     */
    fun decodeWavBytes(wavBytes: ByteArray): DecodedAudioPcm {
        if (wavBytes.size < 44) {
            throw IllegalArgumentException("WAV file too small (${wavBytes.size} bytes).")
        }
        val riff = String(wavBytes, 0, 4, StandardCharsets.US_ASCII)
        val wave = String(wavBytes, 8, 4, StandardCharsets.US_ASCII)
        if (riff != "RIFF" || wave != "WAVE") {
            throw IllegalArgumentException("Invalid WAV header (expected RIFF/WAVE).")
        }
        val bb = ByteBuffer.wrap(wavBytes).order(ByteOrder.LITTLE_ENDIAN)
        var pos = 12
        var audioFormat = -1
        var channels = 0
        var sampleRate = 0
        var bitsPerSample = 0
        var dataOffset = -1
        var dataLength = 0

        while (pos + 8 <= wavBytes.size) {
            val chunkId = String(wavBytes, pos, 4, StandardCharsets.US_ASCII)
            val chunkSize = bb.getInt(pos + 4)
            if (chunkSize < 0) {
                throw IllegalArgumentException("Corrupted WAV chunk '$chunkId' with negative size $chunkSize.")
            }
            val chunkDataStart = pos + 8
            val safeEnd = min(wavBytes.size, chunkDataStart + chunkSize)
            if (chunkId == "fmt " && safeEnd - chunkDataStart >= 16) {
                audioFormat = bb.getShort(chunkDataStart).toInt() and 0xFFFF
                channels = bb.getShort(chunkDataStart + 2).toInt() and 0xFFFF
                sampleRate = bb.getInt(chunkDataStart + 4)
                bitsPerSample = bb.getShort(chunkDataStart + 14).toInt() and 0xFFFF
            } else if (chunkId == "data") {
                dataOffset = chunkDataStart
                dataLength = safeEnd - chunkDataStart
            }
            pos = chunkDataStart + chunkSize + (chunkSize and 1)
        }

        if (channels !in 1..8 || sampleRate !in 8000..192000) {
            throw IllegalArgumentException("Unsupported WAV fmt parameters: channels=$channels, sampleRate=$sampleRate")
        }
        if (dataOffset < 0 || dataLength <= 0) {
            throw IllegalArgumentException("WAV contains zero audio data.")
        }
        if (audioFormat != 1 && audioFormat != 3) {
            throw IllegalArgumentException("Unsupported WAV compression format code: $audioFormat (only PCM=1 and IEEE float=3 supported).")
        }
        val bytesPerSample = bitsPerSample / 8
        if (bytesPerSample !in setOf(1, 2, 3, 4)) {
            throw IllegalArgumentException("Unsupported WAV bit depth: $bitsPerSample")
        }
        val frameStride = bytesPerSample * channels
        val totalFrames = dataLength / frameStride
        if (totalFrames <= 0) {
            throw IllegalArgumentException("WAV contains zero complete PCM frames.")
        }

        val outChannels = if (channels == 1) 1 else 2
        val mono = FloatArray(totalFrames)
        val interleaved = FloatArray(totalFrames * outChannels)

        fun readSample(offset: Int): Float = when {
            audioFormat == 3 && bitsPerSample == 32 -> {
                val f = bb.getFloat(offset)
                if (f.isFinite()) f.coerceIn(-1f, 1f) else 0f
            }
            bitsPerSample == 8 -> ((wavBytes[offset].toInt() and 0xFF) - 128) / 128f
            bitsPerSample == 16 -> bb.getShort(offset).toFloat() / 32768f
            bitsPerSample == 24 -> {
                val b0 = wavBytes[offset].toInt() and 0xFF
                val b1 = wavBytes[offset + 1].toInt() and 0xFF
                val b2 = wavBytes[offset + 2].toInt()
                val v = (b2 shl 16) or (b1 shl 8) or b0
                (v / 8388608f).coerceIn(-1f, 1f)
            }
            bitsPerSample == 32 -> (bb.getInt(offset).toDouble() / 2147483648.0).toFloat().coerceIn(-1f, 1f)
            else -> 0f
        }

        for (f in 0 until totalFrames) {
            val base = dataOffset + f * frameStride
            if (channels == 1) {
                val s = readSample(base)
                mono[f] = s
                interleaved[f] = s
            } else {
                var sum = 0f
                val sL = readSample(base)
                val sR = readSample(base + bytesPerSample)
                for (c in 0 until channels) {
                    sum += readSample(base + c * bytesPerSample)
                }
                mono[f] = sum / channels
                interleaved[f * 2] = sL
                interleaved[f * 2 + 1] = sR
            }
        }

        return DecodedAudioPcm(
            sampleRate = sampleRate,
            channels = outChannels,
            monoSamples = mono,
            interleavedSamples = interleaved,
            formatLabel = "WAV_PCM_${bitsPerSample}BIT"
        )
    }

    /**
     * Decodes WAV, MP3, or M4A audio on Android via [MediaExtractor] + [MediaCodec],
     * falling back to pure-Kotlin WAV parsing when the input is a RIFF/WAVE file.
     */
    fun decodeAudioFile(context: Context, uriOrPath: String, maxDurationSec: Double = 180.0): DecodedAudioPcm {
        val fileCandidate = File(uriOrPath)
        if (fileCandidate.isFile && uriOrPath.lowercase().endsWith(".wav")) {
            return decodeWavBytes(fileCandidate.readBytes())
        }
        val extractor = MediaExtractor()
        var codec: MediaCodec? = null
        try {
            if (fileCandidate.isFile) {
                extractor.setDataSource(fileCandidate.absolutePath)
            } else {
                extractor.setDataSource(context, Uri.parse(uriOrPath), null)
            }
            var audioTrackIdx = -1
            var trackFormat: MediaFormat? = null
            for (i in 0 until extractor.trackCount) {
                val fmt = extractor.getTrackFormat(i)
                val mime = fmt.getString(MediaFormat.KEY_MIME) ?: continue
                if (mime.startsWith("audio/")) {
                    audioTrackIdx = i
                    trackFormat = fmt
                    break
                }
            }
            if (audioTrackIdx < 0 || trackFormat == null) {
                throw IllegalArgumentException("No supported audio track found in '$uriOrPath'.")
            }
            extractor.selectTrack(audioTrackIdx)
            val mime = trackFormat.getString(MediaFormat.KEY_MIME)!!
            var sampleRate = trackFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            var channels = trackFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT).coerceIn(1, 8)
            val maxFrames = (maxDurationSec * sampleRate).toInt().coerceAtLeast(1)

            codec = MediaCodec.createDecoderByType(mime)
            codec.configure(trackFormat, null, null, 0)
            codec.start()

            val info = MediaCodec.BufferInfo()
            var inputDone = false
            var outputDone = false
            val monoList = ArrayList<Float>(min(maxFrames, sampleRate * 10))
            val stereoList = ArrayList<Float>(min(maxFrames * 2, sampleRate * 20))

            while (!outputDone && monoList.size < maxFrames) {
                if (!inputDone) {
                    val inIdx = codec.dequeueInputBuffer(10_000L)
                    if (inIdx >= 0) {
                        val inBuf = codec.getInputBuffer(inIdx)!!
                        val sampleSize = extractor.readSampleData(inBuf, 0)
                        if (sampleSize < 0) {
                            codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            inputDone = true
                        } else {
                            codec.queueInputBuffer(inIdx, 0, sampleSize, extractor.sampleTime.coerceAtLeast(0L), 0)
                            extractor.advance()
                        }
                    }
                }
                val outIdx = codec.dequeueOutputBuffer(info, 10_000L)
                when {
                    outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                        val outFmt = codec.outputFormat
                        if (outFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                            sampleRate = outFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                        }
                        if (outFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                            channels = outFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT).coerceIn(1, 8)
                        }
                    }
                    outIdx >= 0 -> {
                        val outBuf = codec.getOutputBuffer(outIdx)
                        if (outBuf != null && info.size > 0) {
                            outBuf.position(info.offset)
                            outBuf.limit(info.offset + info.size)
                            val shortBuf = outBuf.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                            val framesHere = shortBuf.remaining() / channels
                            for (f in 0 until framesHere) {
                                if (monoList.size >= maxFrames) break
                                if (channels == 1) {
                                    val s = shortBuf.get().toFloat() / 32768f
                                    monoList.add(s)
                                    stereoList.add(s)
                                    stereoList.add(s)
                                } else {
                                    var sum = 0f
                                    val l = shortBuf.get().toFloat() / 32768f
                                    val r = shortBuf.get().toFloat() / 32768f
                                    sum += l + r
                                    for (c in 2 until channels) {
                                        sum += shortBuf.get().toFloat() / 32768f
                                    }
                                    monoList.add(sum / channels)
                                    stereoList.add(l)
                                    stereoList.add(r)
                                }
                            }
                        }
                        codec.releaseOutputBuffer(outIdx, false)
                        if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                            outputDone = true
                        }
                    }
                }
            }

            if (monoList.isEmpty()) {
                throw IllegalArgumentException("Decoded audio stream contained zero PCM samples.")
            }
            val monoArr = FloatArray(monoList.size) { monoList[it] }
            val stereoArr = FloatArray(stereoList.size) { stereoList[it] }
            return DecodedAudioPcm(
                sampleRate = sampleRate,
                channels = 2,
                monoSamples = monoArr,
                interleavedSamples = stereoArr,
                formatLabel = "ANDROID_MEDIACODEC:$mime"
            )
        } finally {
            runCatching { codec?.stop() }
            runCatching { codec?.release() }
            runCatching { extractor.release() }
        }
    }

    /**
     * Stage 1–8 deterministic acoustic analysis: short-time RMS, noise-floor estimation,
     * hysteresis VAD speech regions, pause segmentation, and syllabic energy peak estimation.
     */
    fun analyzeAudioActivity(
        pcm: DecodedAudioPcm,
        windowMs: Double = DEFAULT_WINDOW_MS,
        hopMs: Double = DEFAULT_HOP_MS
    ): AudioActivityAnalysis {
        require(pcm.sampleRate in 8000..192000) { "Unsupported sampleRate: ${pcm.sampleRate}" }
        require(windowMs in 5.0..100.0) { "windowMs out of range: $windowMs" }
        require(hopMs in 2.0..50.0) { "hopMs out of range: $hopMs" }

        val samples = pcm.monoSamples
        val totalFrames = samples.size
        if (totalFrames == 0) {
            return AudioActivityAnalysis(
                sampleRate = pcm.sampleRate,
                durationSec = 0.0,
                windowMs = windowMs,
                hopMs = hopMs,
                noiseFloorRms = 0.0,
                noiseFloorDbfs = -120.0,
                peakRms = 0.0,
                speechRegions = emptyList(),
                isMostlySilent = true
            )
        }

        val winSamples = max(16, (pcm.sampleRate * windowMs / 1000.0).roundToInt())
        val hopSamples = max(8, (pcm.sampleRate * hopMs / 1000.0).roundToInt())
        val numFrames = max(1, (totalFrames + hopSamples - 1) / hopSamples)
        val rmsFrames = DoubleArray(numFrames)
        var peakRms = 0.0

        for (i in 0 until numFrames) {
            val start = i * hopSamples
            val end = min(totalFrames, start + winSamples)
            if (end <= start) continue
            var sumSq = 0.0
            for (s in start until end) {
                val v = samples[s].toDouble()
                val safe = if (v.isFinite()) v else 0.0
                sumSq += safe * safe
            }
            val rms = sqrt(sumSq / (end - start).toDouble())
            rmsFrames[i] = rms
            if (rms > peakRms) peakRms = rms
        }

        if (peakRms < 1e-4) {
            return AudioActivityAnalysis(
                sampleRate = pcm.sampleRate,
                durationSec = pcm.durationSec,
                windowMs = windowMs,
                hopMs = hopMs,
                noiseFloorRms = peakRms,
                noiseFloorDbfs = linearToDbfs(peakRms),
                peakRms = peakRms,
                speechRegions = emptyList(),
                isMostlySilent = true
            )
        }

        // Estimate noise floor using 15th percentile of frame RMS
        val sorted = rmsFrames.copyOf().also { it.sort() }
        val p15 = sorted[(sorted.size * 0.15).toInt().coerceIn(0, sorted.lastIndex)]
        val p50 = sorted[(sorted.size * 0.50).toInt().coerceIn(0, sorted.lastIndex)]
        val noiseFloorRms = min(p15, peakRms * 0.35)
        val dynamicRange = (peakRms - noiseFloorRms).coerceAtLeast(0.0)

        // Hysteresis VAD thresholds relative to noise floor & peak energy
        val onsetThresh = max(noiseFloorRms * 2.2 + 0.004, noiseFloorRms + dynamicRange * 0.14)
        val sustainThresh = max(noiseFloorRms * 1.5 + 0.002, noiseFloorRms + dynamicRange * 0.07)

        val activeMask = BooleanArray(numFrames)
        var inSpeech = false
        for (i in 0 until numFrames) {
            val r = rmsFrames[i]
            if (!inSpeech && r >= onsetThresh) {
                inSpeech = true
            } else if (inSpeech && r < sustainThresh) {
                inSpeech = false
            }
            activeMask[i] = inSpeech
        }

        // Bridge short intra-word stop-consonant dips (<= 90ms)
        val maxBridgeFrames = max(1, (90.0 / hopMs).roundToInt())
        var idx = 0
        while (idx < numFrames) {
            if (!activeMask[idx]) {
                val gapStart = idx
                while (idx < numFrames && !activeMask[idx]) idx++
                val gapLen = idx - gapStart
                if (gapStart > 0 && idx < numFrames && gapLen <= maxBridgeFrames) {
                    for (k in gapStart until idx) activeMask[k] = true
                }
            } else {
                idx++
            }
        }

        // Extract contiguous speech regions >= 50ms
        val minRegionFrames = max(2, (50.0 / hopMs).roundToInt())
        val regions = mutableListOf<SpeechActivityRegion>()
        var rIdx = 0
        while (rIdx < numFrames) {
            if (activeMask[rIdx]) {
                val startF = rIdx
                while (rIdx < numFrames && activeMask[rIdx]) rIdx++
                val endF = rIdx
                if (endF - startF >= minRegionFrames) {
                    val startSec = (startF * hopSamples).toDouble() / pcm.sampleRate.toDouble()
                    val endSec = min(pcm.durationSec, (endF * hopSamples + winSamples * 0.5) / pcm.sampleRate.toDouble())
                    var sumR = 0.0
                    var maxR = 0.0
                    val peaks = mutableListOf<Double>()
                    val minPeakSepFrames = max(3, (110.0 / hopMs).roundToInt())
                    var lastPeakF = -minPeakSepFrames
                    for (f in startF until endF) {
                        val v = rmsFrames[f]
                        sumR += v
                        if (v > maxR) maxR = v
                        val prev = if (f > startF) rmsFrames[f - 1] else 0.0
                        val next = if (f + 1 < endF) rmsFrames[f + 1] else 0.0
                        if (v >= prev && v >= next && v >= onsetThresh && (f - lastPeakF) >= minPeakSepFrames) {
                            peaks += (f * hopSamples).toDouble() / pcm.sampleRate.toDouble()
                            lastPeakF = f
                        }
                    }
                    val meanR = sumR / (endF - startF).toDouble()
                    val preRms = if (startF > 0) rmsFrames[startF - 1] else noiseFloorRms
                    val onsetClarity = ((rmsFrames[startF] - preRms) / max(peakRms, 1e-4)).coerceIn(0.0, 1.0)
                    regions += SpeechActivityRegion(
                        startSec = startSec,
                        endSec = max(startSec + MIN_WORD_DURATION_SEC, endSec),
                        meanRms = meanR,
                        peakRms = maxR,
                        onsetClarity = onsetClarity,
                        syllablePeakTimesSec = peaks
                    )
                }
            } else {
                rIdx++
            }
        }

        val isMostlySilent = regions.isEmpty() || (dynamicRange < 0.005 && p50 > peakRms * 0.85)
        return AudioActivityAnalysis(
            sampleRate = pcm.sampleRate,
            durationSec = pcm.durationSec,
            windowMs = windowMs,
            hopMs = hopMs,
            noiseFloorRms = noiseFloorRms,
            noiseFloorDbfs = linearToDbfs(noiseFloorRms),
            peakRms = peakRms,
            speechRegions = regions,
            isMostlySilent = isMostlySilent
        )
    }

    /**
     * Primary offline entry point for word-level alignment:
     * - Input A: VO PCM + user transcript -> [AlignmentMethod.TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT]
     * - Input B: VO PCM without transcript -> returns [AlignmentStatus.NEEDS_TRANSCRIPT_OR_PROVIDER]
     *   (never invents fake words or silently substitutes guessed text).
     */
    fun alignTranscriptToPcm(
        projectId: String,
        audioAssetId: String,
        pcm: DecodedAudioPcm?,
        transcript: String?,
        language: String = "id-ID",
        onEvent: ((AudioEventV12) -> Unit)? = null,
        requestId: String? = null
    ): WordTimestampsDocument {
        val safeLang = language.trim().ifBlank { "id-ID" }
        onEvent?.invoke(
            AudioEventV12.AlignmentStarted(
                projectId = projectId,
                requestId = requestId,
                audioAssetId = audioAssetId,
                alignmentMethod = AlignmentMethod.TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT.wireName
            )
        )

        if (pcm == null || pcm.frameCount <= 0 || pcm.sampleRate <= 0 || pcm.durationSec <= 0.0) {
            val failedDoc = WordTimestampsDocument(
                projectId = projectId,
                audioAssetId = audioAssetId,
                transcriptSource = TranscriptSource.USER_SCRIPT,
                alignmentMethod = AlignmentMethod.TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT,
                alignmentStatus = AlignmentStatus.FAILED,
                language = safeLang,
                sampleRate = pcm?.sampleRate ?: 0,
                durationSec = 0.0,
                words = emptyList(),
                metadata = WordTimestampsMetadata(
                    warnings = listOf("Zero-length or corrupted audio cannot be aligned.")
                )
            )
            onEvent?.invoke(
                AudioEventV12.AlignmentFailed(
                    projectId = projectId,
                    requestId = requestId,
                    audioAssetId = audioAssetId,
                    code = "E_AUDIO_EMPTY_OR_CORRUPT",
                    message = "Zero-length or corrupted audio cannot be aligned."
                )
            )
            return failedDoc
        }

        val tokens = tokenizeTranscript(transcript.orEmpty(), safeLang)
        if (tokens.isEmpty()) {
            val needsDoc = WordTimestampsDocument(
                projectId = projectId,
                audioAssetId = audioAssetId,
                transcriptSource = TranscriptSource.USER_SCRIPT,
                alignmentMethod = AlignmentMethod.TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT,
                alignmentStatus = AlignmentStatus.NEEDS_TRANSCRIPT_OR_PROVIDER,
                language = safeLang,
                sampleRate = pcm.sampleRate,
                durationSec = pcm.durationSec,
                words = emptyList(),
                metadata = WordTimestampsMetadata(
                    alignmentParameters = mapOf(
                        "windowMs" to DEFAULT_WINDOW_MS,
                        "hopMs" to DEFAULT_HOP_MS
                    ),
                    warnings = listOf(
                        "No transcript supplied and no bundled offline ASR model is installed. Provide a transcript, enable verified on-device recognition, or invoke an optional BYOK speech provider."
                    )
                )
            )
            onEvent?.invoke(
                AudioEventV12.AlignmentCompleted(
                    projectId = projectId,
                    requestId = requestId,
                    audioAssetId = audioAssetId,
                    alignmentMethod = needsDoc.alignmentMethod.wireName,
                    alignmentStatus = needsDoc.alignmentStatus.wireName,
                    wordCount = 0
                )
            )
            return needsDoc
        }

        onEvent?.invoke(
            AudioEventV12.AlignmentProgress(
                projectId = projectId,
                requestId = requestId,
                audioAssetId = audioAssetId,
                percent = 30.0,
                stage = "analyzing_pcm_energy_and_vad"
            )
        )

        val analysis = analyzeAudioActivity(pcm, DEFAULT_WINDOW_MS, DEFAULT_HOP_MS)
        val warnings = mutableListOf(
            "Aligned locally via TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT (heuristic acoustic energy/VAD estimate, not phoneme-level neural forced alignment). Review uncertain boundaries and adjust manually if needed."
        )

        val params = mapOf<String, Any>(
            "windowMs" to analysis.windowMs,
            "hopMs" to analysis.hopMs,
            "noiseFloorDbfs" to ((analysis.noiseFloorDbfs * 100.0).roundToInt() / 100.0),
            "speechRegionCount" to analysis.speechRegions.size,
            "tokenCount" to tokens.size,
            "format" to pcm.formatLabel
        )

        val words: List<WordTimestampEntry>
        val finalStatus: AlignmentStatus

        if (analysis.isMostlySilent || analysis.speechRegions.isEmpty()) {
            warnings += "No distinct speech-active acoustic regions were detected above the noise floor; fell back to approximate duration distribution with low confidence."
            words = buildDurationFallbackWords(tokens, pcm.durationSec)
            finalStatus = AlignmentStatus.READY_WITH_LOW_CONFIDENCE
        } else {
            onEvent?.invoke(
                AudioEventV12.AlignmentProgress(
                    projectId = projectId,
                    requestId = requestId,
                    audioAssetId = audioAssetId,
                    percent = 70.0,
                    stage = "aligning_tokens_to_speech_regions"
                )
            )
            words = alignTokensAcrossSpeechRegions(tokens, analysis, pcm.durationSec)
            val meanConf = words.map { it.confidence }.average()
            val uncertainRatio = words.count { it.uncertain }.toDouble() / words.size.toDouble()
            finalStatus = if (meanConf >= 0.72 && uncertainRatio <= 0.25) {
                AlignmentStatus.READY
            } else {
                AlignmentStatus.READY_WITH_LOW_CONFIDENCE
            }
        }

        val doc = WordTimestampsDocument(
            projectId = projectId,
            audioAssetId = audioAssetId,
            transcriptSource = TranscriptSource.USER_SCRIPT,
            alignmentMethod = AlignmentMethod.TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT,
            alignmentStatus = finalStatus,
            language = safeLang,
            sampleRate = pcm.sampleRate,
            durationSec = pcm.durationSec,
            words = words,
            metadata = WordTimestampsMetadata(
                modelId = null,
                modelVersion = null,
                alignmentParameters = params,
                warnings = warnings
            )
        )

        onEvent?.invoke(
            AudioEventV12.AlignmentCompleted(
                projectId = projectId,
                requestId = requestId,
                audioAssetId = audioAssetId,
                alignmentMethod = doc.alignmentMethod.wireName,
                alignmentStatus = doc.alignmentStatus.wireName,
                wordCount = doc.words.size
            )
        )
        return doc
    }

    private fun buildDurationFallbackWords(
        tokens: List<TranscriptToken>,
        durationSec: Double
    ): List<WordTimestampEntry> {
        val totalWeight = tokens.sumOf { it.syllableWeight }.coerceAtLeast(1e-6)
        val out = ArrayList<WordTimestampEntry>(tokens.size)
        var cursor = 0.0
        for (i in tokens.indices) {
            val tok = tokens[i]
            val share = (tok.syllableWeight / totalWeight) * durationSec
            val start = cursor.coerceIn(0.0, max(0.0, durationSec - 0.005))
            val end = if (i == tokens.lastIndex) {
                max(start + 0.005, durationSec)
            } else {
                (start + max(0.01, share)).coerceAtMost(durationSec)
            }
            cursor = end
            out += WordTimestampEntry(
                index = tok.index,
                word = tok.originalWord,
                normalized = tok.normalized,
                punctuation = tok.punctuation,
                startSec = start,
                endSec = end,
                confidence = 0.28,
                confidenceType = WordTimestampEntry.CONFIDENCE_TYPE_HEURISTIC,
                method = WordTimestampEntry.METHOD_DURATION_DISTRIBUTION_FALLBACK,
                manualOverride = false,
                uncertain = true
            )
        }
        return out
    }

    /**
     * Maps ordered transcript tokens into detected speech regions by partitioning tokens across
     * regions in proportion to each region's active duration (preferring clause/punctuation breaks
     * at inter-region pauses) and distributing words inside each region by syllable weight and
     * local syllabic energy peaks.
     */
    private fun alignTokensAcrossSpeechRegions(
        tokens: List<TranscriptToken>,
        analysis: AudioActivityAnalysis,
        durationSec: Double
    ): List<WordTimestampEntry> {
        val regions = analysis.speechRegions
        val nTokens = tokens.size
        val nRegions = regions.size

        // Group tokens into regions using cumulative duration/weight alignment
        val totalRegionDur = regions.sumOf { it.durationSec }.coerceAtLeast(1e-6)
        val totalWeight = tokens.sumOf { it.syllableWeight + if (it.hasPausePunctuationAfter) 0.35 else 0.0 }.coerceAtLeast(1e-6)

        // Assign each token index to a region monotonically
        val regionBuckets = Array(nRegions) { mutableListOf<TranscriptToken>() }
        var cumWeight = 0.0
        val cumRegionTarget = DoubleArray(nRegions)
        var accR = 0.0
        for (r in 0 until nRegions) {
            accR += regions[r].durationSec / totalRegionDur
            cumRegionTarget[r] = accR
        }

        var currentRegion = 0
        for (i in 0 until nTokens) {
            val tok = tokens[i]
            val tokenMidNorm = (cumWeight + tok.syllableWeight * 0.5) / totalWeight
            while (currentRegion < nRegions - 1 && tokenMidNorm > cumRegionTarget[currentRegion]) {
                currentRegion++
            }
            regionBuckets[currentRegion].add(tok)
            cumWeight += tok.syllableWeight + if (tok.hasPausePunctuationAfter) 0.35 else 0.0
            // If token ends with pause punctuation and next region exists nearby, prefer advancing
            if (tok.hasPausePunctuationAfter &&
                currentRegion < nRegions - 1 &&
                abs(cumWeight / totalWeight - cumRegionTarget[currentRegion]) < 0.14
            ) {
                currentRegion++
            }
        }

        val out = ArrayList<WordTimestampEntry>(nTokens)
        val snrDb = linearToDbfs(analysis.peakRms) - analysis.noiseFloorDbfs
        val snrScore = ((snrDb - 6.0) / 28.0).coerceIn(0.0, 1.0)
        val densityWordsPerSec = nTokens.toDouble() / totalRegionDur
        // Natural speech is ~1.5..4.8 words/sec; far outside increases alignment ambiguity
        val cadenceFit = when {
            densityWordsPerSec in 1.0..5.2 -> 1.0
            densityWordsPerSec < 1.0 -> (densityWordsPerSec / 1.0).coerceIn(0.45, 1.0)
            else -> (5.2 / densityWordsPerSec).coerceIn(0.35, 1.0)
        }

        for (r in 0 until nRegions) {
            val bucket = regionBuckets[r]
            if (bucket.isEmpty()) continue
            val reg = regions[r]
            val regDur = reg.durationSec
            val bucketWeight = bucket.sumOf { it.syllableWeight }.coerceAtLeast(1e-6)
            val regionSnr = ((linearToDbfs(reg.meanRms) - analysis.noiseFloorDbfs - 4.0) / 24.0).coerceIn(0.0, 1.0)
            val multiWordAmbiguityPenalty = if (bucket.size == 1) 0.0 else (ln(bucket.size.toDouble()) * 0.055).coerceAtMost(0.24)
            val boundaryClarityBoost = reg.onsetClarity * 0.14

            var cursor = reg.startSec
            for (k in bucket.indices) {
                val tok = bucket[k]
                val frac = tok.syllableWeight / bucketWeight
                val rawDur = regDur * frac
                val start = cursor.coerceIn(0.0, max(0.0, durationSec - 0.005))
                var end = if (k == bucket.lastIndex) {
                    reg.endSec
                } else {
                    start + max(0.015, rawDur)
                }

                // Snap internal boundary gently toward nearby detected syllabic energy peak when unambiguous
                if (k < bucket.lastIndex && reg.syllablePeakTimesSec.isNotEmpty()) {
                    val nearestPeak = reg.syllablePeakTimesSec.minByOrNull { abs(it - end) }
                    if (nearestPeak != null && abs(nearestPeak - end) <= 0.06 && nearestPeak > start + 0.03) {
                        end = (end * 0.65 + nearestPeak * 0.35)
                    }
                }

                end = end.coerceIn(start + 0.005, durationSec)
                cursor = end

                val isRegionEdge = (k == 0 || k == bucket.lastIndex)
                val edgeBonus = if (isRegionEdge) 0.06 else 0.0
                val rawConf = (0.42 + regionSnr * 0.24 + snrScore * 0.12 + cadenceFit * 0.12 + boundaryClarityBoost + edgeBonus - multiWordAmbiguityPenalty)
                    .coerceIn(0.18, 0.94)

                out += WordTimestampEntry(
                    index = tok.index,
                    word = tok.originalWord,
                    normalized = tok.normalized,
                    punctuation = tok.punctuation,
                    startSec = start,
                    endSec = end,
                    confidence = rawConf,
                    confidenceType = WordTimestampEntry.CONFIDENCE_TYPE_HEURISTIC,
                    method = WordTimestampEntry.METHOD_ENERGY_BOUNDARY_ESTIMATE,
                    manualOverride = false,
                    uncertain = rawConf < UNCERTAIN_CONFIDENCE_THRESHOLD
                )
            }
        }

        // Preserve strict original token order & monotonic boundaries
        return out.sortedBy { it.index }
    }

    /**
     * Applies a manual user boundary correction to a single word index, preserving sequence and
     * marking `manualOverride = true`.
     */
    fun applyManualWordOverride(
        doc: WordTimestampsDocument,
        wordIndex: Int,
        newStartSec: Double,
        newEndSec: Double,
        newWordText: String? = null
    ): WordTimestampsDocument {
        require(newStartSec.isFinite() && newStartSec >= 0.0) { "newStartSec must be finite and >= 0." }
        require(newEndSec.isFinite() && newEndSec > newStartSec) { "newEndSec must be > newStartSec." }
        require(newEndSec <= doc.durationSec + WordTimestampsDocument.DURATION_TOLERANCE_SEC) {
            "newEndSec ($newEndSec) exceeds audio duration (${doc.durationSec})."
        }
        val idx = doc.words.indexOfFirst { it.index == wordIndex }
        require(idx >= 0) { "Word index $wordIndex not found in wordTimestamps document." }

        val updated = doc.words.toMutableList()
        val prev = updated[idx]
        val finalWord = newWordText?.trim()?.takeIf { it.isNotEmpty() } ?: prev.word
        updated[idx] = prev.copy(
            word = finalWord,
            normalized = normalizeComparisonKey(finalWord).ifBlank { prev.normalized },
            startSec = newStartSec,
            endSec = newEndSec,
            confidence = 1.0,
            confidenceType = WordTimestampEntry.CONFIDENCE_TYPE_MANUAL,
            method = WordTimestampEntry.METHOD_MANUAL_USER_OVERRIDE,
            manualOverride = true,
            uncertain = false
        )
        return doc.copy(words = updated)
    }

    /**
     * Enforces all Section 2.1 validation rules on [WordTimestampsDocument].
     */
    fun validateDocument(doc: WordTimestampsDocument): WordTimestampsValidationResult {
        val errors = mutableListOf<String>()
        val warnings = mutableListOf<String>()

        if (doc.format != WordTimestampsDocument.FORMAT_ID) {
            errors += "Invalid format '${doc.format}' (expected '${WordTimestampsDocument.FORMAT_ID}')."
        }
        if (doc.schemaVersion != WordTimestampsDocument.SCHEMA_VERSION) {
            errors += "Invalid schemaVersion ${doc.schemaVersion} (expected ${WordTimestampsDocument.SCHEMA_VERSION})."
        }
        if (doc.projectId.isBlank()) {
            errors += "projectId must be non-blank."
        }
        if (doc.audioAssetId.isBlank()) {
            errors += "audioAssetId must be non-blank."
        }
        if (doc.alignmentMethod == AlignmentMethod.TRUE_FORCED_ALIGNMENT && !doc.metadata.bundledAcousticModelAvailable) {
            errors += "alignmentMethod cannot claim TRUE_FORCED_ALIGNMENT when no acoustic alignment model is bundled."
        }
        if (doc.alignmentStatus == AlignmentStatus.READY && doc.words.isEmpty()) {
            errors += "alignmentStatus cannot be READY when words list is empty."
        }
        if (!doc.durationSec.isFinite() || doc.durationSec < 0.0) {
            errors += "durationSec must be finite and >= 0 (got ${doc.durationSec})."
        }
        if (doc.alignmentStatus != AlignmentStatus.FAILED && doc.sampleRate !in 8000..192000) {
            errors += "sampleRate out of range: ${doc.sampleRate}"
        }

        val seenIndices = HashSet<Int>()
        var prevIndex = -1
        for (i in doc.words.indices) {
            val w = doc.words[i]
            if (w.index < 0) errors += "Word[$i] has negative index ${w.index}."
            if (!seenIndices.add(w.index)) errors += "Duplicate word index ${w.index}."
            if (w.index < prevIndex) errors += "Word sequence order violated at index ${w.index} (preceded by $prevIndex)."
            prevIndex = w.index

            if (w.word.isBlank()) errors += "Word[${w.index}] text must be non-empty."
            if (!w.startSec.isFinite() || w.startSec < 0.0) {
                errors += "Word[${w.index}] startSec must be finite and >= 0 (got ${w.startSec})."
            }
            if (!w.endSec.isFinite() || w.endSec <= w.startSec) {
                errors += "Word[${w.index}] endSec (${w.endSec}) must be finite and > startSec (${w.startSec})."
            }
            if (doc.durationSec > 0.0 && w.endSec > doc.durationSec + WordTimestampsDocument.DURATION_TOLERANCE_SEC) {
                errors += "Word[${w.index}] endSec (${w.endSec}) exceeds audio duration (${doc.durationSec})."
            }
            if (!w.confidence.isFinite() || w.confidence < 0.0 || w.confidence > 1.0) {
                errors += "Word[${w.index}] confidence must be finite in [0, 1] (got ${w.confidence})."
            }
            if (i > 0 && w.startSec < doc.words[i - 1].endSec - 1e-4) {
                warnings += "Explicit word overlap detected between word[${doc.words[i - 1].index}] and word[${w.index}]."
            }
        }

        return WordTimestampsValidationResult(
            valid = errors.isEmpty(),
            errors = errors,
            warnings = warnings
        )
    }

    /**
     * Crash-safe atomic persistence for `wordTimestamps.json` (Section 2.2):
     * 1. Validate complete document.
     * 2. Serialize deterministically.
     * 3. Write to sibling `.tmp` file.
     * 4. Flush + `fd.sync()`.
     * 5. Re-parse and re-validate temp JSON before replacing destination.
     * 6. Atomically move temp file over destination (preserving prior valid file on any failure).
     */
    fun writeAtomic(
        destinationFile: File,
        doc: WordTimestampsDocument,
        simulateFailureAfterTempWrite: Boolean = false
    ) {
        val validation = validateDocument(doc)
        require(validation.valid) {
            "Refusing to write invalid wordTimestamps.json: ${validation.errors.joinToString("; ")}"
        }
        val parent = destinationFile.parentFile
        if (parent != null && !parent.exists()) {
            parent.mkdirs()
        }
        val serialized = doc.toJson().toString(2).toByteArray(StandardCharsets.UTF_8)
        val tmpFile = File(parent ?: File("."), "${destinationFile.name}.${System.nanoTime()}.tmp")
        try {
            FileOutputStream(tmpFile).use { fos ->
                fos.write(serialized)
                fos.flush()
                runCatching { fos.fd.sync() }
            }
            if (simulateFailureAfterTempWrite) {
                throw IllegalStateException("Simulated crash before atomic rename of ${destinationFile.name}.")
            }
            // Verify temporary JSON round-trips and validates cleanly before replacing authoritative file
            val reparsed = WordTimestampsDocument.fromJson(JSONObject(tmpFile.readText(StandardCharsets.UTF_8)))
            val recheck = validateDocument(reparsed)
            check(recheck.valid) {
                "Temp wordTimestamps verification failed: ${recheck.errors.joinToString("; ")}"
            }
            try {
                Files.move(
                    tmpFile.toPath(),
                    destinationFile.toPath(),
                    StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE
                )
            } catch (_: Exception) {
                Files.move(
                    tmpFile.toPath(),
                    destinationFile.toPath(),
                    StandardCopyOption.REPLACE_EXISTING
                )
            }
        } finally {
            if (tmpFile.exists()) {
                tmpFile.delete()
            }
        }
    }

    fun readValidated(file: File): WordTimestampsDocument {
        require(file.isFile) { "wordTimestamps file does not exist: ${file.absolutePath}" }
        val doc = WordTimestampsDocument.fromJson(JSONObject(file.readText(StandardCharsets.UTF_8)))
        val validation = validateDocument(doc)
        require(validation.valid) {
            "Invalid wordTimestamps.json: ${validation.errors.joinToString("; ")}"
        }
        return doc
    }

    /**
     * Measurable boundary error report comparing aligned timestamps against a manually verified reference.
     */
    fun computeBoundaryErrorReport(
        predicted: List<WordTimestampEntry>,
        reference: List<WordTimestampEntry>
    ): BoundaryErrorReport {
        val count = min(predicted.size, reference.size)
        if (count == 0) {
            return BoundaryErrorReport(0, 0.0, 0.0, 0.0, 0.0)
        }
        var sumStartErr = 0.0
        var sumEndErr = 0.0
        var maxErr = 0.0
        var within150 = 0
        for (i in 0 until count) {
            val sErr = abs(predicted[i].startSec - reference[i].startSec) * 1000.0
            val eErr = abs(predicted[i].endSec - reference[i].endSec) * 1000.0
            sumStartErr += sErr
            sumEndErr += eErr
            val worst = max(sErr, eErr)
            if (worst > maxErr) maxErr = worst
            if (sErr <= 150.0 && eErr <= 150.0) within150++
        }
        return BoundaryErrorReport(
            evaluatedWordCount = count,
            meanAbsStartErrorMs = (sumStartErr / count * 100.0).roundToInt() / 100.0,
            meanAbsEndErrorMs = (sumEndErr / count * 100.0).roundToInt() / 100.0,
            maxBoundaryErrorMs = (maxErr * 100.0).roundToInt() / 100.0,
            within150msRatio = (within150.toDouble() / count * 1000.0).roundToInt() / 1000.0
        )
    }

    private fun linearToDbfs(v: Double): Double {
        if (v <= 1e-6) return -120.0
        return (20.0 * log10(v)).coerceIn(-120.0, 0.0)
    }
}
