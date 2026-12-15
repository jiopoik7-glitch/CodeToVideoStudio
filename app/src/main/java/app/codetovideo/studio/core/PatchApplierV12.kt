package app.codetovideo.studio.core

import app.codetovideo.studio.render.WebViewSandboxPolicy
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.UUID

/**
 * CodeToVideo Studio v12.0 (Phase 5) — AI Smart Diff / Patch Applier (Section 7)
 * & Persistent Revision-Checked Undo/Redo Engine (Section 8).
 *
 * Security & Correctness Guarantees:
 * - Zero execution of untrusted patch content during preview or validation.
 * - Strict project-root confinement with symlink real-path escape rejection.
 * - Three-stage protocol: STAGE A (VALIDATE) -> STAGE B (PREVIEW, zero writes) -> STAGE C (APPLY, explicit approval).
 * - Optimistic concurrency via live SHA-256 & projectRevision re-check immediately before apply.
 * - Single-file atomic replacement (`tmp` + `fd.sync()` + hash verify + backup + atomic rename).
 * - Multi-file transaction journal (`transactions/<txId>.json`) with crash rollback & startup recovery.
 */
enum class PatchFormatV12(val wireName: String) {
    UNIFIED_DIFF("UNIFIED_DIFF"),
    TARGETED_SCENE_UPDATE("TARGETED_SCENE_UPDATE"),
    JSON_PATCH("JSON_PATCH")
}

sealed class PatchInputV12 {
    data class UnifiedDiff(
        val targetPath: String,
        val diffText: String,
        val expectedBaseSha256: String? = null,
        val expectedBaseRevision: Int? = null
    ) : PatchInputV12()

    data class TargetedSceneUpdate(
        val targetPath: String,
        val replacementContent: String,
        val expectedBaseSha256: String,
        val expectedBaseRevision: Int? = null
    ) : PatchInputV12()

    data class JsonPatch(
        val targetPath: String,
        val operationsJson: String,
        val expectedBaseSha256: String? = null,
        val expectedBaseRevision: Int? = null
    ) : PatchInputV12()
}

enum class DiffLineKind { CONTEXT, ADDED, REMOVED }

data class DiffLineV12(
    val kind: DiffLineKind,
    val oldLineNumber: Int?,
    val newLineNumber: Int?,
    val text: String
)

data class PatchPreviewResultV12(
    val ok: Boolean,
    val format: PatchFormatV12,
    val projectId: String,
    val targetPath: String,
    val baseRevision: Int,
    val currentSha256: String,
    val proposedSha256: String,
    val proposedContent: String?,
    val diffLines: List<DiffLineV12>,
    val addedLineCount: Int,
    val removedLineCount: Int,
    val affectedModules: List<String>,
    val warnings: List<String> = emptyList(),
    val errors: List<String> = emptyList()
)

data class PatchApplyResultV12(
    val ok: Boolean,
    val projectId: String,
    val transactionId: String? = null,
    val operationId: String? = null,
    val previousRevision: Int,
    val newRevision: Int,
    val affectedPaths: List<String> = emptyList(),
    val errorCode: String? = null,
    val errorMessage: String? = null
)

data class TransactionRecoveryReportV12(
    val scannedCount: Int,
    val rolledBackCount: Int,
    val cleanedCount: Int,
    val details: List<String>
)

data class UndoRedoOperationV12(
    val operationId: String,
    val projectId: String,
    val label: String,
    val revisionBefore: Int,
    val revisionAfter: Int,
    val targetPaths: List<String>,
    val beforeContents: Map<String, String?>,
    val afterContents: Map<String, String?>,
    val timestampEpochMs: Long
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("operationId", operationId)
        put("projectId", projectId)
        put("label", label)
        put("revisionBefore", revisionBefore)
        put("revisionAfter", revisionAfter)
        put("targetPaths", JSONArray().apply { targetPaths.forEach { put(it) } })
        put("beforeContents", JSONObject().apply {
            beforeContents.forEach { (k, v) -> put(k, v ?: JSONObject.NULL) }
        })
        put("afterContents", JSONObject().apply {
            afterContents.forEach { (k, v) -> put(k, v ?: JSONObject.NULL) }
        })
        put("timestampEpochMs", timestampEpochMs)
    }

    companion object {
        fun fromJson(obj: JSONObject): UndoRedoOperationV12 {
            val pathsArr = obj.optJSONArray("targetPaths") ?: JSONArray()
            val paths = (0 until pathsArr.length()).map { pathsArr.getString(it) }
            fun parseMap(key: String): Map<String, String?> {
                val mapObj = obj.optJSONObject(key) ?: return emptyMap()
                val out = LinkedHashMap<String, String?>()
                val it = mapObj.keys()
                while (it.hasNext()) {
                    val k = it.next()
                    out[k] = if (mapObj.isNull(k)) null else mapObj.getString(k)
                }
                return out
            }
            return UndoRedoOperationV12(
                operationId = obj.getString("operationId"),
                projectId = obj.getString("projectId"),
                label = obj.optString("label", "Edit"),
                revisionBefore = obj.getInt("revisionBefore"),
                revisionAfter = obj.getInt("revisionAfter"),
                targetPaths = paths,
                beforeContents = parseMap("beforeContents"),
                afterContents = parseMap("afterContents"),
                timestampEpochMs = obj.optLong("timestampEpochMs", 0L)
            )
        }
    }
}

data class UndoRedoStepResultV12(
    val ok: Boolean,
    val operationId: String? = null,
    val newRevision: Int = 0,
    val affectedPaths: List<String> = emptyList(),
    val errorCode: String? = null,
    val errorMessage: String? = null
)

object PatchApplierV12 {
    const val MAX_PATCH_BYTES = 1_048_576 // 1 MiB
    const val MAX_FILE_BYTES = 2_097_152  // 2 MiB
    const val MAX_JSON_PATCH_OPS = 256
    private val ALLOWED_EXTENSIONS = setOf("js", "json")
    private val HUNK_HEADER_REGEX = Regex("""^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@.*$""")
    private val JSON_PATCH_ALLOWED_OPS = setOf("add", "replace", "remove", "test")

    // =========================================================================
    // STAGE A (VALIDATE) & STAGE B (NON-DESTRUCTIVE PREVIEW)
    // =========================================================================

