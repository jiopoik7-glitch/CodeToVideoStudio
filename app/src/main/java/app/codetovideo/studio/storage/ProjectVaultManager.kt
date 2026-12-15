package app.codetovideo.studio.storage

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import app.codetovideo.studio.render.VaultEventV12
import app.codetovideo.studio.render.WebViewSandboxPolicy
import app.codetovideo.studio.security.AssetPayloadValidator
import app.codetovideo.studio.security.ExpectedAssetFormat
import app.codetovideo.studio.security.SvgSanitizer
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest

/**
 * Project-scoped Local Asset Vault entry stored in `<projectDir>/assets/manifest.json`.
 */
data class VaultAssetEntry(
    val id: String,
    val alias: String,
    val type: String, // "image" | "svg" | "glb" | "video" | "cutout"
    val mimeType: String,
    val relativePath: String, // strictly "assets/blobs/<sha256>.<ext>"
    val sha256: String,
    val sizeBytes: Long,
    val width: Int? = null,
    val height: Int? = null,
    val sourceType: String = "LOCAL_IMPORT",
    val derivedFromAssetId: String? = null,
    val createdAtEpochMs: Long = System.currentTimeMillis()
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("alias", alias)
        put("type", type)
        put("mimeType", mimeType)
        put("relativePath", relativePath)
        put("sha256", sha256)
        put("sizeBytes", sizeBytes)
        put("width", width ?: JSONObject.NULL)
        put("height", height ?: JSONObject.NULL)
        put("sourceType", sourceType)
        put("derivedFromAssetId", derivedFromAssetId ?: JSONObject.NULL)
        put("createdAtEpochMs", createdAtEpochMs)
    }

    companion object {
        fun fromJson(obj: JSONObject): VaultAssetEntry {
            val w = if (obj.has("width") && !obj.isNull("width")) obj.optInt("width") else null
            val h = if (obj.has("height") && !obj.isNull("height")) obj.optInt("height") else null
            val derived = if (obj.has("derivedFromAssetId") && !obj.isNull("derivedFromAssetId")) {
                obj.optString("derivedFromAssetId", "").takeIf { it.isNotBlank() }
            } else {
                null
            }
            return VaultAssetEntry(
                id = obj.getString("id"),
                alias = obj.getString("alias"),
                type = obj.getString("type"),
                mimeType = obj.optString("mimeType", "application/octet-stream"),
                relativePath = obj.getString("relativePath"),
                sha256 = obj.getString("sha256"),
                sizeBytes = obj.optLong("sizeBytes", 0L),
                width = w,
                height = h,
                sourceType = obj.optString("sourceType", "LOCAL_IMPORT"),
                derivedFromAssetId = derived,
                createdAtEpochMs = obj.optLong("createdAtEpochMs", 0L)
            )
        }
    }
}

data class VaultManifestV12(
    val format: String = ProjectVaultManager.MANIFEST_FORMAT,
    val schemaVersion: Int = ProjectVaultManager.MANIFEST_SCHEMA_VERSION,
    val projectId: String,
    val assets: List<VaultAssetEntry>
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("format", format)
        put("schemaVersion", schemaVersion)
        put("projectId", projectId)
        put("assets", JSONArray().apply {
            assets.forEach { put(it.toJson()) }
        })
    }
}

data class VaultImportResult(
    val ok: Boolean,
    val asset: VaultAssetEntry? = null,
    val errorCode: String? = null,
    val errorMessage: String? = null
)

data class VaultResolveResult(
    val ok: Boolean,
    val asset: VaultAssetEntry? = null,
    val file: File? = null,
    val localWebViewUrl: String? = null,
    val errorCode: String? = null,
    val errorMessage: String? = null
)

/**
 * CodeToVideo Studio v12.0 (Phase 2) — Project-Scoped Local Asset Vault (Section 13).
 *
 * Guarantees:
 * - Zero cloud/network dependency.
 * - Imports PNG, JPEG, WebP, SVG (sanitized), GLB (strictly validated), and MP4 (ISO BMFF ftyp validated).
 * - Copies imported SAF files into project-owned storage (`<projectDir>/assets/blobs/<sha256>.<ext>`),
 *   never relying on temporary content URIs.
 * - Enforces unique aliases, relative-only manifest paths, SHA-256 verification, atomic manifest writes,
 *   and orphan `.tmp` cleanup recovery.
 */
