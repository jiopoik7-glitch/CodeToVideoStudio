package app.codetovideo.studio.storage

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ProjectRepository
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.WebViewSandboxPolicy
import app.codetovideo.studio.security.AssetPayloadValidator
import app.codetovideo.studio.security.ExpectedAssetFormat
import app.codetovideo.studio.security.ScriptRiskStatus
import app.codetovideo.studio.security.ScriptScanReport
import app.codetovideo.studio.security.ScriptSecurityScanner
import app.codetovideo.studio.security.SvgSanitizer
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.UUID

enum class QuarantineImportKind {
    PROJECT_JSON,
    SCRIPT_SOURCE,
    MEDIA_IMAGE
}

data class QuarantinedImportPreview(
    val token: String,
    val kind: QuarantineImportKind,
    val displayName: String,
    val proposedAliasOrTitle: String,
    val detectedMime: String,
    val validatedExtension: String,
    val sizeBytes: Long,
    val sha256Short: String,
    val widthPx: Int? = null,
    val heightPx: Int? = null,
    val isSafeToCommit: Boolean,
    val blockingErrors: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
    val securityReport: ScriptScanReport? = null,
    val stagedFilePath: String,
    val previewSummary: String
)

sealed class QuarantineCommitResult {
    data class ProjectCommitted(val project: StudioProject, val scanReport: ScriptScanReport?) : QuarantineCommitResult()
    data class ScriptCommitted(val sourceBody: String, val syncedTitle: String, val scanReport: ScriptScanReport?) : QuarantineCommitResult()
    data class MediaCommitted(val asset: LocalMediaAsset) : QuarantineCommitResult()
}

/**
 * Staged Import Quarantine Manager (Phase 5.2):
 * Validates project JSON, script sources, and local media imports inside an isolated temporary
 * quarantine directory before any active project or `/media_assets/` file is touched.
 *
 * - Confirm: commits atomically and deletes temporary quarantine artifacts.
 * - Cancel / Error: deletes temporary quarantine artifacts cleanly with zero active project mutation.
 */
