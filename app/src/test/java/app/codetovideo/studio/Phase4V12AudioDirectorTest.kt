package app.codetovideo.studio

import app.codetovideo.studio.net.DomainAllowlist
import app.codetovideo.studio.render.AlignmentMethod
import app.codetovideo.studio.render.AlignmentStatus
import app.codetovideo.studio.render.ArrayStreamingPcmSource
import app.codetovideo.studio.render.AudioDuckingEngine
import app.codetovideo.studio.render.AudioEventV12
import app.codetovideo.studio.render.AudioVideoSyncEngine
import app.codetovideo.studio.render.BridgeProtocolV12
import app.codetovideo.studio.render.ByokConsentReceipt
import app.codetovideo.studio.render.ByokSpeechAlignmentCoordinator
import app.codetovideo.studio.render.DecodedAudioPcm
import app.codetovideo.studio.render.DuckingCurveDocument
import app.codetovideo.studio.render.DuckingSettings
import app.codetovideo.studio.render.ForcedAlignmentEngine
import app.codetovideo.studio.render.LoudnessMasterProcessor
import app.codetovideo.studio.render.MasteringConfig
import app.codetovideo.studio.render.RationalFrameClock
import app.codetovideo.studio.render.SpeechAlignmentTransport
import app.codetovideo.studio.render.StreamingAudioMixer
import app.codetovideo.studio.render.TranscriptSource
import app.codetovideo.studio.render.VoProcessingConfig
import app.codetovideo.studio.render.WebViewSandboxPolicy
import app.codetovideo.studio.render.WordTimestampEntry
import app.codetovideo.studio.render.WordTimestampsDocument
import app.codetovideo.studio.security.ApiKeyProvider
import app.codetovideo.studio.security.AssetPayloadValidator
import app.codetovideo.studio.security.ExpectedAssetFormat
import app.codetovideo.studio.security.InMemoryEncryptedSecretStore
import app.codetovideo.studio.security.SecureKeyVault
import app.codetovideo.studio.storage.ProjectVaultManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * CodeToVideo Studio v12.0 (Phase 4 — Aether Cinema Audio-First Director) Verification Suite.
 *
 * Covers Section 10.1 (Word Alignment), Section 3 (BYOK Keystore & Consent Guards),
 * Section 10.4 (Canonical BGM Ducking), Section 10.5 (Offline -14 LUFS Mastering Bus),
 * Section 10.6 (Rational A/V Synchronization), Section 9.5 (Audio Bridge Events),
 * and Audio Vault (.wav/.mp3/.m4a) validation.
 */
class Phase4V12AudioDirectorTest {

    // =========================================================================
    // SYNTHETIC REAL PCM FIXTURE HELPERS
    // =========================================================================

    private fun buildWav16BitMono(samples: FloatArray, sampleRate: Int): ByteArray {
        val dataBytes = samples.size * 2
        val buf = ByteBuffer.allocate(44 + dataBytes).order(ByteOrder.LITTLE_ENDIAN)
        buf.put("RIFF".toByteArray(Charsets.US_ASCII))
        buf.putInt(36 + dataBytes)
        buf.put("WAVE".toByteArray(Charsets.US_ASCII))
        buf.put("fmt ".toByteArray(Charsets.US_ASCII))
        buf.putInt(16)
        buf.putShort(1) // PCM
        buf.putShort(1) // mono
        buf.putInt(sampleRate)
        buf.putInt(sampleRate * 2)
        buf.putShort(2)
        buf.putShort(16)
        buf.put("data".toByteArray(Charsets.US_ASCII))
        buf.putInt(dataBytes)
        for (s in samples) {
            val v = (s.coerceIn(-1f, 1f) * 32767f).roundToInt().coerceIn(-32768, 32767)
            buf.putShort(v.toShort())
        }
        return buf.array()
    }

