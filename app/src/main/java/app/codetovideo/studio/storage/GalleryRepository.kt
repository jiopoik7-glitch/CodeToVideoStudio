package app.codetovideo.studio.storage

import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.LruCache
import android.util.Size
import java.text.DateFormat
import java.util.Date

data class GalleryVideo(
    val uri: Uri,
    val name: String,
    val durationMs: Long,
    val sizeBytes: Long,
    val dateAddedSeconds: Long,
    val width: Int = 0,
    val height: Int = 0
) {
    fun durationLabel(): String {
        val seconds = (durationMs / 1000).coerceAtLeast(0)
        return "%02d:%02d".format(seconds / 60, seconds % 60)
    }

    fun resolutionLabel(): String =
        if (width > 0 && height > 0) "${width}×${height}" else "MP4 HD"

    fun dateLabel(): String =
        DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(dateAddedSeconds * 1000))
}

class GalleryRepository(private val context: Context) {
    fun videos(): List<GalleryVideo> {
        if (Build.VERSION.SDK_INT < 29) return emptyList()
        val collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI
        val projection = arrayOf(
            MediaStore.Video.Media._ID,
            MediaStore.Video.Media.DISPLAY_NAME,
            MediaStore.Video.Media.DURATION,
            MediaStore.Video.Media.SIZE,
            MediaStore.Video.Media.DATE_ADDED,
            MediaStore.Video.Media.WIDTH,
            MediaStore.Video.Media.HEIGHT
        )
        val selection = "${MediaStore.Video.Media.RELATIVE_PATH} = ?"
        val args = arrayOf("Movies/CodeToVideoStudio/")
        val result = mutableListOf<GalleryVideo>()
        context.contentResolver.query(collection, projection, selection, args, "${MediaStore.Video.Media.DATE_ADDED} DESC")?.use { cursor ->
            val idCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media._ID)
            val nameCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DISPLAY_NAME)
            val durationCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DURATION)
            val sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.SIZE)
            val dateCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DATE_ADDED)
            val widthCol = cursor.getColumnIndex(MediaStore.Video.Media.WIDTH)
            val heightCol = cursor.getColumnIndex(MediaStore.Video.Media.HEIGHT)
            while (cursor.moveToNext()) {
                val id = cursor.getLong(idCol)
                val w = if (widthCol >= 0) cursor.getInt(widthCol) else 0
                val h = if (heightCol >= 0) cursor.getInt(heightCol) else 0
                result += GalleryVideo(
                    uri = ContentUris.withAppendedId(collection, id),
                    name = cursor.getString(nameCol) ?: "Untitled.mp4",
                    durationMs = cursor.getLong(durationCol),
                    sizeBytes = cursor.getLong(sizeCol),
                    dateAddedSeconds = cursor.getLong(dateCol),
                    width = w,
                    height = h
                )
            }
        }
        return result
    }

    fun rename(uri: Uri, newNameRaw: String) {
        val cleaned = newNameRaw.trim().replace(Regex("[\\\\/:*?\"<>|]"), "_")
        require(cleaned.isNotBlank()) { "Nama file tidak boleh kosong." }
        val finalName = if (cleaned.endsWith(".mp4", ignoreCase = true)) cleaned else "$cleaned.mp4"
        val values = ContentValues().apply {
            put(MediaStore.Video.Media.DISPLAY_NAME, finalName)
        }
        val updated = context.contentResolver.update(uri, values, null, null)
        check(updated > 0) { "Nama video tidak dapat diubah." }
    }

    fun delete(uri: Uri) {
        thumbnailCache.remove(uri.toString())
        val removed = context.contentResolver.delete(uri, null, null)
        check(removed > 0) { "Video tidak dapat dihapus." }
    }

    fun loadThumbnail(uri: Uri, durationMs: Long = 0L): Bitmap? {
        val cacheKey = uri.toString()
        thumbnailCache.get(cacheKey)?.let { if (!it.isRecycled) return it }

        if (Build.VERSION.SDK_INT >= 29) {
            runCatching {
                context.contentResolver.loadThumbnail(uri, Size(320, 320), null)
            }.getOrNull()?.let { bmp ->
                thumbnailCache.put(cacheKey, bmp)
                return bmp
            }
        }

        val extracted = runCatching {
            val mmr = MediaMetadataRetriever()
            try {
                mmr.setDataSource(context, uri)
                val sampleUs = if (durationMs > 1200L) 600_000L else 100_000L
                if (Build.VERSION.SDK_INT >= 27) {
                    mmr.getScaledFrameAtTime(sampleUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 320, 320)
                } else {
                    mmr.getFrameAtTime(sampleUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                }
            } finally {
                runCatching { mmr.release() }
            }
        }.getOrNull()

        if (extracted != null) {
            thumbnailCache.put(cacheKey, extracted)
        }
        return extracted
    }

    fun sizeLabel(bytes: Long): String = when {
        bytes >= 1024L * 1024L -> "%.1f MB".format(bytes / (1024.0 * 1024.0))
        bytes >= 1024L -> "%.0f KB".format(bytes / 1024.0)
        else -> "$bytes B"
    }

    companion object {
        private val thumbnailCache = LruCache<String, Bitmap>(32)
    }
}