    fun previewPatch(
        projectDir: File,
        projectId: String,
        input: PatchInputV12
    ): PatchPreviewResultV12 {
        val format = when (input) {
            is PatchInputV12.UnifiedDiff -> PatchFormatV12.UNIFIED_DIFF
            is PatchInputV12.TargetedSceneUpdate -> PatchFormatV12.TARGETED_SCENE_UPDATE
            is PatchInputV12.JsonPatch -> PatchFormatV12.JSON_PATCH
        }
        val targetPath = when (input) {
            is PatchInputV12.UnifiedDiff -> input.targetPath
            is PatchInputV12.TargetedSceneUpdate -> input.targetPath
            is PatchInputV12.JsonPatch -> input.targetPath
        }
        val currentRevision = readProjectRevision(projectDir)

        fun fail(vararg errs: String, curHash: String = ""): PatchPreviewResultV12 = PatchPreviewResultV12(
            ok = false,
            format = format,
            projectId = projectId,
            targetPath = targetPath,
            baseRevision = currentRevision,
            currentSha256 = curHash,
            proposedSha256 = "",
            proposedContent = null,
            diffLines = emptyList(),
            addedLineCount = 0,
            removedLineCount = 0,
            affectedModules = emptyList(),
            errors = errs.toList()
        )

        // 1. Validate path safety, extension, and symlink confinement
        val resolvedTarget = try {
            resolveConfinedEditableFile(projectDir, targetPath)
        } catch (e: SecurityException) {
            return fail(e.message ?: "Path rejected by security policy.")
        } catch (e: IllegalArgumentException) {
            return fail(e.message ?: "Invalid target path.")
        }

        // 2. Patch size check
        val patchPayloadSize = when (input) {
            is PatchInputV12.UnifiedDiff -> input.diffText.toByteArray(StandardCharsets.UTF_8).size
            is PatchInputV12.TargetedSceneUpdate -> input.replacementContent.toByteArray(StandardCharsets.UTF_8).size
            is PatchInputV12.JsonPatch -> input.operationsJson.toByteArray(StandardCharsets.UTF_8).size
        }
        if (patchPayloadSize > MAX_PATCH_BYTES) {
            return fail("E_PATCH_TOO_LARGE: Patch size $patchPayloadSize exceeds limit $MAX_PATCH_BYTES bytes.")
        }

        // 3. Read current file bytes and validate UTF-8
        val currentBytes = if (resolvedTarget.isFile) {
            if (resolvedTarget.length() > MAX_FILE_BYTES) {
                return fail("E_FILE_TOO_LARGE: Existing target file exceeds $MAX_FILE_BYTES bytes.")
            }
            resolvedTarget.readBytes()
        } else {
            return fail("E_TARGET_NOT_FOUND: Target file '$targetPath' does not exist in project.")
        }
        val currentText = try {
            decodeStrictUtf8(currentBytes)
        } catch (_: CharacterCodingException) {
            return fail("E_MALFORMED_ENCODING: Target file '$targetPath' is not valid UTF-8.")
        }
        val currentHash = sha256Hex(currentBytes)

        // 4. Revision / base hash checks
        val expectedRev = when (input) {
            is PatchInputV12.UnifiedDiff -> input.expectedBaseRevision
            is PatchInputV12.TargetedSceneUpdate -> input.expectedBaseRevision
            is PatchInputV12.JsonPatch -> input.expectedBaseRevision
        }
        if (expectedRev != null && expectedRev != currentRevision) {
            return fail(
                "E_STALE_REVISION: Project revision changed (expected $expectedRev, actual $currentRevision).",
                curHash = currentHash
            )
        }
        val expectedHash = when (input) {
            is PatchInputV12.UnifiedDiff -> input.expectedBaseSha256
            is PatchInputV12.TargetedSceneUpdate -> input.expectedBaseSha256
            is PatchInputV12.JsonPatch -> input.expectedBaseSha256
        }
        if (!expectedHash.isNullOrBlank() && !expectedHash.equals(currentHash, ignoreCase = true)) {
            return fail(
                "E_STALE_BASE_HASH: File '$targetPath' changed since preview/base (expected $expectedHash, actual $currentHash).",
                curHash = currentHash
            )
        }

        // 5. Compute proposed text cleanly in memory (ZERO disk writes!)
        val proposedText = try {
            when (input) {
                is PatchInputV12.UnifiedDiff -> applyUnifiedDiffInMemory(currentText, input.diffText, targetPath)
                is PatchInputV12.TargetedSceneUpdate -> {
                    if (input.replacementContent.isEmpty()) {
                        throw IllegalArgumentException("E_EMPTY_REPLACEMENT: Replacement content cannot be empty.")
                    }
                    input.replacementContent
                }
                is PatchInputV12.JsonPatch -> {
                    if (!targetPath.endsWith(".json", ignoreCase = true)) {
                        throw IllegalArgumentException("E_JSON_PATCH_TARGET: JSON Patch is only permitted on .json files.")
                    }
                    applyJsonPatchInMemory(currentText, input.operationsJson)
                }
            }
        } catch (e: Exception) {
            return fail(e.message ?: "Patch parse/apply failed.", curHash = currentHash)
        }

        val proposedBytes = proposedText.toByteArray(StandardCharsets.UTF_8)
        if (proposedBytes.size > MAX_FILE_BYTES) {
            return fail("E_RESULT_TOO_LARGE: Proposed file exceeds $MAX_FILE_BYTES bytes.", curHash = currentHash)
        }

        // 6. Static syntax & schema validation (NEVER executes JS!)
        val validationErrors = validateProposedFileStatic(targetPath, proposedText)
        if (validationErrors.isNotEmpty()) {
            return fail(*validationErrors.toTypedArray(), curHash = currentHash)
        }

        val proposedHash = sha256Hex(proposedBytes)
        val diffLines = computeLineDiff(currentText, proposedText)
        val added = diffLines.count { it.kind == DiffLineKind.ADDED }
        val removed = diffLines.count { it.kind == DiffLineKind.REMOVED }
        val warnings = mutableListOf<String>()
        if (proposedHash == currentHash) {
            warnings += "Patch produces identical content (no-op)."
        }

        return PatchPreviewResultV12(
            ok = true,
            format = format,
            projectId = projectId,
            targetPath = targetPath,
            baseRevision = currentRevision,
            currentSha256 = currentHash,
            proposedSha256 = proposedHash,
            proposedContent = proposedText,
            diffLines = diffLines,
            addedLineCount = added,
            removedLineCount = removed,
            affectedModules = listOf(targetPath),
            warnings = warnings,
            errors = emptyList()
        )
    }

    // =========================================================================
    // STAGE C (APPLY — ONLY AFTER EXPLICIT USER APPROVAL)
    // =========================================================================

    @Synchronized
    fun applyPreview(
        projectDir: File,
        preview: PatchPreviewResultV12,
        userExplicitlyApproved: Boolean,
        undoEngine: ProjectRevisionUndoEngine? = null,
        label: String = "Patch ${preview.targetPath}",
        failAfterJournalStageForTest: Boolean = false
    ): PatchApplyResultV12 {
        val prevRev = readProjectRevision(projectDir)
        if (!userExplicitlyApproved) {
            return PatchApplyResultV12(
                ok = false,
                projectId = preview.projectId,
                previousRevision = prevRev,
                newRevision = prevRev,
                errorCode = "E_APPROVAL_REQUIRED",
                errorMessage = "Explicit user approval is required before applying any patch."
            )
        }
        if (!preview.ok || preview.proposedContent == null) {
            return PatchApplyResultV12(
                ok = false,
                projectId = preview.projectId,
                previousRevision = prevRev,
                newRevision = prevRev,
                errorCode = "E_INVALID_PREVIEW",
                errorMessage = "Cannot apply a failed preview: ${preview.errors.joinToString("; ")}"
            )
        }
        return applyMultiFileBatch(
            projectDir = projectDir,
            projectId = preview.projectId,
            previews = listOf(preview),
            userExplicitlyApproved = true,
            undoEngine = undoEngine,
            label = label,
            failMidCommitIndexForTest = if (failAfterJournalStageForTest) 0 else -1
        )
    }