    /**
     * Synthesizes a realistic multi-phrase speech-envelope PCM fixture with explicit voiced
     * windows (`windows: List<Pair<Double, Double>>`), optional background noise floor, and
     * formant-like multi-harmonic speech energy.
     */
    private fun synthesizeSpeechEnvelopeMono(
        durationSec: Double,
        sampleRate: Int,
        voicedWindows: List<Pair<Double, Double>>,
        speechAmp: Float = 0.42f,
        noiseFloorAmp: Float = 0.002f
    ): FloatArray {
        val n = (durationSec * sampleRate).roundToInt()
        val out = FloatArray(n)
        var rng = 0x12345678
        fun nextNoise(): Float {
            rng = rng xor (rng shl 13)
            rng = rng xor (rng ushr 17)
            rng = rng xor (rng shl 5)
            return ((rng and 0x7FFFFFFF).toFloat() / 0x3FFFFFFF.toFloat()) - 1f
        }
        for (i in 0 until n) {
            val t = i.toDouble() / sampleRate.toDouble()
            var sample = nextNoise() * noiseFloorAmp
            for ((s, e) in voicedWindows) {
                if (t in s..e) {
                    val dur = (e - s).coerceAtLeast(0.02)
                    val u = (t - s) / dur
                    val env = sin(PI * u).pow(0.45).toFloat()
                    // Fundamental + 2 speech formants (~180 Hz, 540 Hz, 1450 Hz)
                    val sig = (
                        0.55 * sin(2.0 * PI * 180.0 * t) +
                            0.30 * sin(2.0 * PI * 540.0 * t) +
                            0.15 * sin(2.0 * PI * 1450.0 * t)
                        ).toFloat()
                    sample += sig * speechAmp * env
                }
            }
            out[i] = sample.coerceIn(-0.99f, 0.99f)
        }
        return out
    }

    private fun sineStereo(
        durationSec: Double,
        sampleRate: Int,
        freqHz: Double,
        amplitude: Float
    ): FloatArray {
        val frames = (durationSec * sampleRate).roundToInt()
        val out = FloatArray(frames * 2)
        for (f in 0 until frames) {
            val t = f.toDouble() / sampleRate.toDouble()
            val v = (sin(2.0 * PI * freqHz * t) * amplitude).toFloat()
            out[f * 2] = v
            out[f * 2 + 1] = v
        }
        return out
    }

    // =========================================================================
    // 10.1 WORD ALIGNMENT TESTS
    // =========================================================================

    @Test
    fun `10_1 word alignment handles Indonesian English mixed speech numbers punctuation repeated words and pauses`() {
        val sr = 48_000
        val referenceWindows = listOf(
            0.25 to 0.65, // "Halo,"
            0.70 to 1.15, // "selamat"
            1.20 to 1.60, // "datang"
            2.15 to 2.40, // "in" (after 0.55s pause)
            2.45 to 2.95, // "2026!"
            3.05 to 3.45, // "go,"
            3.50 to 3.90, // "go," (repeated)
            3.95 to 4.65  // "extraordinary-cinema."
        )
        val transcript = "Halo, selamat datang in 2026! go, go, extraordinary-cinema."
        val mono = synthesizeSpeechEnvelopeMono(
            durationSec = 5.0,
            sampleRate = sr,
            voicedWindows = referenceWindows,
            speechAmp = 0.45f,
            noiseFloorAmp = 0.004f
        )
        val wavBytes = buildWav16BitMono(mono, sr)
        val decoded = ForcedAlignmentEngine.decodeWavBytes(wavBytes)
        assertEquals(sr, decoded.sampleRate)
        assertEquals(1, decoded.channels)

        val events = mutableListOf<AudioEventV12>()
        val doc = ForcedAlignmentEngine.alignTranscriptToPcm(
            projectId = "proj_id_en_mix",
            audioAssetId = "vo_mix_01",
            pcm = decoded,
            transcript = transcript,
            language = "id-ID",
            onEvent = { events += it },
            requestId = "req_align_01"
        )

        // Honest method labeling — never falsely claims TRUE_FORCED_ALIGNMENT when no model is bundled
        assertFalse(ForcedAlignmentEngine.BUNDLED_ACOUSTIC_MODEL_AVAILABLE)
        assertEquals(AlignmentMethod.TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT, doc.alignmentMethod)
        assertTrue(doc.alignmentStatus == AlignmentStatus.READY || doc.alignmentStatus == AlignmentStatus.READY_WITH_LOW_CONFIDENCE)
        assertEquals(8, doc.words.size)

        // Exact sequence & punctuation preserved, no fake words invented
        assertEquals(
            listOf("Halo,", "selamat", "datang", "in", "2026!", "go,", "go,", "extraordinary-cinema."),
            doc.words.map { it.word }
        )
        assertEquals("halo", doc.words[0].normalized)
        assertEquals("2026", doc.words[4].normalized)
        assertEquals("go", doc.words[5].normalized)
        assertEquals("go", doc.words[6].normalized)
        assertEquals("extraordinary-cinema", doc.words[7].normalized)

        // Schema validation passes strictly
        val validation = ForcedAlignmentEngine.validateDocument(doc)
        assertTrue("Expected valid wordTimestamps.json: ${validation.errors}", validation.valid)

        // Measurable boundary error report against manually verified reference timing
        val referenceEntries = referenceWindows.mapIndexed { idx, (s, e) ->
            WordTimestampEntry(
                index = idx,
                word = doc.words[idx].word,
                normalized = doc.words[idx].normalized,
                startSec = s,
                endSec = e,
                confidence = 1.0
            )
        }
        val errReport = ForcedAlignmentEngine.computeBoundaryErrorReport(doc.words, referenceEntries)
        assertEquals(8, errReport.evaluatedWordCount)
        assertTrue("Expected reasonable mean start error (< 250 ms), got ${errReport.meanAbsStartErrorMs} ms", errReport.meanAbsStartErrorMs < 250.0)
        assertTrue("Expected reasonable mean end error (< 250 ms), got ${errReport.meanAbsEndErrorMs} ms", errReport.meanAbsEndErrorMs < 250.0)

        // Bridge events emitted with projectId & requestId preserved
        assertTrue(events.any { it is AudioEventV12.AlignmentStarted })
        assertTrue(events.any { it is AudioEventV12.AlignmentProgress })
        assertTrue(events.any { it is AudioEventV12.AlignmentCompleted })
        assertTrue(events.all { it.projectId == "proj_id_en_mix" && it.requestId == "req_align_01" })
    }

