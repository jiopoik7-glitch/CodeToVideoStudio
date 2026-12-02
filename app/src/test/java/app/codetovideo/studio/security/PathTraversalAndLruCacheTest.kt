package app.codetovideo.studio.security

import app.codetovideo.studio.net.AssetLockEntry
import app.codetovideo.studio.net.ProjectAssetLock
import app.codetovideo.studio.net.VaultCacheManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.nio.file.Files

/**
 * Mandatory Security Quality Gate #8:
 * Verifies:
 * - Canonical Path Traversal Rejection (`../../shared_prefs/secrets.xml`, `%2e%2e`, null bytes)
 * - Orphan `*.part*` file cleanup on startup
 * - Self-healing recovery when `vault_index.json` is corrupted
 * - Smart LRU Cache eviction under quota pressure while protecting active `ProjectAssetLock` entries
 * - On-read SHA-256 verification (purging tampered cache files immediately)
 */
class PathTraversalAndLruCacheTest {

    private val sampleSvgTemplate = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h%dv24H0z"/></svg>"""

    @Test
    fun blocksAllPathTraversalPayloadsInVaultCacheManager() {
        val tempDir = Files.createTempDirectory("vault_traversal_test").toFile()
        val vault = VaultCacheManager(tempDir)
        try {
            val attackPaths = listOf(
                "../secrets.xml",
                "../../shared_prefs/ctv_secure_key_vault_v9.xml",
                "bundle/../../outside.txt",
                "/etc/passwd",
                "valid.svg\u0000.png",
                "..\\..\\win.ini"
            )
            for (attack in attackPaths) {
                assertNull("getVerifiedFile must return null for traversal path: $attack", vault.getVerifiedFile(attack))
                try {
                    vault.resolveSafeVaultFileOrThrow(attack)
                    fail("Expected SecurityException for traversal path: $attack")
                } catch (_: SecurityException) {
                    // Expected
                }
            }
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun cleansUpOrphanPartFilesOnStartupAndSelfHealsCorruptedVaultIndex() {
        val tempDir = Files.createTempDirectory("vault_selfheal_test").toFile()
        try {
            // Create an orphan .part file
            val orphanPart = File(tempDir, "deadbeef.hdr.part.12345")
            orphanPart.writeText("partial download")
            assertTrue(orphanPart.exists())

            val vault1 = VaultCacheManager(tempDir)
            assertFalse("Orphan .part file must be swept on init", orphanPart.exists())

            // Store a valid SVG asset
            val svgBytes = sampleSvgTemplate.format(10).toByteArray(Charsets.UTF_8)
            val entry = vault1.putValidatedAsset(
                url = "https://api.iconify.design/lucide/star.svg",
                rawBytes = svgBytes,
                expectedFormat = ExpectedAssetFormat.SVG
            )
            assertNotNull(vault1.getVerifiedFile(entry.vaultRelativePath, entry.contentSha256))

            // Corrupt vault_index.json intentionally
            val indexFile = File(tempDir, "vault_index.json")
            indexFile.writeText("{CORRUPTED_JSON_NOT_VALID[[[")

            // Re-instantiate VaultCacheManager -> must self-heal without throwing and recover the on-disk asset
            val vault2 = VaultCacheManager(tempDir)
            val recoveredFile = vault2.getVerifiedFile(entry.vaultRelativePath, entry.contentSha256)
            assertNotNull("VaultCacheManager must self-heal and recover valid on-disk files", recoveredFile)
            assertEquals(1, vault2.getStats().fileCount)
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun smartLruEviction_evictsOldestUnpinnedAssetsAndProtectsProjectAssetLock() {
        val tempDir = Files.createTempDirectory("vault_lru_test").toFile()
        try {
            val svg1 = sampleSvgTemplate.format(11).toByteArray(Charsets.UTF_8)
            val svg2 = sampleSvgTemplate.format(22).toByteArray(Charsets.UTF_8)
            val svg3 = sampleSvgTemplate.format(33).toByteArray(Charsets.UTF_8)

            // Measure sanitized size of one SVG and set quota to hold at most 2 SVGs
            val probeVault = VaultCacheManager(tempDir)
            val e1 = probeVault.putValidatedAsset(
                url = "https://api.iconify.design/lucide/icon1.svg",
                rawBytes = svg1,
                expectedFormat = ExpectedAssetFormat.SVG,
                clockMs = 1_000L
            )
            val singleSize = e1.sizeBytes
            val tightQuota = singleSize * 2 + 10L

            val vault = VaultCacheManager(tempDir, maxQuotaBytes = tightQuota)
            val entry1 = vault.putValidatedAsset(
                url = "https://api.iconify.design/lucide/icon1.svg",
                rawBytes = svg1,
                expectedFormat = ExpectedAssetFormat.SVG,
                clockMs = 1_000L
            )
            val entry2 = vault.putValidatedAsset(
                url = "https://api.iconify.design/lucide/icon2.svg",
                rawBytes = svg2,
                expectedFormat = ExpectedAssetFormat.SVG,
                clockMs = 2_000L
            )

            // Pin entry1 (the oldest one!) in ProjectAssetLock
            val assetLock = ProjectAssetLock(
                entries = mapOf(
                    "icon1" to AssetLockEntry(
                        logicalKey = "icon1",
                        contentSha256 = entry1.contentSha256,
                        vaultRelativePath = entry1.vaultRelativePath,
                        provider = "iconify",
                        validatedSourceUrl = entry1.normalizedUrl,
                        assetType = "icon",
                        sizeBytes = entry1.sizeBytes,
                        license = "MIT"
                    )
                )
            )

            // Insert entry3 with assetLock active -> entry1 is pinned so entry2 MUST be evicted instead!
            val entry3 = vault.putValidatedAsset(
                url = "https://api.iconify.design/lucide/icon3.svg",
                rawBytes = svg3,
                expectedFormat = ExpectedAssetFormat.SVG,
                pinnedAssetLock = assetLock,
                clockMs = 3_000L
            )

            assertNotNull(
                "Pinned entry1 in ProjectAssetLock must NOT be evicted",
                vault.getVerifiedFile(entry1.vaultRelativePath, entry1.contentSha256)
            )
            assertNull(
                "Unpinned entry2 must be evicted to respect maxQuotaBytes",
                vault.getVerifiedFile(entry2.vaultRelativePath, entry2.contentSha256)
            )
            assertNotNull(
                "Newly added entry3 must exist in vault",
                vault.getVerifiedFile(entry3.vaultRelativePath, entry3.contentSha256)
            )
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun tamperedFileOnDisk_isDetectedBySha256AndPurgedOnRead() {
        val tempDir = Files.createTempDirectory("vault_tamper_test").toFile()
        val vault = VaultCacheManager(tempDir)
        try {
            val svgBytes = sampleSvgTemplate.format(99).toByteArray(Charsets.UTF_8)
            val entry = vault.putValidatedAsset(
                url = "https://api.iconify.design/lucide/shield.svg",
                rawBytes = svgBytes,
                expectedFormat = ExpectedAssetFormat.SVG
            )
            val fileOnDisk = File(tempDir, entry.vaultRelativePath)
            assertTrue(fileOnDisk.exists())

            // Tamper with the file on disk
            fileOnDisk.writeText("<svg>TAMPERED</svg>")

            val verified = vault.getVerifiedFile(entry.vaultRelativePath, entry.contentSha256)
            assertNull("Tampered file failing SHA-256 verification must return null", verified)
            assertFalse("Tampered file must be purged from disk immediately", fileOnDisk.exists())
        } finally {
            tempDir.deleteRecursively()
        }
    }
}
