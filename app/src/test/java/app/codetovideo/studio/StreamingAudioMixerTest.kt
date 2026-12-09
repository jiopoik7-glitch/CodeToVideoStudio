package app.codetovideo.studio

import app.codetovideo.studio.render.ArrayStreamingPcmSource
import app.codetovideo.studio.render.AudioRenderCancelledException
import app.codetovideo.studio.render.ProceduralAudioEngine
import app.codetovideo.studio.render.StreamingAudioMixer
import app.codetovideo.studio.render.StreamingSfxWindow
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.ByteArrayOutputStream
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin

class StreamingAudioMixerTest {

    @Test
    fun chunkBoundaryContinuity_matchesSingleChunkBitForBit() {
        val sampleRate = 44_100
        val totalFrames = 10_000 // non-multiple of 1024 and 4096

        val voSamples = FloatArray(totalFrames) { i ->
            if (i in 2000..6500) (sin(2.0 * PI * 320.0 * i / sampleRate) * 0.45).toFloat() else 0f
        }
        val cueFrames = 3000
        val cueDry = FloatArray(cueFrames * 2) { idx ->
            val f = idx / 2
            (sin(2.0 * PI * 180.0 * f / sampleRate) * 0.35).toFloat()
        }
        val cueRev = FloatArray(cueFrames * 2) { idx -> cueDry[idx] * 0.4f }
        val cueWindow = StreamingSfxWindow(
            startFrame = 3500,
            frames = cueFrames,
            dryStereo = cueDry,
            revStereo = cueRev,
            isImpact = true,
            impactGain = 0.8f
        )

        fun runWithChunkSize(chunkSize: Int): ByteArray {
            val mixer = StreamingAudioMixer(
                sampleRate = sampleRate,
                chunkFrames = chunkSize,
                edgeFade = true,
                autoDucking = true
            )
            val out = ByteArrayOutputStream(totalFrames * 4)
            mixer.mixStreaming(
                totalFrames = totalFrames,
                voiceover = ArrayStreamingPcmSource(voSamples, channels = 1, offsetFrames = 0, loop = false, gain = 0.9f),
                bedGenerators = listOf(StreamingAudioMixer.continuousSineBed(220.0, 0.35f, 0.25f, sampleRate)),
                sfxWindowProvider = { start, end ->
                    if (cueWindow.endFrameExclusive > start && cueWindow.startFrame < end) listOf(cueWindow) else emptyList()
                }
            ) { bytes, len, _, _ ->
                out.write(bytes, 0, len)
            }
            return out.toByteArray()
        }

        val referenceSingleChunk = runWithChunkSize(12_000)
        val chunked4096 = runWithChunkSize(4096)
        val chunked1024 = runWithChunkSize(1024)

        assertEquals(totalFrames * 4, referenceSingleChunk.size)
        assertArrayEquals("4096-frame streaming must match single-chunk output bit-for-bit", referenceSingleChunk, chunked4096)
        assertArrayEquals("1024-frame streaming must match single-chunk output bit-for-bit", referenceSingleChunk, chunked1024)

        // Verify zero silence gaps and no large click jumps at chunk boundaries (1024, 4096, 8192)
        val shorts = ShortArray(totalFrames * 2)
        for (i in shorts.indices) {
            val lo = chunked4096[i * 2].toInt() and 0xFF
            val hi = chunked4096[i * 2 + 1].toInt() shl 8
            shorts[i] = (lo or hi).toShort()
        }
        for (boundaryFrame in listOf(1024, 4096, 8192)) {
            val prevL = shorts[(boundaryFrame - 1) * 2].toInt()
            val curL = shorts[boundaryFrame * 2].toInt()
            val deltaL = abs(curL - prevL)
            assertTrue("Detected click/discontinuity at frame $boundaryFrame (delta=$deltaL)", deltaL < 3500)
        }
    }

    @Test
    fun monoAndStereoSources_respectOffsetAndLooping() {
        val monoSrc = ArrayStreamingPcmSource(
            samples = floatArrayOf(0.25f, 0.50f, 0.75f),
            channels = 1,
            offsetFrames = 10,
            loop = true,
            gain = 0.8f
        )
        val lr = FloatArray(2)
        monoSrc.sampleStereoAt(9, lr)
        assertEquals(0f, lr[0], 1e-6f)
        assertEquals(0f, lr[1], 1e-6f)

        monoSrc.sampleStereoAt(10, lr)
        assertEquals(0.20f, lr[0], 1e-5f)
        assertEquals(0.20f, lr[1], 1e-5f)

        monoSrc.sampleStereoAt(13, lr) // wraps to index 0
        assertEquals(0.20f, lr[0], 1e-5f)
        assertEquals(0.20f, lr[1], 1e-5f)

        val stereoSrc = ArrayStreamingPcmSource(
            samples = floatArrayOf(0.1f, -0.2f, 0.3f, -0.4f),
            channels = 2,
            offsetFrames = 2,
            loop = false,
            gain = 1.0f
        )
        stereoSrc.sampleStereoAt(3, lr)
        assertEquals(0.3f, lr[0], 1e-5f)
        assertEquals(-0.4f, lr[1], 1e-5f)

        stereoSrc.sampleStereoAt(4, lr) // past end, non-looping -> exact silence
        assertEquals(0f, lr[0], 1e-6f)
        assertEquals(0f, lr[1], 1e-6f)
    }