    @Test
    fun `10_1 empty transcript silent audio manual overrides and crash-safe atomic write`() {
        val sr = 44_100
        val silentArr = FloatArray(sr * 2) // 2 seconds of silence
        val silentPcm = DecodedAudioPcm(
            sampleRate = sr,
            channels = 1,
            monoSamples = silentArr,
            interleavedSamples = silentArr,
            formatLabel = "pcm_test"
        )

        // 1. Empty transcript -> NEEDS_TRANSCRIPT_OR_PROVIDER (no fake success)
        val noTranscript = ForcedAlignmentEngine.alignTranscriptToPcm(
            projectId = "proj_empty",
            audioAssetId = "vo_empty",
            pcm = silentPcm,
            transcript = "   "
        )
        assertEquals(AlignmentStatus.NEEDS_TRANSCRIPT_OR_PROVIDER, noTranscript.alignmentStatus)
        assertTrue(noTranscript.words.isEmpty())
        assertTrue(ForcedAlignmentEngine.validateDocument(noTranscript).valid)

        // 2. Silent audio with transcript -> READY_WITH_LOW_CONFIDENCE (explicit warning)
        val silentAligned = ForcedAlignmentEngine.alignTranscriptToPcm(
            projectId = "proj_silent",
            audioAssetId = "vo_silent",
            pcm = silentPcm,
            transcript = "Tes suara sunyi"
        )
        assertEquals(AlignmentStatus.READY_WITH_LOW_CONFIDENCE, silentAligned.alignmentStatus)
        assertEquals(3, silentAligned.words.size)
        assertTrue(silentAligned.words.all { it.uncertain })

        // 3. Manual user override persists across atomic write/read
        val overridden = ForcedAlignmentEngine.applyManualWordOverride(
            doc = silentAligned,
            wordIndex = 1,
            newStartSec = 0.60,
            newEndSec = 1.15,
            newWordText = "suara!"
        )
        assertEquals("suara!", overridden.words[1].word)
        assertTrue(overridden.words[1].manualOverride)
        assertFalse(overridden.words[1].uncertain)

        val tmpDir = Files.createTempDirectory("phase4_align_atomic").toFile()
        try {
            val target = File(tmpDir, "wordTimestamps.json")
            ForcedAlignmentEngine.writeAtomic(target, overridden)
            val loaded = ForcedAlignmentEngine.readValidated(target)
            assertEquals("suara!", loaded.words[1].word)
            assertEquals(0.60, loaded.words[1].startSec, 1e-6)
            assertTrue(loaded.words[1].manualOverride)

            // 4. Simulated crash before atomic rename preserves previous valid file intact
            val edited2 = ForcedAlignmentEngine.applyManualWordOverride(loaded, 0, 0.05, 0.45, "CORRUPTED_ATTEMPT")
            var threw = false
            try {
                ForcedAlignmentEngine.writeAtomic(target, edited2, simulateFailureAfterTempWrite = true)
            } catch (_: IllegalStateException) {
                threw = true
            }
            assertTrue("Expected simulated write crash", threw)
            val survived = ForcedAlignmentEngine.readValidated(target)
            assertEquals("Tes", survived.words[0].word)
            assertEquals("suara!", survived.words[1].word)
        } finally {
            tmpDir.deleteRecursively()
        }
    }

    @Test
    fun `10_1 validation rejects dishonest TRUE_FORCED_ALIGNMENT claim when no acoustic model is bundled`() {
        val dishonestDoc = WordTimestampsDocument(
            projectId = "proj_dishonest",
            audioAssetId = "vo_1",
            alignmentMethod = AlignmentMethod.TRUE_FORCED_ALIGNMENT,
            alignmentStatus = AlignmentStatus.READY,
            transcriptSource = TranscriptSource.USER_SCRIPT,
            language = "en-US",
            sampleRate = 48_000,
            durationSec = 1.0,
            words = listOf(
                WordTimestampEntry(
                    index = 0,
                    word = "hello",
                    normalized = "hello",
                    startSec = 0.1,
                    endSec = 0.5,
                    confidence = 0.9
                )
            )
        )
        val res = ForcedAlignmentEngine.validateDocument(dishonestDoc)
        assertFalse(res.valid)
        assertTrue(res.errors.any { it.contains("TRUE_FORCED_ALIGNMENT") })
    }

