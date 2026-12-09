package app.codetovideo.studio

import app.codetovideo.studio.render.AudioEnvelopeAnalyzer
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.sin

class AudioEnvelopeSoaV2Test {

    private fun generateStereoSine(durationSec: Double, freqHz: Double, amp: Float, sampleRate: Int = 44100): FloatArray {
        val frames = (durationSec * sampleRate).toInt()
        val buf = FloatArray(frames * 2)
        for (i in 0 until frames) {
            val s = (sin(2.0 * PI * freqHz * i / sampleRate) * amp).toFloat()
            buf[i * 2] = s
            buf[i * 2 + 1] = s
        }
        return buf
    }

    @Test
    fun analyzePcmBuffers_emitsValidSoaV2SchemaWithUniformLengths() {
        val voPcm = generateStereoSine(durationSec = 2.0, freqHz = 320.0, amp = 0.65f)
        val bgmPcm = generateStereoSine(durationSec = 2.0, freqHz = 80.0, amp = 0.55f)

        val table = AudioEnvelopeAnalyzer.analyzePcmBuffers(
            fps = 30,
            durationSeconds = 2,
            voPcm = voPcm,
            bgmPcm = bgmPcm
        )
        assertEquals(2, table.version)
        assertEquals("soa", table.format)
        assertEquals(60, table.totalFrames)

        val json = table.toJson()
        val validation = AudioEnvelopeAnalyzer.validateSoaJson(json)
        assertTrue("Expected valid SoA v2 JSON, got errors: ${validation.errors}", validation.valid)
        assertEquals(2, json.getInt("version"))
        assertEquals("soa", json.getString("format"))
        assertEquals(60, json.getInt("totalFrames"))

        val vo = json.getJSONObject("vo")
        assertEquals(60, vo.getJSONArray("rms").length())
        assertEquals(60, vo.getJSONArray("peak").length())
        assertEquals(60, vo.getJSONArray("active").length())
        assertEquals(60, vo.getJSONArray("mouthOpen").length())
        assertEquals(60, vo.getJSONArray("syllablePulse").length())
        assertTrue("Active VO sine wave must produce non-zero RMS", vo.getJSONArray("rms").getDouble(15) > 0.1)

        val bgm = json.getJSONObject("bgm")
        assertEquals(60, bgm.getJSONArray("rms").length())
        assertEquals(60, bgm.getJSONArray("bass").length())
        assertEquals(60, bgm.getJSONArray("mid").length())
        assertEquals(60, bgm.getJSONArray("treble").length())
        assertEquals(60, bgm.getJSONArray("beat").length())
        assertEquals(60, bgm.getJSONArray("beatIntensity").length())
        assertEquals(60, bgm.getJSONArray("onset").length())
        assertTrue("Active 80 Hz BGM sine must register bass energy", bgm.getJSONArray("bass").getDouble(15) > 0.1)
    }

    @Test
    fun silenceAndEmptyAudio_produceExactZeroEnergy() {
        val silentPcm = FloatArray(44100 * 2) // 1s of exact 0.0f
        val tableSilent = AudioEnvelopeAnalyzer.analyzePcmBuffers(
            fps = 30,
            durationSeconds = 1,
            voPcm = silentPcm,
            bgmPcm = silentPcm
        )
        val jsonSilent = tableSilent.toJson()
        assertTrue(AudioEnvelopeAnalyzer.validateSoaJson(jsonSilent).valid)
        val energy = jsonSilent.getJSONArray("energy")
        val voRms = jsonSilent.getJSONObject("vo").getJSONArray("rms")
        val bgmRms = jsonSilent.getJSONObject("bgm").getJSONArray("rms")
        for (i in 0 until 30) {
            assertEquals("Silent frame $i energy must be exact 0.0", 0.0, energy.getDouble(i), 0.0)
            assertEquals("Silent frame $i vo.rms must be exact 0.0", 0.0, voRms.getDouble(i), 0.0)
            assertEquals("Silent frame $i bgm.rms must be exact 0.0", 0.0, bgmRms.getDouble(i), 0.0)
        }

        val tableEmpty = AudioEnvelopeAnalyzer.analyzePcmBuffers(
            fps = 30,
            durationSeconds = 0,
            voPcm = FloatArray(0),
            bgmPcm = null
        )
        val jsonEmpty = tableEmpty.toJson()
        assertEquals(0, jsonEmpty.getInt("totalFrames"))
        assertTrue(AudioEnvelopeAnalyzer.validateSoaJson(jsonEmpty).valid)
    }

