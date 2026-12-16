package app.codetovideo.studio.render

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaFormat
import android.media.MediaMuxer
import android.opengl.EGL14
import android.opengl.EGLExt
import android.opengl.GLES20
import android.util.Log
import android.view.Surface
import java.io.FileDescriptor
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Pure JVM-testable descriptor of an AVC encoder's supported capabilities.
 */
data class VideoCodecCapabilitySpec(
    val name: String,
    val isHardwareAccelerated: Boolean,
    val minWidth: Int,
    val maxWidth: Int,
    val minHeight: Int,
    val maxHeight: Int,
    val widthAlignment: Int,
    val heightAlignment: Int,
    val minBitrate: Int,
    val maxBitrate: Int,
    val supportsSizeAndRate: (width: Int, height: Int, fps: Double) -> Boolean
)

/**
 * Resolved hardware-safe video configuration validated against codec capabilities.
 */
data class ResolvedVideoConfig(
    val codecName: String,
    val width: Int,
    val height: Int,
    val fps: Int,
    val bitRate: Int,
    val adjustedFromRequested: Boolean
)

/**
 * Validates requested video export dimensions, alignment, and bitrate against available
 * AVC encoder capabilities with deterministic aligned fallback.
 */
object VideoCapabilityResolver {
    fun alignDown(value: Int, alignment: Int, minVal: Int, maxVal: Int): Int {
        val align = alignment.coerceAtLeast(2)
        val clamped = value.coerceIn(minVal, maxVal)
        val aligned = (clamped / align) * align
        return aligned.coerceAtLeast(((minVal + align - 1) / align) * align).coerceAtMost(maxVal)
    }

    fun computeBitrate(width: Int, height: Int, fps: Int, quality: String, minBitrate: Int, maxBitrate: Int): Int {
        val multiplier = when (quality) {
            "low" -> 0.75
            "high" -> 1.85
            "ultra" -> 2.65
            else -> 1.15
        }
        val wanted = (width.toLong() * height * fps * 0.085 * multiplier).roundToInt()
        return wanted.coerceIn(minBitrate, maxBitrate)
    }

    fun resolve(
        specs: List<VideoCodecCapabilitySpec>,
        requestedWidth: Int,
        requestedHeight: Int,
        requestedFps: Int,
        quality: String
    ): ResolvedVideoConfig {
        require(requestedWidth >= 2 && requestedHeight >= 2) {
            "Dimensi video tidak valid: ${requestedWidth}x${requestedHeight}"
        }
        require(requestedFps in 1..120) { "FPS tidak valid: $requestedFps" }

        // Prioritize hardware-accelerated codecs (minSdk = 29 guarantees isHardwareAccelerated)
        val ordered = specs.sortedByDescending { it.isHardwareAccelerated }

        // Pass 1: Exact requested size & rate
        for (spec in ordered) {
            if (requestedWidth % spec.widthAlignment.coerceAtLeast(2) == 0 &&
                requestedHeight % spec.heightAlignment.coerceAtLeast(2) == 0 &&
                requestedWidth in spec.minWidth..spec.maxWidth &&
                requestedHeight in spec.minHeight..spec.maxHeight &&
                spec.supportsSizeAndRate(requestedWidth, requestedHeight, requestedFps.toDouble())
            ) {
                return ResolvedVideoConfig(
                    codecName = spec.name,
                    width = requestedWidth,
                    height = requestedHeight,
                    fps = requestedFps,
                    bitRate = computeBitrate(requestedWidth, requestedHeight, requestedFps, quality, spec.minBitrate, spec.maxBitrate),
                    adjustedFromRequested = false
                )
            }
        }

        // Pass 2: Safe aligned fallback within codec bounds
        for (spec in ordered) {
            val alignedW = alignDown(requestedWidth, spec.widthAlignment, spec.minWidth, spec.maxWidth)
            val alignedH = alignDown(requestedHeight, spec.heightAlignment, spec.minHeight, spec.maxHeight)
            if (spec.supportsSizeAndRate(alignedW, alignedH, requestedFps.toDouble())) {
                return ResolvedVideoConfig(
                    codecName = spec.name,
                    width = alignedW,
                    height = alignedH,
                    fps = requestedFps,
                    bitRate = computeBitrate(alignedW, alignedH, requestedFps, quality, spec.minBitrate, spec.maxBitrate),
                    adjustedFromRequested = (alignedW != requestedWidth || alignedH != requestedHeight)
                )
            }
        }

        throw IllegalStateException(
            "Perangkat tidak menemukan encoder H.264 untuk ${requestedWidth}x${requestedHeight} @ ${requestedFps} FPS. Coba 480p/720p atau perangkat lain."
        )
    }
}