    // =========================================================================
    // SECTION 3: BYOK SPEECH CONSENT, KEYSTORE & NORMALIZATION SECURITY
    // =========================================================================

    @Test
    fun `section3 BYOK speech coordinator enforces explicit consent redacts secrets and normalizes Whisper output`() {
        val tmpDir = Files.createTempDirectory("phase4_byok_vault").toFile()
        try {
            val secretStore = InMemoryEncryptedSecretStore()
            val vault = SecureKeyVault(secretStore)
            val secretKey = "sk-test-super-secret-whisper-key-999999"
            vault.saveKey(ApiKeyProvider.WHISPER, secretKey)
            assertTrue(vault.hasKey(ApiKeyProvider.WHISPER))

            var capturedAuth: String? = null
            val mockTransport = object : SpeechAlignmentTransport {
                override fun postMultipartWhisper(
                    endpointUrl: String,
                    authHeaderValue: CharArray,
                    audioBytes: ByteArray,
                    fileName: String,
                    modelId: String,
                    language: String
                ): Pair<Int, String> {
                    capturedAuth = String(authHeaderValue)
                    val whisperJson = """
                        {
                          "text": "Halo dunia!",
                          "words": [
                            { "word": "Halo", "start": 0.12, "end": 0.48 },
                            { "word": "dunia!", "start": 0.50, "end": 0.96 }
                          ]
                        }
                    """.trimIndent()
                    return 200 to whisperJson
                }

                override fun postJsonGemini(
                    endpointUrl: String,
                    apiKeyChars: CharArray,
                    requestJson: String
                ): Pair<Int, String> = 200 to "{}"
            }

            val coordinator = ByokSpeechAlignmentCoordinator(vault, mockTransport)
            val dummyWav = buildWav16BitMono(FloatArray(4800), 48_000)

            // 1. Without consent -> blocked fail-closed
            val blocked = coordinator.requestWhisperWordAlignment(
                projectId = "proj_byok",
                audioAssetId = "vo_byok",
                audioBytes = dummyWav,
                sampleRate = 48_000,
                durationSec = 1.2,
                language = "id-ID",
                consent = null
            )
            assertFalse(blocked.ok)
            assertEquals("E_BYOK_CONSENT_REQUIRED", blocked.errorCode)
            assertNull(capturedAuth)

            // 2. With explicit consent -> executes over allowlisted HTTPS host and normalizes cleanly
            val disclosure = coordinator.buildDisclosure(
                providerId = "whisper_byok",
                endpointUrl = ByokSpeechAlignmentCoordinator.DEFAULT_WHISPER_ENDPOINT,
                audioAssetId = "vo_byok",
                audioBytes = dummyWav,
                language = "id-ID"
            )
            val consent = ByokConsentReceipt(
                userExplicitlyApproved = true,
                disclosure = disclosure,
                approvedAtEpochMs = System.currentTimeMillis()
            )
            val okRes = coordinator.requestWhisperWordAlignment(
                projectId = "proj_byok",
                audioAssetId = "vo_byok",
                audioBytes = dummyWav,
                sampleRate = 48_000,
                durationSec = 1.2,
                language = "id-ID",
                consent = consent
            )
            assertTrue("Expected BYOK Whisper alignment success: ${okRes.errorMessage}", okRes.ok)
            assertEquals(secretKey, capturedAuth)
            val doc = okRes.document!!
            assertEquals(2, doc.words.size)
            assertEquals("Halo", doc.words[0].word)
            // Secret key must NEVER appear in serialized wordTimestamps.json
            val serialized = doc.toJson().toString()
            assertFalse(serialized.contains(secretKey))

            // 3. Domain allowlist permits api.openai.com/api.groq.com for SPEECH_BYOK and rejects untrusted hosts
            val (_, cat) = DomainAllowlist.validateAndParseUrl(
                "https://api.openai.com/v1/audio/transcriptions",
                allowByokStockDomains = false,
                allowAiProviders = true
            )
            assertEquals(app.codetovideo.studio.net.TrustedDomainCategory.SPEECH_BYOK, cat)
            var untrustedBlocked = false
            try {
                DomainAllowlist.validateAndParseUrl("https://evil.example.com/steal-audio", allowByokStockDomains = true, allowAiProviders = true)
            } catch (_: SecurityException) {
                untrustedBlocked = true
            }
            assertTrue(untrustedBlocked)
        } finally {
            tmpDir.deleteRecursively()
        }
    }

