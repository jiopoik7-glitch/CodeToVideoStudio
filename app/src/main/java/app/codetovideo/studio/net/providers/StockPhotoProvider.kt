package app.codetovideo.studio.net.providers

import app.codetovideo.studio.net.DomainAllowlist
import app.codetovideo.studio.net.ProjectAssetLock
import app.codetovideo.studio.net.SecureAssetDownloader
import app.codetovideo.studio.net.VaultCacheEntry
import app.codetovideo.studio.net.VaultCacheManager
import app.codetovideo.studio.security.ApiKeyProvider
import app.codetovideo.studio.security.ExpectedAssetFormat
import app.codetovideo.studio.security.SecureKeyVault
import org.json.JSONObject
import java.net.URLEncoder

/**
 * Candidate stock photo returned during Pre-Flight Discovery so the user can preview
 * up to 4 thumbnails in the Visual Picker before locking an asset in `ProjectAssetLock`.
 */
data class StockPhotoCandidate(
    val id: String,
    val title: String,
    val previewImageUrl: String,
    val fullImageUrl: String,
    val provider: String,
    val licenseInfo: String,
    val attribution: String,
    val requires24hTtl: Boolean = false
)

/**
 * Stock Photo Provider (Section 2.2.2, Verifikasi V2 & V3).
 *
 * Dual-Tier Architecture:
 * 1. **Keyless Default (Zero-API-Key)**:
 *    - **Wikimedia Commons API** (`commons.wikimedia.org/w/api.php` -> `upload.wikimedia.org` 1280px thumbnail)
 *    - **Openverse API** (`api.openverse.org/v1/images/` -> strictly reads `result.thumbnail` hosted on
 *      `api.openverse.org`, NEVER arbitrary external `result.url` domains)
 * 2. **Optional BYOK (Bring Your Own Key via [SecureKeyVault])**:
 *    - **Pexels** (`api.pexels.com` -> `images.pexels.com`, `Authorization: <key>`)
 *    - **Unsplash** (`api.unsplash.com` -> `images.unsplash.com`, `Authorization: Client-ID <key>`, 24h TTL)
 *    - **Pixabay** (`pixabay.com/api/` -> `cdn.pixabay.com`, 24h TTL; URL normalized via
 *      [DomainAllowlist.normalizeUrlForVaultHash] so the API key is never written into cache/lock metadata)
 */
