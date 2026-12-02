package app.codetovideo.studio.net

import org.json.JSONArray
import org.json.JSONObject

/**
 * Deterministic Project AssetLock (`assets.lock.json`, Section 5 & 6.4).
 *
 * Maps logical asset keys (e.g., `photo:botanical morning dew`, `hdri:studio_small_09`,
 * `font:Syne:700`, `icon:solar:leaf-bold`) to their exact validated `contentSha256`,
 * local vault filename, source URL (with secrets stripped), and license/attribution metadata.
 *
 * Security Invariants:
 * - Pinned entries in [ProjectAssetLock] are protected from LRU cache eviction in [VaultCacheManager].
 * - Never stores or serializes any API key (Invariant I5).
 */
data class AssetLockEntry(
    val logicalKey: String,
    val contentSha256: String,
    val vaultRelativePath: String,
    val provider: String,
    val validatedSourceUrl: String,
    val assetType: String,
    val sizeBytes: Long,
    val license: String,
    val attribution: String = "",
    val pinnedAtEpochMs: Long = System.currentTimeMillis(),
    val expiresAtEpochMs: Long? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("logicalKey", logicalKey)
        put("contentSha256", contentSha256)
        put("vaultRelativePath", vaultRelativePath)
        put("provider", provider)
        put("validatedSourceUrl", DomainAllowlist.normalizeUrlForVaultHash(validatedSourceUrl))
        put("assetType", assetType)
        put("sizeBytes", sizeBytes)
        put("license", license)
        put("attribution", attribution)
        put("pinnedAtEpochMs", pinnedAtEpochMs)
        if (expiresAtEpochMs != null) {
            put("expiresAtEpochMs", expiresAtEpochMs)
        }
    }

    companion object {
        fun fromJson(json: JSONObject): AssetLockEntry? {
            val logicalKey = json.optString("logicalKey", "").trim()
            val contentSha256 = json.optString("contentSha256", "").trim().lowercase()
            val vaultRelativePath = json.optString("vaultRelativePath", "").trim()
            val validatedSourceUrl = json.optString("validatedSourceUrl", "").trim()
            if (logicalKey.isEmpty() || contentSha256.length != 64 || vaultRelativePath.isEmpty()) {
                return null
            }
            val normalizedUrl = runCatching {
                DomainAllowlist.normalizeUrlForVaultHash(validatedSourceUrl)
            }.getOrDefault("")
            if (normalizedUrl.isEmpty()) return null

            return AssetLockEntry(
                logicalKey = logicalKey,
                contentSha256 = contentSha256,
                vaultRelativePath = vaultRelativePath,
                provider = json.optString("provider", "unknown").take(64),
                validatedSourceUrl = normalizedUrl,
                assetType = json.optString("assetType", "unknown").take(32),
                sizeBytes = json.optLong("sizeBytes", 0L).coerceAtLeast(0L),
                license = json.optString("license", "CC0 / OFL").take(120),
                attribution = json.optString("attribution", "").take(240),
                pinnedAtEpochMs = json.optLong("pinnedAtEpochMs", 0L),
                expiresAtEpochMs = if (json.has("expiresAtEpochMs") && !json.isNull("expiresAtEpochMs")) {
                    json.optLong("expiresAtEpochMs")
                } else {
                    null
                }
            )
        }
    }
}

data class ProjectAssetLock(
    val schemaVersion: Int = 90,
    val entries: Map<String, AssetLockEntry> = emptyMap()
) {
    fun isEmpty(): Boolean = entries.isEmpty()

    fun pin(entry: AssetLockEntry): ProjectAssetLock {
        val updated = LinkedHashMap(entries)
        updated[entry.logicalKey] = entry
        return copy(entries = updated)
    }

    fun unpin(logicalKey: String): ProjectAssetLock {
        val updated = LinkedHashMap(entries)
        updated.remove(logicalKey)
        return copy(entries = updated)
    }

    fun get(logicalKey: String): AssetLockEntry? = entries[logicalKey]

    fun pinnedContentSha256Set(): Set<String> =
        entries.values.mapTo(LinkedHashSet()) { it.contentSha256.lowercase() }

    fun pinnedVaultRelativePaths(): Set<String> =
        entries.values.mapTo(LinkedHashSet()) { it.vaultRelativePath }

    fun toJson(): JSONObject = JSONObject().apply {
        put("schemaVersion", schemaVersion)
        val arr = JSONArray()
        for (entry in entries.values) {
            arr.put(entry.toJson())
        }
        put("entries", arr)
    }

    companion object {
        val EMPTY = ProjectAssetLock()

        fun fromJson(json: JSONObject?): ProjectAssetLock {
            if (json == null) return EMPTY
            val arr = json.optJSONArray("entries") ?: return EMPTY
            val map = LinkedHashMap<String, AssetLockEntry>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val entry = AssetLockEntry.fromJson(obj) ?: continue
                map[entry.logicalKey] = entry
            }
            return ProjectAssetLock(
                schemaVersion = json.optInt("schemaVersion", 90),
                entries = map
            )
        }
    }
}