/**
 * Pure JVM-testable monotonic PTS and BufferInfo.flags preservation guard for muxer tracks.
 */
class MuxerTrackSequencer(private val trackLabel: String) {
    private var lastPtsUs: Long = -1L

    fun nextMonotonicPtsUs(candidatePtsUs: Long): Long {
        require(candidatePtsUs >= 0L) { "$trackLabel PTS must be >= 0, got $candidatePtsUs" }
        val safePts = if (lastPtsUs < 0L) candidatePtsUs else max(lastPtsUs + 1L, candidatePtsUs)
        lastPtsUs = safePts
        return safePts
    }

    fun preserveSampleFlags(rawFlags: Int): Int {
        // Strip codec-config / EOS markers from written media samples while preserving sync/keyframe flags
        return rawFlags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG.inv() and MediaCodec.BUFFER_FLAG_END_OF_STREAM.inv()
    }
}

/**
 * Pure JVM-testable finish/release coordinator guaranteeing:
 * - [finish] propagates terminal muxer/codec errors (never swallowed).
 * - [release] is strictly idempotent and never masks a primary exception from [finish].
 */
class EncoderLifecycleCoordinator(
    private val onFinishWork: () -> Unit,
    private val onStopMuxer: () -> Unit,
    private val onReleaseResources: () -> Unit,
    private val onLogCleanupWarning: (String, Throwable) -> Unit = { _, _ -> },
    private val canStopMuxer: () -> Boolean = { true }
) {
    var muxerStarted: Boolean = false
    var muxerStopped: Boolean = false
        private set
    var released: Boolean = false
        private set

    fun finish() {
        check(!released) { "Encoder sudah ditutup." }
        var primaryError: Throwable? = null
        try {
            onFinishWork()
            if (muxerStarted && !muxerStopped && canStopMuxer()) {
                onStopMuxer()
                muxerStopped = true
            }
        } catch (err: Throwable) {
            primaryError = err
            throw err
        } finally {
            try {
                releaseInternal(suppressMuxerStop = primaryError != null || muxerStopped)
            } catch (cleanupErr: Throwable) {
                if (primaryError != null) {
                    primaryError.addSuppressed(cleanupErr)
                }
                onLogCleanupWarning("Cleanup failure during encoder release", cleanupErr)
            }
        }
    }

    fun release() {
        releaseInternal(suppressMuxerStop = muxerStopped)
    }

    private fun releaseInternal(suppressMuxerStop: Boolean) {
        if (released) return
        released = true
        if (muxerStarted && !suppressMuxerStop && !muxerStopped && canStopMuxer()) {
            try {
                onStopMuxer()
                muxerStopped = true
            } catch (err: Throwable) {
                onLogCleanupWarning("Best-effort muxer.stop() during release failed", err)
            }
        }
        try {
            onReleaseResources()
        } catch (err: Throwable) {
            onLogCleanupWarning("Best-effort resource release failed", err)
        }
    }
}

/**
 * Hardware AVC encoder with interleaved AAC audio muxing (v11.5 hardened):
 * - Never terminates shared EGL_DEFAULT_DISPLAY (protects WebView WebGL2 context).
 * - Decouples strict [finish] (propagates terminal muxer/EOS errors) from idempotent [release].
 * - Enforces strictly monotonic PTS and preserves packet flags on both video and audio tracks.
 * - Sets BT.709 SDR color metadata with safe fallback if encoder rejects color keys.
 */
