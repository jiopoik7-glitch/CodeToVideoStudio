package app.codetovideo.studio.net

import app.codetovideo.studio.render.WebViewSandboxPolicy
import app.codetovideo.studio.security.AssetPayloadValidator
import app.codetovideo.studio.security.ExpectedAssetFormat
import app.codetovideo.studio.security.LottieSanitizer
import app.codetovideo.studio.security.SvgSanitizer
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.DigestInputStream
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/**
 * Metadata record for an entry in the local `/vault/` cache (`context.cacheDir/online_vault`).
 */
data class VaultCacheEntry(
    val vaultRelativePath: String,
    val normalizedUrl: String,
    val urlSha256: String,
    val contentSha256: String,
    val validatedExtension: String,
    val mimeType: String,
    val sizeBytes: Long,
    val provider: String,
    val licenseInfo: String,
    val createdAtEpochMs: Long,
    val lastAccessedEpochMs: Long,
    val expiresAtEpochMs: Long = 0L // 0L = never expires unless evicted by LRU
) {
    fun isExpired(nowEpochMs: Long = System.currentTimeMillis()): Boolean {
        return expiresAtEpochMs > 0L && nowEpochMs >= expiresAtEpochMs
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("vaultRelativePath", vaultRelativePath)
        put("normalizedUrl", normalizedUrl)
        put("urlSha256", urlSha256)
        put("contentSha256", contentSha256)
        put("validatedExtension", validatedExtension)
        put("mimeType", mimeType)
        put("sizeBytes", sizeBytes)
        put("provider", provider)
        put("licenseInfo", licenseInfo)
        put("createdAtEpochMs", createdAtEpochMs)
        put("lastAccessedEpochMs", lastAccessedEpochMs)
        put("expiresAtEpochMs", expiresAtEpochMs)
    }

    companion object {
        fun fromJson(json: JSONObject): VaultCacheEntry? {
            val relPath = json.optString("vaultRelativePath").trim()
            val contentSha = json.optString("contentSha256").trim().lowercase()
            if (relPath.isBlank() || contentSha.length != 64) return null
            return VaultCacheEntry(
                vaultRelativePath = relPath,
                normalizedUrl = json.optString("normalizedUrl").trim(),
                urlSha256 = json.optString("urlSha256").trim().lowercase(),
                contentSha256 = contentSha,
                validatedExtension = json.optString("validatedExtension").trim().lowercase(),
                mimeType = json.optString("mimeType", "application/octet-stream").trim(),
                sizeBytes = json.optLong("sizeBytes", 0L).coerceAtLeast(0L),
                provider = json.optString("provider", "online").trim(),
                licenseInfo = json.optString("licenseInfo", "CC0").trim(),
                createdAtEpochMs = json.optLong("createdAtEpochMs", 0L),
                lastAccessedEpochMs = json.optLong("lastAccessedEpochMs", 0L),
                expiresAtEpochMs = json.optLong("expiresAtEpochMs", 0L)
            )
        }
    }
}

/**
 * Summary of current `/vault/` disk usage for the Security & Trust Center UI.
 */
data class VaultCacheStats(
    val totalBytes: Long,
    val maxQuotaBytes: Long,
    val fileCount: Int,
    val pinnedCount: Int
)

/**
 * Local Asset Vault & 300 MB Smart LRU Cache Manager (`context.cacheDir/online_vault`).
 *
 * Security Guarantees (Section 4.3):
 * 1. Flat Content-Addressed Storage: filenames are derived purely from
 *    `SHA-256(normalizedUrl) + "." + validatedExt` — never from remote paths or Content-Disposition.
 * 2. Multi-File `.gltf` Bundle Isolation: stored inside `vaultDir/<bundleSha256>/<subFileSha256>.<ext>`,
 *    with every internal buffer/texture URI in the `.gltf` JSON rewritten to the flat local hash filename.
 * 3. Canonical Path Traversal Guard: every read/write verifies `target.canonicalFile.toPath().startsWith(vaultDir.canonicalFile.toPath())`.
 * 4. Atomic Write & Orphan Cleanup: downloads write to `<sha256>.part.<uuid>`, validate magic bytes & structure,
 *    compute `contentSha256`, and atomically rename to the final path. Orphan `*.part*` files are swept on init.
 * 5. Self-Healing Index & 300 MB Smart LRU: if `vault_index.json` is corrupted, the index self-heals without crash.
 *    Active project assets in `ProjectAssetLock` are protected from LRU eviction.
 */
