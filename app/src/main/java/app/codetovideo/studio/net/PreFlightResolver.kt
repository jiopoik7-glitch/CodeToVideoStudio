package app.codetovideo.studio.net

import app.codetovideo.studio.core.OnlineFontRequest
import app.codetovideo.studio.core.OnlineLottieRequest
import app.codetovideo.studio.core.OnlineModelRequest
import app.codetovideo.studio.core.OnlinePbrRequest
import app.codetovideo.studio.core.OnlinePhotoRequest
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.StudioOnlineAssetsConfig
import app.codetovideo.studio.net.providers.GoogleFontsProvider
import app.codetovideo.studio.net.providers.IconifyProvider
import app.codetovideo.studio.net.providers.LottieProvider
import app.codetovideo.studio.net.providers.PolyHavenProvider
import app.codetovideo.studio.net.providers.StockPhotoCandidate
import app.codetovideo.studio.net.providers.StockPhotoProvider
import app.codetovideo.studio.security.GoogleFontsCssParser
import app.codetovideo.studio.security.NetworkModeController
import app.codetovideo.studio.security.NetworkModeManager
import app.codetovideo.studio.security.ParsedGoogleFontFace
import app.codetovideo.studio.security.SecureKeyVault
import org.json.JSONArray
import org.json.JSONObject

/**
 * Status of an individual asset in the Pre-Flight approval & resolution pipeline.
 */
enum class PreFlightItemStatus {
    CACHED,
    NEEDS_DOWNLOAD,
    RESOLVED,
    FALLBACK_PROCEDURAL
}

/**
 * Single planned item in the Pre-Flight Approval Sheet (Section 8.4).
 */
data class PreFlightPlanItem(
    val logicalKey: String,
    val assetType: String,
    val aliasOrId: String,
    val providerName: String,
    val estimatedBytes: Long,
    val licenseLabel: String,
    val status: PreFlightItemStatus,
    val photoCandidates: List<StockPhotoCandidate> = emptyList(),
    val selectedPhotoCandidate: StockPhotoCandidate? = null
)

/**
 * Pre-Flight Plan computed before downloading binary payloads so the user can inspect
 * the asset list, estimated MB, and optionally pick among 4 stock photo thumbnails.
 */
data class PreFlightPlan(
    val mergedConfig: StudioOnlineAssetsConfig,
    val items: List<PreFlightPlanItem>,
    val totalEstimatedBytes: Long,
    val cachedCount: Int,
    val downloadNeededCount: Int
) {
    val requiresNetworkDownload: Boolean
        get() = downloadNeededCount > 0
}

/**
 * Failure record for any online asset that could not be fetched and automatically
 * fell back to deterministic offline procedural rendering (Invariant I4).
 */
data class PreFlightFallbackNotice(
    val logicalKey: String,
    val assetType: String,
    val reasonIndonesian: String
)

/**
 * Final resolved manifest produced by [PreFlightResolver] before Frame 0 begins (Invariant I3).
 *
 * Passed to the WebView runtime as `onlineAssetMap` JSON so `online.*` and `studio3D.online.*`
 * read 100% from local `https://appassets.androidplatform.net/vault/<sha256>.<ext>`.
 */
data class PreFlightResolutionResult(
    val isOnlineModeActive: Boolean,
    val updatedAssetLock: ProjectAssetLock,
    val hdriVaultUrl: String? = null,
    val pbrVaultUrlsById: Map<String, Map<String, String>> = emptyMap(),
    val modelVaultUrlsByAlias: Map<String, String> = emptyMap(),
    val photoVaultUrlsByAlias: Map<String, String> = emptyMap(),
    val iconVaultUrlsById: Map<String, String> = emptyMap(),
    val lottieVaultUrlsByAlias: Map<String, String> = emptyMap(),
    val injectedFontFaceCss: String = "",
    val loadedFontFamilies: List<String> = emptyList(),
    val fallbackNotices: List<PreFlightFallbackNotice> = emptyList()
) {
    /**
     * Serializes the resolved local `/vault/` URL map for injection into the WebView render worker.
     */
    fun toWebRuntimeJson(): JSONObject = JSONObject().apply {
        put("isOnlineModeActive", isOnlineModeActive)
        if (!hdriVaultUrl.isNullOrBlank()) {
            put("hdri", hdriVaultUrl)
        }
        put("pbr", JSONObject().apply {
            for ((matId, mapUrls) in pbrVaultUrlsById) {
                put(matId, JSONObject(mapUrls))
            }
        })
        put("models", JSONObject(modelVaultUrlsByAlias))
        put("photos", JSONObject(photoVaultUrlsByAlias))
        put("icons", JSONObject(iconVaultUrlsById))
        put("lotties", JSONObject(lottieVaultUrlsByAlias))
        put("fontFaceCss", injectedFontFaceCss)
        put("fontFamilies", JSONArray(loadedFontFamilies))
        put("fallbacks", JSONArray().apply {
            for (fb in fallbackNotices) {
                put(JSONObject().apply {
                    put("key", fb.logicalKey)
                    put("type", fb.assetType)
                    put("reason", fb.reasonIndonesian)
                })
            }
        })
    }
}