    /**
     * Multi-file transaction-journaled commit engine (Section 7.4).
     * Stages all temp files + backup copies and writes a durable transaction journal BEFORE replacing targets.
     * On failure mid-commit, automatically rolls back already-replaced files from backups.
     */
    @Synchronized
    fun applyMultiFileBatch(
        projectDir: File,
        projectId: String,
        previews: List<PatchPreviewResultV12>,
        userExplicitlyApproved: Boolean,
        undoEngine: ProjectRevisionUndoEngine? = null,
        label: String = "Multi-file patch",
        failMidCommitIndexForTest: Int = -1
    ): PatchApplyResultV12 {
        val currentRevision = readProjectRevision(projectDir)
        if (!userExplicitlyApproved) {
            return PatchApplyResultV12(
                ok = false,
                projectId = projectId,
                previousRevision = currentRevision,
                newRevision = currentRevision,
                errorCode = "E_APPROVAL_REQUIRED",
                errorMessage = "Explicit user approval is required before applying patches."
            )
        }
        if (previews.isEmpty() || previews.any { !it.ok || it.proposedContent == null }) {
            return PatchApplyResultV12(
                ok = false,
                projectId = projectId,
                previousRevision = currentRevision,
                newRevision = currentRevision,
                errorCode = "E_INVALID_BATCH",
                errorMessage = "All previews in a multi-file patch must pass validation before apply."
            )
        }

        // Optimistic concurrency: re-read revision & recalculate live SHA-256 for EVERY file right before apply
        val beforeMap = LinkedHashMap<String, String?>()
        val afterMap = LinkedHashMap<String, String?>()
        val resolvedFiles = LinkedHashMap<String, File>()
        for (p in previews) {
            if (p.baseRevision != currentRevision) {
                return PatchApplyResultV12(
                    ok = false,
                    projectId = projectId,
                    previousRevision = currentRevision,
                    newRevision = currentRevision,
                    errorCode = "E_STALE_REVISION",
                    errorMessage = "Project revision advanced (${p.baseRevision} -> $currentRevision). Refresh preview before applying."
                )
            }
            val file = try {
                resolveConfinedEditableFile(projectDir, p.targetPath)
            } catch (e: Exception) {
                return PatchApplyResultV12(
                    ok = false,
                    projectId = projectId,
                    previousRevision = currentRevision,
                    newRevision = currentRevision,
                    errorCode = "E_UNSAFE_PATH",
                    errorMessage = e.message
                )
            }
            if (!file.isFile) {
                return PatchApplyResultV12(
                    ok = false,
                    projectId = projectId,
                    previousRevision = currentRevision,
                    newRevision = currentRevision,
                    errorCode = "E_TARGET_MISSING",
                    errorMessage = "Target '${p.targetPath}' no longer exists."
                )
            }
            val liveBytes = file.readBytes()
            val liveHash = sha256Hex(liveBytes)
            if (!liveHash.equals(p.currentSha256, ignoreCase = true)) {
                return PatchApplyResultV12(
                    ok = false,
                    projectId = projectId,
                    previousRevision = currentRevision,
                    newRevision = currentRevision,
                    errorCode = "E_CONCURRENT_MODIFICATION",
                    errorMessage = "File '${p.targetPath}' was modified after preview ($liveHash != ${p.currentSha256}). Refresh preview."
                )
            }
            val staticErrors = validateProposedFileStatic(p.targetPath, p.proposedContent!!)
            if (staticErrors.isNotEmpty()) {
                return PatchApplyResultV12(
                    ok = false,
                    projectId = projectId,
                    previousRevision = currentRevision,
                    newRevision = currentRevision,
                    errorCode = "E_STATIC_VALIDATION",
                    errorMessage = staticErrors.joinToString("; ")
                )
            }
            resolvedFiles[p.targetPath] = file
            beforeMap[p.targetPath] = String(liveBytes, StandardCharsets.UTF_8)
            afterMap[p.targetPath] = p.proposedContent
        }

        val txId = "tx_${UUID.randomUUID().toString().replace("-", "").take(12)}"
        val txDir = File(projectDir, "transactions").apply { mkdirs() }
        val backupDir = File(txDir, "${txId}_backup").apply { mkdirs() }
        val journalFile = File(txDir, "$txId.json")

        val stagedTempPaths = LinkedHashMap<String, String>()
        val backupPaths = LinkedHashMap<String, String>()
        val originalHashes = LinkedHashMap<String, String>()
        val newHashes = LinkedHashMap<String, String>()

        try {
            // Step 1: Write backups & staged temp siblings with fsync + hash verify
            for (p in previews) {
                val target = resolvedFiles[p.targetPath]!!
                val newBytes = p.proposedContent!!.toByteArray(StandardCharsets.UTF_8)
                val expectedNewHash = sha256Hex(newBytes)
                val backupFile = File(backupDir, p.targetPath.replace('/', '_'))
                writeFsync(backupFile, target.readBytes())
                val tempSibling = File(target.parentFile, "${target.name}.${txId}.tmp")
                writeFsync(tempSibling, newBytes)
                val verifyTempHash = sha256Hex(tempSibling.readBytes())
                check(verifyTempHash == expectedNewHash) {
                    "Temp file hash mismatch for ${p.targetPath}."
                }
                stagedTempPaths[p.targetPath] = projectDir.toPath().relativize(tempSibling.toPath()).toString().replace('\\', '/')
                backupPaths[p.targetPath] = projectDir.toPath().relativize(backupFile.toPath()).toString().replace('\\', '/')
                originalHashes[p.targetPath] = p.currentSha256
                newHashes[p.targetPath] = expectedNewHash
            }

            // Step 2: Persist durable Transaction Journal (STATE = STAGED)
            writeJournal(
                journalFile = journalFile,
                txId = txId,
                projectId = projectId,
                baseRevision = currentRevision,
                state = "STAGED",
                affectedFiles = previews.map { it.targetPath },
                originalHashes = originalHashes,
                newHashes = newHashes,
                tempPaths = stagedTempPaths,
                backupPaths = backupPaths
            )

            // Step 3: Commit phase (STATE = COMMITTING)
            writeJournal(
                journalFile = journalFile,
                txId = txId,
                projectId = projectId,
                baseRevision = currentRevision,
                state = "COMMITTING",
                affectedFiles = previews.map { it.targetPath },
                originalHashes = originalHashes,
                newHashes = newHashes,
                tempPaths = stagedTempPaths,
                backupPaths = backupPaths
            )

            val committedTargets = mutableListOf<String>()
            try {
                previews.forEachIndexed { idx, p ->
                    if (failMidCommitIndexForTest == idx) {
                        throw IllegalStateException("Simulated interrupted commit at file index $idx (${p.targetPath}).")
                    }
                    val target = resolvedFiles[p.targetPath]!!
                    val tempFile = File(projectDir, stagedTempPaths[p.targetPath]!!)
                    atomicReplaceFile(tempFile, target)
                    val finalHash = sha256Hex(target.readBytes())
                    check(finalHash == newHashes[p.targetPath]) {
                        "Final destination hash verification failed for ${p.targetPath}."
                    }
                    committedTargets += p.targetPath
                }
            } catch (commitErr: Throwable) {
                // Automatic rollback of any already-committed files from durable backups
                for (path in committedTargets) {
                    val target = resolvedFiles[path]!!
                    val backup = File(projectDir, backupPaths[path]!!)
                    if (backup.isFile) {
                        runCatching {
                            val restoreTmp = File(target.parentFile, "${target.name}.rollback.tmp")
                            writeFsync(restoreTmp, backup.readBytes())
                            atomicReplaceFile(restoreTmp, target)
                        }
                    }
                }
                // Clean staged temps
                stagedTempPaths.values.forEach { rel -> runCatching { File(projectDir, rel).delete() } }
                writeJournal(
                    journalFile = journalFile,
                    txId = txId,
                    projectId = projectId,
                    baseRevision = currentRevision,
                    state = "ROLLED_BACK",
                    affectedFiles = previews.map { it.targetPath },
                    originalHashes = originalHashes,
                    newHashes = newHashes,
                    tempPaths = stagedTempPaths,
                    backupPaths = backupPaths
                )
                return PatchApplyResultV12(
                    ok = false,
                    projectId = projectId,
                    transactionId = txId,
                    previousRevision = currentRevision,
                    newRevision = currentRevision,
                    errorCode = "E_COMMIT_ROLLED_BACK",
                    errorMessage = "Commit interrupted and safely rolled back: ${commitErr.message}"
                )
            }

            // Step 4: Increment projectRevision in project.json if present
            val nextRevision = currentRevision + 1
            stampProjectRevisionIfManifestPresent(projectDir, nextRevision)

            // Step 5: Mark COMMITTED & clean backups
            writeJournal(
                journalFile = journalFile,
                txId = txId,
                projectId = projectId,
                baseRevision = currentRevision,
                state = "COMMITTED",
                affectedFiles = previews.map { it.targetPath },
                originalHashes = originalHashes,
                newHashes = newHashes,
                tempPaths = stagedTempPaths,
                backupPaths = backupPaths
            )
            backupDir.deleteRecursively()
            journalFile.delete()

            val opId = "op_${UUID.randomUUID().toString().replace("-", "").take(12)}"
            undoEngine?.recordCommittedOperation(
                projectDir = projectDir,
                op = UndoRedoOperationV12(
                    operationId = opId,
                    projectId = projectId,
                    label = label,
                    revisionBefore = currentRevision,
                    revisionAfter = nextRevision,
                    targetPaths = previews.map { it.targetPath },
                    beforeContents = beforeMap,
                    afterContents = afterMap,
                    timestampEpochMs = System.currentTimeMillis()
                )
            )

            return PatchApplyResultV12(
                ok = true,
                projectId = projectId,
                transactionId = txId,
                operationId = opId,
                previousRevision = currentRevision,
                newRevision = nextRevision,
                affectedPaths = previews.map { it.targetPath }
            )
        } catch (err: Throwable) {
            stagedTempPaths.values.forEach { rel -> runCatching { File(projectDir, rel).delete() } }
            return PatchApplyResultV12(
                ok = false,
                projectId = projectId,
                transactionId = txId,
                previousRevision = currentRevision,
                newRevision = currentRevision,
                errorCode = "E_PATCH_IO_FAILURE",
                errorMessage = err.message ?: "Patch transaction failed."
            )
        }
    }