    // =========================================================================
    // 10.4 CANONICAL BGM DUCKING TESTS
    // =========================================================================

    @Test
    fun `10_4 canonical BGM ducking verifies threshold attack release gain reduction silence restoration and preview-export parity`() {
        val sr = 48_000
        val durSec = 3.0
        // VO silent [0.0..0.8], loud speech [0.8..1.8], silent [1.8..3.0]
        val voMono = synthesizeSpeechEnvelopeMono(
            durationSec = durSec,
            sampleRate = sr,
            voicedWindows = listOf(0.80 to 1.80),
            speechAmp = 0.45f,
            noiseFloorAmp = 0.0f
        )
        val settings = DuckingSettings(
            enabled = true,
            duckAmountDb = 9.0,
            attackMs = 80.0,
            releaseMs = 240.0,
            thresholdDb = -32.0,
            lookaheadMs = 20.0,
            smoothing = DuckingSettings.SMOOTHING_ENVELOPE_FOLLOWER
        )

        val voDecoded = DecodedAudioPcm(sr, 1, voMono, voMono, "vo_duck_fixture")
        val curve = AudioDuckingEngine.generateDuckingCurve(
            projectId = "proj_duck_test",
            voPcm = voDecoded,
            totalDurationSec = durSec,
            sampleRate = sr,
            settings = settings
        )

        val valRes = AudioDuckingEngine.validateCurve(curve)
        assertTrue("Invalid ducking curve: ${valRes.errors}", valRes.valid)

        // Monotonic time ordering & no harsh gain jumps (> 2.5 dB per 10ms step)
        for (i in 1 until curve.points.size) {
            assertTrue(curve.points[i].timeSec > curve.points[i - 1].timeSec)
            val stepDb = abs(curve.points[i].gainDb - curve.points[i - 1].gainDb)
            assertTrue("Discontinuity detected: $stepDb dB in 10ms step", stepDb <= 2.5)
        }

        // Pre-speech silence [0.0..0.5]: unattenuated (0 dB / 1.0 linear)
        assertEquals(0.0, curve.evaluateGainDbAt(0.30), 0.15)
        assertEquals(1.0, curve.evaluateGainLinearAt(0.30), 0.02)

        // Mid-speech [1.30s]: attenuated near -9.0 dB
        val midDb = curve.evaluateGainDbAt(1.30)
        assertTrue("Expected BGM ducking around -9 dB during VO, got $midDb dB", midDb <= -7.0 && midDb >= -9.1)

        // Post-speech release restoration by 2.80s: restored near 0 dB
        val postDb = curve.evaluateGainDbAt(2.80)
        assertTrue("Expected BGM restored to ~0 dB after VO ends, got $postDb dB", postDb >= -0.3)

        // Deterministic duplicate evaluation & NLE display sampler parity
        val curve2 = AudioDuckingEngine.generateDuckingCurve("proj_duck_test", voDecoded, durSec, sr, settings)
        assertEquals(curve.toJson().toString(), curve2.toJson().toString())
        val nleDisplay = curve.sampleForTimelineDisplay(64)
        assertEquals(64, nleDisplay.size)
        for (pt in nleDisplay) {
            assertEquals(curve.evaluateGainDbAt(pt.timeSec), pt.gainDb, 0.01)
        }

        // Preview/Export identity: StreamingAudioMixer consumes the exact canonical curve
        val bgmStereo = sineStereo(durSec, sr, 220.0, 0.5f)
        val mixer = StreamingAudioMixer(sampleRate = sr, edgeFade = false, autoDucking = true)
        var duckedRegionEnergy = 0.0
        var quietRegionEnergy = 0.0
        var duckedCount = 0
        var quietCount = 0
        mixer.mixStreaming(
            totalFrames = (durSec * sr).toInt(),
            voiceover = null,
            bgmSource = ArrayStreamingPcmSource(bgmStereo, channels = 2),
            canonicalDuckingCurve = curve
        ) { pcm, len, startFrame, frames ->
            for (i in 0 until frames) {
                val lo = pcm[i * 4].toInt() and 0xFF
                val hi = pcm[i * 4 + 1].toInt()
                val s = ((hi shl 8) or lo).toShort() / 32768.0
                val t = (startFrame + i).toDouble() / sr
                if (t in 0.15..0.55) { quietRegionEnergy += s * s; quietCount++ }
                if (t in 1.10..1.50) { duckedRegionEnergy += s * s; duckedCount++ }
            }
        }
        val rmsQuiet = sqrt(quietRegionEnergy / max(1, quietCount))
        val rmsDucked = sqrt(duckedRegionEnergy / max(1, duckedCount))
        assertTrue("Canonical ducking curve must attenuate mixed BGM (unattenuated=$rmsQuiet, ducked=$rmsDucked)", rmsDucked < rmsQuiet * 0.50)
    }

