package app.codetovideo.studio.render

import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.content.ContextWrapper
import android.graphics.Bitmap
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Build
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

class RenderController(private val context: Context, private val runtime: WebCanvasRuntime) {
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private val cancelled = AtomicBoolean(false)
    @Volatile private var running = false

    fun isRunning(): Boolean = running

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
        onComplete: (Result<Uri>) -> Unit
    ) {
        if (running) return
        cancelled.set(false)
        running = true
        setKeepScreenOn(true)
        executor.execute {
            val wakeLock = acquireRenderWakeLock()
            try {
                val outputUri = executeSingleProjectRender(project, onProgress, onLiveFrame)
                main.post { onComplete(Result.success(outputUri)) }
            } catch (error: Throwable) {
                runtime.cancelPending()
                main.post { onComplete(Result.failure(error)) }
            } finally {
                runCatching { if (wakeLock?.isHeld == true) wakeLock.release() }
                setKeepScreenOn(false)
                running = false
            }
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
        if (running || aspects.isEmpty()) return
        cancelled.set(false)
        running = true
        setKeepScreenOn(true)
        executor.execute {
            val wakeLock = acquireRenderWakeLock()
            val uris = mutableListOf<Uri>()
            try {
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
                main.post { onComplete(Result.success(uris)) }
            } catch (error: Throwable) {
                runtime.cancelPending()
                main.post { onComplete(Result.failure(error)) }
            } finally {
                runCatching { if (wakeLock?.isHeld == true) wakeLock.release() }
                setKeepScreenOn(false)
                running = false
            }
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
        if (running) {
            onComplete(Result.failure(IllegalStateException("Tunggu proses render selesai sebelum mengambil snapshot.")))
            return
        }
        executor.execute {
            var uri: Uri? = null
            try {
                check(Build.VERSION.SDK_INT >= 29) { "Snapshot ke Galeri memerlukan Android 10+." }
                check(runtime.exportSupported) { "Export frame belum tersedia pada perangkat ini." }
                val hdProject = if (project.renderSettings.longEdge < 1080) {
                    project.copy(renderSettings = project.renderSettings.copy(longEdge = 1080))
                } else project
                val (width, height) = hdProject.renderSettings.dimensions()
                val safeFrame = frame.coerceIn(0, (hdProject.renderSettings.totalFrames() - 1).coerceAtLeast(0))
                val rgba = runtime.requestExportFrame(hdProject, safeFrame, false).get(25, TimeUnit.SECONDS)
                check(rgba.size == width * height * 4) { "Ukuran frame snapshot tidak valid." }

                val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                bitmap.copyPixelsFromBuffer(ByteBuffer.wrap(rgba))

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
                    bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
                } ?: throw IllegalStateException("Stream gambar Galeri tidak bisa dibuka.")
                bitmap.recycle()

                val publish = ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
                context.contentResolver.update(outUri, publish, null, null)
                main.post { onComplete(Result.success(outUri)) }
            } catch (error: Throwable) {
                runtime.cancelPending()
                uri?.let { runCatching { context.contentResolver.delete(it, null, null) } }
                main.post { onComplete(Result.failure(error)) }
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

    private fun executeSingleProjectRender(
        project: StudioProject,
        onProgress: (Int, Int) -> Unit,
        onLiveFrame: (Bitmap) -> Unit
    ): Uri {
        var uri: Uri? = null
        var encoder: MediaCodecSurfaceEncoder? = null
        var fileDescriptor: android.os.ParcelFileDescriptor? = null
        try {
            check(Build.VERSION.SDK_INT >= 29) { "Ekspor langsung ke Galeri memerlukan Android 10+." }
            check(runtime.exportSupported) { "Export frame belum tersedia pada Android System WebView ini." }
            val settings = project.renderSettings
            val (width, height) = settings.dimensions()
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
                runCatching {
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
                        autoDucking = settings.autoDucking
                    )
                }.getOrNull()
            } else null

            val total = settings.totalFrames()
            runtime.invalidatePayloadCache()

            // v7.0 Pre-Export Black-Frame Preflight Guard:
            // Before allocating MediaStore file & MediaCodec encoder, test 2 sample frames (15% and 50%)
            // to guarantee the user never waits for a 15-second pure-black MP4 export.
            val preflightCache = mutableMapOf<Int, ByteArray>()
            if (settings.overlayExportMode.lowercase() != "pure_black" && total >= 4) {
                val f1 = (total * 0.15f).toInt().coerceIn(0, total - 1)
                val f2 = (total * 0.50f).toInt().coerceIn(0, total - 1)
                val rgba1 = runtime.requestExportFrame(project, f1, false).get(35, TimeUnit.SECONDS)
                check(rgba1.size == width * height * 4) { "Ukuran payload preflight frame $f1 tidak valid." }
                preflightCache[f1] = rgba1
                val blank1 = isRgbaFrameMostlyBlack(rgba1)
                if (blank1) {
                    val rgba2 = runtime.requestExportFrame(project, f2, false).get(35, TimeUnit.SECONDS)
                    check(rgba2.size == width * height * 4) { "Ukuran payload preflight frame $f2 tidak valid." }
                    preflightCache[f2] = rgba2
                    val blank2 = isRgbaFrameMostlyBlack(rgba2)
                    if (blank2) {
                        throw IllegalStateException(
                            "Preflight Anti-Layar-Hitam: Frame sampel ($f1 & $f2) terdeteksi >98% hitam/kosong. " +
                            "Pastikan Engine Mode sesuai (gunakan Auto Studio) dan kode menggambar visual ke kanvas."
                        )
                    }
                }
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
                audioTrack = encodedAudio
            )
            encoder = activeEncoder

            val previewStep = if (settings.fps >= 60) 6 else 4
            for (frame in 0 until total) {
                check(!cancelled.get()) { "Render dibatalkan." }
                val rgba = preflightCache.remove(frame)
                    ?: runtime.requestExportFrame(project, frame, false).get(35, TimeUnit.SECONDS)
                check(rgba.size == width * height * 4) { "Ukuran payload frame $frame tidak valid." }
                activeEncoder.writeFrame(frame, rgba)
                if (frame == 0 || frame == total - 1 || frame % previewStep == 0) {
                    makePreviewBitmap(rgba, width, height)?.let { bmp ->
                        main.post { onLiveFrame(bmp) }
                    }
                }
                val completed = frame + 1
                main.post { onProgress(completed, total) }
            }
            activeEncoder.finish()
            encoder = null
            outputDescriptor.close()
            fileDescriptor = null
            validateVideo(outputUri)
            val publish = ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }
            check(context.contentResolver.update(outputUri, publish, null, null) == 1) { "MP4 dibuat tetapi tidak bisa dipublikasikan ke Galeri." }
            return outputUri
        } catch (error: Throwable) {
            runCatching { encoder?.release() }
            runCatching { fileDescriptor?.close() }
            uri?.let { runCatching { context.contentResolver.delete(it, null, null) } }
            throw error
        }
    }

    /**
     * Fast sparse grid check (256 sample points across the frame): returns true if >98% of sampled pixels
     * are either completely transparent or pure black (R <= 4, G <= 4, B <= 4).
     */
    private fun isRgbaFrameMostlyBlack(rgba: ByteArray): Boolean {
        val pixelCount = rgba.size / 4
        if (pixelCount <= 0) return true
        val samples = 256
        val step = (pixelCount / samples).coerceAtLeast(1)
        var nonBlack = 0
        var tested = 0
        var idx = 0
        while (idx < pixelCount && tested < samples) {
            val base = idx * 4
            val r = rgba[base].toInt() and 0xFF
            val g = rgba[base + 1].toInt() and 0xFF
            val b = rgba[base + 2].toInt() and 0xFF
            val a = rgba[base + 3].toInt() and 0xFF
            if (a >= 10 && (r > 5 || g > 5 || b > 5)) {
                nonBlack++
            }
            tested++
            idx += step
        }
        return tested > 0 && (nonBlack.toFloat() / tested.toFloat()) < 0.02f
    }

    fun shutdown() {
        cancel()
        executor.shutdownNow()
    }

    private fun makePreviewBitmap(rgba: ByteArray, width: Int, height: Int): Bitmap? = runCatching {
        val full = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        full.copyPixelsFromBuffer(ByteBuffer.wrap(rgba))
        val maxEdge = 480
        val longest = maxOf(width, height)
        if (longest > maxEdge) {
            val scale = maxEdge.toFloat() / longest.toFloat()
            val pw = (width * scale).toInt().coerceAtLeast(2)
            val ph = (height * scale).toInt().coerceAtLeast(2)
            Bitmap.createScaledBitmap(full, pw, ph, true).also { full.recycle() }
        } else {
            full
        }
    }.getOrNull()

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