object ProjectVaultManager {
    const val MANIFEST_FORMAT = "codetovideo-assets"
    const val MANIFEST_SCHEMA_VERSION = 120
    private const val ASSETS_DIR_NAME = "assets"
    private const val BLOBS_DIR_NAME = "blobs"
    private const val MANIFEST_FILE_NAME = "manifest.json"
    private val SAFE_ID_REGEX = Regex("""^[A-Za-z0-9._\-]{1,64}$""")
    private val SAFE_ALIAS_REGEX = Regex("""^[A-Za-z0-9._\-]{1,64}$""")

    fun projectRoot(context: Context, projectId: String): File {
        val safePid = sanitizeProjectId(projectId)
        return File(File(context.filesDir, "projects"), safePid).apply { mkdirs() }
    }

    fun assetsDir(projectDir: File): File = File(projectDir, ASSETS_DIR_NAME).apply { mkdirs() }

    fun blobsDir(projectDir: File): File = File(assetsDir(projectDir), BLOBS_DIR_NAME).apply { mkdirs() }

    fun manifestFile(projectDir: File): File = File(assetsDir(projectDir), MANIFEST_FILE_NAME)

    fun sanitizeProjectId(raw: String): String {
        val cleaned = raw.trim().replace(Regex("""[^A-Za-z0-9._\-]"""), "_")
        require(cleaned.isNotBlank() && !cleaned.contains("..")) {
            "Unsafe projectId: '$raw'"
        }
        return cleaned.take(64)
    }

    fun validateAlias(rawAlias: String): String {
        val trimmed = rawAlias.trim()
        if (trimmed.isEmpty() || trimmed.contains("..") || trimmed.contains('/') || trimmed.contains('\\') ||
            !SAFE_ALIAS_REGEX.matches(trimmed)
        ) {
            throw IllegalArgumentException("Alias aset tidak valid atau mengandung karakter terlarang: '$rawAlias'")
        }
        return trimmed
    }

    fun isSafeVaultRelativePath(path: String): Boolean {
        if (!WebViewSandboxPolicy.isSafeRelativePath(path)) return false
        val parts = path.split('/')
        return parts.size == 3 && parts[0] == ASSETS_DIR_NAME && parts[1] == BLOBS_DIR_NAME
    }

    /**
     * Cleans up any interrupted `.tmp` staging files inside `assets/` and `assets/blobs/`
     * without affecting committed manifest or blob files.
     */
    fun recoverOrphanTempFiles(projectDir: File): Int {
        var removed = 0
        val aDir = File(projectDir, ASSETS_DIR_NAME)
        if (aDir.isDirectory) {
            aDir.listFiles { f -> f.isFile && f.name.endsWith(".tmp") }?.forEach { tmp ->
                if (tmp.delete()) removed++
            }
        }
        val bDir = File(aDir, BLOBS_DIR_NAME)
        if (bDir.isDirectory) {
            bDir.listFiles { f -> f.isFile && f.name.endsWith(".tmp") }?.forEach { tmp ->
                if (tmp.delete()) removed++
            }
        }
        return removed
    }

    @Synchronized
    fun loadManifest(projectDir: File, projectId: String): VaultManifestV12 {
        val safePid = sanitizeProjectId(projectId)
        val mFile = manifestFile(projectDir)
        if (!mFile.isFile) {
            return VaultManifestV12(projectId = safePid, assets = emptyList())
        }
        val text = mFile.readText(StandardCharsets.UTF_8)
        val root = JSONObject(text)
        val fmt = root.optString("format", "")
        val sv = root.optInt("schemaVersion", -1)
        if (fmt != MANIFEST_FORMAT || sv != MANIFEST_SCHEMA_VERSION) {
            throw IllegalStateException("Vault manifest korup atau versi tidak cocok (format=$fmt, schemaVersion=$sv).")
        }
        val arr = root.optJSONArray("assets") ?: JSONArray()
        val list = mutableListOf<VaultAssetEntry>()
        val seenAliases = HashSet<String>()
        for (i in 0 until arr.length()) {
            val entry = VaultAssetEntry.fromJson(arr.getJSONObject(i))
            if (!isSafeVaultRelativePath(entry.relativePath)) {
                throw SecurityException("Vault manifest berisi relativePath tidak aman: ${entry.relativePath}")
            }
            val key = entry.alias.lowercase()
            if (!seenAliases.add(key)) {
                throw IllegalStateException("Vault manifest berisi alias duplikat: ${entry.alias}")
            }
            list += entry
        }
        return VaultManifestV12(
            format = fmt,
            schemaVersion = sv,
            projectId = root.optString("projectId", safePid),
            assets = list
        )
    }