    /**
     * Startup crash recovery (Section 7.4): inspects `transactions/<txId>.json` journals.
     * Any `STAGED` or `COMMITTING` journal is safely rolled back using its backup blobs and cleaned up.
     */
    @Synchronized
    fun recoverIncompleteTransactions(projectDir: File): TransactionRecoveryReportV12 {
        val txDir = File(projectDir, "transactions")
        if (!txDir.isDirectory) return TransactionRecoveryReportV12(0, 0, 0, emptyList())
        val journals = txDir.listFiles { f -> f.isFile && f.name.endsWith(".json") }?.sortedBy { it.name }.orEmpty()
        var rolledBack = 0
        var cleaned = 0
        val details = mutableListOf<String>()

        for (jf in journals) {
            val obj = runCatching { JSONObject(jf.readText(StandardCharsets.UTF_8)) }.getOrNull()
            if (obj == null) {
                jf.delete()
                cleaned++
                details += "Removed corrupt transaction journal ${jf.name}."
                continue
            }
            val txId = obj.optString("transactionId", jf.nameWithoutExtension)
            val state = obj.optString("state", "UNKNOWN")
            val affectedArr = obj.optJSONArray("affectedFiles") ?: JSONArray()
            val backupsObj = obj.optJSONObject("backupPaths") ?: JSONObject()
            val tempsObj = obj.optJSONObject("tempPaths") ?: JSONObject()

            if (state == "STAGED" || state == "COMMITTING") {
                for (i in 0 until affectedArr.length()) {
                    val rel = affectedArr.getString(i)
                    val backupRel = backupsObj.optString(rel, "")
                    if (backupRel.isNotBlank()) {
                        val backupFile = File(projectDir, backupRel)
                        if (backupFile.isFile) {
                            runCatching {
                                val target = resolveConfinedEditableFile(projectDir, rel)
                                val tmp = File(target.parentFile, "${target.name}.recover.tmp")
                                writeFsync(tmp, backupFile.readBytes())
                                atomicReplaceFile(tmp, target)
                            }
                        }
                    }
                    val tempRel = tempsObj.optString(rel, "")
                    if (tempRel.isNotBlank()) {
                        runCatching { File(projectDir, tempRel).delete() }
                    }
                }
                rolledBack++
                details += "Rolled back incomplete transaction $txId (state=$state)."
            }
            File(txDir, "${txId}_backup").deleteRecursively()
            jf.delete()
            cleaned++
        }
        return TransactionRecoveryReportV12(
            scannedCount = journals.size,
            rolledBackCount = rolledBack,
            cleanedCount = cleaned,
            details = details
        )
    }

    // =========================================================================
    // PARSERS (UNIFIED DIFF + RFC 6902 JSON PATCH) & STATIC VALIDATION
    // =========================================================================

