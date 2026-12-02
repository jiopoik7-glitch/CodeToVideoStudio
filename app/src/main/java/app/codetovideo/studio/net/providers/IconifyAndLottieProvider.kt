package app.codetovideo.studio.net.providers

import app.codetovideo.studio.net.ProjectAssetLock
import app.codetovideo.studio.net.SecureAssetDownloader
import app.codetovideo.studio.net.VaultCacheEntry
import app.codetovideo.studio.net.VaultCacheManager
import app.codetovideo.studio.security.ExpectedAssetFormat

/**
 * Iconify & Lottie Vector Motion Providers (Section 2.2.4 & Section 6.4).
 *
 * - [IconifyProvider] resolves `<prefix>:<name>` (e.g. `lucide:sparkles`, `solar:star-bold-duotone`)
 *   via `https://api.iconify.design/<prefix>/<name>.svg`, sanitizes the XML DOM via `SvgSanitizer`
 *    inside [VaultCacheManager.putValidatedAsset], and stores the clean `.svg` in `/vault/`.
 * - [LottieProvider] resolves an allowlisted `https://assets.lottiefiles.com/...` URL,
 *   validates that the JSON has zero JavaScript expressions (`"x"`) and zero external URLs via
 *   `LottieSanitizer`, and stores the clean `.json` in `/vault/`.
 */
class IconifyProvider(
    private val downloader: SecureAssetDownloader = SecureAssetDownloader.getInstance()
) {
    companion object {
        const val LICENSE_ICONIFY = "MIT / Apache 2.0 / CC BY 4.0 (Iconify Open-Source)"
        private val ICON_ID_REGEX = Regex("""^([a-z0-9\-]+):([a-z0-9\-]+)$""", RegexOption.IGNORE_CASE)
    }

    fun buildIconUrl(iconId: String): String {
        val trimmed = iconId.trim().lowercase()
        val match = ICON_ID_REGEX.matchEntire(trimmed)
            ?: throw IllegalArgumentException("Format ID Iconify harus '<prefix>:<name>' (contoh: 'lucide:sparkles'), ditemukan: '$iconId'")
        val prefix = match.groupValues[1]
        val name = match.groupValues[2]
        return "https://api.iconify.design/$prefix/$name.svg"
    }

    fun resolveIcon(
        iconId: String,
        vault: VaultCacheManager,
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY
    ): VaultCacheEntry {
        val url = buildIconUrl(iconId)
        return downloader.downloadToVault(
            url = url,
            expectedFormat = ExpectedAssetFormat.SVG,
            vaultCacheManager = vault,
            provider = "iconify",
            licenseInfo = LICENSE_ICONIFY,
            pinnedAssetLock = pinnedAssetLock
        )
    }
}

class LottieProvider(
    private val downloader: SecureAssetDownloader = SecureAssetDownloader.getInstance()
) {
    companion object {
        const val LICENSE_LOTTIE = "LottieFiles Free License (Expression-Free Sanitized)"
        private val SAFE_SHORT_PATH_REGEX = Regex("""^[A-Za-z0-9_\-/]+(?:\.json)?$""")
    }

    fun buildLottieUrl(urlOrPath: String): String {
        val trimmed = urlOrPath.trim()
        require(trimmed.isNotEmpty()) { "URL atau ID Lottie tidak boleh kosong." }
        return if (trimmed.startsWith("https://", ignoreCase = true)) {
            trimmed
        } else {
            require(SAFE_SHORT_PATH_REGEX.matches(trimmed) && !trimmed.contains("..")) {
                "Path Lottie tidak valid: '$urlOrPath'"
            }
            val cleanPath = trimmed.removePrefix("/")
            val withExt = if (cleanPath.endsWith(".json", ignoreCase = true)) cleanPath else "$cleanPath.json"
            "https://assets.lottiefiles.com/$withExt"
        }
    }

    fun resolveLottie(
        urlOrPath: String,
        vault: VaultCacheManager,
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY
    ): VaultCacheEntry {
        val url = buildLottieUrl(urlOrPath)
        return downloader.downloadToVault(
            url = url,
            expectedFormat = ExpectedAssetFormat.LOTTIE_JSON,
            vaultCacheManager = vault,
            provider = "lottiefiles",
            licenseInfo = LICENSE_LOTTIE,
            pinnedAssetLock = pinnedAssetLock
        )
    }
}
