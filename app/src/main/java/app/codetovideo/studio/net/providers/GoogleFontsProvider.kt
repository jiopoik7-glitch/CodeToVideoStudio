package app.codetovideo.studio.net.providers

import app.codetovideo.studio.net.ProjectAssetLock
import app.codetovideo.studio.net.SecureAssetDownloader
import app.codetovideo.studio.net.VaultCacheEntry
import app.codetovideo.studio.net.VaultCacheManager
import app.codetovideo.studio.security.ExpectedAssetFormat
import app.codetovideo.studio.security.GoogleFontsCssParser
import app.codetovideo.studio.security.ParsedGoogleFontFace
import java.net.URLEncoder

/**
 * Resolved Google Font family containing all downloaded `.woff2`/`.ttf` vault entries
 * and clean, self-contained `@font-face` CSS rules pointing strictly to `/vault/<sha256>.woff2`.
 */
data class ResolvedGoogleFont(
    val family: String,
    val weights: List<Int>,
    val entries: List<VaultCacheEntry>,
    val localFontFaceCss: String
)

/**
 * Google Fonts Provider (Section 2.2.3 & Section 6.4).
 *
 * Security & Determinism Workflow:
 * 1. Fetches CSS2 descriptor from `https://fonts.googleapis.com/css2?family=<Family>:wght@<weights>&display=block`
 *    with a modern desktop WOFF2 User-Agent so Google Fonts returns compact `.woff2` binary URLs.
 * 2. Parses the CSS strictly via [GoogleFontsCssParser.parseCss], rejecting `@import`, scripts,
 *    and any font URL outside `https://fonts.gstatic.com/`, and filtering to `latin` / `latin-ext` subsets.
 * 3. Downloads each font binary via [SecureAssetDownloader.downloadToVault], verifying WOFF2/TTF/OTF magic bytes.
 * 4. Generates clean local `@font-face` declarations via [GoogleFontsCssParser.generateLocalFontFaceCss]
 *    pointing strictly to `https://appassets.androidplatform.net/vault/<sha256>.woff2`.
 */
class GoogleFontsProvider(
    private val downloader: SecureAssetDownloader = SecureAssetDownloader.getInstance()
) {
    companion object {
        const val LICENSE_OFL = "SIL Open Font License 1.1 / Apache 2.0 (Google Fonts)"
        // Modern Chrome User-Agent ensures Google Fonts CSS2 API serves WOFF2 subset URLs
        private const val WOFF2_USER_AGENT =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
        private val SAFE_FAMILY_REGEX = Regex("""^[A-Za-z0-9 _\-]+$""")
    }

    fun resolveFontFamily(
        family: String,
        weights: List<Int> = listOf(400, 700),
        vault: VaultCacheManager,
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY
    ): ResolvedGoogleFont {
        val cleanFamily = family.trim()
        require(cleanFamily.isNotEmpty() && SAFE_FAMILY_REGEX.matches(cleanFamily)) {
            "Nama font Google Fonts tidak valid: '$family'"
        }
        val safeWeights = weights.map { it.coerceIn(100, 900) }.distinct().sorted().ifEmpty { listOf(400, 700) }
        val familyParam = URLEncoder.encode(cleanFamily, "UTF-8")
        val weightsJoined = safeWeights.joinToString(";")
        val cssUrl = "https://fonts.googleapis.com/css2?family=$familyParam:wght@$weightsJoined&display=block"

        val rawCss = downloader.fetchText(
            url = cssUrl,
            headers = mapOf("User-Agent" to WOFF2_USER_AGENT)
        )

        val parsedFaces: List<ParsedGoogleFontFace> = GoogleFontsCssParser.parseCss(rawCss)
        val downloadedEntries = mutableListOf<VaultCacheEntry>()
        val localCssRules = mutableListOf<String>()

        for (face in parsedFaces) {
            val entry = downloader.downloadToVault(
                url = face.remoteFontUrl,
                expectedFormat = ExpectedAssetFormat.FONT,
                vaultCacheManager = vault,
                provider = "google_fonts",
                licenseInfo = LICENSE_OFL,
                pinnedAssetLock = pinnedAssetLock
            )
            downloadedEntries += entry
            val vaultFileName = entry.vaultRelativePath.substringAfterLast('/')
            localCssRules += GoogleFontsCssParser.generateLocalFontFaceCss(face, vaultFileName)
        }

        return ResolvedGoogleFont(
            family = cleanFamily,
            weights = safeWeights,
            entries = downloadedEntries.distinctBy { it.vaultRelativePath },
            localFontFaceCss = localCssRules.joinToString("\n\n")
        )
    }
}