    private fun applyUnifiedDiffInMemory(originalText: String, diffText: String, expectedPath: String): String {
        val rawLines = diffText.replace("\r\n", "\n").split("\n")
        val origHasTrailingNewline = originalText.endsWith("\n")
        val origLines = if (originalText.isEmpty()) emptyList() else {
            originalText.replace("\r\n", "\n").removeSuffix("\n").split("\n")
        }

        // Parse headers & verify target path does not sneak a different file
        val headerTargets = mutableListOf<String>()
        var i = 0
        while (i < rawLines.size && !rawLines[i].startsWith("@@")) {
            val l = rawLines[i]
            if (l.startsWith("+++ ")) {
                val p = l.removePrefix("+++ ").trim().substringBefore('\t').removePrefix("b/")
                if (p.isNotBlank() && p != "/dev/null") headerTargets += p
            }
            i++
        }
        if (headerTargets.size > 1) {
            throw IllegalArgumentException("E_AMBIGUOUS_DIFF: Unified diff targets multiple files.")
        }
        if (headerTargets.size == 1 && headerTargets[0] != expectedPath) {
            throw IllegalArgumentException("E_DIFF_PATH_MISMATCH: Diff header targets '${headerTargets[0]}' instead of '$expectedPath'.")
        }
        if (i >= rawLines.size) {
            throw IllegalArgumentException("E_MALFORMED_DIFF: No valid @@ hunk headers found.")
        }

        val out = mutableListOf<String>()
        var origCursor = 0 // 0-based index into origLines
        var hunkCount = 0

        while (i < rawLines.size) {
            val header = rawLines[i]
            if (header.isBlank() && i == rawLines.lastIndex) break
            val m = HUNK_HEADER_REGEX.matchEntire(header)
                ?: throw IllegalArgumentException("E_MALFORMED_HUNK: Invalid hunk header '$header'.")
            val oldStart = m.groupValues[1].toInt()
            val oldCount = if (m.groupValues[2].isEmpty()) 1 else m.groupValues[2].toInt()
            val newCount = if (m.groupValues[4].isEmpty()) 1 else m.groupValues[4].toInt()
            val targetOldIdx = (oldStart - 1).coerceAtLeast(0)
            if (targetOldIdx < origCursor || targetOldIdx > origLines.size) {
                throw IllegalArgumentException("E_HUNK_OUT_OF_RANGE: Hunk start line $oldStart out of bounds (file lines=${origLines.size}, cursor=$origCursor).")
            }
            while (origCursor < targetOldIdx) {
                out += origLines[origCursor++]
            }
            i++
            var consumedOld = 0
            var producedNew = 0
            while (i < rawLines.size && !rawLines[i].startsWith("@@")) {
                val line = rawLines[i]
                if (line.startsWith("\\ No newline")) {
                    i++
                    continue
                }
                if (line.isEmpty() && consumedOld == oldCount && producedNew == newCount) {
                    i++
                    break
                }
                if (line.isEmpty()) {
                    throw IllegalArgumentException("E_MALFORMED_HUNK_LINE: Empty unprefixed line inside hunk.")
                }
                when (line[0]) {
                    ' ' -> {
                        val content = line.substring(1)
                        if (origCursor >= origLines.size || origLines[origCursor] != content) {
                            throw IllegalArgumentException(
                                "E_CONTEXT_MISMATCH: Context mismatch at line ${origCursor + 1} (expected '$content')."
                            )
                        }
                        out += content
                        origCursor++
                        consumedOld++
                        producedNew++
                    }
                    '-' -> {
                        val content = line.substring(1)
                        if (origCursor >= origLines.size || origLines[origCursor] != content) {
                            throw IllegalArgumentException(
                                "E_REMOVE_MISMATCH: Removal mismatch at line ${origCursor + 1} (expected '$content')."
                            )
                        }
                        origCursor++
                        consumedOld++
                    }
                    '+' -> {
                        out += line.substring(1)
                        producedNew++
                    }
                    else -> throw IllegalArgumentException("E_INVALID_DIFF_PREFIX: Unsupported diff line prefix '${line[0]}'.")
                }
                i++
            }
            if (consumedOld != oldCount || producedNew != newCount) {
                throw IllegalArgumentException(
                    "E_HUNK_COUNT_MISMATCH: Hunk counts did not match header (old $consumedOld/$oldCount, new $producedNew/$newCount)."
                )
            }
            hunkCount++
        }
        if (hunkCount == 0) {
            throw IllegalArgumentException("E_MALFORMED_DIFF: Zero hunks parsed.")
        }
        while (origCursor < origLines.size) {
            out += origLines[origCursor++]
        }
        val joined = out.joinToString("\n")
        return if (origHasTrailingNewline) "$joined\n" else joined
    }

    private fun applyJsonPatchInMemory(currentJsonText: String, operationsJsonText: String): String {
        val root: Any = parseJsonRoot(currentJsonText)
        val ops = try {
            JSONArray(operationsJsonText)
        } catch (e: Exception) {
            throw IllegalArgumentException("E_MALFORMED_JSON_PATCH: ${e.message}")
        }
        if (ops.length() == 0 || ops.length() > MAX_JSON_PATCH_OPS) {
            throw IllegalArgumentException("E_JSON_PATCH_COUNT: Operation count ${ops.length()} must be in 1..$MAX_JSON_PATCH_OPS.")
        }
        var current = root
        for (idx in 0 until ops.length()) {
            val opObj = ops.optJSONObject(idx)
                ?: throw IllegalArgumentException("E_JSON_PATCH_OP: Entry #$idx is not a JSON object.")
            val op = opObj.optString("op", "").trim()
            if (op !in JSON_PATCH_ALLOWED_OPS) {
                throw IllegalArgumentException("E_JSON_PATCH_UNSUPPORTED_OP: Unsupported op '$op' at #$idx.")
            }
            val pointer = opObj.optString("path", "")
            if (pointer.isEmpty() || !pointer.startsWith("/")) {
                throw IllegalArgumentException("E_JSON_POINTER_INVALID: Pointer '$pointer' must start with '/'.")
            }
            val tokens = parseJsonPointerTokens(pointer)
            when (op) {
                "add" -> {
                    require(opObj.has("value")) { "E_JSON_PATCH_VALUE: 'add' requires 'value' at #$idx." }
                    applyJsonAddOrReplace(current, tokens, opObj.get("value"), isReplace = false)
                }
                "replace" -> {
                    require(opObj.has("value")) { "E_JSON_PATCH_VALUE: 'replace' requires 'value' at #$idx." }
                    applyJsonAddOrReplace(current, tokens, opObj.get("value"), isReplace = true)
                }
                "remove" -> applyJsonRemove(current, tokens)
                "test" -> {
                    require(opObj.has("value")) { "E_JSON_PATCH_VALUE: 'test' requires 'value' at #$idx." }
                    val actual = resolveJsonPointerValue(current, tokens)
                    val expected = opObj.get("value")
                    val equal = if (actual is Number && expected is Number) {
                        actual.toDouble() == expected.toDouble()
                    } else {
                        actual.toString() == expected.toString()
                    }
                    if (!equal) {
                        throw IllegalArgumentException("E_JSON_PATCH_TEST_FAILED: Pointer '$pointer' mismatch.")
                    }
                }
            }
        }
        return when (current) {
            is JSONObject -> current.toString(2)
            is JSONArray -> current.toString(2)
            else -> current.toString()
        }
    }

    private fun parseJsonRoot(raw: String): Any {
        val trimmed = raw.trim()
        return when {
            trimmed.startsWith("{") -> JSONObject(trimmed)
            trimmed.startsWith("[") -> JSONArray(trimmed)
            else -> throw IllegalArgumentException("E_INVALID_JSON_DOCUMENT: Root must be JSON object or array.")
        }
    }

    private fun parseJsonPointerTokens(pointer: String): List<String> {
        val parts = pointer.substring(1).split("/")
        return parts.map { token ->
            if (token.contains("..")) {
                throw SecurityException("E_JSON_POINTER_UNSAFE: Parent traversal token rejected in pointer '$pointer'.")
            }
            token.replace("~1", "/").replace("~0", "~")
        }
    }

