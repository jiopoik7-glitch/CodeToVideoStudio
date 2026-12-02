package app.codetovideo.studio.security

import org.json.JSONArray
import org.json.JSONObject

/**
 * Strict Lottie JSON Sanitizer (Section 6.4, Threat T2 Mitigation, Quality Gate #6).
 *
 * Enforces:
 * - Strict JSON parsing with maximum file size (5 MB), recursion depth (28), and layer count (512).
 * - Complete rejection of Lottie JavaScript expressions (any `"x"` property containing code).
 * - Complete rejection of external URLs or path traversal in `"assets"` (`"u"` / `"p"` fields).
 */
object LottieSanitizer {
    const val MAX_JSON_CHARS = 5 * 1024 * 1024
    const val MAX_DEPTH = 28
    const val MAX_LAYERS = 512

    fun validateAndSanitize(rawJson: String): String {
        val trimmed = rawJson.trim()
        if (trimmed.isEmpty()) {
            throw MaliciousPayloadException("Dokumen Lottie JSON kosong.")
        }
        if (trimmed.length > MAX_JSON_CHARS) {
            throw PayloadTooLargeException("Dokumen Lottie JSON melebihi batas 5 MB.")
        }
        val root = try {
            JSONObject(trimmed)
        } catch (e: Exception) {
            throw MaliciousPayloadException("Format JSON Lottie tidak valid: ${e.message}")
        }

        // Verify basic Lottie animation schema fields: 'v' (version), 'fr' (frame rate), 'ip'/'op' (in/out point), 'layers'
        if (!root.has("fr") || !root.has("ip") || !root.has("op") || !root.has("layers")) {
            throw MaliciousPayloadException("JSON tidak memiliki struktur animasi Lottie wajib (fr, ip, op, layers).")
        }
        val fr = root.optDouble("fr", 0.0)
        if (fr <= 0.0 || fr > 240.0) {
            throw MaliciousPayloadException("Frame rate Lottie ($fr) tidak valid.")
        }
        val layers = root.optJSONArray("layers")
            ?: throw MaliciousPayloadException("Field 'layers' pada Lottie bukan array.")
        if (layers.length() > MAX_LAYERS) {
            throw MaliciousPayloadException("Jumlah layer Lottie (${layers.length()}) melebihi batas keamanan ($MAX_LAYERS).")
        }

        // Validate 'assets' array for external URLs or path traversal
        val assets = root.optJSONArray("assets")
        if (assets != null) {
            for (i in 0 until assets.length()) {
                val asset = assets.optJSONObject(i) ?: continue
                val u = asset.optString("u", "").trim()
                val p = asset.optString("p", "").trim()
                validateAssetPathField("u", u)
                validateAssetPathField("p", p)
            }
        }

        // Recursively inspect entire JSON tree for Lottie expressions ("x") and excessive depth
        inspectObjectRecursive(root, depth = 0)

        return root.toString()
    }

    private fun validateAssetPathField(fieldName: String, value: String) {
        if (value.isEmpty()) return
        val lower = value.lowercase()
        if (lower.startsWith("http://") ||
            lower.startsWith("https://") ||
            lower.startsWith("//") ||
            lower.startsWith("ftp:") ||
            lower.startsWith("file:") ||
            lower.startsWith("javascript:") ||
            lower.startsWith("data:text/html") ||
            lower.startsWith("data:image/svg")
        ) {
            throw MaliciousPayloadException("Lottie JSON mengandung URL aset eksternal terlarang pada field '$fieldName': $value")
        }
        if (value.contains("..") || value.contains('\\') || lower.contains("%2e")) {
            throw MaliciousPayloadException("Lottie JSON mengandung path traversal pada field '$fieldName': $value")
        }
    }

    private fun inspectObjectRecursive(obj: JSONObject, depth: Int) {
        if (depth > MAX_DEPTH) {
            throw MaliciousPayloadException("Kedalaman struktur JSON Lottie melebihi batas keamanan ($MAX_DEPTH).")
        }
        val keys = obj.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            val value = obj.opt(key)
            // In Lottie specification, key "x" inside animated properties holds a JavaScript expression string
            if (key == "x" && value is String && value.trim().isNotEmpty()) {
                throw MaliciousPayloadException(
                    "Lottie JSON mengandung expression JavaScript ('x': \"${value.take(60)}\") yang dilarang keras di Zero-Trust Sandbox."
                )
            }
            when (value) {
                is JSONObject -> inspectObjectRecursive(value, depth + 1)
                is JSONArray -> inspectArrayRecursive(value, depth + 1)
            }
        }
    }

    private fun inspectArrayRecursive(arr: JSONArray, depth: Int) {
        if (depth > MAX_DEPTH) {
            throw MaliciousPayloadException("Kedalaman array JSON Lottie melebihi batas keamanan ($MAX_DEPTH).")
        }
        for (i in 0 until arr.length()) {
            when (val value = arr.opt(i)) {
                is JSONObject -> inspectObjectRecursive(value, depth + 1)
                is JSONArray -> inspectArrayRecursive(value, depth + 1)
            }
        }
    }
}
