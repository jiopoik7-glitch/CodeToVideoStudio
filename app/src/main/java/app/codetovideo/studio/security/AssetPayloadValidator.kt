package app.codetovideo.studio.security

import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.charset.StandardCharsets

class PayloadTooLargeException(
    message: String,
    val maxBytes: Long = -1L,
    val actualBytes: Long = -1L
) : SecurityException(message) {
    constructor(maxBytes: Long, actualBytes: Long) : this(
        message = "Ukuran stream aset melampaui batas keamanan maksimum ($actualBytes > $maxBytes byte).",
        maxBytes = maxBytes,
        actualBytes = actualBytes
    )
}

class MaliciousPayloadException(message: String) : SecurityException(message)

enum class ExpectedAssetFormat(
    val canonicalExtension: String,
    val maxBytes: Long
) {
    PNG("png", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    JPEG("jpg", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    WEBP("webp", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    ANY_RASTER_IMAGE("img", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    WOFF2("woff2", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    TTF("ttf", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    OTF("otf", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    ANY_FONT("woff2", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    GLB("glb", AssetPayloadValidator.MAX_3D_OR_HDR_ASSET_BYTES),
    GLTF_JSON("gltf", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    GLTF_BIN("bin", AssetPayloadValidator.MAX_3D_OR_HDR_ASSET_BYTES),
    HDR("hdr", AssetPayloadValidator.MAX_3D_OR_HDR_ASSET_BYTES),
    SVG("svg", AssetPayloadValidator.MAX_GENERAL_ASSET_BYTES),
    MP4_VIDEO("mp4", AssetPayloadValidator.MAX_VIDEO_ASSET_BYTES),
    WAV_AUDIO("wav", AssetPayloadValidator.MAX_VIDEO_ASSET_BYTES),
    MP3_AUDIO("mp3", AssetPayloadValidator.MAX_VIDEO_ASSET_BYTES),
    M4A_AUDIO("m4a", AssetPayloadValidator.MAX_VIDEO_ASSET_BYTES),
    LOTTIE_JSON("json", AssetPayloadValidator.MAX_LOTTIE_BYTES),
    API_JSON("json", AssetPayloadValidator.MAX_API_JSON_BYTES);

    companion object {
        val RASTER_IMAGE: ExpectedAssetFormat get() = ANY_RASTER_IMAGE
        val FONT: ExpectedAssetFormat get() = ANY_FONT
    }
}

data class ValidatedPayloadResult(
    val validatedExtension: String,
    val sizeBytes: Long,
    val widthPx: Int = 0,
    val heightPx: Int = 0
) {
    val imageWidth: Int get() = widthPx
    val imageHeight: Int get() = heightPx
    val mimeType: String
        get() = when (validatedExtension.lowercase()) {
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "webp" -> "image/webp"
            "svg" -> "image/svg+xml"
            "woff2" -> "font/woff2"
            "ttf" -> "font/ttf"
            "otf" -> "font/otf"
            "glb" -> "model/gltf-binary"
            "gltf" -> "model/gltf+json"
            "bin" -> "application/octet-stream"
            "hdr" -> "image/vnd.radiance"
            "mp4" -> "video/mp4"
            "wav" -> "audio/wav"
            "mp3" -> "audio/mpeg"
            "m4a" -> "audio/mp4"
            "json" -> "application/json"
            else -> "application/octet-stream"
        }
}

/**
 * Streaming byte-counting wrapper that aborts immediately when [maxBytes] is exceeded,
 * preventing infinite streams or deceitful `Content-Length` headers from exhausting RAM.
 */
class CountingInputStream(
    delegate: InputStream,
    private val maxBytes: Long
) : FilterInputStream(delegate) {
    var totalBytesRead: Long = 0L
        private set

    override fun read(): Int {
        val b = super.read()
        if (b != -1) {
            totalBytesRead++
            checkQuota()
        }
        return b
    }

    override fun read(b: ByteArray, off: Int, len: Int): Int {
        val n = super.read(b, off, len)
        if (n > 0) {
            totalBytesRead += n
            checkQuota()
        }
        return n
    }

    private fun checkQuota() {
        if (totalBytesRead > maxBytes) {
            throw PayloadTooLargeException(maxBytes = maxBytes, actualBytes = totalBytesRead)
        }
    }
}

/**
 * Anti-Malware Asset Payload Validator (Section 6.4, Threat T2 Mitigation, Quality Gate #6 `MagicBytesAndMalwareTest`).
 *
 * Enforces:
 * 1. Streaming Size Enforcement via [CountingInputStream] (15 MB general, 25 MB GLB/HDR/3D).
 * 2. Hard rejection of executable/archive malware signatures:
 *    - Windows PE/EXE/DLL (`4D 5A` / `MZ`)
 *    - Linux/Android ELF (`7F 45 4C 46` / `\x7FELF`)
 *    - Android Dalvik DEX (`64 65 78 0A` / `dex\n`)
 *    - APK / ZIP archive (`50 4B 03 04` / `PK\x03\x04`)
 *    - Java Class / Mach-O (`CA FE BA BE`)
 *    - Shell script shebang (`23 21` / `#!`)
 *    - HTML masquerading as binary media/font/3D (`<!DOCTYPE html`, `<html`, `<script`).
 * 3. True binary Magic Bytes & Deep Structural Validation:
 *    - PNG/JPEG/WebP header parsing + anti-decompression-bomb pixel cap (`MAX_IMAGE_PIXELS` = 32 MP, max dimension 8192 px).
 *    - WOFF2 (`77 4F 46 32`), TTF (`00 01 00 00` or `true`), OTF (`OTTO`).
 *    - GLB (`67 6C 54 46`, v2, header length == actual file size, JSON chunk URI & `extensionsRequired` validation).
 *    - HDR (`#?RADIANCE` or `#?RGBE`, header resolution line parsing + pixel cap).
 */
object AssetPayloadValidator {
    const val MAX_GENERAL_ASSET_BYTES = 15L * 1024L * 1024L // 15 MB
    const val MAX_3D_OR_HDR_ASSET_BYTES = 25L * 1024L * 1024L // 25 MB
    const val MAX_VIDEO_ASSET_BYTES = 50L * 1024L * 1024L // 50 MB
    const val MAX_LOTTIE_BYTES = 5L * 1024L * 1024L // 5 MB
    const val MAX_API_JSON_BYTES = 5L * 1024L * 1024L // 5 MB

    const val MAX_IMAGE_DIMENSION_PX = 8192
    const val MAX_IMAGE_PIXELS = 33_554_432L // 32 Megapixels (e.g. 8192 x 4096)

    private val ALLOWED_GLTF_EXTENSIONS = setOf(
        "KHR_materials_pbrSpecularGlossiness",
        "KHR_materials_unlit",
        "KHR_materials_clearcoat",
        "KHR_materials_transmission",
        "KHR_materials_ior",
        "KHR_materials_specular",
        "KHR_materials_sheen",
        "KHR_materials_emissive_strength",
        "KHR_texture_transform",
        "KHR_lights_punctual"
    )

    /**
     * Reads an [InputStream] through [CountingInputStream] up to [expected.maxBytes],
     * disallowing oversize streams without full memory allocation.
     */
    fun readBoundedBytes(input: InputStream, maxBytes: Long): ByteArray {
        val counting = CountingInputStream(input, maxBytes)
        val out = ByteArrayOutputStream(minOf(maxBytes, 64 * 1024L).toInt())
        val buffer = ByteArray(16 * 1024)
        while (true) {
            val read = counting.read(buffer)
            if (read == -1) break
            out.write(buffer, 0, read)
        }
        val bytes = out.toByteArray()
        if (bytes.isEmpty()) {
            throw MaliciousPayloadException("Payload aset kosong (0 byte) ditolak.")
        }
        return bytes
    }

    /**
     * Validates a byte array against malware signatures, magic bytes, and structural constraints.
     */
    fun validateBytes(bytes: ByteArray, expected: ExpectedAssetFormat): ValidatedPayloadResult {
        if (bytes.isEmpty()) {
            throw MaliciousPayloadException("Payload aset kosong (0 byte) ditolak.")
        }
        if (bytes.size.toLong() > expected.maxBytes) {
            throw PayloadTooLargeException("Ukuran payload (${bytes.size} byte) melebihi batas ${expected.maxBytes} byte.")
        }

        // Step 1: Unconditional anti-malware binary signature check
        rejectMalwareSignatures(bytes, expected)

        // Step 2: Format-specific magic bytes & deep structural validation
        return when (expected) {
            ExpectedAssetFormat.PNG -> validatePng(bytes)
            ExpectedAssetFormat.JPEG -> validateJpeg(bytes)
            ExpectedAssetFormat.WEBP -> validateWebp(bytes)
            ExpectedAssetFormat.ANY_RASTER_IMAGE -> {
                when {
                    hasPrefix(bytes, 0x89, 0x50, 0x4E, 0x47) -> validatePng(bytes)
                    hasPrefix(bytes, 0xFF, 0xD8, 0xFF) -> validateJpeg(bytes)
                    isWebpHeader(bytes) -> validateWebp(bytes)
                    else -> throw MaliciousPayloadException("Magic bytes gambar tidak cocok dengan PNG, JPEG, atau WebP.")
                }
            }
            ExpectedAssetFormat.WOFF2 -> validateWoff2(bytes)
            ExpectedAssetFormat.TTF -> validateTtf(bytes)
            ExpectedAssetFormat.OTF -> validateOtf(bytes)
            ExpectedAssetFormat.ANY_FONT -> {
                when {
                    hasPrefix(bytes, 0x77, 0x4F, 0x46, 0x32) -> validateWoff2(bytes)
                    hasPrefix(bytes, 0x00, 0x01, 0x00, 0x00) || hasPrefix(bytes, 0x74, 0x72, 0x75, 0x65) -> validateTtf(bytes)
                    hasPrefix(bytes, 0x4F, 0x54, 0x54, 0x4F) -> validateOtf(bytes)
                    else -> throw MaliciousPayloadException("Magic bytes font tidak valid (bukan WOFF2, TTF, atau OTF).")
                }
            }
            ExpectedAssetFormat.GLB -> validateGlb(bytes)
            ExpectedAssetFormat.GLTF_JSON -> validateGltfJson(bytes)
            ExpectedAssetFormat.GLTF_BIN -> ValidatedPayloadResult("bin", bytes.size.toLong())
            ExpectedAssetFormat.HDR -> validateHdr(bytes)
            ExpectedAssetFormat.SVG -> {
                val sanitized = SvgSanitizer.sanitize(String(bytes, StandardCharsets.UTF_8))
                ValidatedPayloadResult("svg", sanitized.toByteArray(StandardCharsets.UTF_8).size.toLong())
            }
            ExpectedAssetFormat.MP4_VIDEO -> validateMp4(bytes)
            ExpectedAssetFormat.WAV_AUDIO -> validateWavAudio(bytes)
            ExpectedAssetFormat.MP3_AUDIO -> validateMp3Audio(bytes)
            ExpectedAssetFormat.M4A_AUDIO -> validateM4aAudio(bytes)
            ExpectedAssetFormat.LOTTIE_JSON -> {
                LottieSanitizer.validateAndSanitize(String(bytes, StandardCharsets.UTF_8))
                ValidatedPayloadResult("json", bytes.size.toLong())
            }
            ExpectedAssetFormat.API_JSON -> {
                val text = String(bytes, StandardCharsets.UTF_8).trim()
                if (!text.startsWith("{") && !text.startsWith("[")) {
                    throw MaliciousPayloadException("Payload API bukan dokumen JSON valid.")
                }
                ValidatedPayloadResult("json", bytes.size.toLong())
            }
        }
    }

    private fun rejectMalwareSignatures(bytes: ByteArray, expected: ExpectedAssetFormat) {
        // Windows PE / EXE / DLL: 4D 5A ("MZ")
        if (hasPrefix(bytes, 0x4D, 0x5A)) {
            throw MaliciousPayloadException("Malware Signature Terdeteksi: Windows Executable (MZ / 4D 5A) ditolak keras!")
        }
        // ELF binary: 7F 45 4C 46 ("\x7FELF")
        if (hasPrefix(bytes, 0x7F, 0x45, 0x4C, 0x46)) {
            throw MaliciousPayloadException("Malware Signature Terdeteksi: ELF Binary (7F 45 4C 46) ditolak keras!")
        }
        // Android Dalvik DEX: 64 65 78 0A ("dex\n")
        if (hasPrefix(bytes, 0x64, 0x65, 0x78, 0x0A)) {
            throw MaliciousPayloadException("Malware Signature Terdeteksi: Android DEX Bytecode (64 65 78 0A) ditolak keras!")
        }
        // APK / ZIP / JAR archive: 50 4B 03 04 ("PK\x03\x04")
        if (hasPrefix(bytes, 0x50, 0x4B, 0x03, 0x04)) {
            throw MaliciousPayloadException("Malware Signature Terdeteksi: Arsip APK/ZIP (50 4B 03 04) ditolak keras!")
        }
        // Java Class / Mach-O Fat Binary: CA FE BA BE
        if (hasPrefix(bytes, 0xCA, 0xFE, 0xBA, 0xBE)) {
            throw MaliciousPayloadException("Malware Signature Terdeteksi: Java Class / Mach-O Binary (CA FE BA BE) ditolak keras!")
        }
        // Shell Script Shebang: 23 21 ("#!")
        if (hasPrefix(bytes, 0x23, 0x21)) {
            throw MaliciousPayloadException("Malware Signature Terdeteksi: Shell Script (#!) ditolak keras!")
        }

        // Check for HTML / Script masquerading as media, font, or 3D file
        val headText = String(bytes, 0, minOf(bytes.size, 256), StandardCharsets.UTF_8).trimStart().lowercase()
        if (expected != ExpectedAssetFormat.SVG) {
            if (headText.startsWith("<!doctype html") ||
                headText.startsWith("<html") ||
                headText.startsWith("<script") ||
                headText.startsWith("<head") ||
                headText.startsWith("<body")
            ) {
                throw MaliciousPayloadException("Payload HTML/Script berkedok aset ${expected.name} ditolak keras!")
            }
        }
    }

    private fun validatePng(bytes: ByteArray): ValidatedPayloadResult {
        // PNG Signature: 89 50 4E 47 0D 0A 1A 0A + IHDR chunk (minimum 24 bytes)
        if (bytes.size < 24 || !hasPrefix(bytes, 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)) {
            throw MaliciousPayloadException("Magic bytes PNG (89 50 4E 47) tidak valid.")
        }
        // Verify IHDR chunk tag at bytes 12..15 ('I', 'H', 'D', 'R')
        if (bytes[12] != 'I'.code.toByte() || bytes[13] != 'H'.code.toByte() ||
            bytes[14] != 'D'.code.toByte() || bytes[15] != 'R'.code.toByte()
        ) {
            throw MaliciousPayloadException("Struktur header PNG IHDR korup.")
        }
        val buf = ByteBuffer.wrap(bytes, 16, 8).order(ByteOrder.BIG_ENDIAN)
        val width = buf.int
        val height = buf.int
        validateImageDimensions("PNG", width, height)
        return ValidatedPayloadResult("png", bytes.size.toLong(), width, height)
    }

    private fun validateJpeg(bytes: ByteArray): ValidatedPayloadResult {
        if (bytes.size < 4 || !hasPrefix(bytes, 0xFF, 0xD8, 0xFF)) {
            throw MaliciousPayloadException("Magic bytes JPEG (FF D8 FF) tidak valid.")
        }
        // Parse JPEG SOF markers (FF C0 .. FF CF except C4, C8, CC) to validate dimensions
        var offset = 2
        var width = 0
        var height = 0
        while (offset + 4 < bytes.size) {
            if ((bytes[offset].toInt() and 0xFF) != 0xFF) {
                offset++
                continue
            }
            var marker = bytes[offset + 1].toInt() and 0xFF
            while (marker == 0xFF && offset + 2 < bytes.size) {
                offset++
                marker = bytes[offset + 1].toInt() and 0xFF
            }
            if (marker == 0xD9 || marker == 0xDA) break // EOI or SOS
            if (marker == 0xD8 || marker == 0x01 || marker in 0xD0..0xD7) {
                offset += 2
                continue
            }
            if (offset + 4 > bytes.size) break
            val segLen = ((bytes[offset + 2].toInt() and 0xFF) shl 8) or (bytes[offset + 3].toInt() and 0xFF)
            if (segLen < 2 || offset + 2 + segLen > bytes.size) break
            if (marker in 0xC0..0xCF && marker != 0xC4 && marker != 0xC8 && marker != 0xCC) {
                if (offset + 9 <= bytes.size) {
                    height = ((bytes[offset + 5].toInt() and 0xFF) shl 8) or (bytes[offset + 6].toInt() and 0xFF)
                    width = ((bytes[offset + 7].toInt() and 0xFF) shl 8) or (bytes[offset + 8].toInt() and 0xFF)
                    break
                }
            }
            offset += 2 + segLen
        }
        if (width <= 0 || height <= 0) {
            throw MaliciousPayloadException("Header dimensi SOF pada file JPEG tidak ditemukan atau korup.")
        }
        validateImageDimensions("JPEG", width, height)
        return ValidatedPayloadResult("jpg", bytes.size.toLong(), width, height)
    }

    private fun isWebpHeader(bytes: ByteArray): Boolean {
        return bytes.size >= 16 &&
            hasPrefix(bytes, 0x52, 0x49, 0x46, 0x46) && // "RIFF"
            bytes[8] == 'W'.code.toByte() &&
            bytes[9] == 'E'.code.toByte() &&
            bytes[10] == 'B'.code.toByte() &&
            bytes[11] == 'P'.code.toByte()
    }

    private fun validateWebp(bytes: ByteArray): ValidatedPayloadResult {
        if (bytes.size < 30 || !isWebpHeader(bytes)) {
            throw MaliciousPayloadException("Magic bytes WebP (RIFF....WEBP) tidak valid.")
        }
        val chunkTag = String(bytes, 12, 4, StandardCharsets.US_ASCII)
        var width = 0
        var height = 0
        when (chunkTag) {
            "VP8 " -> {
                // Keyframe start code 9D 01 2A at bytes 23..25
                if ((bytes[23].toInt() and 0xFF) == 0x9D &&
                    (bytes[24].toInt() and 0xFF) == 0x01 &&
                    (bytes[25].toInt() and 0xFF) == 0x2A
                ) {
                    val rawW = (bytes[26].toInt() and 0xFF) or ((bytes[27].toInt() and 0xFF) shl 8)
                    val rawH = (bytes[28].toInt() and 0xFF) or ((bytes[29].toInt() and 0xFF) shl 8)
                    width = rawW and 0x3FFF
                    height = rawH and 0x3FFF
                }
            }
            "VP8L" -> {
                if ((bytes[20].toInt() and 0xFF) == 0x2F) {
                    val b0 = bytes[21].toInt() and 0xFF
                    val b1 = bytes[22].toInt() and 0xFF
                    val b2 = bytes[23].toInt() and 0xFF
                    val b3 = bytes[24].toInt() and 0xFF
                    val bits = b0 or (b1 shl 8) or (b2 shl 16) or (b3 shl 24)
                    width = (bits and 0x3FFF) + 1
                    height = ((bits ushr 14) and 0x3FFF) + 1
                }
            }
            "VP8X" -> {
                val wMinus1 = (bytes[24].toInt() and 0xFF) or
                    ((bytes[25].toInt() and 0xFF) shl 8) or
                    ((bytes[26].toInt() and 0xFF) shl 16)
                val hMinus1 = (bytes[27].toInt() and 0xFF) or
                    ((bytes[28].toInt() and 0xFF) shl 8) or
                    ((bytes[29].toInt() and 0xFF) shl 16)
                width = wMinus1 + 1
                height = hMinus1 + 1
            }
            else -> throw MaliciousPayloadException("Chunk sub-format WebP '$chunkTag' tidak dikenali.")
        }
        if (width <= 0 || height <= 0) {
            throw MaliciousPayloadException("Dimensi header WebP tidak valid.")
        }
        validateImageDimensions("WebP", width, height)
        return ValidatedPayloadResult("webp", bytes.size.toLong(), width, height)
    }

    private fun validateImageDimensions(formatName: String, width: Int, height: Int) {
        if (width <= 0 || height <= 0) {
            throw MaliciousPayloadException("Dimensi gambar $formatName tidak valid (${width}x${height}).")
        }
        val totalPixels = width.toLong() * height.toLong()
        if (width > MAX_IMAGE_DIMENSION_PX || height > MAX_IMAGE_DIMENSION_PX || totalPixels > MAX_IMAGE_PIXELS) {
            throw MaliciousPayloadException(
                "Decompression Bomb Terdeteksi pada $formatName: dimensi ${width}x${height} ($totalPixels piksel) melebihi batas keamanan (${MAX_IMAGE_DIMENSION_PX}px / $MAX_IMAGE_PIXELS piksel)."
            )
        }
    }

    private fun validateWoff2(bytes: ByteArray): ValidatedPayloadResult {
        if (bytes.size < 48 || !hasPrefix(bytes, 0x77, 0x4F, 0x46, 0x32)) {
            throw MaliciousPayloadException("Magic bytes WOFF2 (77 4F 46 32 / wOF2) tidak valid.")
        }
        return ValidatedPayloadResult("woff2", bytes.size.toLong())
    }

    private fun validateTtf(bytes: ByteArray): ValidatedPayloadResult {
        val isStdTtf = hasPrefix(bytes, 0x00, 0x01, 0x00, 0x00)
        val isAppleTrue = hasPrefix(bytes, 0x74, 0x72, 0x75, 0x65)
        if (bytes.size < 12 || (!isStdTtf && !isAppleTrue)) {
            throw MaliciousPayloadException("Magic bytes TTF (00 01 00 00 / true) tidak valid.")
        }
        return ValidatedPayloadResult("ttf", bytes.size.toLong())
    }

    private fun validateOtf(bytes: ByteArray): ValidatedPayloadResult {
        if (bytes.size < 12 || !hasPrefix(bytes, 0x4F, 0x54, 0x54, 0x4F)) {
            throw MaliciousPayloadException("Magic bytes OTF (4F 54 54 4F / OTTO) tidak valid.")
        }
        return ValidatedPayloadResult("otf", bytes.size.toLong())
    }

    private fun validateGlb(bytes: ByteArray): ValidatedPayloadResult {
        // GLB Header: 12 bytes [magic "glTF" (0x46546C67 LE), version (2), totalLength] + 8-byte Chunk 0 header
        if (bytes.size < 20 || !hasPrefix(bytes, 0x67, 0x6C, 0x54, 0x46)) {
            throw MaliciousPayloadException("Magic bytes GLB (67 6C 54 46 / glTF) tidak valid.")
        }
        val headerBuf = ByteBuffer.wrap(bytes, 0, 20).order(ByteOrder.LITTLE_ENDIAN)
        headerBuf.int // magic
        val version = headerBuf.int
        val declaredTotalLength = headerBuf.int
        val chunk0Length = headerBuf.int
        val chunk0Type = headerBuf.int

        if (version != 2) {
            throw MaliciousPayloadException("Versi GLB tidak didukung (diharapkan v2, ditemukan v$version).")
        }
        if (declaredTotalLength != bytes.size) {
            throw MaliciousPayloadException(
                "Panjang header GLB ($declaredTotalLength byte) tidak cocok dengan ukuran file aktual (${bytes.size} byte)."
            )
        }
        // Chunk 0 must be JSON (0x4E4F534A == "JSON" in little-endian)
        if (chunk0Type != 0x4E4F534A) {
            throw MaliciousPayloadException("Chunk pertama GLB bukan JSON (0x4E4F534A).")
        }
        if (chunk0Length <= 0 || 20L + chunk0Length.toLong() > bytes.size.toLong()) {
            throw MaliciousPayloadException("Panjang chunk JSON GLB ($chunk0Length) melebihi ukuran file.")
        }
        val jsonText = String(bytes, 20, chunk0Length, StandardCharsets.UTF_8)
        validateGltfJsonStructure(jsonText, allowRelativeFileUris = false)
        return ValidatedPayloadResult("glb", bytes.size.toLong())
    }

    private fun validateGltfJson(bytes: ByteArray): ValidatedPayloadResult {
        val jsonText = String(bytes, StandardCharsets.UTF_8)
        validateGltfJsonStructure(jsonText, allowRelativeFileUris = true)
        return ValidatedPayloadResult("gltf", bytes.size.toLong())
    }

    private fun validateGltfJsonStructure(jsonText: String, allowRelativeFileUris: Boolean) {
        val root = try {
            JSONObject(jsonText)
        } catch (e: Exception) {
            throw MaliciousPayloadException("Struktur JSON di dalam GLB/GLTF tidak valid: ${e.message}")
        }
        val assetObj = root.optJSONObject("asset")
            ?: throw MaliciousPayloadException("Dokumen glTF tidak memiliki objek 'asset'.")
        val version = assetObj.optString("version", "")
        if (!version.startsWith("2.")) {
            throw MaliciousPayloadException("Versi spesifikasi glTF '$version' tidak didukung (wajib 2.x).")
        }

        // Reject unsupported extensionsRequired (e.g. unbundled Draco/Meshopt WASM decoders)
        val extReq = root.optJSONArray("extensionsRequired")
        if (extReq != null) {
            for (i in 0 until extReq.length()) {
                val extName = extReq.optString(i, "")
                if (extName.isNotEmpty() && extName !in ALLOWED_GLTF_EXTENSIONS) {
                    throw MaliciousPayloadException(
                        "Model glTF mewajibkan ekstensi '$extName' yang tidak terbundel di sandbox offline."
                    )
                }
            }
        }

        // Inspect buffers and images for external or unsafe URIs
        for (arrayName in listOf("buffers", "images")) {
            val arr = root.optJSONArray(arrayName) ?: continue
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                if (!item.has("uri") || item.isNull("uri")) continue
                val uri = item.optString("uri", "").trim()
                if (uri.isEmpty()) continue
                val lower = uri.lowercase()
                if (lower.startsWith("http://") ||
                    lower.startsWith("https://") ||
                    lower.startsWith("//") ||
                    lower.startsWith("ftp:") ||
                    lower.startsWith("file:") ||
                    lower.startsWith("javascript:") ||
                    lower.startsWith("data:text/html") ||
                    lower.startsWith("data:image/svg")
                ) {
                    throw MaliciousPayloadException("GLB/GLTF mengandung URI eksternal atau berbahaya di '$arrayName': $uri")
                }
                if (uri.contains("..") || uri.startsWith("/") || uri.contains('\\') || lower.contains("%2e")) {
                    throw MaliciousPayloadException("GLB/GLTF mengandung URI path traversal di '$arrayName': $uri")
                }
                if (!allowRelativeFileUris && !lower.startsWith("data:application/octet-stream") &&
                    !lower.startsWith("data:image/png") && !lower.startsWith("data:image/jpeg") &&
                    !lower.startsWith("data:image/webp")
                ) {
                    throw MaliciousPayloadException("File GLB tunggal tidak boleh mereferensikan file URI eksternal: $uri")
                }
            }
        }
    }

    private fun validateHdr(bytes: ByteArray): ValidatedPayloadResult {
        val headerWindow = String(bytes, 0, minOf(bytes.size, 2048), StandardCharsets.US_ASCII)
        if (!headerWindow.startsWith("#?RADIANCE") && !headerWindow.startsWith("#?RGBE")) {
            throw MaliciousPayloadException("Magic bytes Radiance HDR (#?RADIANCE atau #?RGBE) tidak valid.")
        }
        val resRegex = Regex("""[-+][XY]\s+(\d+)\s+[-+][XY]\s+(\d+)""")
        val match = resRegex.find(headerWindow)
            ?: throw MaliciousPayloadException("Header resolusi Radiance HDR (-Y <h> +X <w>) tidak ditemukan.")
        val dimA = match.groupValues[1].toIntOrNull() ?: 0
        val dimB = match.groupValues[2].toIntOrNull() ?: 0
        if (dimA <= 0 || dimB <= 0 || dimA > MAX_IMAGE_DIMENSION_PX || dimB > MAX_IMAGE_DIMENSION_PX ||
            dimA.toLong() * dimB.toLong() > MAX_IMAGE_PIXELS
        ) {
            throw MaliciousPayloadException(
                "Resolusi HDR (${dimA}x${dimB}) tidak valid atau melebihi batas maksimum (${MAX_IMAGE_DIMENSION_PX}px)."
            )
        }
        return ValidatedPayloadResult("hdr", bytes.size.toLong(), dimB, dimA)
    }

    private fun validateMp4(bytes: ByteArray): ValidatedPayloadResult {
        // ISO Base Media File Format (MP4): [4-byte BE boxSize >= 12]['f','t','y','p'][4-byte majorBrand]...
        if (bytes.size < 16) {
            throw MaliciousPayloadException("Payload MP4 terlalu kecil (< 16 byte).")
        }
        val boxSize = ByteBuffer.wrap(bytes, 0, 4).order(ByteOrder.BIG_ENDIAN).int
        if (boxSize < 12 || boxSize > bytes.size) {
            throw MaliciousPayloadException("Header box size MP4 ftyp tidak valid ($boxSize).")
        }
        if (bytes[4] != 'f'.code.toByte() ||
            bytes[5] != 't'.code.toByte() ||
            bytes[6] != 'y'.code.toByte() ||
            bytes[7] != 'p'.code.toByte()
        ) {
            throw MaliciousPayloadException("Magic bytes MP4 (ftyp box) tidak ditemukan.")
        }
        val majorBrand = String(bytes, 8, 4, StandardCharsets.US_ASCII)
        val allowedBrands = setOf("isom", "iso2", "mp41", "mp42", "avc1", "M4V ", "qt  ", "dash", "msnv")
        if (majorBrand !in allowedBrands) {
            throw MaliciousPayloadException("Major brand MP4 '$majorBrand' tidak dikenali atau tidak didukung.")
        }
        return ValidatedPayloadResult("mp4", bytes.size.toLong())
    }

    private fun validateWavAudio(bytes: ByteArray): ValidatedPayloadResult {
        if (bytes.size < 44) {
            throw MaliciousPayloadException("Payload WAV terlalu kecil (< 44 byte).")
        }
        val riff = String(bytes, 0, 4, StandardCharsets.US_ASCII)
        val wave = String(bytes, 8, 4, StandardCharsets.US_ASCII)
        if (riff != "RIFF" || wave != "WAVE") {
            throw MaliciousPayloadException("Magic bytes WAV (RIFF...WAVE) tidak valid.")
        }
        return ValidatedPayloadResult("wav", bytes.size.toLong())
    }

    private fun validateMp3Audio(bytes: ByteArray): ValidatedPayloadResult {
        if (bytes.size < 4) {
            throw MaliciousPayloadException("Payload MP3 terlalu kecil.")
        }
        val isId3 = bytes[0] == 'I'.code.toByte() && bytes[1] == 'D'.code.toByte() && bytes[2] == '3'.code.toByte()
        val b0 = bytes[0].toInt() and 0xFF
        val b1 = bytes[1].toInt() and 0xFF
        val isMpegSync = b0 == 0xFF && (b1 and 0xE0) == 0xE0
        if (!isId3 && !isMpegSync) {
            throw MaliciousPayloadException("Magic bytes MP3 (ID3 atau MPEG frame sync) tidak ditemukan.")
        }
        return ValidatedPayloadResult("mp3", bytes.size.toLong())
    }

    private fun validateM4aAudio(bytes: ByteArray): ValidatedPayloadResult {
        if (bytes.size < 16) {
            throw MaliciousPayloadException("Payload M4A terlalu kecil (< 16 byte).")
        }
        val boxSize = ByteBuffer.wrap(bytes, 0, 4).order(ByteOrder.BIG_ENDIAN).int
        if (boxSize < 12 || boxSize > bytes.size) {
            throw MaliciousPayloadException("Header box size M4A ftyp tidak valid ($boxSize).")
        }
        val boxType = String(bytes, 4, 4, StandardCharsets.US_ASCII)
        if (boxType != "ftyp") {
            throw MaliciousPayloadException("Magic bytes M4A (ftyp box) tidak ditemukan.")
        }
        val majorBrand = String(bytes, 8, 4, StandardCharsets.US_ASCII)
        val allowed = setOf("M4A ", "M4B ", "mp42", "isom", "iso2", "qt  ", "dash")
        if (majorBrand !in allowed) {
            throw MaliciousPayloadException("Major brand M4A '$majorBrand' tidak dikenali atau tidak didukung.")
        }
        return ValidatedPayloadResult("m4a", bytes.size.toLong())
    }

    private fun hasPrefix(bytes: ByteArray, vararg expected: Int): Boolean {
        if (bytes.size < expected.size) return false
        for (i in expected.indices) {
            if ((bytes[i].toInt() and 0xFF) != (expected[i] and 0xFF)) {
                return false
            }
        }
        return true
    }
}