class VaultCacheManager(
    val vaultDir: File,
    val maxQuotaBytes: Long = DEFAULT_MAX_QUOTA_BYTES,
    private val indexFlushDebounceMs: Long = DEFAULT_INDEX_FLUSH_DEBOUNCE_MS
) {
    companion object {
        const val DEFAULT_MAX_QUOTA_BYTES: Long = 300L * 1024L * 1024L // 300 MB
        const val BYOK_STOCK_TTL_MS: Long = 24L * 60L * 60L * 1000L // 24 hours
        const val STREAM_HASH_BUFFER_BYTES: Int = 64 * 1024 // 64 KB bounded streaming SHA-256 buffer
        const val DEFAULT_INDEX_FLUSH_DEBOUNCE_MS: Long = 250L
        private const val INDEX_FILE_NAME = "vault_index.json"

        private val indexFlushExecutor = Executors.newSingleThreadScheduledExecutor { runnable ->
            Thread(runnable, "vault-index-flush").apply { isDaemon = true }
        }

        /**
         * Computes lowercase hex SHA-256 over [file] using a bounded 64 KB [DigestInputStream]
         * so large assets (e.g., 50 MB GLB/HDR) never allocate full-file byte arrays on heap.
         */
        fun computeStreamingSha256(file: File): String {
            val digest = MessageDigest.getInstance("SHA-256")
            val buffer = ByteArray(STREAM_HASH_BUFFER_BYTES)
            DigestInputStream(FileInputStream(file), digest).use { dis ->
                while (dis.read(buffer) != -1) {
                    // Streaming digest update only
                }
            }
            return digest.digest().joinToString("") { "%02x".format(it) }
        }
    }

    private val lock = Any()
    private val indexFile: File
        get() = File(vaultDir, INDEX_FILE_NAME)

    // Keyed by vaultRelativePath (e.g. "a1b2...f0.hdr" or "bundleSha/subSha.bin")
    private val entries = LinkedHashMap<String, VaultCacheEntry>()
    @Volatile
    private var indexDirty: Boolean = false
    private var pendingFlushTask: ScheduledFuture<*>? = null
    private val indexWriteCount = AtomicLong(0L)

    val totalIndexWritesForTesting: Long
        get() = indexWriteCount.get()

    init {
        vaultDir.mkdirs()
        cleanupOrphanPartFiles()
        loadOrHealIndex()
    }

    /**
     * Sweeps any leftover `*.part*` partial download files in `vaultDir` and bundle subdirectories.
     */
    fun cleanupOrphanPartFiles(): Int = synchronized(lock) {
        if (!vaultDir.exists()) return 0
        var deleted = 0
        vaultDir.walkTopDown().forEach { file ->
            if (file.isFile && (file.name.contains(".part.") || file.name.endsWith(".part"))) {
                if (runCatching { file.delete() }.getOrDefault(false)) {
                    deleted++
                }
            }
        }
        deleted
    }

    /**
     * Validates, sanitizes (if SVG/Lottie), atomically writes an asset to `/vault/`,
     * enforces the 300 MB LRU quota, and returns the resulting [VaultCacheEntry].
     */
    fun putValidatedAsset(
        url: String,
        rawBytes: ByteArray,
        expectedFormat: ExpectedAssetFormat,
        provider: String = "online",
        licenseInfo: String = "CC0",
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY,
        ttlMs: Long = 0L,
        bundleParentSha256: String? = null,
        clockMs: Long = System.currentTimeMillis()
    ): VaultCacheEntry = synchronized(lock) {
        vaultDir.mkdirs()

        // 1. Validate magic bytes, structural integrity, and sanitize SVG / Lottie if needed
        val finalBytes: ByteArray
        val validatedExt: String
        val mimeType: String

        when (expectedFormat) {
            ExpectedAssetFormat.SVG -> {
                val baseValidation = AssetPayloadValidator.validateBytes(rawBytes, ExpectedAssetFormat.SVG)
                val sanitizedSvg = SvgSanitizer.sanitize(rawBytes.toString(Charsets.UTF_8))
                finalBytes = sanitizedSvg.toByteArray(Charsets.UTF_8)
                validatedExt = baseValidation.validatedExtension
                mimeType = baseValidation.mimeType
            }
            ExpectedAssetFormat.LOTTIE_JSON -> {
                val baseValidation = AssetPayloadValidator.validateBytes(rawBytes, ExpectedAssetFormat.LOTTIE_JSON)
                val sanitizedLottie = LottieSanitizer.validateAndSanitize(rawBytes.toString(Charsets.UTF_8))
                finalBytes = sanitizedLottie.toByteArray(Charsets.UTF_8)
                validatedExt = baseValidation.validatedExtension
                mimeType = baseValidation.mimeType
            }
            else -> {
                val validation = AssetPayloadValidator.validateBytes(rawBytes, expectedFormat)
                finalBytes = rawBytes
                validatedExt = validation.validatedExtension
                mimeType = validation.mimeType
            }
        }

        val normalizedUrl = DomainAllowlist.normalizeUrlForVaultHash(url)
        val urlSha256 = DomainAllowlist.sha256Hex(normalizedUrl)
        val contentSha256 = DomainAllowlist.sha256Hex(finalBytes)

        val relativePath = if (!bundleParentSha256.isNullOrBlank()) {
            val cleanParent = bundleParentSha256.trim().lowercase()
            require(cleanParent.matches(Regex("^[0-9a-f]{64}$"))) {
                "Hash direktori bundle GLTF tidak valid."
            }
            "$cleanParent/$urlSha256.$validatedExt"
        } else {
            "$urlSha256.$validatedExt"
        }

        val targetFile = resolveSafeVaultFileOrThrow(relativePath)
        targetFile.parentFile?.mkdirs()

        // 2. Evict expired or oldest unpinned entries to fit within maxQuotaBytes
        val existingSize = entries[relativePath]?.sizeBytes ?: 0L
        val neededBytes = (finalBytes.size.toLong() - existingSize).coerceAtLeast(0L)
        evictIfNeededLocked(
            incomingBytes = neededBytes,
            pinnedAssetLock = pinnedAssetLock,
            protectRelativePath = relativePath,
            nowEpochMs = clockMs
        )

        // 3. Atomic write via temp .part file
        val partFile = File(targetFile.parentFile ?: vaultDir, "${targetFile.name}.part.${UUID.randomUUID()}")
        if (!WebViewSandboxPolicy.isCanonicalChildOf(vaultDir, partFile)) {
            throw SecurityException("Percobaan Path Traversal pada file sementara diblokir.")
        }

        try {
            FileOutputStream(partFile).use { out ->
                out.write(finalBytes)
                out.fd.sync()
            }
            if (targetFile.exists()) {
                targetFile.delete()
            }
            if (!partFile.renameTo(targetFile)) {
                partFile.copyTo(targetFile, overwrite = true)
                partFile.delete()
            }
        } finally {
            if (partFile.exists()) {
                runCatching { partFile.delete() }
            }
        }

        val entry = VaultCacheEntry(
            vaultRelativePath = relativePath,
            normalizedUrl = normalizedUrl,
            urlSha256 = urlSha256,
            contentSha256 = contentSha256,
            validatedExtension = validatedExt,
            mimeType = mimeType,
            sizeBytes = finalBytes.size.toLong(),
            provider = provider,
            licenseInfo = licenseInfo,
            createdAtEpochMs = clockMs,
            lastAccessedEpochMs = clockMs,
            expiresAtEpochMs = if (ttlMs > 0L) clockMs + ttlMs else 0L
        )
        entries[relativePath] = entry
        persistIndexLocked()
        entry
    }

    /**
     * Stores a multi-file `.gltf` JSON descriptor and its companion binary/texture assets inside
     * `vaultDir/<bundleSha256>/`, rewriting every relative buffer/image URI in the `.gltf` JSON
     * to its local content-addressed filename `<subFileSha256>.<ext>`.
     */
    fun putGltfBundle(
        gltfUrl: String,
        gltfJsonBytes: ByteArray,
        subResourcesByOriginalUri: Map<String, Pair<String, ByteArray>>,
        provider: String = "polyhaven",
        licenseInfo: String = "CC0 1.0 Universal (Poly Haven)",
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY,
        clockMs: Long = System.currentTimeMillis()
    ): VaultCacheEntry = synchronized(lock) {
        AssetPayloadValidator.validateBytes(gltfJsonBytes, ExpectedAssetFormat.GLTF_JSON)
        val normalizedGltfUrl = DomainAllowlist.normalizeUrlForVaultHash(gltfUrl)
        val bundleSha = DomainAllowlist.sha256Hex(normalizedGltfUrl)

        val uriRewriteMap = LinkedHashMap<String, String>()
        for ((originalRelativeUri, urlAndBytes) in subResourcesByOriginalUri) {
            require(!originalRelativeUri.contains("..") && !originalRelativeUri.startsWith("/")) {
                "URI sub-resource GLTF mengandung path traversal: $originalRelativeUri"
            }
            val (subUrl, subBytes) = urlAndBytes
            val lowerUri = originalRelativeUri.lowercase()
            val subFormat = when {
                lowerUri.endsWith(".bin") -> ExpectedAssetFormat.GLTF_BIN
                lowerUri.endsWith(".png") || lowerUri.endsWith(".jpg") ||
                    lowerUri.endsWith(".jpeg") || lowerUri.endsWith(".webp") -> ExpectedAssetFormat.RASTER_IMAGE
                else -> throw SecurityException("Ekstensi sub-resource GLTF tidak diizinkan: $originalRelativeUri")
            }
            val subEntry = putValidatedAsset(
                url = subUrl,
                rawBytes = subBytes,
                expectedFormat = subFormat,
                provider = provider,
                licenseInfo = licenseInfo,
                pinnedAssetLock = pinnedAssetLock,
                bundleParentSha256 = bundleSha,
                clockMs = clockMs
            )
            val localSubFileName = subEntry.vaultRelativePath.substringAfterLast('/')
            uriRewriteMap[originalRelativeUri] = localSubFileName
        }

        // Rewrite buffers[].uri and images[].uri inside the .gltf JSON
        val root = JSONObject(gltfJsonBytes.toString(Charsets.UTF_8))
        root.optJSONArray("buffers")?.let { buffers ->
            for (i in 0 until buffers.length()) {
                val buf = buffers.optJSONObject(i) ?: continue
                val oldUri = buf.optString("uri")
                val rewritten = uriRewriteMap[oldUri]
                if (rewritten != null) {
                    buf.put("uri", rewritten)
                }
            }
        }
        root.optJSONArray("images")?.let { images ->
            for (i in 0 until images.length()) {
                val img = images.optJSONObject(i) ?: continue
                val oldUri = img.optString("uri")
                val rewritten = uriRewriteMap[oldUri]
                if (rewritten != null) {
                    img.put("uri", rewritten)
                }
            }
        }

        val rewrittenGltfBytes = root.toString().toByteArray(Charsets.UTF_8)
        putValidatedAsset(
            url = gltfUrl,
            rawBytes = rewrittenGltfBytes,
            expectedFormat = ExpectedAssetFormat.GLTF_JSON,
            provider = provider,
            licenseInfo = licenseInfo,
            pinnedAssetLock = pinnedAssetLock,
            bundleParentSha256 = bundleSha,
            clockMs = clockMs
        )
    }

    /**
     * Retrieves a verified file from `/vault/`, verifying canonical path confinement,
     * TTL expiration, and SHA-256 content integrity against [expectedContentSha256] (if provided).
     * Automatically updates `lastAccessedEpochMs` for LRU tracking.
     */
    fun getVerifiedFile(
        vaultRelativePath: String,
        expectedContentSha256: String? = null,
        clockMs: Long = System.currentTimeMillis()
    ): File? = synchronized(lock) {
        val safeFile = WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultDir, vaultRelativePath)
            ?: return null
        if (!safeFile.exists() || !safeFile.isFile) {
            entries.remove(vaultRelativePath)
            return null
        }

        val entry = entries[vaultRelativePath]
        if (entry != null && entry.isExpired(clockMs)) {
            deleteEntryLocked(vaultRelativePath)
            persistIndexLocked()
            return null
        }

        val actualSha256 = runCatching { computeStreamingSha256(safeFile) }.getOrNull() ?: return null
        val requiredSha = expectedContentSha256?.trim()?.lowercase()?.takeIf { it.isNotBlank() }
            ?: entry?.contentSha256

        if (requiredSha != null && !actualSha256.equals(requiredSha, ignoreCase = true)) {
            // Tampered or corrupted file in cache -> purge immediately
            deleteEntryLocked(vaultRelativePath)
            persistIndexLocked()
            return null
        }

        if (entry != null) {
            entries[vaultRelativePath] = entry.copy(lastAccessedEpochMs = clockMs)
            scheduleDebouncedIndexFlushLocked()
        }
        safeFile
    }

    /**
     * Immediately flushes any pending debounced `vault_index.json` updates to disk.
     */
    fun flushIndexNow(): Unit = synchronized(lock) {
        pendingFlushTask?.cancel(false)
        pendingFlushTask = null
        if (indexDirty) {
            persistIndexLocked()
        }
    }

    /**
     * Looks up a cached entry by its original URL and verifies its on-disk SHA-256 integrity.
     */
    fun findVerifiedEntryByUrl(
        url: String,
        expectedContentSha256: String? = null,
        clockMs: Long = System.currentTimeMillis()
    ): VaultCacheEntry? = synchronized(lock) {
        val normalized = DomainAllowlist.normalizeUrlForVaultHash(url)
        val urlSha = DomainAllowlist.sha256Hex(normalized)
        val candidate = entries.values.firstOrNull { it.urlSha256 == urlSha } ?: return null
        val verifiedFile = getVerifiedFile(
            vaultRelativePath = candidate.vaultRelativePath,
            expectedContentSha256 = expectedContentSha256 ?: candidate.contentSha256,
            clockMs = clockMs
        ) ?: return null
        if (!verifiedFile.exists()) return null
        entries[candidate.vaultRelativePath]
    }

    /**
     * Resolves a vault relative path strictly inside [vaultDir], throwing [SecurityException]
     * if any `..`, leading `/`, null byte, or canonical path escape is detected.
     */
    fun resolveSafeVaultFileOrThrow(vaultRelativePath: String): File {
        val clean = vaultRelativePath.trim()
        if (!WebViewSandboxPolicy.isSafeRelativePath(clean)) {
            throw SecurityException("Percobaan Path Traversal pada Vault diblokir: $vaultRelativePath")
        }
        val target = File(vaultDir, clean)
        if (!WebViewSandboxPolicy.isCanonicalChildOf(vaultDir, target)) {
            throw SecurityException("Path berada di luar direktori Vault: $vaultRelativePath")
        }
        return target
    }

    /**
     * Evicts expired items first, then least-recently-used unpinned items until
     * `totalBytes + incomingBytes <= maxQuotaBytes`.
     * Items locked in [pinnedAssetLock] are NEVER evicted.
     */
    fun evictIfNeeded(
        incomingBytes: Long,
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY,
        nowEpochMs: Long = System.currentTimeMillis()
    ) = synchronized(lock) {
        evictIfNeededLocked(
            incomingBytes = incomingBytes,
            pinnedAssetLock = pinnedAssetLock,
            protectRelativePath = null,
            nowEpochMs = nowEpochMs
        )
        persistIndexLocked()
    }

    private fun evictIfNeededLocked(
        incomingBytes: Long,
        pinnedAssetLock: ProjectAssetLock,
        protectRelativePath: String?,
        nowEpochMs: Long
    ) {
        // Step 1: Purge expired TTL entries (e.g. 24h BYOK stock photos)
        val expiredKeys = entries.values
            .filter { it.isExpired(nowEpochMs) && it.vaultRelativePath != protectRelativePath }
            .map { it.vaultRelativePath }
        for (key in expiredKeys) {
            deleteEntryLocked(key)
        }

        var currentTotal = entries.values.sumOf { it.sizeBytes }
        if (currentTotal + incomingBytes <= maxQuotaBytes) return

        // Step 2: Gather pinned paths and content hashes from ProjectAssetLock
        val pinnedPaths = pinnedAssetLock.entries.values.map { it.vaultRelativePath }.toSet()
        val pinnedContentShas = pinnedAssetLock.entries.values.map { it.contentSha256.lowercase() }.toSet()

        // Step 3: Sort evictable candidates by lastAccessedEpochMs ascending (oldest first)
        val evictable = entries.values
            .filter { entry ->
                entry.vaultRelativePath != protectRelativePath &&
                    entry.vaultRelativePath !in pinnedPaths &&
                    entry.contentSha256.lowercase() !in pinnedContentShas
            }
            .sortedWith(compareBy<VaultCacheEntry> { it.lastAccessedEpochMs }.thenBy { it.createdAtEpochMs })

        for (candidate in evictable) {
            if (currentTotal + incomingBytes <= maxQuotaBytes) break
            deleteEntryLocked(candidate.vaultRelativePath)
            currentTotal = entries.values.sumOf { it.sizeBytes }
        }
    }

    /**
     * Clears all cached files in `/vault/` (optionally keeping pinned entries in [pinnedAssetLock]).
     */
    fun clearAll(pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY): Int = synchronized(lock) {
        val pinnedPaths = pinnedAssetLock.entries.values.map { it.vaultRelativePath }.toSet()
        val toRemove = entries.keys.filter { it !in pinnedPaths }
        var removedCount = 0
        for (path in toRemove) {
            if (deleteEntryLocked(path)) {
                removedCount++
            }
        }
        if (pinnedPaths.isEmpty()) {
            // Also sweep any untracked files
            vaultDir.listFiles()?.forEach { file ->
                if (file.name != INDEX_FILE_NAME) {
                    file.deleteRecursively()
                }
            }
        }
        persistIndexLocked()
        removedCount
    }

    fun getStats(pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY): VaultCacheStats = synchronized(lock) {
        val pinnedPaths = pinnedAssetLock.entries.values.map { it.vaultRelativePath }.toSet()
        val pinnedShas = pinnedAssetLock.entries.values.map { it.contentSha256.lowercase() }.toSet()
        val pinnedCount = entries.values.count {
            it.vaultRelativePath in pinnedPaths || it.contentSha256.lowercase() in pinnedShas
        }
        VaultCacheStats(
            totalBytes = entries.values.sumOf { it.sizeBytes },
            maxQuotaBytes = maxQuotaBytes,
            fileCount = entries.size,
            pinnedCount = pinnedCount
        )
    }

    fun listEntries(): List<VaultCacheEntry> = synchronized(lock) {
        entries.values.toList()
    }

    /**
     * Reloads `vault_index.json` or self-heals if the JSON file was corrupted.
     */
    fun loadOrHealIndex(): Unit = synchronized(lock) {
        entries.clear()
        if (!vaultDir.exists()) {
            vaultDir.mkdirs()
            return
        }

        var loadedCleanly = false
        if (indexFile.exists() && indexFile.isFile) {
            runCatching {
                val raw = indexFile.readText(Charsets.UTF_8)
                val root = JSONObject(raw)
                val arr = root.optJSONArray("entries") ?: JSONArray()
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val entry = VaultCacheEntry.fromJson(obj) ?: continue
                    val file = WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultDir, entry.vaultRelativePath)
                    if (file != null && file.exists() && file.isFile) {
                        entries[entry.vaultRelativePath] = entry.copy(sizeBytes = file.length())
                    }
                }
                loadedCleanly = true
            }.onFailure {
                // Corrupted vault_index.json -> self-heal from on-disk files
                entries.clear()
                loadedCleanly = false
            }
        }

        if (!loadedCleanly) {
            rebuildIndexFromDiskLocked()
            persistIndexLocked()
        }
    }

    private fun rebuildIndexFromDiskLocked() {
        entries.clear()
        if (!vaultDir.exists()) return
        val baseCanonical = runCatching { vaultDir.canonicalFile.toPath() }.getOrNull() ?: return
        val now = System.currentTimeMillis()

        vaultDir.walkTopDown().forEach { file ->
            if (!file.isFile || file.name == INDEX_FILE_NAME) return@forEach
            if (file.name.contains(".part.") || file.name.endsWith(".part")) {
                runCatching { file.delete() }
                return@forEach
            }
            val fileCanonical = runCatching { file.canonicalFile.toPath() }.getOrNull() ?: return@forEach
            if (!fileCanonical.startsWith(baseCanonical)) return@forEach
            val relPath = baseCanonical.relativize(fileCanonical).toString().replace('\\', '/')
            val ext = file.extension.lowercase()
            val contentSha = runCatching { computeStreamingSha256(file) }.getOrNull() ?: return@forEach
            val urlSha = file.nameWithoutExtension.lowercase().takeIf { it.length == 64 } ?: contentSha

            entries[relPath] = VaultCacheEntry(
                vaultRelativePath = relPath,
                normalizedUrl = "vault://$relPath",
                urlSha256 = urlSha,
                contentSha256 = contentSha,
                validatedExtension = ext,
                mimeType = WebViewSandboxPolicy.guessVaultMimeType(file.name),
                sizeBytes = file.length(),
                provider = "recovered",
                licenseInfo = "CC0",
                createdAtEpochMs = file.lastModified().takeIf { it > 0L } ?: now,
                lastAccessedEpochMs = file.lastModified().takeIf { it > 0L } ?: now
            )
        }
    }

    private fun deleteEntryLocked(vaultRelativePath: String): Boolean {
        entries.remove(vaultRelativePath)
        val file = WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultDir, vaultRelativePath)
            ?: return false
        val deleted = runCatching { file.delete() }.getOrDefault(false)
        val parent = file.parentFile
        if (parent != null && parent != vaultDir && parent.isDirectory && (parent.list()?.isEmpty() == true)) {
            runCatching { parent.delete() }
        }
        return deleted
    }

    private fun scheduleDebouncedIndexFlushLocked() {
        indexDirty = true
        if (indexFlushDebounceMs <= 0L) {
            persistIndexLocked()
            return
        }
        pendingFlushTask?.cancel(false)
        pendingFlushTask = indexFlushExecutor.schedule({
            synchronized(lock) {
                if (indexDirty) {
                    persistIndexLocked()
                }
            }
        }, indexFlushDebounceMs, TimeUnit.MILLISECONDS)
    }

    private fun persistIndexLocked() {
        runCatching {
            vaultDir.mkdirs()
            val root = JSONObject().apply {
                put("version", 115)
                put("entries", JSONArray().apply {
                    entries.values.forEach { put(it.toJson()) }
                })
            }
            val tmp = File(vaultDir, "$INDEX_FILE_NAME.part.${UUID.randomUUID()}")
            FileOutputStream(tmp).use { out ->
                out.write(root.toString().toByteArray(Charsets.UTF_8))
                out.fd.sync()
            }
            try {
                Files.move(
                    tmp.toPath(),
                    indexFile.toPath(),
                    StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE
                )
            } catch (_: AtomicMoveNotSupportedException) {
                Files.move(
                    tmp.toPath(),
                    indexFile.toPath(),
                    StandardCopyOption.REPLACE_EXISTING
                )
            }
            indexDirty = false
            indexWriteCount.incrementAndGet()
        }
    }
}