    // =========================================================================
    // 10.5 OFFLINE -14 LUFS MASTERING BUS TESTS
    // =========================================================================

    @Test
    fun `10_5 mastering bus verifies 80Hz HPF compression multi-stem float mix BS1770-4 LUFS true-peak limiter and silent protection`() {
        val sr = 48_000

        // 1. 80 Hz HPF test: 30 Hz sub-rumble attenuated heavily vs 1000 Hz speech preserved
        val rumble = sineStereo(1.0, sr, 30.0, 0.5f)
        val speechTone = sineStereo(1.0, sr, 1000.0, 0.5f)
        val hpfOnly = VoProcessingConfig(enabled = true, highPassHz = 80.0, presenceEqEnabled = false, compressorEnabled = false)
        val rumbleOut = LoudnessMasterProcessor.processVoiceoverBus(rumble, sr, hpfOnly)
        val speechOut = LoudnessMasterProcessor.processVoiceoverBus(speechTone, sr, hpfOnly)
        val rmsRumbleIn = rmsStereo(rumble, sr / 4)
        val rmsRumbleOut = rmsStereo(rumbleOut, sr / 4)
        val rmsSpeechIn = rmsStereo(speechTone, sr / 4)
        val rmsSpeechOut = rmsStereo(speechOut, sr / 4)
        assertTrue("80Hz HPF must strongly attenuate 30Hz rumble (in=$rmsRumbleIn, out=$rmsRumbleOut)", rmsRumbleOut < rmsRumbleIn * 0.25)
        assertTrue("80Hz HPF must preserve 1kHz dialogue (in=$rmsSpeechIn, out=$rmsSpeechOut)", rmsSpeechOut > rmsSpeechIn * 0.90)

        // 2. BS.1770-4 Integrated LUFS calibration check: 1 kHz stereo sine of amplitude A = 0.25.
        // Per ITU-R BS.1770-4, the K-weighting pre-filter gain at ~1 kHz is +0.691 dB, which cancels
        // the -0.691 constant; stereo sum of mean-square energy is 2 * (A^2 / 2) = A^2 = 0.0625,
        // giving exact theoretical integrated loudness = 10 * log10(0.0625) = -12.0412 LUFS.
        val calSine = sineStereo(2.0, sr, 1000.0, 0.25f)
        val calMeas = LoudnessMasterProcessor.measureLoudnessAndTruePeak(calSine, sr, channels = 2)
        assertNotNull(calMeas.integratedLufs)
        assertEquals(-12.04, calMeas.integratedLufs!!, 0.15)

        // 3. Low-level voice + dense BGM + loud transient SFX multi-stem master -> normalized to -14 LUFS & <= -1.0 dBTP
        val durSec = 3.0
        val totalFrames = (durSec * sr).toInt()
        val lowVo = sineStereo(durSec, sr, 420.0, 0.04f) // quiet voice (~ -28 LUFS)
        val denseBgm = sineStereo(durSec, sr, 196.0, 0.12f)
        val transientSfx = FloatArray(totalFrames * 2)
        // Inject a hot transient burst at 1.2s exceeding 0 dBFS in sum
        for (i in 0 until 400) {
            val idx = (sr * 12 / 10 + i) * 2
            val burst = (sin(2.0 * PI * 2400.0 * i / sr) * 1.4).toFloat()
            transientSfx[idx] = burst
            transientSfx[idx + 1] = burst
        }
        val events = mutableListOf<AudioEventV12>()
        val mastered = LoudnessMasterProcessor.masterStems(
            totalFrames = totalFrames,
            sampleRate = sr,
            voSource = ArrayStreamingPcmSource(lowVo, channels = 2),
            bgmSource = ArrayStreamingPcmSource(denseBgm, channels = 2),
            sfxSource = ArrayStreamingPcmSource(transientSfx, channels = 2),
            config = MasteringConfig(targetIntegratedLufs = -14.0, truePeakCeilingDbtp = -1.0),
            onEvent = { events += it },
            projectId = "proj_master_01",
            requestId = "req_master_01"
        )
        assertTrue(mastered.result.ok)
        assertNotNull(mastered.result.measuredIntegratedLufs)
        assertTrue(
            "Expected final measured loudness near -14 LUFS (got ${mastered.result.measuredIntegratedLufs})",
            abs(mastered.result.measuredIntegratedLufs!! - (-14.0)) <= 1.2
        )
        assertTrue(
            "Expected true peak <= -0.95 dBTP (got ${mastered.result.measuredTruePeakDbtp})",
            mastered.result.measuredTruePeakDbtp <= -0.95
        )
        assertTrue("Expected limiter active on hot transient SFX", mastered.result.limiterActive)
        // Verify PCM16 byte length & zero NaN/overflow
        assertEquals(totalFrames * 4, mastered.pcm16Bytes.size)
        assertTrue(mastered.masteredStereoFloat.all { it.isFinite() && abs(it) <= 1.0f })
        assertTrue(events.any { it is AudioEventV12.MasteringStarted })
        assertTrue(events.any { it is AudioEventV12.MasteringCompleted })

        // 4. Silent input -> honest unavailable loudness, zero gain, warning emitted, NO fake -14 LUFS!
        val silentMaster = LoudnessMasterProcessor.masterStems(
            totalFrames = sr * 2,
            sampleRate = sr,
            voSource = ArrayStreamingPcmSource(FloatArray(sr * 4), channels = 2)
        )
        assertTrue(silentMaster.result.ok)
        assertNull("Silent master MUST NOT fabricate -14 LUFS", silentMaster.result.measuredIntegratedLufs)
        assertEquals(0.0, silentMaster.result.normalizationGainDb, 1e-9)
        assertTrue(silentMaster.result.warnings.isNotEmpty())
    }