/**
 * Deterministic Pre-Flight Asset Resolver & Fail-Soft Coordinator (Section 5, Invariants I3 & I4).
 *
 * Workflow:
 * 1. **Extract & Merge**: Combines `/*<studio-meta>*/` `onlineAssets` declarations with a static scan
 *    of `online.drawPhoto`, `online.drawIcon`, `online.font`, `online.drawLottie`, `studio3D.online.setHDRI`,
 *    `studio3D.online.loadPBR`, and `studio3D.online.addModel` calls in the script body.
 * 2. **Cache & AssetLock Check**: Checks [ProjectAssetLock] and [VaultCacheManager] first. If an asset
 *    is already verified in `/vault/`, 0 bytes of network traffic are used.
 * 3. **Offline Mode Short-Circuit**: When `NetworkMode.OFFLINE` is active, zero network calls are made;
 *    any uncached online asset immediately records a procedural fallback notice so Frame 0 renders
 *    with deterministic offline fallbacks (Invariant I4).
 * 4. **Pre-Flight Resolution**: When `NetworkMode.ONLINE` is active, resolves and downloads uncached
 *    assets via [PolyHavenProvider], [StockPhotoProvider], [GoogleFontsProvider], [IconifyProvider],
 *    and [LottieProvider], updates [ProjectAssetLock], and produces [PreFlightResolutionResult]
 *    before Frame 0 begins (Invariant I3).
 */
class PreFlightResolver(
    private val vaultCacheManager: VaultCacheManager,
    private val networkModeController: NetworkModeController = NetworkModeManager.currentController,
    private val downloader: SecureAssetDownloader = SecureAssetDownloader.getInstance(),
    private val keyVault: SecureKeyVault? = null,
    private val polyHavenProvider: PolyHavenProvider = PolyHavenProvider(downloader),
    private val stockPhotoProvider: StockPhotoProvider = StockPhotoProvider(downloader, keyVault),
    private val googleFontsProvider: GoogleFontsProvider = GoogleFontsProvider(downloader),
    private val iconifyProvider: IconifyProvider = IconifyProvider(downloader),
    private val lottieProvider: LottieProvider = LottieProvider(downloader)
) {
    companion object {
        private const val VAULT_ORIGIN_PREFIX = "https://appassets.androidplatform.net/vault/"

        private const val EST_BYTES_HDRI_1K = 1_650_000L
        private const val EST_BYTES_PBR_1K = 1_200_000L
        private const val EST_BYTES_MODEL_1K = 2_400_000L
        private const val EST_BYTES_PHOTO = 380_000L
        private const val EST_BYTES_FONT = 65_000L
        private const val EST_BYTES_ICON = 2_048L
        private const val EST_BYTES_LOTTIE = 45_000L

        // Static regex scanners for script body calls when onlineAssets metadata is omitted or partial
        private val HDRI_CALL_REGEX = Regex("""(?:studio3D|sc)\.online\.(?:setHDRI|loadHDRI)\s*\(\s*(?:[A-Za-z0-9_$]+\s*,\s*)?['"]([A-Za-z0-9_\-]+)['"](?:\s*,\s*\{\s*resolution\s*:\s*['"](1k|2k)['"])?""")
        private val PBR_CALL_REGEX = Regex("""(?:studio3D|sc)\.online\.loadPBR\s*\(\s*['"]([A-Za-z0-9_\-]+)['"]""")
        private val MODEL_CALL_REGEX = Regex("""(?:studio3D|sc)\.online\.(?:addModel|loadModel)\s*\(\s*(?:[A-Za-z0-9_$]+\s*,\s*)?['"]([A-Za-z0-9_\-]+)['"]""")
        private val ICON_CALL_REGEX = Regex("""online\.(?:drawIcon|icon)\s*\(\s*(?:ctx\s*,\s*)?['"]([a-z0-9\-]+:[a-z0-9\-]+)['"]""", RegexOption.IGNORE_CASE)
        private val FONT_CALL_REGEX = Regex("""online\.(?:font|fontSpec)\s*\(\s*(?:\d+(?:\s*\*\s*S)?\s*,\s*)?['"]([A-Za-z0-9 _\-]+)['"](?:\s*,\s*(\d{3}))?\s*\)""")
        private val LOTTIE_CALL_REGEX = Regex("""online\.(?:drawLottie|lottie)\s*\(\s*(?:ctx\s*,\s*)?['"]([A-Za-z0-9_\-./:]+)['"]""")
    }

    /**
     * Extracts and merges `onlineAssets` from `/*<studio-meta>*/` and explicit `online.*` / `studio3D.online.*`
     * calls in the user's code.
     */
    fun extractMergedConfig(sourceCode: String): StudioOnlineAssetsConfig {
        val metaConfig = runCatching {
            ProjectMetadataParser.parse(sourceCode).onlineAssets
        }.getOrDefault(StudioOnlineAssetsConfig.EMPTY)

        var hdri = metaConfig.hdri
        var hdriRes = metaConfig.hdriResolution
        if (hdri.isBlank()) {
            val m = HDRI_CALL_REGEX.find(sourceCode)
            if (m != null) {
                hdri = m.groupValues[1].trim()
                val r = m.groupValues[2].trim().lowercase()
                if (r in setOf("1k", "2k")) hdriRes = r
            }
        }

        val pbrMap = LinkedHashMap<String, OnlinePbrRequest>()
        metaConfig.pbr.forEach { pbrMap[it.id] = it }
        for (m in PBR_CALL_REGEX.findAll(sourceCode)) {
            if (pbrMap.size >= 12) break
            val id = m.groupValues[1].trim()
            if (id.isNotEmpty() && id !in pbrMap) {
                pbrMap[id] = OnlinePbrRequest(id = id, resolution = "1k")
            }
        }

        val modelMap = LinkedHashMap<String, OnlineModelRequest>()
        metaConfig.models.forEach { modelMap[it.alias] = it }
        for (m in MODEL_CALL_REGEX.findAll(sourceCode)) {
            if (modelMap.size >= 12) break
            val idOrAlias = m.groupValues[1].trim()
            if (idOrAlias.isNotEmpty() && idOrAlias !in modelMap) {
                modelMap[idOrAlias] = OnlineModelRequest(alias = idOrAlias, id = idOrAlias, resolution = "1k")
            }
        }

        val fontMap = LinkedHashMap<String, MutableSet<Int>>()
        metaConfig.fonts.forEach { req ->
            fontMap.getOrPut(req.family) { LinkedHashSet() }.addAll(req.weights)
        }
        for (m in FONT_CALL_REGEX.findAll(sourceCode)) {
            if (fontMap.size >= 12) break
            val family = m.groupValues[1].trim()
            val weight = m.groupValues[2].toIntOrNull()?.coerceIn(100, 900) ?: 400
            if (family.isNotEmpty()) {
                val set = fontMap.getOrPut(family) { LinkedHashSet() }
                set.add(weight)
                set.add(700)
            }
        }

        val iconSet = LinkedHashSet<String>()
        iconSet.addAll(metaConfig.icons)
        for (m in ICON_CALL_REGEX.findAll(sourceCode)) {
            if (iconSet.size >= 32) break
            iconSet.add(m.groupValues[1].trim().lowercase())
        }

        val lottieMap = LinkedHashMap<String, OnlineLottieRequest>()
        metaConfig.lotties.forEach { lottieMap[it.alias] = it }
        for (m in LOTTIE_CALL_REGEX.findAll(sourceCode)) {
            if (lottieMap.size >= 12) break
            val token = m.groupValues[1].trim()
            if (token.isNotEmpty() && token !in lottieMap) {
                lottieMap[token] = OnlineLottieRequest(alias = token, urlOrId = token)
            }
        }

        return StudioOnlineAssetsConfig(
            hdri = hdri,
            hdriResolution = hdriRes,
            pbr = pbrMap.values.toList(),
            models = modelMap.values.toList(),
            photos = metaConfig.photos,
            fonts = fontMap.map { (fam, wSet) -> OnlineFontRequest(fam, wSet.toList().sorted()) },
            icons = iconSet.toList(),
            lotties = lottieMap.values.toList()
        )
    }

    /**
     * Builds a Pre-Flight plan inspecting which assets are already cached/locked in `/vault/`
     * and which require downloading, optionally fetching up to 4 stock photo candidates
     * when [discoverPhotoCandidates] is true and `NetworkMode.ONLINE` is active.
     */
    fun buildPlan(
        sourceCode: String,
        currentLock: ProjectAssetLock = ProjectAssetLock.EMPTY,
        discoverPhotoCandidates: Boolean = false
    ): PreFlightPlan {
        val config = extractMergedConfig(sourceCode)
        val items = mutableListOf<PreFlightPlanItem>()

        fun isLockedAndCached(logicalKey: String): AssetLockEntry? {
            val locked = currentLock.get(logicalKey) ?: return null
            val verified = vaultCacheManager.getVerifiedFile(locked.vaultRelativePath, locked.contentSha256)
            return if (verified != null) locked else null
        }

        if (config.hdri.isNotBlank()) {
            val key = "hdri:${config.hdri}:${config.hdriResolution}"
            val hit = isLockedAndCached(key)
            items += PreFlightPlanItem(
                logicalKey = key,
                assetType = "hdri",
                aliasOrId = config.hdri,
                providerName = "Poly Haven CC0",
                estimatedBytes = hit?.sizeBytes ?: EST_BYTES_HDRI_1K,
                licenseLabel = PolyHavenProvider.LICENSE_CC0,
                status = if (hit != null) PreFlightItemStatus.CACHED else PreFlightItemStatus.NEEDS_DOWNLOAD
            )
        }

        for (pbr in config.pbr) {
            val key = "pbr:${pbr.id}:${pbr.resolution}:diffuse"
            val hit = isLockedAndCached(key)
            items += PreFlightPlanItem(
                logicalKey = "pbr:${pbr.id}:${pbr.resolution}",
                assetType = "pbr",
                aliasOrId = pbr.id,
                providerName = "Poly Haven CC0 PBR",
                estimatedBytes = hit?.sizeBytes ?: EST_BYTES_PBR_1K,
                licenseLabel = PolyHavenProvider.LICENSE_CC0,
                status = if (hit != null) PreFlightItemStatus.CACHED else PreFlightItemStatus.NEEDS_DOWNLOAD
            )
        }

        for (model in config.models) {
            val key = "model:${model.alias}:${model.id}:${model.resolution}"
            val hit = isLockedAndCached(key)
            items += PreFlightPlanItem(
                logicalKey = key,
                assetType = "model",
                aliasOrId = model.alias,
                providerName = "Poly Haven CC0 3D",
                estimatedBytes = hit?.sizeBytes ?: EST_BYTES_MODEL_1K,
                licenseLabel = PolyHavenProvider.LICENSE_CC0,
                status = if (hit != null) PreFlightItemStatus.CACHED else PreFlightItemStatus.NEEDS_DOWNLOAD
            )
        }

        for (photo in config.photos) {
            val key = "photo:${photo.alias}"
            val hit = isLockedAndCached(key)
            val candidates = if (hit == null && discoverPhotoCandidates && networkModeController.isOnlineAllowed) {
                runCatching {
                    stockPhotoProvider.searchCandidates(photo.query, photo.orientation, limit = 4)
                }.getOrDefault(emptyList())
            } else {
                emptyList()
            }
            items += PreFlightPlanItem(
                logicalKey = key,
                assetType = "photo",
                aliasOrId = "${photo.alias} (${photo.query})",
                providerName = candidates.firstOrNull()?.provider?.replaceFirstChar { it.uppercase() } ?: "Stock Photo (CC0 / Keyless)",
                estimatedBytes = hit?.sizeBytes ?: EST_BYTES_PHOTO,
                licenseLabel = hit?.license ?: candidates.firstOrNull()?.licenseInfo ?: "CC0 / Public Domain",
                status = if (hit != null) PreFlightItemStatus.CACHED else PreFlightItemStatus.NEEDS_DOWNLOAD,
                photoCandidates = candidates,
                selectedPhotoCandidate = candidates.firstOrNull()
            )
        }

        for (font in config.fonts) {
            val key = "font:${font.family}:${font.weights.joinToString(",")}"
            val hit = isLockedAndCached(key)
            items += PreFlightPlanItem(
                logicalKey = key,
                assetType = "font",
                aliasOrId = "${font.family} (${font.weights.joinToString("/")})",
                providerName = "Google Fonts",
                estimatedBytes = hit?.sizeBytes ?: (EST_BYTES_FONT * font.weights.size),
                licenseLabel = GoogleFontsProvider.LICENSE_OFL,
                status = if (hit != null) PreFlightItemStatus.CACHED else PreFlightItemStatus.NEEDS_DOWNLOAD
            )
        }

        for (iconId in config.icons) {
            val key = "icon:$iconId"
            val hit = isLockedAndCached(key)
            items += PreFlightPlanItem(
                logicalKey = key,
                assetType = "icon",
                aliasOrId = iconId,
                providerName = "Iconify Vector",
                estimatedBytes = hit?.sizeBytes ?: EST_BYTES_ICON,
                licenseLabel = IconifyProvider.LICENSE_ICONIFY,
                status = if (hit != null) PreFlightItemStatus.CACHED else PreFlightItemStatus.NEEDS_DOWNLOAD
            )
        }

        for (lottie in config.lotties) {
            val key = "lottie:${lottie.alias}"
            val hit = isLockedAndCached(key)
            items += PreFlightPlanItem(
                logicalKey = key,
                assetType = "lottie",
                aliasOrId = lottie.alias,
                providerName = "LottieFiles Vector",
                estimatedBytes = hit?.sizeBytes ?: EST_BYTES_LOTTIE,
                licenseLabel = LottieProvider.LICENSE_LOTTIE,
                status = if (hit != null) PreFlightItemStatus.CACHED else PreFlightItemStatus.NEEDS_DOWNLOAD
            )
        }

        val cachedCount = items.count { it.status == PreFlightItemStatus.CACHED }
        val downloadNeededCount = items.count { it.status == PreFlightItemStatus.NEEDS_DOWNLOAD }
        val totalEstimatedBytes = items
            .filter { it.status == PreFlightItemStatus.NEEDS_DOWNLOAD }
            .sumOf { it.estimatedBytes }

        return PreFlightPlan(
            mergedConfig = config,
            items = items,
            totalEstimatedBytes = totalEstimatedBytes,
            cachedCount = cachedCount,
            downloadNeededCount = downloadNeededCount
        )
    }

    /**
     * Executes Pre-Flight resolution before Frame 0 begins (Invariant I3 & I4).
     *
     * - If an asset is already locked in [currentLock] and verified in [vaultCacheManager], it is served
     *   directly from `/vault/` (even in `NetworkMode.OFFLINE`!).
     * - If an asset is not cached and `NetworkMode.OFFLINE` is active, 0 network requests are made and
     *   a [PreFlightFallbackNotice] is recorded so the JS runtime renders its deterministic procedural fallback.
     * - If `NetworkMode.ONLINE` is active, downloads and validates each missing asset, pins it into
     *   the returned [ProjectAssetLock], and falls back gracefully on any provider error (0 black screens).
     */
    fun resolveAll(
        sourceCode: String,
        currentLock: ProjectAssetLock = ProjectAssetLock.EMPTY,
        photoCandidateOverrides: Map<String, StockPhotoCandidate> = emptyMap(),
        onProgress: ((completed: Int, total: Int, currentLabel: String) -> Unit)? = null
    ): PreFlightResolutionResult {
        val config = extractMergedConfig(sourceCode)
        val onlineAllowed = networkModeController.isOnlineAllowed
        var workingLock = currentLock

        var hdriVaultUrl: String? = null
        val pbrVaultUrlsById = LinkedHashMap<String, Map<String, String>>()
        val modelVaultUrlsByAlias = LinkedHashMap<String, String>()
        val photoVaultUrlsByAlias = LinkedHashMap<String, String>()
        val iconVaultUrlsById = LinkedHashMap<String, String>()
        val lottieVaultUrlsByAlias = LinkedHashMap<String, String>()
        val fontCssBlocks = mutableListOf<String>()
        val loadedFontFamilies = mutableListOf<String>()
        val fallbacks = mutableListOf<PreFlightFallbackNotice>()

        val totalTasks = config.totalAssetCount()
        var completedTasks = 0

        fun notifyStep(label: String) {
            onProgress?.invoke(completedTasks, totalTasks, label)
        }

        fun checkLockedHit(logicalKey: String): AssetLockEntry? {
            val locked = workingLock.get(logicalKey) ?: return null
            val verifiedFile = vaultCacheManager.getVerifiedFile(locked.vaultRelativePath, locked.contentSha256)
            return if (verifiedFile != null) locked else null
        }

        // 1. Resolve HDRI
        if (config.hdri.isNotBlank()) {
            val logicalKey = "hdri:${config.hdri}:${config.hdriResolution}"
            notifyStep("Memeriksa HDRI ${config.hdri}...")
            val hit = checkLockedHit(logicalKey)
            if (hit != null) {
                hdriVaultUrl = "$VAULT_ORIGIN_PREFIX${hit.vaultRelativePath}"
            } else if (!onlineAllowed) {
                fallbacks += PreFlightFallbackNotice(
                    logicalKey = logicalKey,
                    assetType = "hdri",
                    reasonIndonesian = "Mode Offline aktif — menggunakan pencahayaan studio prosedural."
                )
            } else {
                runCatching {
                    val entry = polyHavenProvider.resolveHdri(
                        assetId = config.hdri,
                        resolution = config.hdriResolution,
                        vault = vaultCacheManager,
                        pinnedAssetLock = workingLock
                    )
                    workingLock = workingLock.pin(
                        AssetLockEntry(
                            logicalKey = logicalKey,
                            contentSha256 = entry.contentSha256,
                            vaultRelativePath = entry.vaultRelativePath,
                            provider = entry.provider,
                            validatedSourceUrl = entry.normalizedUrl,
                            assetType = "hdri",
                            sizeBytes = entry.sizeBytes,
                            license = entry.licenseInfo
                        )
                    )
                    hdriVaultUrl = "$VAULT_ORIGIN_PREFIX${entry.vaultRelativePath}"
                }.onFailure { err ->
                    fallbacks += PreFlightFallbackNotice(
                        logicalKey = logicalKey,
                        assetType = "hdri",
                        reasonIndonesian = "Gagal memuat HDRI '${config.hdri}' (${err.message ?: "error"}) — beralih ke lampu prosedural."
                    )
                }
            }
            completedTasks++
        }

        // 2. Resolve PBR Materials
        for (pbr in config.pbr) {
            val baseKey = "pbr:${pbr.id}:${pbr.resolution}"
            val diffKey = "$baseKey:diffuse"
            val roughKey = "$baseKey:roughness"
            val normKey = "$baseKey:normal"
            notifyStep("Memeriksa Material PBR ${pbr.id}...")

            val diffHit = checkLockedHit(diffKey)
            if (diffHit != null) {
                val mapUrls = LinkedHashMap<String, String>()
                mapUrls["diffuse"] = "$VAULT_ORIGIN_PREFIX${diffHit.vaultRelativePath}"
                checkLockedHit(roughKey)?.let { mapUrls["roughness"] = "$VAULT_ORIGIN_PREFIX${it.vaultRelativePath}" }
                checkLockedHit(normKey)?.let { mapUrls["normal"] = "$VAULT_ORIGIN_PREFIX${it.vaultRelativePath}" }
                pbrVaultUrlsById[pbr.id] = mapUrls
            } else if (!onlineAllowed) {
                fallbacks += PreFlightFallbackNotice(
                    logicalKey = baseKey,
                    assetType = "pbr",
                    reasonIndonesian = "Mode Offline aktif — menggunakan material PBR prosedural untuk '${pbr.id}'."
                )
            } else {
                runCatching {
                    val maps = polyHavenProvider.resolvePbrMaterial(
                        assetId = pbr.id,
                        resolution = pbr.resolution,
                        vault = vaultCacheManager,
                        pinnedAssetLock = workingLock
                    )
                    workingLock = workingLock.pin(
                        AssetLockEntry(
                            logicalKey = diffKey,
                            contentSha256 = maps.diffuseEntry.contentSha256,
                            vaultRelativePath = maps.diffuseEntry.vaultRelativePath,
                            provider = maps.diffuseEntry.provider,
                            validatedSourceUrl = maps.diffuseEntry.normalizedUrl,
                            assetType = "pbr",
                            sizeBytes = maps.diffuseEntry.sizeBytes,
                            license = maps.diffuseEntry.licenseInfo
                        )
                    )
                    val mapUrls = LinkedHashMap<String, String>()
                    mapUrls["diffuse"] = "$VAULT_ORIGIN_PREFIX${maps.diffuseEntry.vaultRelativePath}"
                    maps.roughnessEntry?.let { r ->
                        workingLock = workingLock.pin(
                            AssetLockEntry(
                                logicalKey = roughKey,
                                contentSha256 = r.contentSha256,
                                vaultRelativePath = r.vaultRelativePath,
                                provider = r.provider,
                                validatedSourceUrl = r.normalizedUrl,
                                assetType = "pbr",
                                sizeBytes = r.sizeBytes,
                                license = r.licenseInfo
                            )
                        )
                        mapUrls["roughness"] = "$VAULT_ORIGIN_PREFIX${r.vaultRelativePath}"
                    }
                    maps.normalEntry?.let { n ->
                        workingLock = workingLock.pin(
                            AssetLockEntry(
                                logicalKey = normKey,
                                contentSha256 = n.contentSha256,
                                vaultRelativePath = n.vaultRelativePath,
                                provider = n.provider,
                                validatedSourceUrl = n.normalizedUrl,
                                assetType = "pbr",
                                sizeBytes = n.sizeBytes,
                                license = n.licenseInfo
                            )
                        )
                        mapUrls["normal"] = "$VAULT_ORIGIN_PREFIX${n.vaultRelativePath}"
                    }
                    pbrVaultUrlsById[pbr.id] = mapUrls
                }.onFailure { err ->
                    fallbacks += PreFlightFallbackNotice(
                        logicalKey = baseKey,
                        assetType = "pbr",
                        reasonIndonesian = "Gagal memuat PBR '${pbr.id}' (${err.message ?: "error"}) — menggunakan material prosedural."
                    )
                }
            }
            completedTasks++
        }

        // 3. Resolve 3D Models (.glb / multi-file .gltf)
        for (model in config.models) {
            val logicalKey = "model:${model.alias}:${model.id}:${model.resolution}"
            notifyStep("Memeriksa Model 3D ${model.alias}...")
            val hit = checkLockedHit(logicalKey)
            if (hit != null) {
                modelVaultUrlsByAlias[model.alias] = "$VAULT_ORIGIN_PREFIX${hit.vaultRelativePath}"
                modelVaultUrlsByAlias[model.id] = "$VAULT_ORIGIN_PREFIX${hit.vaultRelativePath}"
            } else if (!onlineAllowed) {
                fallbacks += PreFlightFallbackNotice(
                    logicalKey = logicalKey,
                    assetType = "model",
                    reasonIndonesian = "Mode Offline aktif — menggunakan mesh 3D prosedural untuk '${model.alias}'."
                )
            } else {
                runCatching {
                    val entry = polyHavenProvider.resolveModel3D(
                        assetId = model.id,
                        resolution = model.resolution,
                        vault = vaultCacheManager,
                        pinnedAssetLock = workingLock
                    )
                    workingLock = workingLock.pin(
                        AssetLockEntry(
                            logicalKey = logicalKey,
                            contentSha256 = entry.contentSha256,
                            vaultRelativePath = entry.vaultRelativePath,
                            provider = entry.provider,
                            validatedSourceUrl = entry.normalizedUrl,
                            assetType = "model",
                            sizeBytes = entry.sizeBytes,
                            license = entry.licenseInfo
                        )
                    )
                    val localUrl = "$VAULT_ORIGIN_PREFIX${entry.vaultRelativePath}"
                    modelVaultUrlsByAlias[model.alias] = localUrl
                    modelVaultUrlsByAlias[model.id] = localUrl
                }.onFailure { err ->
                    fallbacks += PreFlightFallbackNotice(
                        logicalKey = logicalKey,
                        assetType = "model",
                        reasonIndonesian = "Gagal memuat model 3D '${model.id}' (${err.message ?: "error"}) — beralih ke mesh prosedural."
                    )
                }
            }
            completedTasks++
        }

        // 4. Resolve Stock Photos
        for (photo in config.photos) {
            val logicalKey = "photo:${photo.alias}"
            notifyStep("Memeriksa Foto '${photo.alias}'...")
            val overrideCandidate = photoCandidateOverrides[photo.alias] ?: photoCandidateOverrides[logicalKey]
            val hit = if (overrideCandidate == null) checkLockedHit(logicalKey) else null

            if (hit != null) {
                photoVaultUrlsByAlias[photo.alias] = "$VAULT_ORIGIN_PREFIX${hit.vaultRelativePath}"
            } else if (!onlineAllowed) {
                fallbacks += PreFlightFallbackNotice(
                    logicalKey = logicalKey,
                    assetType = "photo",
                    reasonIndonesian = "Mode Offline aktif — menggunakan kartu gradien tipografi untuk '${photo.alias}'."
                )
            } else {
                runCatching {
                    val (entry, candidate) = stockPhotoProvider.resolveAndDownloadPhoto(
                        query = photo.query,
                        orientation = photo.orientation,
                        vault = vaultCacheManager,
                        selectedCandidate = overrideCandidate,
                        pinnedAssetLock = workingLock
                    )
                    workingLock = workingLock.pin(
                        AssetLockEntry(
                            logicalKey = logicalKey,
                            contentSha256 = entry.contentSha256,
                            vaultRelativePath = entry.vaultRelativePath,
                            provider = entry.provider,
                            validatedSourceUrl = entry.normalizedUrl,
                            assetType = "photo",
                            sizeBytes = entry.sizeBytes,
                            license = entry.licenseInfo,
                            attribution = candidate.attribution,
                            expiresAtEpochMs = entry.expiresAtEpochMs.takeIf { it > 0L }
                        )
                    )
                    photoVaultUrlsByAlias[photo.alias] = "$VAULT_ORIGIN_PREFIX${entry.vaultRelativePath}"
                }.onFailure { err ->
                    fallbacks += PreFlightFallbackNotice(
                        logicalKey = logicalKey,
                        assetType = "photo",
                        reasonIndonesian = "Gagal memuat foto '${photo.alias}' (${err.message ?: "error"}) — beralih ke gradien prosedural."
                    )
                }
            }
            completedTasks++
        }

        // 5. Resolve Google Fonts
        for (font in config.fonts) {
            val weightsSorted = font.weights.distinct().sorted().ifEmpty { listOf(400, 700) }
            val logicalKey = "font:${font.family}:${weightsSorted.joinToString(",")}"
            notifyStep("Memeriksa Font '${font.family}'...")
            val hit = checkLockedHit(logicalKey)

            if (hit != null) {
                val vaultFileName = hit.vaultRelativePath.substringAfterLast('/')
                for (w in weightsSorted) {
                    val face = ParsedGoogleFontFace(
                        fontFamily = font.family,
                        fontStyle = "normal",
                        fontWeight = w,
                        remoteFontUrl = hit.validatedSourceUrl,
                        subsetComment = "latin",
                        unicodeRange = ""
                    )
                    fontCssBlocks += GoogleFontsCssParser.generateLocalFontFaceCss(face, vaultFileName)
                }
                loadedFontFamilies += font.family
            } else if (!onlineAllowed) {
                fallbacks += PreFlightFallbackNotice(
                    logicalKey = logicalKey,
                    assetType = "font",
                    reasonIndonesian = "Mode Offline aktif — menggunakan font bundel lokal StudioSans/StudioSerif untuk '${font.family}'."
                )
            } else {
                runCatching {
                    val resolved = googleFontsProvider.resolveFontFamily(
                        family = font.family,
                        weights = weightsSorted,
                        vault = vaultCacheManager,
                        pinnedAssetLock = workingLock
                    )
                    val primaryEntry = resolved.entries.firstOrNull()
                    if (primaryEntry != null) {
                        workingLock = workingLock.pin(
                            AssetLockEntry(
                                logicalKey = logicalKey,
                                contentSha256 = primaryEntry.contentSha256,
                                vaultRelativePath = primaryEntry.vaultRelativePath,
                                provider = primaryEntry.provider,
                                validatedSourceUrl = primaryEntry.normalizedUrl,
                                assetType = "font",
                                sizeBytes = resolved.entries.sumOf { it.sizeBytes },
                                license = primaryEntry.licenseInfo
                            )
                        )
                    }
                    fontCssBlocks += resolved.localFontFaceCss
                    loadedFontFamilies += resolved.family
                }.onFailure { err ->
                    fallbacks += PreFlightFallbackNotice(
                        logicalKey = logicalKey,
                        assetType = "font",
                        reasonIndonesian = "Gagal memuat font '${font.family}' (${err.message ?: "error"}) — beralih ke font bundel lokal."
                    )
                }
            }
            completedTasks++
        }

        // 6. Resolve Iconify Vector Icons
        for (iconId in config.icons) {
            val logicalKey = "icon:$iconId"
            notifyStep("Memeriksa Ikon '$iconId'...")
            val hit = checkLockedHit(logicalKey)
            if (hit != null) {
                iconVaultUrlsById[iconId] = "$VAULT_ORIGIN_PREFIX${hit.vaultRelativePath}"
            } else if (!onlineAllowed) {
                fallbacks += PreFlightFallbackNotice(
                    logicalKey = logicalKey,
                    assetType = "icon",
                    reasonIndonesian = "Mode Offline aktif — menggunakan ikon vektor geometris lokal untuk '$iconId'."
                )
            } else {
                runCatching {
                    val entry = iconifyProvider.resolveIcon(
                        iconId = iconId,
                        vault = vaultCacheManager,
                        pinnedAssetLock = workingLock
                    )
                    workingLock = workingLock.pin(
                        AssetLockEntry(
                            logicalKey = logicalKey,
                            contentSha256 = entry.contentSha256,
                            vaultRelativePath = entry.vaultRelativePath,
                            provider = entry.provider,
                            validatedSourceUrl = entry.normalizedUrl,
                            assetType = "icon",
                            sizeBytes = entry.sizeBytes,
                            license = entry.licenseInfo
                        )
                    )
                    iconVaultUrlsById[iconId] = "$VAULT_ORIGIN_PREFIX${entry.vaultRelativePath}"
                }.onFailure { err ->
                    fallbacks += PreFlightFallbackNotice(
                        logicalKey = logicalKey,
                        assetType = "icon",
                        reasonIndonesian = "Gagal memuat ikon '$iconId' (${err.message ?: "error"}) — menggunakan ikon geometris lokal."
                    )
                }
            }
            completedTasks++
        }

        // 7. Resolve Lottie Vector Motion JSON
        for (lottie in config.lotties) {
            val logicalKey = "lottie:${lottie.alias}"
            notifyStep("Memeriksa Lottie '${lottie.alias}'...")
            val hit = checkLockedHit(logicalKey)
            if (hit != null) {
                lottieVaultUrlsByAlias[lottie.alias] = "$VAULT_ORIGIN_PREFIX${hit.vaultRelativePath}"
            } else if (!onlineAllowed) {
                fallbacks += PreFlightFallbackNotice(
                    logicalKey = logicalKey,
                    assetType = "lottie",
                    reasonIndonesian = "Mode Offline aktif — menggunakan animasi vektor prosedural untuk '${lottie.alias}'."
                )
            } else {
                runCatching {
                    val entry = lottieProvider.resolveLottie(
                        urlOrPath = lottie.urlOrId,
                        vault = vaultCacheManager,
                        pinnedAssetLock = workingLock
                    )
                    workingLock = workingLock.pin(
                        AssetLockEntry(
                            logicalKey = logicalKey,
                            contentSha256 = entry.contentSha256,
                            vaultRelativePath = entry.vaultRelativePath,
                            provider = entry.provider,
                            validatedSourceUrl = entry.normalizedUrl,
                            assetType = "lottie",
                            sizeBytes = entry.sizeBytes,
                            license = entry.licenseInfo
                        )
                    )
                    lottieVaultUrlsByAlias[lottie.alias] = "$VAULT_ORIGIN_PREFIX${entry.vaultRelativePath}"
                }.onFailure { err ->
                    fallbacks += PreFlightFallbackNotice(
                        logicalKey = logicalKey,
                        assetType = "lottie",
                        reasonIndonesian = "Gagal memuat Lottie '${lottie.alias}' (${err.message ?: "error"}) — beralih ke animasi prosedural."
                    )
                }
            }
            completedTasks++
        }

        notifyStep("Pre-Flight selesai.")

        return PreFlightResolutionResult(
            isOnlineModeActive = onlineAllowed,
            updatedAssetLock = workingLock,
            hdriVaultUrl = hdriVaultUrl,
            pbrVaultUrlsById = pbrVaultUrlsById,
            modelVaultUrlsByAlias = modelVaultUrlsByAlias,
            photoVaultUrlsByAlias = photoVaultUrlsByAlias,
            iconVaultUrlsById = iconVaultUrlsById,
            lottieVaultUrlsByAlias = lottieVaultUrlsByAlias,
            injectedFontFaceCss = fontCssBlocks.joinToString("\n\n"),
            loadedFontFamilies = loadedFontFamilies.distinct(),
            fallbackNotices = fallbacks
        )
    }
}