class ImportQuarantineManager(
    private val quarantineRoot: File
) {
    init {
        quarantineRoot.mkdirs()
    }

    private data class StagedEntry(
        val preview: QuarantinedImportPreview,
        val stagedFile: File,
        val parsedProject: StudioProject? = null,
        val sanitizedScript: String? = null,
        val mediaTargetAlias: String? = null
    )

    private val entries = linkedMapOf<String, StagedEntry>()

    @Synchronized
    fun stageProjectJsonBytes(
        displayName: String,
        rawBytes: ByteArray
    ): QuarantinedImportPreview {
        val token = UUID.randomUUID().toString()
        val stagedDir = File(quarantineRoot, token).apply { mkdirs() }
        val stagedFile = File(stagedDir, "staged_project.json")
        val blocking = mutableListOf<String>()
        val warnings = mutableListOf<String>()

        if (rawBytes.isEmpty()) {
            blocking += "File proyek kosong (0 byte)."
        }
        if (rawBytes.size > MAX_PROJECT_BYTES) {
            blocking += "Ukuran file proyek melebihi batas aman 1 MB."
        }
        if (containsBinaryNulls(rawBytes)) {
            blocking += "File proyek mengandung byte biner/NUL tidak valid."
        }

        val shaShort = sha256Hex(rawBytes).take(12)
        val text = if (blocking.isEmpty()) rawBytes.toString(Charsets.UTF_8) else ""
        var parsedProject: StudioProject? = null
        var scanReport: ScriptScanReport? = null
        var title = displayName.substringBeforeLast('.').ifBlank { "Imported Project" }

        if (blocking.isEmpty()) {
            val jsonObj = runCatching { JSONObject(text) }.getOrNull()
            if (jsonObj == null) {
                blocking += "Format JSON proyek korup atau tidak valid."
            } else {
                val parsed = runCatching { StudioProject.fromJson(jsonObj) }.getOrNull()
                if (parsed == null) {
                    blocking += "Struktur StudioProject tidak dikenali atau rusak."
                } else {
                    val syncedName = ProjectMetadataParser.resolveSyncedTitle(parsed.sourceBody, parsed.name)
                    title = syncedName
                    parsedProject = parsed.copy(
                        projectId = UUID.randomUUID().toString(),
                        name = "$syncedName (imported)"
                    )
                    scanReport = ScriptSecurityScanner.scan(parsed.sourceBody)
                    if (scanReport.status == ScriptRiskStatus.BLOCKED || scanReport.findings.isNotEmpty()) {
                        warnings += "ScriptSecurityScanner menemukan ${scanReport.findings.size} pola berisiko (${scanReport.status.name}). Anda dapat memilih versi tersanitasi saat menerapkan."
                    }
                    runCatching { ProjectMetadataParser.parse(parsed.sourceBody) }.onFailure { err ->
                        warnings += "Metadata /*<studio-meta>*/ memiliki peringatan: ${err.message}"
                    }
                    FileOutputStream(stagedFile).use { out ->
                        out.write(parsedProject.toJson().toString(2).toByteArray(Charsets.UTF_8))
                        out.fd.sync()
                    }
                }
            }
        }

        val preview = QuarantinedImportPreview(
            token = token,
            kind = QuarantineImportKind.PROJECT_JSON,
            displayName = displayName,
            proposedAliasOrTitle = title,
            detectedMime = "application/json",
            validatedExtension = "json",
            sizeBytes = rawBytes.size.toLong(),
            sha256Short = shaShort,
            isSafeToCommit = blocking.isEmpty() && parsedProject != null,
            blockingErrors = blocking,
            warnings = warnings,
            securityReport = scanReport,
            stagedFilePath = stagedFile.absolutePath,
            previewSummary = if (parsedProject != null) {
                "${parsedProject.renderSettings.aspect} | ${parsedProject.renderSettings.durationSeconds}s @ ${parsedProject.renderSettings.fps}fps | ${parsedProject.sourceBody.lines().size} baris"
            } else {
                "Validasi gagal - file ditahan di karantina"
            }
        )
        entries[token] = StagedEntry(preview = preview, stagedFile = stagedFile, parsedProject = parsedProject)
        return preview
    }

    @Synchronized
    fun stageScriptText(
        displayName: String,
        rawText: String
    ): QuarantinedImportPreview {
        val rawBytes = rawText.toByteArray(Charsets.UTF_8)
        val token = UUID.randomUUID().toString()
        val stagedDir = File(quarantineRoot, token).apply { mkdirs() }
        val stagedFile = File(stagedDir, "staged_script.js")
        val blocking = mutableListOf<String>()
        val warnings = mutableListOf<String>()

        if (rawText.isBlank()) {
            blocking += "Skrip kosong."
        }
        if (rawText.length > ProjectMetadataParser.MAX_SOURCE_CHARS) {
            blocking += "Panjang skrip melampaui batas aman (${ProjectMetadataParser.MAX_SOURCE_CHARS} karakter)."
        }

        val scanReport = ScriptSecurityScanner.scan(rawText)
        if (scanReport.findings.isNotEmpty()) {
            warnings += "Ditemukan ${scanReport.findings.size} temuan keamanan (${scanReport.status.name})."
        }

        val title = ProjectMetadataParser.resolveSyncedTitle(rawText, displayName.substringBeforeLast('.').ifBlank { "Script Import" })
        if (blocking.isEmpty()) {
            FileOutputStream(stagedFile).use { out ->
                out.write(rawBytes)
                out.fd.sync()
            }
        }

        val preview = QuarantinedImportPreview(
            token = token,
            kind = QuarantineImportKind.SCRIPT_SOURCE,
            displayName = displayName,
            proposedAliasOrTitle = title,
            detectedMime = "application/javascript",
            validatedExtension = "js",
            sizeBytes = rawBytes.size.toLong(),
            sha256Short = sha256Hex(rawBytes).take(12),
            isSafeToCommit = blocking.isEmpty(),
            blockingErrors = blocking,
            warnings = warnings,
            securityReport = scanReport,
            stagedFilePath = stagedFile.absolutePath,
            previewSummary = "${rawText.lines().size} baris skrip | Risiko: ${scanReport.status.name}"
        )
        entries[token] = StagedEntry(preview = preview, stagedFile = stagedFile, sanitizedScript = rawText)
        return preview
    }

    @Synchronized
    fun stageMediaBytes(
        displayName: String,
        declaredMime: String?,
        rawBytes: ByteArray,
        customAlias: String? = null
    ): QuarantinedImportPreview {
        val token = UUID.randomUUID().toString()
        val stagedDir = File(quarantineRoot, token).apply { mkdirs() }
        val blocking = mutableListOf<String>()
        val warnings = mutableListOf<String>()

        if (rawBytes.isEmpty()) {
            blocking += "File media kosong (0 byte)."
        }
        if (rawBytes.size > MediaAssetRepository.MAX_FILE_BYTES) {
            blocking += "Ukuran media melampaui batas maksimal 12 MB."
        }

        val mimeHint = declaredMime ?: MediaAssetRepository.guessMime(displayName)
        val isSvg = mimeHint.contains("svg", ignoreCase = true) || displayName.endsWith(".svg", ignoreCase = true)
        val expectedFormat = if (isSvg) ExpectedAssetFormat.SVG else ExpectedAssetFormat.RASTER_IMAGE

        var detectedMime = mimeHint
        var validatedExt = displayName.substringAfterLast('.', "bin").lowercase()
        var finalBytes = rawBytes
        var widthPx: Int? = null
        var heightPx: Int? = null

        if (blocking.isEmpty()) {
            val validationRes = runCatching { AssetPayloadValidator.validateBytes(rawBytes, expectedFormat) }
            validationRes.onSuccess { v ->
                detectedMime = v.mimeType
                validatedExt = v.validatedExtension
                if (expectedFormat == ExpectedAssetFormat.SVG) {
                    val sanitized = SvgSanitizer.sanitize(rawBytes.toString(Charsets.UTF_8))
                    if (sanitized.length != rawBytes.size) {
                        warnings += "SVG dibersihkan oleh SvgSanitizer sebelum diterapkan."
                    }
                    finalBytes = sanitized.toByteArray(Charsets.UTF_8)
                } else {
                    val dims = probeRasterDimensions(rawBytes)
                    widthPx = dims?.first
                    heightPx = dims?.second
                }
            }.onFailure { err ->
                blocking += (err.message ?: "Validasi magic bytes media gagal.")
            }
        }

        val alias = MediaAssetRepository.sanitizeAlias(customAlias?.takeIf { it.isNotBlank() } ?: displayName)
        val stagedFile = File(stagedDir, "$alias.$validatedExt")
        if (blocking.isEmpty()) {
            FileOutputStream(stagedFile).use { out ->
                out.write(finalBytes)
                out.fd.sync()
            }
        }

        val dimText = if (widthPx != null && heightPx != null) "${widthPx}x${heightPx}px" else validatedExt.uppercase()
        val preview = QuarantinedImportPreview(
            token = token,
            kind = QuarantineImportKind.MEDIA_IMAGE,
            displayName = displayName,
            proposedAliasOrTitle = alias,
            detectedMime = detectedMime,
            validatedExtension = validatedExt,
            sizeBytes = finalBytes.size.toLong(),
            sha256Short = sha256Hex(finalBytes).take(12),
            widthPx = widthPx,
            heightPx = heightPx,
            isSafeToCommit = blocking.isEmpty(),
            blockingErrors = blocking,
            warnings = warnings,
            stagedFilePath = stagedFile.absolutePath,
            previewSummary = if (blocking.isEmpty()) {
                "Alias: '$alias' | $dimText | $detectedMime"
            } else {
                "Media ditolak oleh pemeriksa keamanan"
            }
        )
        entries[token] = StagedEntry(preview = preview, stagedFile = stagedFile, mediaTargetAlias = alias)
        return preview
    }

    fun stageProjectFromUri(resolver: ContentResolver, uri: Uri): QuarantinedImportPreview {
        val name = queryDisplayName(resolver, uri) ?: "project.json"
        val raw = resolver.openInputStream(uri)?.use { input ->
            BoundedInputStream.readAllBounded(input, MAX_PROJECT_BYTES.toLong())
        } ?: throw IllegalArgumentException("File proyek tidak bisa dibaca.")
        return stageProjectJsonBytes(name, raw)
    }

    fun stageMediaFromUri(context: Context, uri: Uri, customAlias: String? = null): QuarantinedImportPreview {
        val resolver = context.contentResolver
        val name = queryDisplayName(resolver, uri) ?: "image.png"
        val mime = resolver.getType(uri)
        val raw = resolver.openInputStream(uri)?.use { input ->
            BoundedInputStream.readAllBounded(input, MediaAssetRepository.MAX_FILE_BYTES)
        } ?: throw IllegalArgumentException("File media tidak bisa dibaca.")
        return stageMediaBytes(name, mime, raw, customAlias)
    }

    @Synchronized
    fun confirmProjectImport(
        token: String,
        repository: ProjectRepository,
        useSanitizedScript: Boolean = true
    ): QuarantineCommitResult.ProjectCommitted {
        val entry = entries.remove(token)
            ?: throw IllegalStateException("Sesi karantina impor tidak ditemukan atau sudah berakhir.")
        try {
            require(entry.preview.isSafeToCommit && entry.parsedProject != null) {
                entry.preview.blockingErrors.firstOrNull() ?: "File karantina tidak lolos validasi keamanan."
            }
            val scan = entry.preview.securityReport
            val baseProject = entry.parsedProject
            val finalProject = if (useSanitizedScript && scan != null && scan.findings.isNotEmpty()) {
                baseProject.copy(sourceBody = scan.cleanProposal.cleanedCode)
            } else {
                baseProject
            }
            val saved = repository.save(finalProject)
            return QuarantineCommitResult.ProjectCommitted(saved, scan)
        } finally {
            cleanupTokenDir(token)
        }
    }

    @Synchronized
    fun confirmScriptImport(
        token: String,
        useSanitizedScript: Boolean = true
    ): QuarantineCommitResult.ScriptCommitted {
        val entry = entries.remove(token)
            ?: throw IllegalStateException("Sesi karantina skrip tidak ditemukan.")
        try {
            require(entry.preview.isSafeToCommit && entry.sanitizedScript != null) {
                entry.preview.blockingErrors.firstOrNull() ?: "Skrip karantina tidak valid."
            }
            val scan = entry.preview.securityReport
            val body = if (useSanitizedScript && scan != null && scan.findings.isNotEmpty()) {
                scan.cleanProposal.cleanedCode
            } else {
                entry.sanitizedScript
            }
            return QuarantineCommitResult.ScriptCommitted(
                sourceBody = body,
                syncedTitle = entry.preview.proposedAliasOrTitle,
                scanReport = scan
            )
        } finally {
            cleanupTokenDir(token)
        }
    }

    @Synchronized
    fun confirmMediaImport(
        token: String,
        targetMediaDir: File
    ): QuarantineCommitResult.MediaCommitted {
        val entry = entries.remove(token)
            ?: throw IllegalStateException("Sesi karantina media tidak ditemukan.")
        try {
            require(entry.preview.isSafeToCommit && entry.stagedFile.isFile) {
                entry.preview.blockingErrors.firstOrNull() ?: "Media karantina tidak valid."
            }
            targetMediaDir.mkdirs()
            val alias = entry.mediaTargetAlias ?: MediaAssetRepository.sanitizeAlias(entry.preview.displayName)
            val ext = entry.preview.validatedExtension
            val targetName = "$alias.$ext"
            val targetFile = File(targetMediaDir, targetName)
            if (!WebViewSandboxPolicy.isCanonicalChildOf(targetMediaDir, targetFile)) {
                throw SecurityException("Nama file media karantina tidak valid.")
            }
            val bytes = entry.stagedFile.readBytes()
            val tempOut = File(targetMediaDir, "$targetName.tmp.${System.nanoTime()}")
            try {
                FileOutputStream(tempOut).use { out ->
                    out.write(bytes)
                    out.fd.sync()
                }
                targetMediaDir.listFiles { f -> f.isFile && f.nameWithoutExtension == alias && f.name != targetName }
                    ?.forEach { it.delete() }
                if (!tempOut.renameTo(targetFile)) {
                    tempOut.copyTo(targetFile, overwrite = true)
                    tempOut.delete()
                }
            } finally {
                if (tempOut.exists()) tempOut.delete()
            }
            val asset = LocalMediaAsset(
                alias = alias,
                fileName = targetName,
                mimeType = entry.preview.detectedMime,
                sizeBytes = targetFile.length()
            )
            return QuarantineCommitResult.MediaCommitted(asset)
        } finally {
            cleanupTokenDir(token)
        }
    }

    @Synchronized
    fun cancelImport(token: String) {
        entries.remove(token)
        cleanupTokenDir(token)
    }

    @Synchronized
    fun hasPendingToken(token: String): Boolean = entries.containsKey(token)

    @Synchronized
    fun purgeAll() {
        entries.clear()
        quarantineRoot.listFiles()?.forEach { runCatching { it.deleteRecursively() } }
    }

    private fun cleanupTokenDir(token: String) {
        val dir = File(quarantineRoot, token)
        if (dir.exists()) {
            runCatching { dir.deleteRecursively() }
        }
    }

    private fun containsBinaryNulls(bytes: ByteArray): Boolean {
        val limit = minOf(bytes.size, 8192)
        for (i in 0 until limit) {
            if (bytes[i] == 0.toByte()) return true
        }
        return false
    }

    private fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        return digest.joinToString("") { "%02x".format(it) }
    }

    private fun probeRasterDimensions(bytes: ByteArray): Pair<Int, Int>? {
        // PNG IHDR header: 8-byte signature + 4-byte len + "IHDR" + 4-byte width + 4-byte height
        if (bytes.size >= 24 &&
            bytes[0] == 0x89.toByte() && bytes[1] == 0x50.toByte() &&
            bytes[2] == 0x4E.toByte() && bytes[3] == 0x47.toByte()
        ) {
            val w = ((bytes[16].toInt() and 0xFF) shl 24) or
                ((bytes[17].toInt() and 0xFF) shl 16) or
                ((bytes[18].toInt() and 0xFF) shl 8) or
                (bytes[19].toInt() and 0xFF)
            val h = ((bytes[20].toInt() and 0xFF) shl 24) or
                ((bytes[21].toInt() and 0xFF) shl 16) or
                ((bytes[22].toInt() and 0xFF) shl 8) or
                (bytes[23].toInt() and 0xFF)
            if (w > 0 && h > 0) return w to h
        }
        return null
    }

    private fun queryDisplayName(resolver: ContentResolver, uri: Uri): String? = runCatching {
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        }
    }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/')

    companion object {
        const val MAX_PROJECT_BYTES = 1_000_000
    }
}
