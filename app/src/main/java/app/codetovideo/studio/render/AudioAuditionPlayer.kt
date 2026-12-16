package app.codetovideo.studio.render

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import java.util.concurrent.Executors

/** Thread-safe in-app SFX, Ambience & Procedural BGM audition player v4.0. */
object AudioAuditionPlayer {
    private val executor = Executors.newSingleThreadExecutor()
    @Volatile private var activeTrack: AudioTrack? = null

    fun stop() {
        executor.execute {
            releaseActiveTrack()
        }
    }

    private fun releaseActiveTrack() {
        val current = activeTrack
        activeTrack = null
        if (current != null) {
            runCatching { current.stop() }
            runCatching { current.release() }
        }
    }

    fun play(
        context: Context,
        sfx: String,
        pitch: Float = 1.0f,
        pan: Float = 0.0f,
        reverb: String = "room"
    ) {
        val appCtx = context.applicationContext
        val resolved = SfxCatalog.resolveAlias(sfx)
        executor.execute {
            playPcmInternal(ProceduralAudioEngine.synthesizeSingleSfxPcm(appCtx, resolved, pitch, pan, reverb))
        }
    }

    fun playAmbience(ambience: String) {
        executor.execute {
            playPcmInternal(ProceduralAudioEngine.synthesizeAmbiencePreviewPcm(ambience))
        }
    }

    fun playBgmPreset(preset: String) {
        executor.execute {
            playPcmInternal(ProceduralAudioEngine.synthesizeBgmPreviewPcm(preset))
        }
    }

    private fun playPcmInternal(pcm: ByteArray) {
        releaseActiveTrack()
        if (pcm.isEmpty()) return
        var track: AudioTrack? = null
        try {
            val created = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(ProceduralAudioEngine.SAMPLE_RATE)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                        .build()
                )
                .setBufferSizeInBytes(pcm.size.coerceAtLeast(4096))
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build()
            track = created
            created.write(pcm, 0, pcm.size)
            created.play()
            activeTrack = created
        } catch (_: Throwable) {
            runCatching { track?.stop() }
            runCatching { track?.release() }
        }
    }
}