    /**
     * Imports raw bytes into the project's Local Asset Vault with full magic-byte, SVG sanitization,
     * GLB/MP4 structural validation, SHA-256 hashing, duplicate-alias rejection, and atomic manifest commit.
     */
    @Synchronized
    fun importBytes(
        projectDir: File,
        projectId: String,
        alias: String,
        originalFileName: String,
        rawBytes: ByteArray,
        mimeHint: String? = null,
        explicitTypeOverride: String? = null,
        sourceType: String = "LOCAL_IMPORT",
        derivedFromAssetId: String? = null,
        onEvent: ((VaultEventV12) -> Unit)? = null
    ): VaultImportResult {
        val safePid = try {
            sanitizeProjectId(projectId)
        } catch (e: Exception) {
            return failImport(projectId, alias, "E_VAULT_INVALID_PROJECT", e.message ?: "Invalid projectId", onEvent)
        }

        val cleanAlias = try {
            validateAlias(alias)
        } catch (e: Exception) {
            return failImport(safePid, alias, "E_VAULT_INVALID_ALIAS", e.message ?: "Invalid alias", onEvent)
        }

        if (originalFileName.contains("..") || originalFileName.contains('/') || originalFileName.contains('\\')) {
            return failImport(safePid, cleanAlias, "E_VAULT_PATH_TRAVERSAL", "Nama file asal mengandung path traversal.", onEvent)
        }

        val detectedFormat = inferExpectedFormat(originalFileName, mimeHint, rawBytes)
            ?: return failImport(
                safePid,
                cleanAlias,
                "E_VAULT_UNSUPPORTED_FORMAT",
                "Format aset tidak didukung (hanya PNG, JPEG, WebP, SVG, GLB, MP4)."
            , onEvent)

        val vaultType = explicitTypeOverride ?: formatToVaultType(detectedFormat)
        onEvent?.invoke(VaultEventV12.ImportRequest(safePid, cleanAlias, vaultType))
        onEvent?.invoke(VaultEventV12.ImportProgress(safePid, cleanAlias, rawBytes.size.toLong(), "validating"))

        // Reject duplicate alias BEFORE writing any blob
        val existingManifest = try {
            recoverOrphanTempFiles(projectDir)
            loadManifest(projectDir, safePid)
        } catch (e: Exception) {
            return failImport(safePid, cleanAlias, "E_VAULT_MANIFEST_ERROR", e.message ?: "Gagal membaca manifest vault.", onEvent)
        }
        if (existingManifest.assets.any { it.alias.equals(cleanAlias, ignoreCase = true) }) {
            return failImport(
                safePid,
                cleanAlias,
                "E_VAULT_DUPLICATE_ALIAS",
                "Alias '$cleanAlias' sudah terdaftar di Project Vault. Gunakan alias unik.",
                onEvent
            )
        }

        // Validate payload (malware signatures, magic bytes, decompression bomb, GLB URIs, MP4 ftyp, SVG sanitizer)
        val validated = try {
            AssetPayloadValidator.validateBytes(rawBytes, detectedFormat)
        } catch (e: Exception) {
            return failImport(safePid, cleanAlias, "E_VAULT_VALIDATION_FAILED", e.message ?: "Validasi aset gagal.", onEvent)
        }

        val finalBytes = if (detectedFormat == ExpectedAssetFormat.SVG) {
            SvgSanitizer.sanitize(String(rawBytes, StandardCharsets.UTF_8)).toByteArray(StandardCharsets.UTF_8)
        } else {
            rawBytes
        }

        val sha = sha256Hex(finalBytes)
        val ext = validated.validatedExtension.lowercase()
        val blobFileName = "${sha}.${ext}"
        val relPath = "${ASSETS_DIR_NAME}/${BLOBS_DIR_NAME}/${blobFileName}"

        if (!isSafeVaultRelativePath(relPath)) {
            return failImport(safePid, cleanAlias, "E_VAULT_UNSAFE_PATH", "Path blob tidak aman: $relPath", onEvent)
        }

        val bDir = blobsDir(projectDir)
        val targetBlob = File(bDir, blobFileName)
        if (!WebViewSandboxPolicy.isCanonicalChildOf(bDir, targetBlob)) {
            return failImport(safePid, cleanAlias, "E_VAULT_PATH_TRAVERSAL", "Target blob keluar dari direktori vault.", onEvent)
        }

        onEvent?.invoke(VaultEventV12.ImportProgress(safePid, cleanAlias, finalBytes.size.toLong(), "writing_blob"))
        try {
            if (!targetBlob.isFile || targetBlob.length() != finalBytes.size.toLong()) {
                writeFileAtomically(targetBlob, finalBytes)
            }
        } catch (e: Exception) {
            return failImport(safePid, cleanAlias, "E_VAULT_IO_ERROR", "Gagal menulis blob aset: ${e.message}", onEvent)
        }

        val entry = VaultAssetEntry(
            id = "asset_${sha.take(16)}_${cleanAlias.lowercase()}",
            alias = cleanAlias,
            type = vaultType,
            mimeType = validated.mimeType,
            relativePath = relPath,
            sha256 = sha,
            sizeBytes = finalBytes.size.toLong(),
            width = validated.widthPx.takeIf { it > 0 },
            height = validated.heightPx.takeIf { it > 0 },
            sourceType = sourceType,
            derivedFromAssetId = derivedFromAssetId,
            createdAtEpochMs = System.currentTimeMillis()
        )

        val updatedManifest = existingManifest.copy(assets = existingManifest.assets + entry)
        try {
            writeFileAtomically(
                manifestFile(projectDir),
                updatedManifest.toJson().toString(2).toByteArray(StandardCharsets.UTF_8)
            )
        } catch (e: Exception) {
            return failImport(safePid, cleanAlias, "E_VAULT_MANIFEST_WRITE_FAILED", "Gagal memperbarui manifest atomik: ${e.message}", onEvent)
        }

        onEvent?.invoke(
            VaultEventV12.ImportCompleted(
                projectId = safePid,
                assetId = entry.id,
                alias = entry.alias,
                type = entry.type,
                relativePath = entry.relativePath,
                sha256 = entry.sha256,
                sizeBytes = entry.sizeBytes
            )
        )
        return VaultImportResult(ok = true, asset = entry)
    }

