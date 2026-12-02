package app.codetovideo.studio.net.providers

import app.codetovideo.studio.net.DomainAllowlist
import app.codetovideo.studio.net.ProjectAssetLock
import app.codetovideo.studio.net.SecureAssetDownloader
import app.codetovideo.studio.net.VaultCacheEntry
import app.codetovideo.studio.net.VaultCacheManager
import app.codetovideo.studio.security.ExpectedAssetFormat
import org.json.JSONObject

/**
 * Resolved local `/vault/` map set for a Poly Haven CC0 PBR Material (`Diffuse`, `Roughness`, `Normal`).
 */
data class PolyHavenPbrMaps(
    val materialId: String,
    val resolution: String,
    val diffuseEntry: VaultCacheEntry,
    val roughnessEntry: VaultCacheEntry?,
    val normalEntry: VaultCacheEntry?
) {
    fun toVaultPathMap(): Map<String, String> = buildMap {
        put("diffuse", "/vault/${diffuseEntry.vaultRelativePath}")
        roughnessEntry?.let { put("roughness", "/vault/${it.vaultRelativePath}") }
        normalEntry?.let { put("normal", "/vault/${it.vaultRelativePath}") }
    }
}

/**
 * Poly Haven CC0 3D / HDRI / PBR Provider (Section 2.2.1 & Verifikasi V1).
 *
 * Official Endpoints:
 * - Metadata discovery: `https://api.polyhaven.com/files/<asset_id>`
 * - Binary CDN: `https://dl.polyhaven.org/file/ph-assets/...`
 *
 * Capabilities:
 * 1. **CC0 360° HDRI Environment Maps (`.hdr`, 1k default / 2k max)**:
 *    Inspects `json.optJSONObject("hdri")?.optJSONObject(res)?.optJSONObject("hdr")`.
 * 2. **CC0 PBR Material Maps (`Diffuse`, `Roughness`, `nor_gl` Normal, 1k default / 2k max)**:
 *    Inspects `Diffuse`/`col`, `Rough`, and `nor_gl` branches, preferring `.jpg` or `.png`.
 * 3. **CC0 3D Models (`.glb` or multi-file `.gltf` bundle)**:
 *    - Checks if `gltf -> <res> -> glb` exists (single-file `.glb`).
 *    - Otherwise resolves `gltf -> <res> -> gltf` JSON plus its `include` map (`.bin` geometry
 *      and texture files from `dl.polyhaven.org`), downloads all sub-resources, and invokes
 *      [VaultCacheManager.putGltfBundle] to rewrite every internal buffer/image URI to local
 *      content-addressed filenames inside `/vault/<bundleSha256>/`.
 */
