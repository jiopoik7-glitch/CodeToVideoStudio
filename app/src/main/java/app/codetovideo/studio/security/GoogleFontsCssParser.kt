package app.codetovideo.studio.security

import app.codetovideo.studio.net.DomainAllowlist

data class ParsedGoogleFontFace(
    val fontFamily: String,
    val fontStyle: String,
    val fontWeight: Int,
    val remoteFontUrl: String,
    val subsetComment: String,
    val unicodeRange: String
)

/**
 * Strict Google Fonts CSS Parser & Local `@font-face` Generator (Section 6.4, Threat T2 Mitigation).
 *
 * Security Rules:
 * - NEVER injects raw server CSS into WebView.
 * - Extracts only `@font-face` blocks whose `src: url(...)` points strictly to
 *   `https://fonts.gstatic.com/...` with `.woff2` or `.ttf` format.
 * - Filters to `latin` and `latin-ext` subsets when subset comments are present.
 * - Generates clean, deterministic local `@font-face` declarations pointing to
 *   `https://appassets.androidplatform.net/vault/<sha256>.woff2`.
 */
object GoogleFontsCssParser {

    private val FONT_FACE_BLOCK_REGEX = Regex(
        """(?:/\*\s*([a-zA-Z0-9_\-]+)\s*\*/\s*)?@font-face\s*\{([^}]+)\}""",
        RegexOption.MULTILINE
    )
    private val FAMILY_REGEX = Regex("""font-family\s*:\s*['"]([^'"]+)['"]""", RegexOption.IGNORE_CASE)
    private val STYLE_REGEX = Regex("""font-style\s*:\s*(normal|italic|oblique)""", RegexOption.IGNORE_CASE)
    private val WEIGHT_REGEX = Regex("""font-weight\s*:\s*(\d{3})""", RegexOption.IGNORE_CASE)
    private val SRC_URL_REGEX = Regex("""src\s*:[^;]*?url\(\s*['"]?(https://fonts\.gstatic\.com/[^)'"\s]+)['"]?\s*\)""", RegexOption.IGNORE_CASE)
    private val UNICODE_RANGE_REGEX = Regex("""unicode-range\s*:\s*([U+0-9A-Fa-f,\-\s?]+)""", RegexOption.IGNORE_CASE)
    private val SAFE_FAMILY_NAME_REGEX = Regex("""^[A-Za-z0-9 _\-]+$""")

    fun parseCss(rawCss: String): List<ParsedGoogleFontFace> {
        if (rawCss.isBlank()) {
            throw MaliciousPayloadException("Respons CSS Google Fonts kosong.")
        }
        if (rawCss.length > 512 * 1024) {
            throw PayloadTooLargeException("Respons CSS Google Fonts melebihi batas 512 KB.")
        }
        val lower = rawCss.lowercase()
        if (lower.contains("@import") || lower.contains("<script") || lower.contains("javascript:") || lower.contains("expression(")) {
            throw MaliciousPayloadException("Respons CSS Google Fonts mengandung direktif berbahaya (@import / script / expression).")
        }

        val results = mutableListOf<ParsedGoogleFontFace>()
        for (match in FONT_FACE_BLOCK_REGEX.findAll(rawCss)) {
            val subsetComment = match.groupValues[1].trim().lowercase()
            if (subsetComment.isNotEmpty() && subsetComment != "latin" && subsetComment != "latin-ext") {
                continue
            }
            val body = match.groupValues[2]
            val family = FAMILY_REGEX.find(body)?.groupValues?.get(1)?.trim() ?: continue
            if (!SAFE_FAMILY_NAME_REGEX.matches(family)) {
                throw MaliciousPayloadException("Nama font-family tidak aman: '$family'")
            }
            val style = STYLE_REGEX.find(body)?.groupValues?.get(1)?.lowercase() ?: "normal"
            val weight = WEIGHT_REGEX.find(body)?.groupValues?.get(1)?.toIntOrNull()?.coerceIn(100, 900) ?: 400
            val srcUrl = SRC_URL_REGEX.find(body)?.groupValues?.get(1)?.trim()
                ?: throw MaliciousPayloadException("Blok @font-face tidak menunjuk ke URL resmi https://fonts.gstatic.com/.")

            // Validate URL against DomainAllowlist
            val (uri, _) = DomainAllowlist.validateAndParseUrl(srcUrl)
            if (!uri.host.equals("fonts.gstatic.com", ignoreCase = true)) {
                throw MaliciousPayloadException("Host font binary '${uri.host}' bukan fonts.gstatic.com.")
            }

            val unicodeRange = UNICODE_RANGE_REGEX.find(body)?.groupValues?.get(1)?.trim().orEmpty()
            results.add(
                ParsedGoogleFontFace(
                    fontFamily = family,
                    fontStyle = style,
                    fontWeight = weight,
                    remoteFontUrl = srcUrl,
                    subsetComment = subsetComment.ifEmpty { "latin" },
                    unicodeRange = unicodeRange
                )
            )
        }

        if (results.isEmpty()) {
            throw MaliciousPayloadException("Tidak ditemukan blok @font-face valid dari https://fonts.gstatic.com/.")
        }
        return results
    }

    /**
     * Generates a clean, injection-free local CSS `@font-face` rule pointing strictly to `/vault/<vaultFileName>`.
     */
    fun generateLocalFontFaceCss(
        face: ParsedGoogleFontFace,
        vaultFileName: String
    ): String {
        require(SAFE_FAMILY_NAME_REGEX.matches(face.fontFamily)) { "Unsafe fontFamily" }
        require(Regex("""^[a-f0-9]{64}\.(?:woff2|ttf|otf)$""").matches(vaultFileName)) {
            "Unsafe vault font filename: $vaultFileName"
        }
        val formatHint = when {
            vaultFileName.endsWith(".woff2") -> "woff2"
            vaultFileName.endsWith(".otf") -> "opentype"
            else -> "truetype"
        }
        return buildString {
            appendLine("@font-face {")
            appendLine("  font-family: '${face.fontFamily}';")
            appendLine("  font-style: ${face.fontStyle};")
            appendLine("  font-weight: ${face.fontWeight};")
            appendLine("  font-display: block;")
            appendLine("  src: url('https://appassets.androidplatform.net/vault/$vaultFileName') format('$formatHint');")
            if (face.unicodeRange.isNotBlank()) {
                appendLine("  unicode-range: ${face.unicodeRange};")
            }
            append("}")
        }
    }
}