    /**
     * Android Storage Access Framework (SAF) import entry point.
     * Copies stream into project-owned vault storage via bounded stream reading (never relies on temporary content URIs).
     */
    fun importFromUri(
        context: Context,
        projectId: String,
        uri: Uri,
        alias: String,
        onEvent: ((VaultEventV12) -> Unit)? = null
    ): VaultImportResult {
        val safePid = sanitizeProjectId(projectId)
        val resolver = context.contentResolver
        runCatching {
            resolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val mime = resolver.getType(uri)
        val displayName = resolveDisplayName(context, uri) ?: "asset.bin"
        val maxLimit = if (displayName.endsWith(".mp4", ignoreCase = true) || mime == "video/mp4") {
            AssetPayloadValidator.MAX_VIDEO_ASSET_BYTES
        } else {
            AssetPayloadValidator.MAX_3D_OR_HDR_ASSET_BYTES
        }
        val bytes = try {
            resolver.openInputStream(uri)?.use { stream ->
                AssetPayloadValidator.readBoundedBytes(stream, maxLimit)
            } ?: return failImport(safePid, alias, "E_VAULT_URI_UNREADABLE", "Gagal membuka stream SAF untuk URI.", onEvent)
        } catch (e: Exception) {
            return failImport(safePid, alias, "E_VAULT_READ_FAILED", e.message ?: "Gagal membaca file SAF.", onEvent)
        }

        return importBytes(
            projectDir = projectRoot(context, safePid),
            projectId = safePid,
            alias = alias,
            originalFileName = displayName,
            rawBytes = bytes,
            mimeHint = mime,
            sourceType = "SAF_IMPORT",
            onEvent = onEvent
        )
    }

    /**
     * Resolves an asset by alias (or id), verifies file existence, canonical confinement, and SHA-256 integrity.
     * Never silently substitutes unrelated files when missing.
     */
    @Synchronized
    fun resolveAsset(
        projectDir: File,
        projectId: String,
        aliasOrId: String,
        verifyChecksum: Boolean = true,
        onEvent: ((VaultEventV12) -> Unit)? = null
    ): VaultResolveResult {
        val safePid = sanitizeProjectId(projectId)
        val query = aliasOrId.trim()
        if (query.isEmpty() || query.contains("..") || query.contains('/') || query.contains('\\')) {
            return VaultResolveResult(
                ok = false,
                errorCode = "E_VAULT_UNSAFE_QUERY",
                errorMessage = "Query aset tidak aman: '$aliasOrId'"
            )
        }

        val manifest = loadManifest(projectDir, safePid)
        val entry = manifest.assets.firstOrNull {
            it.alias.equals(query, ignoreCase = true) || it.id == query
        }
        if (entry == null) {
            onEvent?.invoke(VaultEventV12.AssetResolve(safePid, query, found = false, relativePath = null))
            return VaultResolveResult(
                ok = false,
                errorCode = "E_VAULT_ASSET_NOT_FOUND",
                errorMessage = "Aset '$query' tidak ditemukan di Project Vault '$safePid'."
            )
        }

        val resolved = WebViewSandboxPolicy.resolveSafeFileInDirectory(projectDir, entry.relativePath)
        if (resolved == null || !resolved.isFile) {
            onEvent?.invoke(VaultEventV12.AssetResolve(safePid, entry.alias, found = false, relativePath = entry.relativePath))
            return VaultResolveResult(
                ok = false,
                errorCode = "E_VAULT_BLOB_MISSING",
                errorMessage = "File blob lokal untuk '${entry.alias}' (${entry.relativePath}) hilang dari penyimpanan proyek."
            )
        }

        if (verifyChecksum) {
            val actualHash = sha256Hex(resolved.readBytes())
            if (!actualHash.equals(entry.sha256, ignoreCase = true)) {
                return VaultResolveResult(
                    ok = false,
                    errorCode = "E_VAULT_CHECKSUM_MISMATCH",
                    errorMessage = "Integritas SHA-256 gagal untuk aset '${entry.alias}'."
                )
            }
        }

        onEvent?.invoke(VaultEventV12.AssetResolve(safePid, entry.alias, found = true, relativePath = entry.relativePath))
        return VaultResolveResult(
            ok = true,
            asset = entry,
            file = resolved,
            localWebViewUrl = "${WebViewSandboxPolicy.ALLOWED_ORIGIN}/project-vault/$safePid/${entry.relativePath}"
        )
    }

    @Synchronized
    fun deleteAsset(
        projectDir: File,
        projectId: String,
        aliasOrId: String,
        onEvent: ((VaultEventV12) -> Unit)? = null
    ): Boolean {
        val safePid = sanitizeProjectId(projectId)
        val manifest = loadManifest(projectDir, safePid)
        val target = manifest.assets.firstOrNull {
            it.alias.equals(aliasOrId.trim(), ignoreCase = true) || it.id == aliasOrId.trim()
        } ?: return false

        val remaining = manifest.assets.filterNot { it.id == target.id }
        writeFileAtomically(
            manifestFile(projectDir),
            manifest.copy(assets = remaining).toJson().toString(2).toByteArray(StandardCharsets.UTF_8)
        )

        // Delete blob only if no other asset entry references the same content-addressed blob
        val stillReferenced = remaining.any { it.relativePath == target.relativePath }
        if (!stillReferenced) {
            WebViewSandboxPolicy.resolveSafeFileInDirectory(projectDir, target.relativePath)?.delete()
        }
        onEvent?.invoke(VaultEventV12.AssetDeleted(safePid, target.id, target.alias))
        return true
    }

    fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) {
            sb.append(String.format("%02x", b.toInt() and 0xFF))
        }
        return sb.toString()
    }

    private fun writeFileAtomically(target: File, data: ByteArray) {
        target.parentFile?.mkdirs()
        val tmp = File(target.parentFile, "${target.name}.${System.nanoTime()}.tmp")
        try {
            FileOutputStream(tmp).use { fos ->
                fos.write(data)
                fos.flush()
                fos.fd.sync()
            }
            try {
                Files.move(
                    tmp.toPath(),
                    target.toPath(),
                    StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE
                )
            } catch (_: Exception) {
                Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
            }
        } finally {
            if (tmp.exists()) tmp.delete()
        }
    }

    private fun inferExpectedFormat(fileName: String, mimeHint: String?, bytes: ByteArray): ExpectedAssetFormat? {
        val ext = fileName.substringAfterLast('.', "").lowercase()
        val mime = mimeHint?.lowercase().orEmpty()
        return when {
            ext == "png" || mime == "image/png" -> ExpectedAssetFormat.PNG
            ext == "jpg" || ext == "jpeg" || mime == "image/jpeg" -> ExpectedAssetFormat.JPEG
            ext == "webp" || mime == "image/webp" -> ExpectedAssetFormat.WEBP
            ext == "svg" || mime == "image/svg+xml" -> ExpectedAssetFormat.SVG
            ext == "glb" || mime == "model/gltf-binary" -> ExpectedAssetFormat.GLB
            ext == "mp4" || mime == "video/mp4" -> ExpectedAssetFormat.MP4_VIDEO
            ext == "wav" || mime == "audio/wav" || mime == "audio/x-wav" -> ExpectedAssetFormat.WAV_AUDIO
            ext == "mp3" || mime == "audio/mpeg" || mime == "audio/mp3" -> ExpectedAssetFormat.MP3_AUDIO
            ext == "m4a" || mime == "audio/mp4" || mime == "audio/x-m4a" || mime == "audio/aac" -> ExpectedAssetFormat.M4A_AUDIO
            // Fallback to binary signature detection
            bytes.size >= 4 && (bytes[0].toInt() and 0xFF) == 0x89 && bytes[1] == 'P'.code.toByte() -> ExpectedAssetFormat.PNG
            bytes.size >= 3 && (bytes[0].toInt() and 0xFF) == 0xFF && (bytes[1].toInt() and 0xFF) == 0xD8 -> ExpectedAssetFormat.JPEG
            bytes.size >= 12 && bytes[0] == 'R'.code.toByte() && bytes[8] == 'W'.code.toByte() && bytes[9] == 'E'.code.toByte() -> ExpectedAssetFormat.WEBP
            bytes.size >= 12 && bytes[0] == 'R'.code.toByte() && bytes[8] == 'W'.code.toByte() && bytes[9] == 'A'.code.toByte() -> ExpectedAssetFormat.WAV_AUDIO
            bytes.size >= 4 && bytes[0] == 'g'.code.toByte() && bytes[1] == 'l'.code.toByte() && bytes[2] == 'T'.code.toByte() -> ExpectedAssetFormat.GLB
            bytes.size >= 3 && bytes[0] == 'I'.code.toByte() && bytes[1] == 'D'.code.toByte() && bytes[2] == '3'.code.toByte() -> ExpectedAssetFormat.MP3_AUDIO
            bytes.size >= 8 && bytes[4] == 'f'.code.toByte() && bytes[5] == 't'.code.toByte() && bytes[6] == 'y'.code.toByte() -> ExpectedAssetFormat.MP4_VIDEO
            else -> null
        }
    }

    private fun formatToVaultType(fmt: ExpectedAssetFormat): String = when (fmt) {
        ExpectedAssetFormat.PNG, ExpectedAssetFormat.JPEG, ExpectedAssetFormat.WEBP, ExpectedAssetFormat.ANY_RASTER_IMAGE -> "image"
        ExpectedAssetFormat.SVG -> "svg"
        ExpectedAssetFormat.GLB -> "glb"
        ExpectedAssetFormat.MP4_VIDEO -> "video"
        ExpectedAssetFormat.WAV_AUDIO, ExpectedAssetFormat.MP3_AUDIO, ExpectedAssetFormat.M4A_AUDIO -> "audio"
        else -> "image"
    }

    private fun resolveDisplayName(context: Context, uri: Uri): String? {
        return runCatching {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        }.getOrNull()?.substringAfterLast('/')?.substringAfterLast('\\')
    }

    private fun failImport(
        projectId: String,
        alias: String,
        code: String,
        message: String,
        onEvent: ((VaultEventV12) -> Unit)?
    ): VaultImportResult {
        onEvent?.invoke(VaultEventV12.ImportFailed(projectId, alias, code, message))
        return VaultImportResult(ok = false, errorCode = code, errorMessage = message)
    }
}