class StockPhotoProvider(
    private val downloader: SecureAssetDownloader = SecureAssetDownloader.getInstance(),
    private val keyVault: SecureKeyVault? = null
) {
    companion object {
        const val MAX_CANDIDATES = 4
    }

    /**
     * Searches for up to [MAX_CANDIDATES] (4) stock photo candidates for [query].
     * Uses BYOK provider if configured in [keyVault], or falls back automatically to Keyless
     * Wikimedia Commons / Openverse.
     */
    fun searchCandidates(
        query: String,
        orientation: String = "portrait",
        limit: Int = MAX_CANDIDATES
    ): List<StockPhotoCandidate> {
        val cleanQuery = query.trim().take(120)
        require(cleanQuery.isNotEmpty()) { "Kata kunci pencarian foto tidak boleh kosong." }
        val targetLimit = limit.coerceIn(1, MAX_CANDIDATES)

        // 1. Try BYOK providers if user configured a key in SecureKeyVault
        val pexelsKey = keyVault?.getKey(ApiKeyProvider.PEXELS)?.takeIf { it.isNotBlank() }
        if (pexelsKey != null) {
            val res = runCatching { searchPexels(cleanQuery, orientation, targetLimit, pexelsKey) }.getOrDefault(emptyList())
            if (res.isNotEmpty()) return res
        }

        val unsplashKey = keyVault?.getKey(ApiKeyProvider.UNSPLASH)?.takeIf { it.isNotBlank() }
        if (unsplashKey != null) {
            val res = runCatching { searchUnsplash(cleanQuery, orientation, targetLimit, unsplashKey) }.getOrDefault(emptyList())
            if (res.isNotEmpty()) return res
        }

        val pixabayKey = keyVault?.getKey(ApiKeyProvider.PIXABAY)?.takeIf { it.isNotBlank() }
        if (pixabayKey != null) {
            val res = runCatching { searchPixabay(cleanQuery, orientation, targetLimit, pixabayKey) }.getOrDefault(emptyList())
            if (res.isNotEmpty()) return res
        }

        // 2. Default Keyless Tier: Wikimedia Commons first, then Openverse thumbnail proxy
        val wikimediaResults = runCatching { searchWikimediaCommons(cleanQuery, targetLimit) }.getOrDefault(emptyList())
        if (wikimediaResults.size >= targetLimit) {
            return wikimediaResults.take(targetLimit)
        }

        val openverseResults = runCatching { searchOpenverseThumbnails(cleanQuery, targetLimit) }.getOrDefault(emptyList())
        val combined = (wikimediaResults + openverseResults).distinctBy { it.fullImageUrl }.take(targetLimit)
        return combined
    }

    /**
     * Downloads a selected [StockPhotoCandidate] (or resolves the top candidate for [query])
     * into [vault] and returns both the [VaultCacheEntry] and [StockPhotoCandidate].
     */
    fun resolveAndDownloadPhoto(
        query: String,
        orientation: String = "portrait",
        vault: VaultCacheManager,
        selectedCandidate: StockPhotoCandidate? = null,
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY
    ): Pair<VaultCacheEntry, StockPhotoCandidate> {
        val candidate = selectedCandidate
            ?: searchCandidates(query, orientation, limit = MAX_CANDIDATES).firstOrNull()
            ?: throw IllegalStateException("Tidak ditemukan foto stok untuk kata kunci '$query'.")

        val ttlMs = if (candidate.requires24hTtl) VaultCacheManager.BYOK_STOCK_TTL_MS else 0L
        val entry = downloader.downloadToVault(
            url = candidate.fullImageUrl,
            expectedFormat = ExpectedAssetFormat.RASTER_IMAGE,
            vaultCacheManager = vault,
            provider = candidate.provider,
            licenseInfo = candidate.licenseInfo,
            pinnedAssetLock = pinnedAssetLock,
            ttlMs = ttlMs
        )
        return entry to candidate
    }

    /**
     * Keyless Provider 1: Wikimedia Commons API (`commons.wikimedia.org` -> `upload.wikimedia.org`).
     */
    fun searchWikimediaCommons(query: String, limit: Int = MAX_CANDIDATES): List<StockPhotoCandidate> {
        val qEnc = URLEncoder.encode("$query filetype:bitmap", "UTF-8")
        val url = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=$qEnc&gsrnamespace=6&gsrlimit=${limit.coerceIn(1, 8)}&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=1280&format=json"
        val raw = downloader.fetchText(url)
        val root = JSONObject(raw)
        val pages = root.optJSONObject("query")?.optJSONObject("pages") ?: return emptyList()

        val candidates = mutableListOf<StockPhotoCandidate>()
        val pageKeys = pages.keys()
        while (pageKeys.hasNext() && candidates.size < limit) {
            val key = pageKeys.next()
            val page = pages.optJSONObject(key) ?: continue
            val title = page.optString("title", "Wikimedia Photo").removePrefix("File:")
            val ii = page.optJSONArray("imageinfo")?.optJSONObject(0) ?: continue
            val thumbUrl = ii.optString("thumburl", ii.optString("url", "")).trim()
            if (thumbUrl.isEmpty()) continue

            // Ensure URL is strictly on allowlisted upload.wikimedia.org
            val isAllowed = runCatching {
                DomainAllowlist.validateAndParseUrl(thumbUrl, allowAiProviders = false)
                true
            }.getOrDefault(false)
            if (!isAllowed) continue

            val extMeta = ii.optJSONObject("extmetadata")
            val licenseShort = extMeta?.optJSONObject("LicenseShortName")?.optString("value", "CC BY-SA / Public Domain")
                ?.replace(Regex("<[^>]*>"), "")?.trim().orEmpty().ifBlank { "CC / Public Domain (Wikimedia)" }
            val artist = extMeta?.optJSONObject("Artist")?.optString("value", "Wikimedia Commons")
                ?.replace(Regex("<[^>]*>"), "")?.trim().orEmpty().ifBlank { "Wikimedia Commons" }

            candidates += StockPhotoCandidate(
                id = "wikimedia_${page.optInt("pageid", candidates.size)}",
                title = title.take(80),
                previewImageUrl = thumbUrl,
                fullImageUrl = thumbUrl,
                provider = "wikimedia",
                licenseInfo = licenseShort.take(80),
                attribution = artist.take(120),
                requires24hTtl = false
            )
        }
        return candidates
    }

    /**
     * Keyless Provider 2: Openverse API (`api.openverse.org/v1/images/`).
     * Verifikasi V2: Strictly reads `result.thumbnail` hosted on `api.openverse.org` (never arbitrary `result.url`).
     */
    fun searchOpenverseThumbnails(query: String, limit: Int = MAX_CANDIDATES): List<StockPhotoCandidate> {
        val qEnc = URLEncoder.encode(query, "UTF-8")
        val url = "https://api.openverse.org/v1/images/?q=$qEnc&license_type=commercial&page_size=${limit.coerceIn(1, 8)}"
        val raw = downloader.fetchText(url)
        val root = JSONObject(raw)
        val results = root.optJSONArray("results") ?: return emptyList()

        val candidates = mutableListOf<StockPhotoCandidate>()
        for (i in 0 until results.length()) {
            if (candidates.size >= limit) break
            val item = results.optJSONObject(i) ?: continue
            // CRITICAL (Verifikasi V2): Only use `thumbnail` on allowlisted domain, never arbitrary `url`
            val thumbnailProxyUrl = item.optString("thumbnail", "").trim()
            if (thumbnailProxyUrl.isEmpty()) continue
            val isAllowed = runCatching {
                DomainAllowlist.validateAndParseUrl(thumbnailProxyUrl, allowAiProviders = false)
                true
            }.getOrDefault(false)
            if (!isAllowed) continue

            val id = item.optString("id", "ov_$i")
            val title = item.optString("title", query).take(80)
            val license = item.optString("license", "cc0").uppercase()
            val creator = item.optString("creator", "Openverse Contributor").take(100)

            candidates += StockPhotoCandidate(
                id = "openverse_$id",
                title = title,
                previewImageUrl = thumbnailProxyUrl,
                fullImageUrl = thumbnailProxyUrl,
                provider = "openverse",
                licenseInfo = "CC-$license (Openverse)",
                attribution = creator,
                requires24hTtl = false
            )
        }
        return candidates
    }

    /**
     * BYOK Provider 1: Pexels (`api.pexels.com` -> `images.pexels.com`).
     */
    fun searchPexels(
        query: String,
        orientation: String,
        limit: Int,
        apiKey: String
    ): List<StockPhotoCandidate> {
        val qEnc = URLEncoder.encode(query, "UTF-8")
        val ori = when (orientation.lowercase()) {
            "landscape" -> "landscape"
            "square", "squarish" -> "square"
            else -> "portrait"
        }
        val url = "https://api.pexels.com/v1/search?query=$qEnc&orientation=$ori&per_page=${limit.coerceIn(1, 8)}"
        val raw = downloader.fetchText(url, headers = mapOf("Authorization" to apiKey))
        val root = JSONObject(raw)
        val photos = root.optJSONArray("photos") ?: return emptyList()

        val candidates = mutableListOf<StockPhotoCandidate>()
        for (i in 0 until photos.length()) {
            if (candidates.size >= limit) break
            val item = photos.optJSONObject(i) ?: continue
            val src = item.optJSONObject("src") ?: continue
            val largeUrl = src.optString("large2x", src.optString("large", "")).trim()
            val mediumUrl = src.optString("medium", largeUrl).trim()
            if (largeUrl.isEmpty()) continue
            val isAllowed = runCatching {
                DomainAllowlist.validateAndParseUrl(largeUrl, allowAiProviders = false)
                true
            }.getOrDefault(false)
            if (!isAllowed) continue

            val photographer = item.optString("photographer", "Pexels Creator").take(100)
            candidates += StockPhotoCandidate(
                id = "pexels_${item.optLong("id", i.toLong())}",
                title = item.optString("alt", query).ifBlank { query }.take(80),
                previewImageUrl = mediumUrl,
                fullImageUrl = largeUrl,
                provider = "pexels",
                licenseInfo = "Pexels License",
                attribution = "Foto oleh $photographer di Pexels",
                requires24hTtl = false
            )
        }
        return candidates
    }

    /**
     * BYOK Provider 2: Unsplash (`api.unsplash.com` -> `images.unsplash.com`, 24h cache TTL).
     */
    fun searchUnsplash(
        query: String,
        orientation: String,
        limit: Int,
        accessKey: String
    ): List<StockPhotoCandidate> {
        val qEnc = URLEncoder.encode(query, "UTF-8")
        val ori = when (orientation.lowercase()) {
            "landscape" -> "landscape"
            "square", "squarish" -> "squarish"
            else -> "portrait"
        }
        val url = "https://api.unsplash.com/search/photos?query=$qEnc&orientation=$ori&per_page=${limit.coerceIn(1, 8)}"
        val raw = downloader.fetchText(url, headers = mapOf("Authorization" to "Client-ID $accessKey"))
        val root = JSONObject(raw)
        val results = root.optJSONArray("results") ?: return emptyList()

        val candidates = mutableListOf<StockPhotoCandidate>()
        for (i in 0 until results.length()) {
            if (candidates.size >= limit) break
            val item = results.optJSONObject(i) ?: continue
            val urls = item.optJSONObject("urls") ?: continue
            val regularUrl = urls.optString("regular", "").trim()
            val smallUrl = urls.optString("small", regularUrl).trim()
            if (regularUrl.isEmpty()) continue
            val isAllowed = runCatching {
                DomainAllowlist.validateAndParseUrl(regularUrl, allowAiProviders = false)
                true
            }.getOrDefault(false)
            if (!isAllowed) continue

            val user = item.optJSONObject("user")?.optString("name", "Unsplash Creator").orEmpty().ifBlank { "Unsplash Creator" }
            candidates += StockPhotoCandidate(
                id = "unsplash_${item.optString("id", "$i")}",
                title = item.optString("description", item.optString("alt_description", query)).ifBlank { query }.take(80),
                previewImageUrl = smallUrl,
                fullImageUrl = regularUrl,
                provider = "unsplash",
                licenseInfo = "Unsplash License (24h Cache TTL)",
                attribution = "Foto oleh $user di Unsplash",
                requires24hTtl = true
            )
        }
        return candidates
    }

    /**
     * BYOK Provider 3: Pixabay (`pixabay.com/api/` -> `cdn.pixabay.com`, 24h cache TTL).
     */
    fun searchPixabay(
        query: String,
        orientation: String,
        limit: Int,
        apiKey: String
    ): List<StockPhotoCandidate> {
        val qEnc = URLEncoder.encode(query, "UTF-8")
        val ori = if (orientation.equals("landscape", ignoreCase = true)) "horizontal" else "vertical"
        val keyEnc = URLEncoder.encode(apiKey, "UTF-8")
        val url = "https://pixabay.com/api/?key=$keyEnc&q=$qEnc&image_type=photo&orientation=$ori&per_page=${limit.coerceIn(3, 8)}&safesearch=true"
        val raw = downloader.fetchText(url)
        val root = JSONObject(raw)
        val hits = root.optJSONArray("hits") ?: return emptyList()

        val candidates = mutableListOf<StockPhotoCandidate>()
        for (i in 0 until hits.length()) {
            if (candidates.size >= limit) break
            val item = hits.optJSONObject(i) ?: continue
            val largeUrl = item.optString("largeImageURL", item.optString("webformatURL", "")).trim()
            val previewUrl = item.optString("webformatURL", largeUrl).trim()
            if (largeUrl.isEmpty()) continue
            val isAllowed = runCatching {
                DomainAllowlist.validateAndParseUrl(largeUrl, allowAiProviders = false)
                true
            }.getOrDefault(false)
            if (!isAllowed) continue

            val user = item.optString("user", "Pixabay Creator").take(100)
            candidates += StockPhotoCandidate(
                id = "pixabay_${item.optLong("id", i.toLong())}",
                title = item.optString("tags", query).ifBlank { query }.take(80),
                previewImageUrl = previewUrl,
                fullImageUrl = largeUrl,
                provider = "pixabay",
                licenseInfo = "Pixabay Content License (24h Cache TTL)",
                attribution = "Foto oleh $user di Pixabay",
                requires24hTtl = true
            )
        }
        return candidates
    }
}