    private fun resolveParentContainer(root: Any, tokens: List<String>): Any {
        var cur = root
        for (i in 0 until tokens.size - 1) {
            val tok = tokens[i]
            cur = when (cur) {
                is JSONObject -> {
                    if (!cur.has(tok)) throw IllegalArgumentException("E_JSON_POINTER_MISSING: Key '$tok' not found.")
                    cur.get(tok)
                }
                is JSONArray -> {
                    val idx = tok.toIntOrNull()
                        ?: throw IllegalArgumentException("E_JSON_ARRAY_INDEX: Non-integer array index '$tok'.")
                    if (idx < 0 || idx >= cur.length()) {
                        throw IllegalArgumentException("E_JSON_ARRAY_BOUNDS: Index $idx out of bounds (len=${cur.length()}).")
                    }
                    cur.get(idx)
                }
                else -> throw IllegalArgumentException("E_JSON_POINTER_TRAVERSE: Cannot traverse primitive at '$tok'.")
            }
        }
        return cur
    }

    private fun resolveJsonPointerValue(root: Any, tokens: List<String>): Any {
        val parent = resolveParentContainer(root, tokens)
        val leaf = tokens.last()
        return when (parent) {
            is JSONObject -> {
                if (!parent.has(leaf)) throw IllegalArgumentException("E_JSON_POINTER_MISSING: Key '$leaf' not found.")
                parent.get(leaf)
            }
            is JSONArray -> {
                val idx = leaf.toIntOrNull()
                    ?: throw IllegalArgumentException("E_JSON_ARRAY_INDEX: Non-integer index '$leaf'.")
                if (idx < 0 || idx >= parent.length()) {
                    throw IllegalArgumentException("E_JSON_ARRAY_BOUNDS: Index $idx out of bounds.")
                }
                parent.get(idx)
            }
            else -> throw IllegalArgumentException("E_JSON_POINTER_TARGET: Parent is not container.")
        }
    }

    private fun applyJsonAddOrReplace(root: Any, tokens: List<String>, value: Any, isReplace: Boolean) {
        val parent = resolveParentContainer(root, tokens)
        val leaf = tokens.last()
        when (parent) {
            is JSONObject -> {
                if (isReplace && !parent.has(leaf)) {
                    throw IllegalArgumentException("E_JSON_PATCH_REPLACE_MISSING: Key '$leaf' does not exist.")
                }
                parent.put(leaf, value)
            }
            is JSONArray -> {
                if (!isReplace && leaf == "-") {
                    parent.put(value)
                    return
                }
                val idx = leaf.toIntOrNull()
                    ?: throw IllegalArgumentException("E_JSON_ARRAY_INDEX: Invalid array index '$leaf'.")
                if (isReplace) {
                    if (idx < 0 || idx >= parent.length()) {
                        throw IllegalArgumentException("E_JSON_ARRAY_BOUNDS: Replace index $idx out of bounds (len=${parent.length()}).")
                    }
                    parent.put(idx, value)
                } else {
                    if (idx < 0 || idx > parent.length()) {
                        throw IllegalArgumentException("E_JSON_ARRAY_BOUNDS: Insert index $idx out of bounds (len=${parent.length()}).")
                    }
                    // Shift elements right to insert cleanly at idx
                    val items = (0 until parent.length()).map { parent.get(it) }.toMutableList()
                    items.add(idx, value)
                    while (parent.length() > 0) parent.remove(parent.length() - 1)
                    items.forEach { parent.put(it) }
                }
            }
            else -> throw IllegalArgumentException("E_JSON_POINTER_TARGET: Parent is not JSON container.")
        }
    }

    private fun applyJsonRemove(root: Any, tokens: List<String>) {
        val parent = resolveParentContainer(root, tokens)
        val leaf = tokens.last()
        when (parent) {
            is JSONObject -> {
                if (!parent.has(leaf)) {
                    throw IllegalArgumentException("E_JSON_PATCH_REMOVE_MISSING: Key '$leaf' does not exist.")
                }
                parent.remove(leaf)
            }
            is JSONArray -> {
                val idx = leaf.toIntOrNull()
                    ?: throw IllegalArgumentException("E_JSON_ARRAY_INDEX: Invalid array index '$leaf'.")
                if (idx < 0 || idx >= parent.length()) {
                    throw IllegalArgumentException("E_JSON_ARRAY_BOUNDS: Remove index $idx out of bounds.")
                }
                parent.remove(idx)
            }
            else -> throw IllegalArgumentException("E_JSON_POINTER_TARGET: Parent is not JSON container.")
        }
    }

    /**
     * Static syntax & schema check for `.json` and `.js` files (NEVER evaluates JS!).
     */
    fun validateProposedFileStatic(targetPath: String, content: String): List<String> {
        val errors = mutableListOf<String>()
        val ext = targetPath.substringAfterLast('.', "").lowercase()
        if (ext == "json") {
            try {
                val parsed = parseJsonRoot(content)
                if (targetPath == "project.json" && parsed is JSONObject) {
                    ModularProjectManifestV12.fromJson(parsed)
                } else if (targetPath == "overrides.json" && parsed is JSONObject) {
                    if (!parsed.has("projectId")) {
                        errors += "E_SCHEMA_OVERRIDES: overrides.json must contain 'projectId'."
                    }
                }
            } catch (e: Exception) {
                errors += "E_INVALID_JSON_SCHEMA: ${e.message}"
            }
        } else if (ext == "js") {
            validateJavaScriptSyntaxStatic(content, errors)
        }
        return errors
    }

    private fun validateJavaScriptSyntaxStatic(src: String, errors: MutableList<String>) {
        var inSingle = false
        var inDouble = false
        var inTemplate = false
        var inLineComment = false
        var inBlockComment = false
        var escape = false
        val stack = ArrayDeque<Char>()

        var idx = 0
        while (idx < src.length) {
            val c = src[idx]
            val next = if (idx + 1 < src.length) src[idx + 1] else '\u0000'
            if (inLineComment) {
                if (c == '\n') inLineComment = false
                idx++
                continue
            }
            if (inBlockComment) {
                if (c == '*' && next == '/') {
                    inBlockComment = false
                    idx += 2
                    continue
                }
                idx++
                continue
            }
            if (inSingle) {
                if (!escape && c == '\'') inSingle = false
                else if (!escape && c == '\n') errors += "E_JS_SYNTAX: Unterminated single-quoted string literal."
                escape = !escape && c == '\\'
                idx++
                continue
            }
            if (inDouble) {
                if (!escape && c == '"') inDouble = false
                else if (!escape && c == '\n') errors += "E_JS_SYNTAX: Unterminated double-quoted string literal."
                escape = !escape && c == '\\'
                idx++
                continue
            }
            if (inTemplate) {
                if (!escape && c == '`') inTemplate = false
                escape = !escape && c == '\\'
                idx++
                continue
            }
            when {
                c == '/' && next == '/' -> { inLineComment = true; idx += 2; continue }
                c == '/' && next == '*' -> { inBlockComment = true; idx += 2; continue }
                c == '\'' -> inSingle = true
                c == '"' -> inDouble = true
                c == '`' -> inTemplate = true
                c == '(' || c == '{' || c == '[' -> stack.addLast(c)
                c == ')' || c == '}' || c == ']' -> {
                    val expected = when (c) {
                        ')' -> '('
                        '}' -> '{'
                        else -> '['
                    }
                    if (stack.isEmpty() || stack.removeLast() != expected) {
                        errors += "E_JS_SYNTAX: Unmatched closing '$c'."
                        return
                    }
                }
            }
            idx++
        }
        if (inSingle || inDouble || inTemplate) errors += "E_JS_SYNTAX: Unterminated string literal."
        if (inBlockComment) errors += "E_JS_SYNTAX: Unterminated block comment."
        if (stack.isNotEmpty()) errors += "E_JS_SYNTAX: Unclosed '${stack.last()}' delimiter."
    }