class MediaCodecSurfaceEncoder(
    outputFd: FileDescriptor,
    private val width: Int,
    private val height: Int,
    private val fps: Int,
    private val quality: String,
    private val audioTrack: EncodedAudioTrack? = null,
    fpsNumerator: Long = fps.toLong(),
    fpsDenominator: Long = 1L
) {
    private val frameClock = RationalFrameClock.fromFps(fps, fpsNumerator, fpsDenominator)
    private val codecInfo: MediaCodecInfo
    private val resolvedConfig: ResolvedVideoConfig
    private val codec: MediaCodec
    private val muxer: MediaMuxer
    private val inputSurface: Surface
    private val gl: EncoderEglRenderer
    private val videoSequencer = MuxerTrackSequencer("video")
    private val audioSequencer = MuxerTrackSequencer("audio")
    private val activeAudioPackets: List<EncodedAudioPacket> =
        audioTrack?.packets?.filter { it.data.isNotEmpty() }.orEmpty()
    private var pendingVideoFormat: MediaFormat? = null
    private var videoTrackIndex = -1
    private var audioTrackIndex = -1
    private var nextAudioPacket = 0
    private var videoSamplesWritten = 0
    private var audioSamplesWritten = 0
    private var muxerStarted = false

    private fun hasSamplesForAllTracks(): Boolean {
        if (!muxerStarted || videoSamplesWritten <= 0) return false
        if (audioTrackIndex >= 0 && audioSamplesWritten <= 0) return false
        return true
    }

    private val coordinator = EncoderLifecycleCoordinator(
        onFinishWork = {
            codec.signalEndOfInputStream()
            drainEncoder(waitForEnd = true)
            writeAudioUpTo(Long.MAX_VALUE)
            check(muxerStarted && videoSamplesWritten > 0) {
                "Encoder tidak menghasilkan frame video apa pun untuk MP4."
            }
        },
        onStopMuxer = {
            muxer.stop()
        },
        onReleaseResources = {
            safeCleanup("gl.release") { gl.release() }
            safeCleanup("codec.stop") { codec.stop() }
            safeCleanup("codec.release") { codec.release() }
            safeCleanup("inputSurface.release") { inputSurface.release() }
            safeCleanup("muxer.release") { muxer.release() }
        },
        onLogCleanupWarning = { msg, err ->
            Log.w(TAG, msg, err)
        },
        canStopMuxer = { hasSamplesForAllTracks() }
    )

    init {
        val (selectedInfo, resolved) = chooseCodecAndConfig(width, height, fps, quality)
        codecInfo = selectedInfo
        resolvedConfig = resolved

        var createdCodec: MediaCodec? = null
        var createdSurface: Surface? = null
        var createdMuxer: MediaMuxer? = null
        var createdGl: EncoderEglRenderer? = null
        try {
            val encWidth = resolved.width
            val encHeight = resolved.height
            val formatWithColor = createAvcFormat(encWidth, encHeight, fps, resolved.bitRate, includeBt709 = true)
            createdCodec = MediaCodec.createByCodecName(codecInfo.name)
            try {
                createdCodec.configure(formatWithColor, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            } catch (colorConfigErr: Throwable) {
                Log.w(TAG, "Encoder rejected BT.709 color metadata keys; retrying standard AVC format", colorConfigErr)
                val fallbackFormat = createAvcFormat(encWidth, encHeight, fps, resolved.bitRate, includeBt709 = false)
                createdCodec.configure(fallbackFormat, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            }
            createdSurface = createdCodec.createInputSurface()
            createdMuxer = MediaMuxer(outputFd, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            createdCodec.start()
            createdGl = EncoderEglRenderer(
                inputSurface = createdSurface,
                inputWidth = width,
                inputHeight = height,
                outputWidth = encWidth,
                outputHeight = encHeight
            )
            codec = createdCodec
            inputSurface = createdSurface
            muxer = createdMuxer
            gl = createdGl
        } catch (initErr: Throwable) {
            safeCleanup("init.gl.release") { createdGl?.release() }
            safeCleanup("init.codec.stop") { createdCodec?.stop() }
            safeCleanup("init.codec.release") { createdCodec?.release() }
            safeCleanup("init.surface.release") { createdSurface?.release() }
            safeCleanup("init.muxer.release") { createdMuxer?.release() }
            throw initErr
        }
    }

    fun writeFrame(frameIndex: Int, rgba: ByteArray, verticalFlip: Boolean = false): Long {
        check(!coordinator.released) { "Encoder sudah ditutup." }
        FramePixelBufferValidator.validateRgbaFrame(
            width = width,
            height = height,
            actualByteLength = rgba.size,
            verticalFlipped = verticalFlip
        )
        val ptsNs = frameClock.ptsNs(frameIndex)
        val ptsUs = frameClock.ptsUs(frameIndex)
        gl.draw(rgba, ptsNs, verticalFlip)
        drainEncoder(waitForEnd = false)
        writeAudioUpTo(ptsUs)
        return ptsUs
    }

    /**
     * Strictly finalizes video EOS, flushes remaining audio packets, stops muxer (propagating any
     * terminal failure), and performs idempotent resource release in finally.
     */
    fun finish() {
        coordinator.finish()
    }

    /**
     * Idempotent best-effort cleanup safe to call in `finally` blocks without masking primary errors.
     */
    fun release() {
        coordinator.release()
    }

    private fun safeCleanup(label: String, block: () -> Unit) {
        try {
            block()
        } catch (err: Throwable) {
            Log.w(TAG, "Cleanup warning during $label", err)
        }
    }

    private fun startMuxerIfNeeded() {
        if (muxerStarted) return
        val videoFormat = pendingVideoFormat ?: codec.outputFormat
        videoTrackIndex = muxer.addTrack(videoFormat)
        if (audioTrack != null && activeAudioPackets.isNotEmpty()) {
            audioTrackIndex = muxer.addTrack(audioTrack.format)
        }
        muxer.start()
        muxerStarted = true
        coordinator.muxerStarted = true
    }

    private fun writeAudioPacketAt(index: Int, reusableInfo: MediaCodec.BufferInfo = MediaCodec.BufferInfo()) {
        val pkt = activeAudioPackets[index]
        val buf = ByteBuffer.wrap(pkt.data)
        reusableInfo.offset = 0
        reusableInfo.size = pkt.data.size
        reusableInfo.presentationTimeUs = audioSequencer.nextMonotonicPtsUs(pkt.presentationTimeUs.coerceAtLeast(0L))
        reusableInfo.flags = audioSequencer.preserveSampleFlags(pkt.flags)
        muxer.writeSampleData(audioTrackIndex, buf, reusableInfo)
        audioSamplesWritten++
        nextAudioPacket = index + 1
    }

    private fun writeAudioUpTo(limitPtsUs: Long) {
        if (!muxerStarted || audioTrackIndex < 0) return
        val info = MediaCodec.BufferInfo()
        while (nextAudioPacket < activeAudioPackets.size) {
            val pkt = activeAudioPackets[nextAudioPacket]
            if (pkt.presentationTimeUs > limitPtsUs) break
            writeAudioPacketAt(nextAudioPacket, info)
        }
    }

    private fun drainEncoder(waitForEnd: Boolean) {
        val info = MediaCodec.BufferInfo()
        var sawEos = false
        val startedAt = System.currentTimeMillis()
        while (!sawEos) {
            val outputIndex = codec.dequeueOutputBuffer(info, if (waitForEnd) 10_000L else 0L)
            when {
                outputIndex == MediaCodec.INFO_TRY_AGAIN_LATER -> {
                    if (!waitForEnd) return
                    if (System.currentTimeMillis() - startedAt > 30_000) {
                        throw IllegalStateException("Timeout saat menunggu encoder menyelesaikan MP4.")
                    }
                }
                outputIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                    check(pendingVideoFormat == null && !muxerStarted) { "Format encoder berubah lebih dari sekali." }
                    // Defer muxer.addTrack() and muxer.start() until the first non-empty video sample arrives,
                    // preventing MPEG4Writer "Stop() called but track is not started or stopped" on early cancel/error.
                    pendingVideoFormat = codec.outputFormat
                }
                outputIndex >= 0 -> {
                    val output = codec.getOutputBuffer(outputIndex)
                        ?: throw IllegalStateException("Output buffer encoder tidak tersedia.")
                    if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
                    if (info.size > 0) {
                        startMuxerIfNeeded()
                        check(muxerStarted && videoTrackIndex >= 0) { "Muxer belum siap menerima sample." }
                        info.presentationTimeUs = videoSequencer.nextMonotonicPtsUs(info.presentationTimeUs.coerceAtLeast(0L))
                        info.flags = videoSequencer.preserveSampleFlags(info.flags)
                        output.position(info.offset)
                        output.limit(info.offset + info.size)
                        muxer.writeSampleData(videoTrackIndex, output, info)
                        videoSamplesWritten++
                        // Immediately prime the attached audio track with packet 0 so even an early cancel
                        // never leaves MPEG4Writer with a started audio track that received zero samples.
                        if (audioTrackIndex >= 0 && audioSamplesWritten == 0 && nextAudioPacket < activeAudioPackets.size) {
                            writeAudioPacketAt(nextAudioPacket)
                        }
                    }
                    sawEos = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
                    codec.releaseOutputBuffer(outputIndex, false)
                    if (sawEos) break
                }
            }
        }
    }

    companion object {
        private const val TAG = "MediaCodecSurfaceEnc"

        private fun createAvcFormat(
            width: Int,
            height: Int,
            fps: Int,
            bitRate: Int,
            includeBt709: Boolean
        ): MediaFormat = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height).apply {
            setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
            setInteger(MediaFormat.KEY_BIT_RATE, bitRate)
            setInteger(MediaFormat.KEY_FRAME_RATE, fps)
            setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
            if (includeBt709) {
                setInteger(MediaFormat.KEY_COLOR_STANDARD, MediaFormat.COLOR_STANDARD_BT709)
                setInteger(MediaFormat.KEY_COLOR_TRANSFER, MediaFormat.COLOR_TRANSFER_SDR_VIDEO)
                setInteger(MediaFormat.KEY_COLOR_RANGE, MediaFormat.COLOR_RANGE_LIMITED)
            }
        }

        fun chooseCodec(width: Int, height: Int, fps: Int): MediaCodecInfo =
            chooseCodecAndConfig(width, height, fps, "high").first

        fun chooseCodecAndConfig(
            width: Int,
            height: Int,
            fps: Int,
            quality: String
        ): Pair<MediaCodecInfo, ResolvedVideoConfig> {
            val infos = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
                .filter { it.isEncoder && it.supportedTypes.any { type -> type.equals(MediaFormat.MIMETYPE_VIDEO_AVC, true) } }
            val byName = LinkedHashMap<String, MediaCodecInfo>()
            val specs = infos.mapNotNull { info ->
                runCatching {
                    val vc = info.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC)?.videoCapabilities
                        ?: return@runCatching null
                    byName[info.name] = info
                    VideoCodecCapabilitySpec(
                        name = info.name,
                        isHardwareAccelerated = info.isHardwareAccelerated,
                        minWidth = vc.supportedWidths.lower,
                        maxWidth = vc.supportedWidths.upper,
                        minHeight = vc.supportedHeights.lower,
                        maxHeight = vc.supportedHeights.upper,
                        widthAlignment = vc.widthAlignment.coerceAtLeast(2),
                        heightAlignment = vc.heightAlignment.coerceAtLeast(2),
                        minBitrate = vc.bitrateRange.lower,
                        maxBitrate = vc.bitrateRange.upper,
                        supportsSizeAndRate = { w, h, r -> vc.areSizeAndRateSupported(w, h, r) }
                    )
                }.getOrNull()
            }
            val resolved = VideoCapabilityResolver.resolve(specs, width, height, fps, quality)
            val chosen = byName[resolved.codecName]
                ?: throw IllegalStateException("Encoder ${resolved.codecName} tidak ditemukan.")
            return chosen to resolved
        }
    }
}