class PolyHavenProvider(
    private val downloader: SecureAssetDownloader = SecureAssetDownloader.getInstance()
) {
    companion object {
        const val LICENSE_CC0 = "CC0 1.0 Universal (Poly Haven)"
        private const val API_FILES_BASE = "https://api.polyhaven.com/files/"
        private val SAFE_ASSET_ID_REGEX = Regex("""^[a-zA-Z0-9_\-]+$""")
    }

    fun fetchFilesManifest(assetId: String): JSONObject {
        val cleanId = sanitizeAssetId(assetId)
        val rawJson = downloader.fetchText("$API_FILES_BASE$cleanId")
        return JSONObject(rawJson)
    }

    /**
     * Resolves and downloads a 1k/2k `.hdr` environment map from Poly Haven into `/vault/`.
     */
    fun resolveHdri(
        assetId: String,
        resolution: String = "1k",
        vault: VaultCacheManager,
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY
    ): VaultCacheEntry {
        val cleanId = sanitizeAssetId(assetId)
        val safeRes = if (resolution.lowercase() in setOf("1k", "2k")) resolution.lowercase() else "1k"
        val manifest = fetchFilesManifest(cleanId)

        val hdriRoot = manifest.optJSONObject("hdri")
            ?: throw IllegalStateException("Aset Poly Haven '$cleanId' tidak memiliki cabang 'hdri'.")
        val resNode = hdriRoot.optJSONObject(safeRes)
            ?: hdriRoot.optJSONObject("1k")
            ?: throw IllegalStateException("Resolusi HDRI '$safeRes' tidak tersedia untuk '$cleanId'.")
        val hdrNode = resNode.optJSONObject("hdr")
            ?: throw IllegalStateException("Format '.hdr' tidak ditemukan pada aset Poly Haven '$cleanId'.")

        val url = hdrNode.optString("url", "").trim()
        require(url.isNotEmpty()) { "URL unduhan HDRI kosong untuk '$cleanId'." }
        DomainAllowlist.validateAndParseUrl(url, allowAiProviders = false)

        return downloader.downloadToVault(
            url = url,
            expectedFormat = ExpectedAssetFormat.HDR,
            vaultCacheManager = vault,
            provider = "polyhaven",
            licenseInfo = LICENSE_CC0,
            pinnedAssetLock = pinnedAssetLock
        )
    }

    /**
     * Resolves and downloads PBR texture maps (`Diffuse`, `Roughness`, `nor_gl`) from Poly Haven into `/vault/`.
     */
    fun resolvePbrMaterial(
        assetId: String,
        resolution: String = "1k",
        vault: VaultCacheManager,
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY
    ): PolyHavenPbrMaps {
        val cleanId = sanitizeAssetId(assetId)
        val safeRes = if (resolution.lowercase() in setOf("1k", "2k")) resolution.lowercase() else "1k"
        val manifest = fetchFilesManifest(cleanId)

        val diffuseUrl = extractMapUrl(manifest, listOf("Diffuse", "col", "diff"), safeRes)
            ?: throw IllegalStateException("Map Diffuse/Color tidak ditemukan pada material Poly Haven '$cleanId'.")
        val roughnessUrl = extractMapUrl(manifest, listOf("Rough", "roughness", "rough"), safeRes)
        val normalUrl = extractMapUrl(manifest, listOf("nor_gl", "Normal", "nor"), safeRes)

        val diffuseEntry = downloader.downloadToVault(
            url = diffuseUrl,
            expectedFormat = ExpectedAssetFormat.RASTER_IMAGE,
            vaultCacheManager = vault,
            provider = "polyhaven",
            licenseInfo = LICENSE_CC0,
            pinnedAssetLock = pinnedAssetLock
        )
        val roughnessEntry = roughnessUrl?.let { url ->
            runCatching {
                downloader.downloadToVault(
                    url = url,
                    expectedFormat = ExpectedAssetFormat.RASTER_IMAGE,
                    vaultCacheManager = vault,
                    provider = "polyhaven",
                    licenseInfo = LICENSE_CC0,
                    pinnedAssetLock = pinnedAssetLock
                )
            }.getOrNull()
        }
        val normalEntry = normalUrl?.let { url ->
            runCatching {
                downloader.downloadToVault(
                    url = url,
                    expectedFormat = ExpectedAssetFormat.RASTER_IMAGE,
                    vaultCacheManager = vault,
                    provider = "polyhaven",
                    licenseInfo = LICENSE_CC0,
                    pinnedAssetLock = pinnedAssetLock
                )
            }.getOrNull()
        }

        return PolyHavenPbrMaps(
            materialId = cleanId,
            resolution = safeRes,
            diffuseEntry = diffuseEntry,
            roughnessEntry = roughnessEntry,
            normalEntry = normalEntry
        )
    }

    /**
     * Resolves and downloads a 3D Model from Poly Haven, supporting both single-file `.glb`
     * and multi-file `.gltf` (`gltf + include {.bin, textures}`) with automatic local `/vault/` URI rewriting.
     */
    fun resolveModel3D(
        assetId: String,
        resolution: String = "1k",
        vault: VaultCacheManager,
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY
    ): VaultCacheEntry {
        val cleanId = sanitizeAssetId(assetId)
        val safeRes = if (resolution.lowercase() in setOf("1k", "2k")) resolution.lowercase() else "1k"
        val manifest = fetchFilesManifest(cleanId)

        val gltfBranch = manifest.optJSONObject("gltf")
            ?: manifest.optJSONObject("glb")
            ?: throw IllegalStateException("Aset Poly Haven '$cleanId' bukan model 3D glTF/GLB.")
        val resNode = gltfBranch.optJSONObject(safeRes)
            ?: gltfBranch.optJSONObject("1k")
            ?: throw IllegalStateException("Resolusi 3D '$safeRes' tidak ditemukan untuk '$cleanId'.")

        // Case 1: Single-file .glb node exists
        val glbNode = resNode.optJSONObject("glb")
        if (glbNode != null && glbNode.optString("url").isNotBlank()) {
            val glbUrl = glbNode.optString("url").trim()
            return downloader.downloadToVault(
                url = glbUrl,
                expectedFormat = ExpectedAssetFormat.GLB,
                vaultCacheManager = vault,
                provider = "polyhaven",
                licenseInfo = LICENSE_CC0,
                pinnedAssetLock = pinnedAssetLock
            )
        }

        // Case 2: Multi-file .gltf node with 'include' map (.bin + textures)
        val gltfNode = resNode.optJSONObject("gltf")
            ?: throw IllegalStateException("Node 'gltf' atau 'glb' tidak ditemukan pada model Poly Haven '$cleanId'.")
        val gltfUrl = gltfNode.optString("url", "").trim()
        require(gltfUrl.isNotEmpty()) { "URL file utama .gltf kosong untuk '$cleanId'." }

        // Check if already cached in vault
        val cachedGltf = vault.findVerifiedEntryByUrl(gltfUrl)
        if (cachedGltf != null) {
            return cachedGltf
        }

        val gltfBytes = downloader.fetchBytes(gltfUrl, maxBytes = ExpectedAssetFormat.GLTF_JSON.maxBytes)
        val includeObj = gltfNode.optJSONObject("include")
        val subResources = LinkedHashMap<String, Pair<String, ByteArray>>()

        if (includeObj != null) {
            val relKeys = includeObj.keys()
            while (relKeys.hasNext()) {
                val relPath = relKeys.next().trim()
                val subMeta = includeObj.optJSONObject(relPath) ?: continue
                val subUrl = subMeta.optString("url", "").trim()
                if (relPath.isEmpty() || subUrl.isEmpty()) continue
                DomainAllowlist.validateAndParseUrl(subUrl, allowAiProviders = false)
                val maxSubBytes = if (relPath.lowercase().endsWith(".bin")) {
                    ExpectedAssetFormat.GLTF_BIN.maxBytes
                } else {
                    ExpectedAssetFormat.RASTER_IMAGE.maxBytes
                }
                val subBytes = downloader.fetchBytes(subUrl, maxBytes = maxSubBytes)
                subResources[relPath] = subUrl to subBytes
            }
        }

        return vault.putGltfBundle(
            gltfUrl = gltfUrl,
            gltfJsonBytes = gltfBytes,
            subResourcesByOriginalUri = subResources,
            provider = "polyhaven",
            licenseInfo = LICENSE_CC0,
            pinnedAssetLock = pinnedAssetLock
        )
    }

    private fun extractMapUrl(manifest: JSONObject, candidateBranches: List<String>, preferredRes: String): String? {
        for (branchName in candidateBranches) {
            val branch = manifest.optJSONObject(branchName) ?: continue
            val resNode = branch.optJSONObject(preferredRes) ?: branch.optJSONObject("1k") ?: continue
            for (fmt in listOf("jpg", "png", "webp")) {
                val fmtNode = resNode.optJSONObject(fmt) ?: continue
                val url = fmtNode.optString("url", "").trim()
                if (url.isNotEmpty()) {
                    return url
                }
            }
        }
        return null
    }

    private fun sanitizeAssetId(raw: String): String {
        val trimmed = raw.trim()
        require(trimmed.isNotEmpty() && SAFE_ASSET_ID_REGEX.matches(trimmed)) {
            "ID aset Poly Haven tidak valid: '$raw'"
        }
        return trimmed
    }
}