    @Test
    fun nonFinitePcm_isRejectedImmediately() {
        val nanPcm = FloatArray(100) { if (it == 42) Float.NaN else 0.1f }
        var nanRejected = false
        try {
            AudioEnvelopeAnalyzer.analyzePcmBuffers(fps = 30, durationSeconds = 1, voPcm = nanPcm, bgmPcm = null)
        } catch (_: IllegalArgumentException) {
            nanRejected = true
        }
        assertTrue("NaN PCM sample must throw IllegalArgumentException", nanRejected)

        val infPcm = FloatArray(100) { if (it == 10) Float.POSITIVE_INFINITY else 0.1f }
        var infRejected = false
        try {
            AudioEnvelopeAnalyzer.analyzePcmBuffers(fps = 30, durationSeconds = 1, voPcm = null, bgmPcm = infPcm)
        } catch (_: IllegalArgumentException) {
            infRejected = true
        }
        assertTrue("Infinite PCM sample must throw IllegalArgumentException", infRejected)
    }

    @Test
    fun validateSoaJson_rejectsUnequalChannelLengths() {
        val valid = AudioEnvelopeAnalyzer.analyzePcmBuffers(
            fps = 30,
            durationSeconds = 1,
            voPcm = null,
            bgmPcm = null
        ).toJson()
        // Corrupt vo.peak length to mismatch totalFrames (30)
        valid.getJSONObject("vo").put("peak", JSONArray(listOf(0.0, 0.0, 0.0)))
        val res = AudioEnvelopeAnalyzer.validateSoaJson(valid)
        assertFalse("Mismatched channel length must fail validation", res.valid)
        assertTrue(res.errors.any { it.contains("vo.peak") })
    }

    @Test
    fun offsetAlignment_shiftsVoiceoverEnvelopeDeterministically() {
        // 1 second of audio placed at +1.0s offset inside a 3s clip (90 frames @ 30fps)
        val voPcm = generateStereoSine(durationSec = 1.0, freqHz = 440.0, amp = 0.7f)
        val delayed = AudioEnvelopeAnalyzer.analyzePcmBuffers(
            fps = 30,
            durationSeconds = 3,
            voPcm = voPcm,
            voOffsetSec = 1.0f,
            bgmPcm = null
        )
        // Before 1.0s (frames 0..25): silent
        for (f in 0..25) {
            assertEquals("Frame $f before +1.0s offset must be silent", 0f, delayed.vo[f].rms, 0f)
        }
        // Inside 1.0s..2.0s (frame 45): active
        assertTrue("Frame 45 inside offset window must be active", delayed.vo[45].rms > 0.15f)
        // After 2.0s (frame 75): silent again
        assertEquals("Frame 75 after offset window must be silent", 0f, delayed.vo[75].rms, 0f)

        // Negative offset (-0.5s): starts at 0.5s into PCM, ends at 0.5s of clip
        val early = AudioEnvelopeAnalyzer.analyzePcmBuffers(
            fps = 30,
            durationSeconds = 2,
            voPcm = voPcm,
            voOffsetSec = -0.5f,
            bgmPcm = null
        )
        assertTrue("Frame 5 with -0.5s offset must be active", early.vo[5].rms > 0.15f)
        assertEquals("Frame 25 after -0.5s shifted clip must be silent", 0f, early.vo[25].rms, 0f)
    }

    @Test
    fun repeatedAnalysis_isBitIdenticalDeterministic() {
        val voPcm = generateStereoSine(durationSec = 1.0, freqHz = 360.0, amp = 0.5f)
        val bgmPcm = generateStereoSine(durationSec = 1.0, freqHz = 95.0, amp = 0.4f)
        val a = AudioEnvelopeAnalyzer.analyzePcmBuffers(30, 1, voPcm, bgmPcm = bgmPcm).toJson().toString()
        val b = AudioEnvelopeAnalyzer.analyzePcmBuffers(30, 1, voPcm, bgmPcm = bgmPcm).toJson().toString()
        assertEquals("Repeated SoA v2 envelope analysis must be byte-identical", a, b)
    }
}