    // =========================================================================
    // PATH SECURITY, DIFF, HASH & ATOMIC FILE UTILITIES
    // =========================================================================

    fun resolveConfinedEditableFile(projectDir: File, relativePath: String): File {
        val trimmed = relativePath.trim()
        if (trimmed.isEmpty() || trimmed.startsWith("/") || trimmed.startsWith("\\") ||
            Regex("""^[A-Za-z]:""").containsMatchIn(trimmed)
        ) {
            throw SecurityException("E_ABSOLUTE_PATH_BLOCKED: Absolute paths are forbidden ('$relativePath').")
        }
        if (trimmed.contains("..") || trimmed.contains('\\') || !WebViewSandboxPolicy.isSafeRelativePath(trimmed)) {
            throw SecurityException("E_PATH_TRAVERSAL_BLOCKED: Unsafe relative path '$relativePath'.")
        }
        val ext = trimmed.substringAfterLast('.', "").lowercase()
        if (ext !in ALLOWED_EXTENSIONS) {
            throw SecurityException("E_UNSUPPORTED_EXTENSION: Extension '.$ext' is not editable by patch engine.")
        }
        val realRoot: Path = projectDir.toPath().toRealPath()
        val candidate = projectDir.toPath().resolve(trimmed).normalize()
        if (!candidate.startsWith(projectDir.toPath().normalize()) || candidate == projectDir.toPath().normalize()) {
            throw SecurityException("E_PATH_ESCAPE: Target escapes project root.")
        }
        // Check symlink escape on existing file or its parent directory
        if (Files.exists(candidate)) {
            val realCandidate = candidate.toRealPath()
            if (!realCandidate.startsWith(realRoot) || realCandidate == realRoot) {
                throw SecurityException("E_SYMLINK_ESCAPE: Symlink target escapes project root.")
            }
        } else {
            var parent = candidate.parent
            while (parent != null && !Files.exists(parent)) parent = parent.parent
            if (parent != null && !parent.toRealPath().startsWith(realRoot)) {
                throw SecurityException("E_SYMLINK_ESCAPE: Parent symlink escapes project root.")
            }
        }
        return candidate.toFile()
    }

    fun computeLineDiff(before: String, after: String): List<DiffLineV12> {
        val a = before.replace("\r\n", "\n").split("\n")
        val b = after.replace("\r\n", "\n").split("\n")
        val out = mutableListOf<DiffLineV12>()
        var i = 0
        var j = 0
        while (i < a.size || j < b.size) {
            when {
                i < a.size && j < b.size && a[i] == b[j] -> {
                    out += DiffLineV12(DiffLineKind.CONTEXT, i + 1, j + 1, a[i])
                    i++; j++
                }
                i < a.size && (j >= b.size || (i + 1 < a.size && a[i + 1] == b[j])) -> {
                    out += DiffLineV12(DiffLineKind.REMOVED, i + 1, null, a[i])
                    i++
                }
                j < b.size && (i >= a.size || (j + 1 < b.size && a[i] == b[j + 1])) -> {
                    out += DiffLineV12(DiffLineKind.ADDED, null, j + 1, b[j])
                    j++
                }
                else -> {
                    if (i < a.size) {
                        out += DiffLineV12(DiffLineKind.REMOVED, i + 1, null, a[i])
                        i++
                    }
                    if (j < b.size) {
                        out += DiffLineV12(DiffLineKind.ADDED, null, j + 1, b[j])
                        j++
                    }
                }
            }
        }
        return out
    }

    fun readProjectRevision(projectDir: File): Int {
        val manifest = File(projectDir, "project.json")
        if (!manifest.isFile) return 1
        return runCatching {
            JSONObject(manifest.readText(StandardCharsets.UTF_8)).optInt("projectRevision", 1).coerceAtLeast(1)
        }.getOrDefault(1)
    }

    internal fun stampProjectRevisionIfManifestPresent(projectDir: File, nextRevision: Int) {
        val manifest = File(projectDir, "project.json")
        if (!manifest.isFile) return
        val obj = runCatching { JSONObject(manifest.readText(StandardCharsets.UTF_8)) }.getOrNull() ?: return
        obj.put("projectRevision", nextRevision)
        val tmp = File(projectDir, "project.json.rev.tmp")
        writeFsync(tmp, obj.toString(2).toByteArray(StandardCharsets.UTF_8))
        atomicReplaceFile(tmp, manifest)
    }

    internal fun writeFsync(file: File, bytes: ByteArray) {
        file.parentFile?.mkdirs()
        FileOutputStream(file).use { fos ->
            fos.write(bytes)
            fos.fd.sync()
        }
    }

    internal fun atomicReplaceFile(tempFile: File, targetFile: File) {
        try {
            Files.move(
                tempFile.toPath(),
                targetFile.toPath(),
                StandardCopyOption.REPLACE_EXISTING,
                StandardCopyOption.ATOMIC_MOVE
            )
        } catch (_: Throwable) {
            Files.move(
                tempFile.toPath(),
                targetFile.toPath(),
                StandardCopyOption.REPLACE_EXISTING
            )
        }
    }

    private fun writeJournal(
        journalFile: File,
        txId: String,
        projectId: String,
        baseRevision: Int,
        state: String,
        affectedFiles: List<String>,
        originalHashes: Map<String, String>,
        newHashes: Map<String, String>,
        tempPaths: Map<String, String>,
        backupPaths: Map<String, String>
    ) {
        val obj = JSONObject().apply {
            put("transactionId", txId)
            put("projectId", projectId)
            put("baseRevision", baseRevision)
            put("state", state)
            put("affectedFiles", JSONArray().apply { affectedFiles.forEach { put(it) } })
            put("originalHashes", JSONObject(originalHashes))
            put("newHashes", JSONObject(newHashes))
            put("tempPaths", JSONObject(tempPaths))
            put("backupPaths", JSONObject(backupPaths))
        }
        val tmp = File(journalFile.parentFile, "${journalFile.name}.tmp")
        writeFsync(tmp, obj.toString(2).toByteArray(StandardCharsets.UTF_8))
        atomicReplaceFile(tmp, journalFile)
    }

    fun decodeStrictUtf8(bytes: ByteArray): String {
        val decoder = StandardCharsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT)
        return decoder.decode(ByteBuffer.wrap(bytes)).toString()
    }

    fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) sb.append("%02x".format(b.toInt() and 0xFF))
        return sb.toString()
    }
}

/**
 * Bounded, restart-recoverable, revision-checked Undo / Redo Engine (Section 8).
 */
