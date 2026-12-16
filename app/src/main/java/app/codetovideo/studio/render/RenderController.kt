package app.codetovideo.studio.render

import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.content.ContextWrapper
import android.graphics.Bitmap
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.MediaStore
import android.view.WindowManager
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.StudioProject
import java.nio.ByteBuffer
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Typed exception raised when audio synthesis or AAC encoding fails while `includeAudio = true`.
 * Prevents silent mute fallbacks so UI can present an explicit diagnostic and one-tap Video-Only retry.
 */
class AudioRenderException(
    message: String,
    cause: Throwable? = null
) : IllegalStateException(message, cause)

class RenderController(private val context: Context, private val runtime: WebCanvasRuntime) {
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private val cancelled = AtomicBoolean(false)
    private val running = AtomicBoolean(false)

    fun isRunning(): Boolean = running.get()

    fun cancel() {
        cancelled.set(true)
        runtime.cancelPending()
    }

    private fun findActivity(ctx: Context): Activity? {
        var current: Context? = ctx
        while (current is ContextWrapper) {
            if (current is Activity) return current
            current = current.baseContext
        }
        return null
    }

    private fun setKeepScreenOn(enabled: Boolean) {
        main.post {
            runCatching {
                val act = findActivity(context) ?: return@post
                if (enabled) {
                    act.window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    act.window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
        }
    }

    fun render(
        project: StudioProject,
        onProgress: (Int, Int) -> Unit,
        onLiveFrame: (Bitmap) -> Unit = {},
        onExportEvent: (ExportEventV12) -> Unit = {},
        onComplete: (Result<Uri>) -> Unit
    ) {
        if (!running.compareAndSet(false, true)) return
        cancelled.set(false)
        setKeepScreenOn(true)
        executor.execute {
            val wakeLock = acquireRenderWakeLock()
            val outcome: Result<Uri> = try {
                Result.success(executeSingleProjectRender(project, onProgress, onLiveFrame, onExportEvent))
            } catch (error: Throwable) {
                runtime.cancelPending()
                Result.failure(error)
            } finally {
                runCatching { if (wakeLock?.isHeld == true) wakeLock.release() }
                setKeepScreenOn(false)
                running.set(false)
            }
            main.post { onComplete(outcome) }
        }
    }

    /**
     * v4.0 Batch Auto-Reframe Render Queue (e.g. 9:16 + 16:9 sequential export with live progress).
     */
    fun renderBatch(
        baseProject: StudioProject,
        aspects: List<String>,
        onBatchProgress: (jobIndex: Int, totalJobs: Int, aspect: String, completedFrames: Int, totalFrames: Int) -> Unit,
        onLiveFrame: (Bitmap) -> Unit = {},
        onComplete: (Result<List<Uri>>) -> Unit
    ) {
        if (aspects.isEmpty() || !running.compareAndSet(false, true)) return
        cancelled.set(false)
        setKeepScreenOn(true)
        executor.execute {
            val wakeLock = acquireRenderWakeLock()
            val uris = mutableListOf<Uri>()
            val outcome: Result<List<Uri>> = try {
                val totalJobs = aspects.size
                aspects.forEachIndexed { idx, aspect ->
                    check(!cancelled.get()) { "Batch render dibatalkan." }
                    val jobProject = baseProject.copy(
                        renderSettings = baseProject.renderSettings.copy(aspect = aspect)
                    )
                    val uri = executeSingleProjectRender(
                        project = jobProject,
                        onProgress = { done, total ->
                            onBatchProgress(idx + 1, totalJobs, aspect, done, total)
                        },
                        onLiveFrame = onLiveFrame
                    )
                    uris.add(uri)
                }
                Result.success(uris)
            } catch (error: Throwable) {
                runtime.cancelPending()
                Result.failure(error)
            } finally {
                runCatching { if (wakeLock?.isHeld == true) wakeLock.release() }
                setKeepScreenOn(false)
                running.set(false)
            }
            main.post { onComplete(outcome) }
        }
    }

    /**
     * v4.0 1-Tap HD Cover/Thumbnail Snapshot:
     * Renders the specified frame at Full HD (1080p) resolution and saves as PNG to Pictures/CodeToVideoStudio.
     */
    fun captureFrameToGallery(
        project: StudioProject,
        frame: Int,
        onComplete: (Result<Uri>) -> Unit
    ) {
        if (!running.compareAndSet(false, true)) {
            onComplete(Result.failure(IllegalStateException("Tunggu proses render selesai sebelum mengambil snapshot.")))
            return
        }
        executor.execute {
            var uri: Uri? = null
            var bitmap: Bitmap? = null
            try {
                check(runtime.exportSupported) { "Export frame belum tersedia pada perangkat ini." }
                val hdProject = if (project.renderSettings.longEdge < 1080) {
                    project.copy(renderSettings = project.renderSettings.copy(longEdge = 1080))
                } else project
                val (width, height) = hdProject.renderSettings.dimensions()
                val safeFrame = frame.coerceIn(0, (hdProject.renderSettings.totalFrames() - 1).coerceAtLeast(0))
                val rgba = runtime.requestExportFrame(hdProject, safeFrame, false).get(25, TimeUnit.SECONDS)
                val verticalFlipped = runtime.lastExportFrameVerticalFlipped
                check(rgba.size == width * height * 4) { "Ukuran frame snapshot tidak valid." }

                val orientedRgba = if (verticalFlipped) {
                    flipRgbaVertically(rgba, width, height)
                } else {
                    rgba
                }
                val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                bitmap = bmp
                bmp.copyPixelsFromBuffer(ByteBuffer.wrap(orientedRgba))

                val displayName = "CodeToVideo_Cover_${System.currentTimeMillis()}.png"
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, displayName)
                    put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                    put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/CodeToVideoStudio")
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
                val outUri = context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Tidak bisa membuat file gambar di Galeri.")
                uri = outUri
                context.contentResolver.openOutputStream(outUri)?.use { out ->
                    bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
                } ?: throw IllegalStateException("Stream gambar Galeri tidak bisa dibuka.")

                val publish = ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
                context.contentResolver.update(outUri, publish, null, null)
                main.post { onComplete(Result.success(outUri)) }
            } catch (error: Throwable) {
                runtime.cancelPending()
                uri?.let { runCatching { context.contentResolver.delete(it, null, null) } }
                main.post { onComplete(Result.failure(error)) }
            } finally {
                runCatching { bitmap?.recycle() }
                running.set(false)
            }
        }
    }

    private fun acquireRenderWakeLock(): PowerManager.WakeLock? = runCatching {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CodeToVideoStudio:RenderWakeLock")?.apply {
            setReferenceCounted(false)
            acquire(20 * 60 * 1000L)
        }
    }.getOrNull()