private class EncoderEglRenderer(
    private val inputSurface: Surface,
    private val inputWidth: Int,
    private val inputHeight: Int,
    private val outputWidth: Int = inputWidth,
    private val outputHeight: Int = inputHeight
) {
    private val display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
    private val config: android.opengl.EGLConfig
    private val context: android.opengl.EGLContext
    private val windowSurface: android.opengl.EGLSurface
    private val program: Int
    private val textureId: Int
    private val positionLocation: Int
    private val texCoordLocation: Int
    private val samplerLocation: Int
    private val flipYLocation: Int
    private val positions: FloatBuffer = floatBuffer(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
    private val pixelBuffer: ByteBuffer = ByteBuffer.allocateDirect(inputWidth * inputHeight * 4).order(ByteOrder.nativeOrder())
    private val texCoords: FloatBuffer = floatBuffer(floatArrayOf(0f, 1f, 1f, 1f, 0f, 0f, 1f, 0f))

    init {
        require(display != EGL14.EGL_NO_DISPLAY) { "EGL display tidak tersedia." }
        val versions = IntArray(2)
        check(EGL14.eglInitialize(display, versions, 0, versions, 1)) { "EGL initialize gagal." }
        val attribs = intArrayOf(
            EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8,
            EGL14.EGL_ALPHA_SIZE, 8, EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
            0x3142, 1,
            EGL14.EGL_NONE
        )
        val configs = arrayOfNulls<android.opengl.EGLConfig>(1)
        val count = IntArray(1)
        check(EGL14.eglChooseConfig(display, attribs, 0, configs, 0, configs.size, count, 0) && count[0] > 0) {
            "EGL recordable config tidak ditemukan."
        }
        config = configs[0]!!
        context = EGL14.eglCreateContext(
            display, config, EGL14.EGL_NO_CONTEXT,
            intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0
        )
        check(context != EGL14.EGL_NO_CONTEXT) { "EGL context gagal dibuat." }
        windowSurface = EGL14.eglCreateWindowSurface(display, config, inputSurface, intArrayOf(EGL14.EGL_NONE), 0)
        check(windowSurface != EGL14.EGL_NO_SURFACE) { "EGL window surface gagal dibuat." }
        makeCurrent()

        val vertex = compileShader(GLES20.GL_VERTEX_SHADER, """
            attribute vec2 aPosition;
            attribute vec2 aTexCoord;
            uniform float uFlipY;
            varying vec2 vTexCoord;
            void main() {
                gl_Position = vec4(aPosition, 0.0, 1.0);
                vTexCoord = vec2(aTexCoord.x, mix(aTexCoord.y, 1.0 - aTexCoord.y, uFlipY));
            }
        """.trimIndent())
        val fragment = compileShader(GLES20.GL_FRAGMENT_SHADER, """
            precision mediump float;
            varying vec2 vTexCoord;
            uniform sampler2D uTexture;
            void main() { gl_FragColor = texture2D(uTexture, vTexCoord); }
        """.trimIndent())
        program = GLES20.glCreateProgram().also {
            GLES20.glAttachShader(it, vertex)
            GLES20.glAttachShader(it, fragment)
            GLES20.glLinkProgram(it)
            val status = IntArray(1)
            GLES20.glGetProgramiv(it, GLES20.GL_LINK_STATUS, status, 0)
            check(status[0] == GLES20.GL_TRUE) { "Shader program gagal: ${GLES20.glGetProgramInfoLog(it)}" }
        }
        GLES20.glDeleteShader(vertex)
        GLES20.glDeleteShader(fragment)
        positionLocation = GLES20.glGetAttribLocation(program, "aPosition")
        texCoordLocation = GLES20.glGetAttribLocation(program, "aTexCoord")
        samplerLocation = GLES20.glGetUniformLocation(program, "uTexture")
        flipYLocation = GLES20.glGetUniformLocation(program, "uFlipY")
        val textures = IntArray(1)
        GLES20.glGenTextures(1, textures, 0)
        textureId = textures[0]
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, textureId)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, inputWidth, inputHeight, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null)
        GLES20.glViewport(0, 0, outputWidth, outputHeight)
    }

    fun draw(rgba: ByteArray, presentationTimeNs: Long, verticalFlip: Boolean = false) {
        makeCurrent()
        pixelBuffer.clear()
        pixelBuffer.put(rgba)
        pixelBuffer.position(0)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, textureId)
        GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 1)
        GLES20.glTexSubImage2D(GLES20.GL_TEXTURE_2D, 0, 0, 0, inputWidth, inputHeight, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, pixelBuffer)
        GLES20.glUseProgram(program)
        positions.position(0)
        GLES20.glEnableVertexAttribArray(positionLocation)
        GLES20.glVertexAttribPointer(positionLocation, 2, GLES20.GL_FLOAT, false, 0, positions)
        texCoords.position(0)
        GLES20.glEnableVertexAttribArray(texCoordLocation)
        GLES20.glVertexAttribPointer(texCoordLocation, 2, GLES20.GL_FLOAT, false, 0, texCoords)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, textureId)
        GLES20.glUniform1i(samplerLocation, 0)
        GLES20.glUniform1f(flipYLocation, if (verticalFlip) 1.0f else 0.0f)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        GLES20.glDisableVertexAttribArray(positionLocation)
        GLES20.glDisableVertexAttribArray(texCoordLocation)
        check(GLES20.glGetError() == GLES20.GL_NO_ERROR) { "OpenGL gagal menggambar frame." }
        check(EGLExt.eglPresentationTimeANDROID(display, windowSurface, presentationTimeNs)) { "Timestamp EGL gagal." }
        check(EGL14.eglSwapBuffers(display, windowSurface)) { "EGL swapBuffers gagal." }
    }

    /**
     * Releases ONLY encoder-owned GL/EGL objects (texture, program, windowSurface, context).
     * Intentionally NEVER calls EGL14.eglTerminate(display) on EGL_DEFAULT_DISPLAY because
     * Chromium WebView / WebGL2 shares the process's default EGL display.
     */
    fun release() {
        runCatching {
            makeCurrent()
            GLES20.glDeleteTextures(1, intArrayOf(textureId), 0)
            GLES20.glDeleteProgram(program)
        }
        EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
        EGL14.eglDestroySurface(display, windowSurface)
        EGL14.eglDestroyContext(display, context)
    }

    private fun makeCurrent() {
        check(EGL14.eglMakeCurrent(display, windowSurface, windowSurface, context)) { "EGL makeCurrent gagal." }
    }

    private fun compileShader(type: Int, source: String): Int {
        val shader = GLES20.glCreateShader(type)
        GLES20.glShaderSource(shader, source)
        GLES20.glCompileShader(shader)
        val compiled = IntArray(1)
        GLES20.glGetShaderiv(shader, GLES20.GL_COMPILE_STATUS, compiled, 0)
        if (compiled[0] != GLES20.GL_TRUE) {
            val error = GLES20.glGetShaderInfoLog(shader)
            GLES20.glDeleteShader(shader)
            throw IllegalStateException("Shader compile gagal: $error")
        }
        return shader
    }

    companion object {
        private fun floatBuffer(values: FloatArray): FloatBuffer = ByteBuffer.allocateDirect(values.size * 4)
            .order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(values); position(0) }
    }
}