    // =========================================================================
    // 10.6 AUDIO/VIDEO RATIONAL SYNCHRONIZATION TESTS
    // =========================================================================

    @Test
    fun `10_6 rational A-V sync verifies monotonic PTS origin priming padding and drift across integer and fractional frame rates`() {
        val configs = listOf(
            RationalFrameClock(24, 1) to 48_000,
            RationalFrameClock(30, 1) to 48_000,
            RationalFrameClock(60, 1) to 44_100,
            RationalFrameClock.NTSC_29_97 to 48_000,
            RationalFrameClock.FILM_23_976 to 48_000
        )

        for ((clock, sr) in configs) {
            val totalVideoFrames = 600 // ~10s to ~25s depending on fps
            val markers = listOf(0, 1, 29, 30, 120, 299, 450, 599)
            val report = AudioVideoSyncEngine.verifyAvSync(
                frameClock = clock,
                sampleRate = sr,
                totalVideoFrames = totalVideoFrames,
                markerVideoFrames = markers,
                encoderPrimingSamples = AudioVideoSyncEngine.DEFAULT_AAC_PRIMING_SAMPLES
            )
            assertTrue("Sync report failed for ${clock.fpsNumerator}/${clock.fpsDenominator} @ ${sr}Hz: ${report.toJson()}", report.passed)
            assertTrue(report.videoPtsMonotonic)
            assertTrue(report.audioPtsMonotonic)
            assertTrue(report.originAligned)
            assertTrue("Max drift ${report.maxDriftMs}ms exceeded 20ms", report.maxDriftMs <= 1.0)
            assertTrue("Max drift ${report.maxDriftFrames} frames exceeded 1 frame", report.withinOneVideoFrame)
            assertEquals(AudioVideoSyncEngine.DEFAULT_AAC_PRIMING_SAMPLES, report.encoderPrimingSamples)
            assertTrue(report.trailingPaddingSamples in 0 until AudioVideoSyncEngine.AAC_LC_FRAME_SAMPLES)
        }

        // Verify deterministic Hann-sinc stereo resampler 44.1 kHz -> 48 kHz preserves duration & frequency
        val in441 = sineStereo(0.5, 44_100, 1000.0, 0.5f)
        val out48 = AudioVideoSyncEngine.resampleStereoFloat(in441, 44_100, 48_000)
        assertEquals(24_000 * 2, out48.size)
        assertTrue(out48.all { it.isFinite() })
        val rmsOut = rmsStereo(out48, 2000)
        assertTrue("Resampled 1kHz sine should preserve RMS (~0.353), got $rmsOut", rmsOut in 0.30..0.40)
    }

    // =========================================================================
    // SECTION 9.5 BRIDGE EVENTS, SANDBOX ALLOWLIST & AUDIO VAULT
    // =========================================================================