class ProjectRevisionUndoEngine(
    private val maxHistoryEntries: Int = 50
) {
    private val undoStack = ArrayDeque<UndoRedoOperationV12>()
    private val redoStack = ArrayDeque<UndoRedoOperationV12>()

    val canUndo: Boolean get() = undoStack.isNotEmpty()
    val canRedo: Boolean get() = redoStack.isNotEmpty()
    val undoDepth: Int get() = undoStack.size
    val redoDepth: Int get() = redoStack.size

    @Synchronized
    fun recordCommittedOperation(projectDir: File, op: UndoRedoOperationV12) {
        undoStack.addLast(op)
        while (undoStack.size > maxHistoryEntries) undoStack.removeFirst()
        redoStack.clear()
        persistHistory(projectDir)
    }

    @Synchronized
    fun loadPersistedHistory(projectDir: File) {
        val file = historyFile(projectDir)
        if (!file.isFile) return
        runCatching {
            val root = JSONObject(file.readText(StandardCharsets.UTF_8))
            undoStack.clear()
            redoStack.clear()
            val uArr = root.optJSONArray("undo") ?: JSONArray()
            for (i in 0 until uArr.length()) undoStack.addLast(UndoRedoOperationV12.fromJson(uArr.getJSONObject(i)))
            val rArr = root.optJSONArray("redo") ?: JSONArray()
            for (i in 0 until rArr.length()) redoStack.addLast(UndoRedoOperationV12.fromJson(rArr.getJSONObject(i)))
        }
    }

    @Synchronized
    fun undo(projectDir: File): UndoRedoStepResultV12 {
        val op = undoStack.lastOrNull() ?: return UndoRedoStepResultV12(
            ok = false,
            errorCode = "E_UNDO_EMPTY",
            errorMessage = "Nothing to undo."
        )
        val liveRev = PatchApplierV12.readProjectRevision(projectDir)
        if (liveRev != op.revisionAfter) {
            return UndoRedoStepResultV12(
                ok = false,
                operationId = op.operationId,
                errorCode = "E_UNDO_REVISION_CONFLICT",
                errorMessage = "Project changed externally (expected revision ${op.revisionAfter}, live $liveRev)."
            )
        }
        // Verify no external mutation occurred to target files
        for (path in op.targetPaths) {
            val target = PatchApplierV12.resolveConfinedEditableFile(projectDir, path)
            val expectedNow = op.afterContents[path]
            val actualNow = if (target.isFile) target.readText(StandardCharsets.UTF_8) else null
            if (actualNow != expectedNow) {
                return UndoRedoStepResultV12(
                    ok = false,
                    operationId = op.operationId,
                    errorCode = "E_UNDO_EXTERNAL_CHANGE",
                    errorMessage = "File '$path' was modified outside the revision history."
                )
            }
            val restoreContent = op.beforeContents[path]
            if (restoreContent != null) {
                val errs = PatchApplierV12.validateProposedFileStatic(path, restoreContent)
                if (errs.isNotEmpty()) {
                    return UndoRedoStepResultV12(
                        ok = false,
                        operationId = op.operationId,
                        errorCode = "E_UNDO_VALIDATION_FAILED",
                        errorMessage = errs.joinToString("; ")
                    )
                }
            }
        }
        for (path in op.targetPaths) {
            val target = PatchApplierV12.resolveConfinedEditableFile(projectDir, path)
            val restoreContent = op.beforeContents[path]
            if (restoreContent != null) {
                val tmp = File(target.parentFile, "${target.name}.undo.tmp")
                PatchApplierV12.writeFsync(tmp, restoreContent.toByteArray(StandardCharsets.UTF_8))
                PatchApplierV12.atomicReplaceFile(tmp, target)
            }
        }
        PatchApplierV12.stampProjectRevisionIfManifestPresent(projectDir, op.revisionBefore)
        undoStack.removeLast()
        redoStack.addLast(op)
        while (redoStack.size > maxHistoryEntries) redoStack.removeFirst()
        persistHistory(projectDir)
        return UndoRedoStepResultV12(
            ok = true,
            operationId = op.operationId,
            newRevision = op.revisionBefore,
            affectedPaths = op.targetPaths
        )
    }

    @Synchronized
    fun redo(projectDir: File): UndoRedoStepResultV12 {
        val op = redoStack.lastOrNull() ?: return UndoRedoStepResultV12(
            ok = false,
            errorCode = "E_REDO_EMPTY",
            errorMessage = "Nothing to redo."
        )
        val liveRev = PatchApplierV12.readProjectRevision(projectDir)
        if (liveRev != op.revisionBefore) {
            return UndoRedoStepResultV12(
                ok = false,
                operationId = op.operationId,
                errorCode = "E_REDO_REVISION_CONFLICT",
                errorMessage = "Project changed externally (expected revision ${op.revisionBefore}, live $liveRev)."
            )
        }
        for (path in op.targetPaths) {
            val target = PatchApplierV12.resolveConfinedEditableFile(projectDir, path)
            val expectedBefore = op.beforeContents[path]
            val actualNow = if (target.isFile) target.readText(StandardCharsets.UTF_8) else null
            if (actualNow != expectedBefore) {
                return UndoRedoStepResultV12(
                    ok = false,
                    operationId = op.operationId,
                    errorCode = "E_REDO_EXTERNAL_CHANGE",
                    errorMessage = "File '$path' diverged from expected redo base."
                )
            }
            val reapply = op.afterContents[path]
            if (reapply != null) {
                val errs = PatchApplierV12.validateProposedFileStatic(path, reapply)
                if (errs.isNotEmpty()) {
                    return UndoRedoStepResultV12(
                        ok = false,
                        operationId = op.operationId,
                        errorCode = "E_REDO_VALIDATION_FAILED",
                        errorMessage = errs.joinToString("; ")
                    )
                }
            }
        }
        for (path in op.targetPaths) {
            val target = PatchApplierV12.resolveConfinedEditableFile(projectDir, path)
            val reapply = op.afterContents[path]
            if (reapply != null) {
                val tmp = File(target.parentFile, "${target.name}.redo.tmp")
                PatchApplierV12.writeFsync(tmp, reapply.toByteArray(StandardCharsets.UTF_8))
                PatchApplierV12.atomicReplaceFile(tmp, target)
            }
        }
        PatchApplierV12.stampProjectRevisionIfManifestPresent(projectDir, op.revisionAfter)
        redoStack.removeLast()
        undoStack.addLast(op)
        while (undoStack.size > maxHistoryEntries) undoStack.removeFirst()
        persistHistory(projectDir)
        return UndoRedoStepResultV12(
            ok = true,
            operationId = op.operationId,
            newRevision = op.revisionAfter,
            affectedPaths = op.targetPaths
        )
    }

    private fun historyFile(projectDir: File): File = File(File(projectDir, "history"), "undo_redo.json")

    private fun persistHistory(projectDir: File) {
        val file = historyFile(projectDir)
        file.parentFile?.mkdirs()
        val obj = JSONObject().apply {
            put("undo", JSONArray().apply { undoStack.forEach { put(it.toJson()) } })
            put("redo", JSONArray().apply { redoStack.forEach { put(it.toJson()) } })
        }
        val tmp = File(file.parentFile, "${file.name}.tmp")
        PatchApplierV12.writeFsync(tmp, obj.toString(2).toByteArray(StandardCharsets.UTF_8))
        PatchApplierV12.atomicReplaceFile(tmp, file)
    }
}