    @Volatile
    var lastMasteredLufs: Double? = null
        private set

    private fun executeSingleProjectRender(
        project: StudioProject,
        onProgress: (Int, Int) -> Unit,
        onLiveFrame: (Bitmap) -> Unit,
        onExportEvent: (ExportEventV12) -> Unit = {}
    ): Uri {
        var uri: Uri? = null
        var encoder: MediaCodecSurfaceEncoder? = null
        var fileDescriptor: android.os.ParcelFileDescriptor? = null
        val jobId = "export_${System.currentTimeMillis()}"
        val exportStartedAtMs = System.currentTimeMillis()
        lastMasteredLufs = null
        try {
            check(runtime.exportSupported) { "Export frame belum tersedia pada Android System WebView ini." }
            val settings = project.renderSettings
            val (width, height) = settings.dimensions()
            val frameClock = RationalFrameClock.fromFps(
                fps = settings.fps,
                numeratorOverride = settings.fpsNumerator,
                denominatorOverride = settings.fpsDenominator
            )
            val meta = ProjectMetadataParser.parse(project.sourceBody)
            val effectiveAudio = project.effectiveAudioConfig(meta)
            val effBgmPreset = if (settings.bgmPreset != "none" && settings.bgmPreset.isNotBlank()) settings.bgmPreset else effectiveAudio.bgmPreset

            val wantsAudio = settings.includeAudio && (
                effectiveAudio.cues.isNotEmpty() ||
                effectiveAudio.ambience != "none" ||
                effBgmPreset != "none" ||
                settings.bgmUri.isNotBlank() ||
                settings.voiceoverUri.isNotBlank()
            )
            val encodedAudio = if (wantsAudio) {
                try {
                    if (settings.autoMasterLufs) {
                        val duckDb = (settings.duckingStrength.coerceIn(0f, 1f) * 16.0).coerceIn(0.0, 24.0)
                        val mastered = ProceduralAudioEngine.synthesizeMasteredAndEncode(
                            context = context,
                            durationSeconds = settings.durationSeconds,
                            seed = project.seed,
                            config = effectiveAudio,
                            projectId = project.projectId,
                            sfxMasterGain = settings.sfxVolume,
                            ambienceMasterGain = settings.ambienceVolume,
                            voiceoverUri = settings.voiceoverUri,
                            voiceoverGain = settings.voiceoverVolume,
                            voiceoverOffsetSec = settings.voiceoverOffsetSec,
                            bgmPreset = effBgmPreset,
                            bgmUri = settings.bgmUri,
                            bgmGain = settings.bgmVolume,
                            bgmLoop = settings.bgmLoop,
                            duckingSettings = DuckingSettings(
                                enabled = settings.autoDucking,
                                duckAmountDb = duckDb
                            ),
                            isCancelled = { cancelled.get() }
                        )
                        lastMasteredLufs = mastered.masteringResult.measuredIntegratedLufs
                        mastered.encodedTrack
                    } else {
                        ProceduralAudioEngine.synthesizeAndEncode(
                            context = context,
                            durationSeconds = settings.durationSeconds,
                            seed = project.seed,
                            config = effectiveAudio,
                            sfxMasterGain = settings.sfxVolume,
                            ambienceMasterGain = settings.ambienceVolume,
                            voiceoverUri = settings.voiceoverUri,
                            voiceoverGain = settings.voiceoverVolume,
                            voiceoverOffsetSec = settings.voiceoverOffsetSec,
                            bgmPreset = effBgmPreset,
                            bgmUri = settings.bgmUri,
                            bgmGain = settings.bgmVolume,
                            bgmLoop = settings.bgmLoop,
                            autoDucking = settings.autoDucking,
                            duckingStrength = settings.duckingStrength,
                            isCancelled = { cancelled.get() }
                        )
                    }
                } catch (cancel: AudioRenderCancelledException) {
                    throw IllegalStateException("Render dibatalkan saat merender audio.", cancel)
                } catch (cancel: AudioVideoSyncEngine.AudioExportException.Interrupted) {
                    throw IllegalStateException("Render dibatalkan saat merender audio.", cancel)
                } catch (audioError: Throwable) {
                    val detail = audioError.message?.takeIf { it.isNotBlank() } ?: audioError.javaClass.simpleName
                    throw AudioRenderException(
                        "Gagal merender trek audio ($detail). Gunakan opsi Retry Video-Only untuk ekspor tanpa audio.",
                        audioError
                    )
                }
            } else null

            check(!cancelled.get()) { "Render dibatalkan." }
            val total = settings.totalFrames()
            runtime.invalidatePayloadCache()

            // v11.5 Fail-Closed 6-Stage Pre-Flight Gate (Stage A–F):
            // Never bypasses on timeout, crash, or runtime failure. Blocks export on hard errors; warnings allow export.
            val pfReport = try {
                runtime.runPreFlight(project).get(25, TimeUnit.SECONDS)
            } catch (pfError: Throwable) {
                if (cancelled.get()) throw IllegalStateException("Render dibatalkan.", pfError)
                val detail = pfError.message?.takeIf { it.isNotBlank() } ?: pfError.javaClass.simpleName
                throw IllegalStateException("Pre-Flight BLOCKED: pemeriksaan runtime gagal atau timeout ($detail).", pfError)
            }
            check(!cancelled.get()) { "Render dibatalkan." }
            if (!pfReport.allowExport) {
                val firstErr = pfReport.errors.firstOrNull()
                    ?: "Ditemukan kesalahan kritis saat pemeriksaan Pre-Flight."
                throw IllegalStateException("${pfReport.summaryLabelId}: $firstErr")
            }
            pfReport.warnings.forEach { warningMsg ->
                main.post { onExportEvent(ExportEventV12.Warning(jobId, "W_PREFLIGHT", warningMsg)) }
            }

            val aspectTag = settings.aspect.replace(":", "x")
            val displayName = "CodeToVideo_${aspectTag}_${System.currentTimeMillis()}.mp4"
            val values = ContentValues().apply {
                put(MediaStore.Video.Media.DISPLAY_NAME, displayName)
                put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
                put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/CodeToVideoStudio")
                put(MediaStore.Video.Media.IS_PENDING, 1)
            }
            val outputUri = context.contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
                ?: throw IllegalStateException("Android tidak bisa membuat item video di Galeri.")
            uri = outputUri
            val outputDescriptor = context.contentResolver.openFileDescriptor(outputUri, "w")
                ?: throw IllegalStateException("File tujuan tidak bisa dibuka.")
            fileDescriptor = outputDescriptor
            val activeEncoder = MediaCodecSurfaceEncoder(
                outputFd = outputDescriptor.fileDescriptor,
                width = width,
                height = height,
                fps = settings.fps,
                quality = settings.quality,
                audioTrack = encodedAudio,
                fpsNumerator = frameClock.fpsNumerator,
                fpsDenominator = frameClock.fpsDenominator
            )
            encoder = activeEncoder

            val requestedSamples = maxOf(settings.temporalSampleCount, settings.motionBlurSamples)
            main.post {
                onExportEvent(
                    ExportEventV12.Started(
                        jobId = jobId,
                        width = width,
                        height = height,
                        fpsNumerator = frameClock.fpsNumerator,
                        fpsDenominator = frameClock.fpsDenominator,
                        totalFrames = total,
                        requestedTemporalSamples = requestedSamples
                    )
                )
            }

            // Bounded 1-frame render/encode pipeline overlap:
            // While MediaCodec hardware encodes frame N, WebView renders frame N+1 concurrently
            // (max in-flight depth = 1, strict FIFO order, zero silent drops, explicit backpressure).
            val previewStep = if (settings.fps >= 60) 6 else 4
            var inflightFuture = if (total > 0) runtime.requestExportFrame(project, 0, false) else null
            for (frame in 0 until total) {
                check(!cancelled.get()) { "Render dibatalkan." }
                val currentFuture = inflightFuture
                    ?: throw IllegalStateException("In-flight future untuk frame $frame tidak tersedia.")
                val tWaitStartNs = System.nanoTime()
                val rgba = currentFuture.get(35, TimeUnit.SECONDS)
                val renderWaitMs = (System.nanoTime() - tWaitStartNs) / 1_000_000.0
                val verticalFlipped = runtime.lastExportFrameVerticalFlipped

                // Dispatch frame N+1 immediately while encoder processes frame N (bounded depth = 1)
                inflightFuture = if (frame + 1 < total && !cancelled.get()) {
                    runtime.requestExportFrame(project, frame + 1, false)
                } else {
                    null
                }

                FramePixelBufferValidator.validateRgbaFrame(
                    width = width,
                    height = height,
                    actualByteLength = rgba.size,
                    verticalFlipped = verticalFlipped
                )
                val tEncodeStartNs = System.nanoTime()
                val ptsUs = activeEncoder.writeFrame(frame, rgba, verticalFlip = verticalFlipped)
                val encodeMs = (System.nanoTime() - tEncodeStartNs) / 1_000_000.0

                if (frame == 0 || frame == total - 1 || frame % previewStep == 0) {
                    makePreviewBitmap(rgba, width, height, verticalFlipped)?.let { bmp ->
                        main.post { onLiveFrame(bmp) }
                    }
                }
                val completed = frame + 1
                val pct = (completed.toDouble() * 100.0) / total.coerceAtLeast(1)
                main.post {
                    onProgress(completed, total)
                    onExportEvent(ExportEventV12.FrameCompleted(jobId, frame, ptsUs, renderWaitMs, encodeMs))
                    onExportEvent(ExportEventV12.Progress(jobId, completed, total, pct))
                }
            }
            check(!cancelled.get()) { "Render dibatalkan." }
            activeEncoder.finish()
            encoder = null
            outputDescriptor.close()
            fileDescriptor = null
            validateVideo(outputUri)
            val publish = ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }
            check(context.contentResolver.update(outputUri, publish, null, null) == 1) { "MP4 dibuat tetapi tidak bisa dipublikasikan ke Galeri." }
            val totalDurationMs = (System.currentTimeMillis() - exportStartedAtMs).coerceAtLeast(0L)
            main.post {
                onExportEvent(ExportEventV12.Completed(jobId, outputUri.toString(), total, totalDurationMs))
            }
            return outputUri
        } catch (error: Throwable) {
            main.post {
                onExportEvent(
                    ExportEventV12.Failed(
                        jobId = jobId,
                        code = if (error is AudioRenderException) "E_EXPORT_AUDIO" else "E_EXPORT_FAILED",
                        message = error.message ?: error.javaClass.simpleName,
                        recoverable = true
                    )
                )
            }
            runCatching { encoder?.release() }
            runCatching { fileDescriptor?.close() }
            uri?.let { runCatching { context.contentResolver.delete(it, null, null) } }
            throw error
        }
    }

    fun shutdown() {
        cancel()
        executor.shutdownNow()
    }

    /**
     * Direct nearest-grid downsample from RGBA ByteArray into a compact preview Bitmap (`<= 480px`)
     * without allocating a full-resolution 1080p/4K intermediate Bitmap per live frame.
     */
    private fun makePreviewBitmap(
        rgba: ByteArray,
        width: Int,
        height: Int,
        verticalFlipped: Boolean = false
    ): Bitmap? = runCatching {
        if (width <= 0 || height <= 0 || rgba.size < width * height * 4) return@runCatching null
        val maxEdge = 480
        val longest = maxOf(width, height)
        val pw: Int
        val ph: Int
        if (longest > maxEdge) {
            val scale = maxEdge.toFloat() / longest.toFloat()
            pw = (width * scale).toInt().coerceAtLeast(2)
            ph = (height * scale).toInt().coerceAtLeast(2)
        } else {
            pw = width
            ph = height
        }
        val pixels = IntArray(pw * ph)
        for (py in 0 until ph) {
            val syRaw = ((py.toLong() * height) / ph).toInt().coerceIn(0, height - 1)
            val sy = if (verticalFlipped) (height - 1 - syRaw) else syRaw
            val rowBase = sy * width
            val dstRow = py * pw
            for (px in 0 until pw) {
                val sx = ((px.toLong() * width) / pw).toInt().coerceIn(0, width - 1)
                val base = (rowBase + sx) * 4
                val r = rgba[base].toInt() and 0xFF
                val g = rgba[base + 1].toInt() and 0xFF
                val b = rgba[base + 2].toInt() and 0xFF
                val a = rgba[base + 3].toInt() and 0xFF
                pixels[dstRow + px] = (a shl 24) or (r shl 16) or (g shl 8) or b
            }
        }
        Bitmap.createBitmap(pixels, pw, ph, Bitmap.Config.ARGB_8888)
    }.getOrNull()

    private fun flipRgbaVertically(rgba: ByteArray, width: Int, height: Int): ByteArray {
        val rowBytes = width * 4
        val flipped = ByteArray(rowBytes * height)
        for (y in 0 until height) {
            val srcOffset = (height - 1 - y) * rowBytes
            val dstOffset = y * rowBytes
            System.arraycopy(rgba, srcOffset, flipped, dstOffset, rowBytes)
        }
        return flipped
    }

    private fun validateVideo(uri: Uri) {
        val descriptor = context.contentResolver.openFileDescriptor(uri, "r")
            ?: throw IllegalStateException("File MP4 tidak bisa dibaca untuk validasi.")
        descriptor.use { pfd ->
            val extractor = MediaExtractor()
            try {
                extractor.setDataSource(pfd.fileDescriptor)
                check(extractor.trackCount > 0) { "MP4 tidak memiliki track." }
                val hasAvc = (0 until extractor.trackCount).any { index ->
                    val format = extractor.getTrackFormat(index)
                    format.containsKey(MediaFormat.KEY_MIME) && format.getString(MediaFormat.KEY_MIME) == MediaFormat.MIMETYPE_VIDEO_AVC
                }
                check(hasAvc) { "Track H.264/AVC tidak ditemukan pada MP4." }
            } finally {
                extractor.release()
            }
        }
    }
}