    @Test
    fun cancellationStopsStreamingPromptly() {
        val mixer = StreamingAudioMixer(chunkFrames = 1024)
        var chunksProcessed = 0
        try {
            mixer.mixStreaming(
                totalFrames = 44_100 * 10,
                bedGenerators = listOf(StreamingAudioMixer.continuousSineBed(440.0, 0.2f)),
                isCancelled = { chunksProcessed >= 3 }
            ) { _, _, _, _ ->
                chunksProcessed++
            }
            fail("Expected AudioRenderCancelledException when cancellation triggers")
        } catch (_: AudioRenderCancelledException) {
            assertEquals(3, chunksProcessed)
        }
    }

    @Test
    fun workingMemoryAccountingAt180Seconds_isStrictlyBelow8MiB() {
        val durationSeconds = 180
        val totalFrames = durationSeconds * ProceduralAudioEngine.SAMPLE_RATE
        val mixer = StreamingAudioMixer(
            sampleRate = ProceduralAudioEngine.SAMPLE_RATE,
            chunkFrames = StreamingAudioMixer.DEFAULT_CHUNK_FRAMES,
            edgeFade = true,
            autoDucking = true
        )

        val bgmGen = ProceduralAudioEngine.createStreamingProceduralBgmGenerator(
            durSec = durationSeconds.toDouble(),
            preset = "editorial_minimal_pad",
            vol = 0.55f,
            seed = 115
        )
        val ambGen = ProceduralAudioEngine.createStreamingAmbienceGenerator(
            durSec = durationSeconds.toDouble(),
            type = "botanical_air",
            vol = 0.40f,
            seed = 42
        )

        // Simulate 12 periodic SFX cue windows across the 180s timeline, evicted immediately after their window ends
        val cueDurationFrames = 22_050 // 0.5s
        val activeWindows = mutableListOf<StreamingSfxWindow>()
        var nextCueIdx = 0
        val cueStarts = IntArray(12) { idx -> (idx * 14 + 2) * ProceduralAudioEngine.SAMPLE_RATE }

        var totalBytesEmitted = 0L
        var nonZeroSamples = 0L

        val accounting = mixer.mixStreaming(
            totalFrames = totalFrames,
            bedGenerators = listOf(bgmGen, ambGen),
            sfxWindowProvider = { chunkStart, chunkEnd ->
                activeWindows.removeAll { it.endFrameExclusive <= chunkStart }
                while (nextCueIdx < cueStarts.size && cueStarts[nextCueIdx] < chunkEnd) {
                    val sf = cueStarts[nextCueIdx++]
                    val dry = FloatArray(cueDurationFrames * 2) { 0.1f }
                    val rev = FloatArray(cueDurationFrames * 2) { 0.04f }
                    activeWindows += StreamingSfxWindow(
                        startFrame = sf,
                        frames = cueDurationFrames,
                        dryStereo = dry,
                        revStereo = rev,
                        isImpact = nextCueIdx % 2 == 0,
                        impactGain = 0.7f
                    )
                }
                activeWindows
            }
        ) { pcm, len, _, _ ->
            totalBytesEmitted += len
            if (pcm[0].toInt() != 0 || pcm[1].toInt() != 0) nonZeroSamples++
        }

        assertEquals(totalFrames.toLong() * 4L, totalBytesEmitted)
        assertTrue("180s streaming render must produce audible output", nonZeroSamples > 100)
        assertTrue(
            "Streaming mixer working memory (${accounting.totalMixerWorkingMiB} MiB) must be strictly < 8 MiB at 180s",
            accounting.totalMixerWorkingBytes < StreamingAudioMixer.MAX_ALLOWED_WORKING_MEMORY_BYTES
        )
        // Sanity check: even with peak active cue window, working memory should be well under 2 MiB
        assertTrue(
            "Expected working memory < 2 MiB, got ${accounting.totalMixerWorkingMiB} MiB",
            accounting.totalMixerWorkingBytes < 2L * 1024L * 1024L
        )
    }
}