    @Test
    fun `section9_5 all 12 audio bridge events validate against WebViewSandboxPolicy and Vault accepts WAV MP3 M4A`() {
        val sampleMastering = LoudnessMasterProcessor.masterStems(
            totalFrames = 48_000,
            sampleRate = 48_000,
            voSource = ArrayStreamingPcmSource(sineStereo(1.0, 48_000, 440.0, 0.25f), channels = 2)
        ).result

        val allEvents = listOf(
            AudioEventV12.AnalysisStarted("p1", "r1", "a1", 48000),
            AudioEventV12.AnalysisProgress("p1", "r1", "a1", 50.0, "rms"),
            AudioEventV12.AnalysisCompleted("p1", "r1", "a1", 2.0, 48000, 200),
            AudioEventV12.AnalysisFailed("p1", "r1", "a1", "E_FAIL", "fail"),
            AudioEventV12.AlignmentStarted("p1", "r1", "a1", "TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT"),
            AudioEventV12.AlignmentProgress("p1", "r1", "a1", 60.0, "vad"),
            AudioEventV12.AlignmentCompleted("p1", "r1", "a1", "TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT", "READY", 8),
            AudioEventV12.AlignmentFailed("p1", "r1", "a1", "E_FAIL", "fail"),
            AudioEventV12.MasteringStarted("p1", "r1", -14.0, -1.0),
            AudioEventV12.MasteringProgress("p1", "r1", 75.0, "limiting"),
            AudioEventV12.MasteringCompleted("p1", "r1", sampleMastering),
            AudioEventV12.MasteringFailed("p1", "r1", "E_ENC", "enc fail")
        )
        assertEquals(12, allEvents.size)

        for (ev in allEvents) {
            val env = ev.toEnvelopeJson()
            assertEquals(BridgeProtocolV12.PROTOCOL_VERSION, env.getInt("protocolVersion"))
            assertEquals("p1", env.getString("projectId"))
            assertEquals("r1", env.getString("requestId"))
            val parsed = WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = WebViewSandboxPolicy.ALLOWED_SCHEME,
                sourceHost = WebViewSandboxPolicy.ALLOWED_HOST,
                rawPayload = env.toString()
            )
            assertNotNull("Event type '${ev.eventType}' must be allowlisted in WebViewSandboxPolicy", parsed)
        }

        // Audio Vault supports .wav, .mp3, .m4a magic-byte validation & Vault manifest import
        val wavBytes = buildWav16BitMono(FloatArray(480), 48_000)
        assertEquals("wav", AssetPayloadValidator.validateBytes(wavBytes, ExpectedAssetFormat.WAV_AUDIO).validatedExtension)

        val mp3Bytes = ByteArray(64).apply {
            this[0] = 'I'.code.toByte(); this[1] = 'D'.code.toByte(); this[2] = '3'.code.toByte()
            this[3] = 3; this[4] = 0
        }
        assertEquals("mp3", AssetPayloadValidator.validateBytes(mp3Bytes, ExpectedAssetFormat.MP3_AUDIO).validatedExtension)

        val m4aBytes = ByteArray(32).apply {
            this[3] = 24
            this[4] = 'f'.code.toByte(); this[5] = 't'.code.toByte(); this[6] = 'y'.code.toByte(); this[7] = 'p'.code.toByte()
            this[8] = 'M'.code.toByte(); this[9] = '4'.code.toByte(); this[10] = 'A'.code.toByte(); this[11] = ' '.code.toByte()
        }
        assertEquals("m4a", AssetPayloadValidator.validateBytes(m4aBytes, ExpectedAssetFormat.M4A_AUDIO).validatedExtension)
        assertEquals("audio/mp4", WebViewSandboxPolicy.resolveMimeType("/project-vault/p1/assets/vo.m4a"))

        // Vault manager imports audio asset and records local assetId (no absolute path in manifest)
        val tmpRoot = Files.createTempDirectory("phase4_audio_vault").toFile()
        try {
            val importRes = ProjectVaultManager.importBytes(
                projectDir = tmpRoot,
                projectId = "proj_v4",
                alias = "narrator_vo",
                originalFileName = "narrator.wav",
                rawBytes = wavBytes,
                mimeHint = "audio/wav"
            )
            assertTrue("Expected Vault WAV import success: ${importRes.errorMessage}", importRes.ok)
            val entry = importRes.asset!!
            assertEquals("audio", entry.type)
            assertFalse(entry.relativePath.startsWith("/"))
            val resolved = ProjectVaultManager.resolveAsset(tmpRoot, "proj_v4", "narrator_vo", verifyChecksum = true)
            assertTrue("Expected Vault audio resolve success: ${resolved.errorMessage}", resolved.ok)
            assertTrue(resolved.file!!.isFile)
        } finally {
            tmpRoot.deleteRecursively()
        }
    }

    private fun rmsStereo(interleaved: FloatArray, skipFrames: Int): Double {
        val totalFrames = interleaved.size / 2
        var sum = 0.0
        var count = 0
        for (f in skipFrames until totalFrames) {
            val l = interleaved[f * 2].toDouble()
            val r = interleaved[f * 2 + 1].toDouble()
            sum += 0.5 * (l * l + r * r)
            count++
        }
        return sqrt(sum / max(1, count))
    }
}
