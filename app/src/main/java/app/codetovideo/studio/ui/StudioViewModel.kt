package app.codetovideo.studio.ui

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import app.codetovideo.studio.core.AudioCue
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ProjectRepository
import app.codetovideo.studio.core.RenderSettings
import app.codetovideo.studio.core.ScriptAutoSanitizer
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.core.StudioSubtitleConfig
import app.codetovideo.studio.net.ProjectAssetLock
import app.codetovideo.studio.render.PreviewProfile
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.render.RuntimeSnapshot
import app.codetovideo.studio.storage.QuarantinedImportPreview
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Metadata-only immutable Undo/Redo snapshot.
 * Never duplicates media or vault binary blobs; keeps lightweight immutable [ProjectAssetLock] refs.
 */
data class UndoProjectSnapshot(
    val name: String,
    val sourceBody: String,
    val propsValues: Map<String, String>,
    val renderSettings: RenderSettings,
    val audioCueOverrides: List<AudioCue>?,
    val subtitleConfig: StudioSubtitleConfig,
    val assetLockRef: ProjectAssetLock
) {
    companion object {
        fun from(project: StudioProject): UndoProjectSnapshot = UndoProjectSnapshot(
            name = project.name,
            sourceBody = project.sourceBody,
            propsValues = project.propsValues.toMap(),
            renderSettings = project.renderSettings,
            audioCueOverrides = project.audioCueOverrides?.toList(),
            subtitleConfig = project.subtitleConfig,
            assetLockRef = project.assetLock
        )
    }

    fun applyTo(base: StudioProject): StudioProject = base.copy(
        name = name,
        sourceBody = sourceBody,
        propsValues = propsValues,
        renderSettings = renderSettings,
        audioCueOverrides = audioCueOverrides,
        subtitleConfig = subtitleConfig,
        assetLock = assetLockRef
    )
}

/**
 * Bounded, non-destructive metadata-only Undo/Redo stack.
 */
class UndoRedoManager(
    private val maxEntries: Int = 30
) {
    private val undoStack = ArrayDeque<UndoProjectSnapshot>()
    private val redoStack = ArrayDeque<UndoProjectSnapshot>()

    val canUndo: Boolean get() = undoStack.isNotEmpty()
    val canRedo: Boolean get() = redoStack.isNotEmpty()
    val undoDepth: Int get() = undoStack.size
    val redoDepth: Int get() = redoStack.size

    fun recordBeforeMutation(currentProject: StudioProject) {
        val snap = UndoProjectSnapshot.from(currentProject)
        if (undoStack.lastOrNull() == snap) return
        undoStack.addLast(snap)
        while (undoStack.size > maxEntries) {
            undoStack.removeFirst()
        }
        redoStack.clear()
    }

    fun undo(currentProject: StudioProject): StudioProject? {
        if (undoStack.isEmpty()) return null
        val previous = undoStack.removeLast()
        redoStack.addLast(UndoProjectSnapshot.from(currentProject))
        while (redoStack.size > maxEntries) {
            redoStack.removeFirst()
        }
        return previous.applyTo(currentProject)
    }

    fun redo(currentProject: StudioProject): StudioProject? {
        if (redoStack.isEmpty()) return null
        val next = redoStack.removeLast()
        undoStack.addLast(UndoProjectSnapshot.from(currentProject))
        while (undoStack.size > maxEntries) {
            undoStack.removeFirst()
        }
        return next.applyTo(currentProject)
    }

    fun clear() {
        undoStack.clear()
        redoStack.clear()
    }
}

sealed class AutosaveStatus {
    data object Idle : AutosaveStatus()
    data object Pending : AutosaveStatus()
    data object Saving : AutosaveStatus()
    data class Saved(val epochMs: Long) : AutosaveStatus()
    data class Failed(val reason: String) : AutosaveStatus()
}

/**
 * Debounced, cancellable, atomic `Dispatchers.IO` autosave coordinator.
 */
class AutosaveCoordinator(
    private val scope: CoroutineScope,
    private val ioDispatcher: CoroutineDispatcher = Dispatchers.IO,
    private val debounceMs: Long = 600L,
    private val saveAction: (StudioProject) -> StudioProject,
    private val onStatusChange: (AutosaveStatus) -> Unit = {},
    private val onSaved: (StudioProject) -> Unit = {}
) {
    private var pendingJob: Job? = null
    @Volatile private var latestProject: StudioProject? = null

    fun schedule(project: StudioProject) {
        latestProject = project
        pendingJob?.cancel()
        onStatusChange(AutosaveStatus.Pending)
        pendingJob = scope.launch {
            delay(debounceMs)
            persistInternal(project)
        }
    }

    suspend fun flushNow(explicitProject: StudioProject? = null): Result<StudioProject>? {
        val target = explicitProject ?: latestProject ?: return null
        pendingJob?.cancel()
        pendingJob = null
        return persistInternal(target)
    }

    fun cancelPending() {
        pendingJob?.cancel()
        pendingJob = null
    }

    private suspend fun persistInternal(project: StudioProject): Result<StudioProject> {
        onStatusChange(AutosaveStatus.Saving)
        val result = withContext(ioDispatcher) {
            runCatching { saveAction(project) }
        }
        result.onSuccess { saved ->
            onStatusChange(AutosaveStatus.Saved(saved.updatedAtEpochMs))
            onSaved(saved)
        }.onFailure { err ->
            onStatusChange(AutosaveStatus.Failed(err.message ?: "Gagal menyimpan proyek"))
        }
        return result
    }
}

/**
 * Studio Telemetry Model (Phase 5.6):
 * Strictly separates Measured telemetry from Estimated projections so the HUD never
 * misrepresents estimates as measured hardware metrics.
 */
data class StudioTelemetrySnapshot(
    // Measured metrics
    val outputWidthPx: Int = 1080,
    val outputHeightPx: Int = 1920,
    val previewWidthPx: Int = 540,
    val previewHeightPx: Int = 960,
    val activeProfile: PreviewProfile = PreviewProfile.REFERENCE,
    val currentFrame: Int = 0,
    val totalFrames: Int = 150,
    val isExporting: Boolean = false,
    val exportCompletedFrames: Int = 0,
    val lastFrameRenderMs: Double = 0.0,
    val avgFrameRenderMs: Double = 0.0,
    val measuredFps: Double = 0.0,
    val droppedPreviewFrames: Int = 0,
    val gpuTierLabel: String = "Hardware WebGL2",
    val isSoftwareGpu: Boolean = false,
    val uses3dPipeline: Boolean = false,
    val activeWarnings: List<String> = emptyList(),
    // Explicitly Estimated projections
    val estimatedRemainingSec: Int? = null,
    val estimatedTotalExportSec: Int? = null
) {
    val renderProgressFraction: Float
        get() = if (totalFrames > 0) {
            val done = if (isExporting) exportCompletedFrames else (currentFrame + 1)
            (done.toFloat() / totalFrames.toFloat()).coerceIn(0f, 1f)
        } else 0f
}

enum class ExportUiPhase(val labelId: String) {
    IDLE("Siap"),
    WAITING("Menunggu"),
    PREPARING("Mempersiapkan"),
    RENDERING("Merender"),
    SAVING("Menyimpan"),
    SUCCESS("Berhasil"),
    FAILED("Gagal"),
    CANCELLED("Dibatalkan")
}

data class ExportUiState(
    val phase: ExportUiPhase = ExportUiPhase.IDLE,
    val doneFrames: Int = 0,
    val totalFrames: Int = 0,
    val message: String = "",
    val lastMasteredLufs: Double? = null,
    val isBatch: Boolean = false,
    val isDraft: Boolean = false
) {
    val isActive: Boolean
        get() = phase == ExportUiPhase.WAITING ||
            phase == ExportUiPhase.PREPARING ||
            phase == ExportUiPhase.RENDERING ||
            phase == ExportUiPhase.SAVING
}

data class StudioUiState(
    val project: StudioProject = StudioProject(),
    val selectedTabIndex: Int = 0,
    val editorModeIndex: Int = 0, // 0 = Kreator, 1 = Pro
    val renderSubTabIndex: Int = 0, // 0 = Timeline, 1 = Audio, 2 = Tampilan, 3 = Export
    val creatorPrompt: String = "",
    val creatorStyleKey: String = "apple_keynote",
    val creatorRevisionPrompt: String = "",
    val previewFrame: Int = 0,
    val previewProfileOverride: PreviewProfile? = null,
    val canUndo: Boolean = false,
    val canRedo: Boolean = false,
    val autosaveStatus: AutosaveStatus = AutosaveStatus.Idle,
    val projectsVersion: Int = 0,
    val aiHistory: List<StudioProject> = emptyList(),
    val aiHistoryLabels: List<String> = emptyList(),
    val lastAiChangeSummary: String? = null,
    val isAiAutoFixing: Boolean = false,
    val aiAutoFixStatus: String = "",
    val pendingQuarantine: QuarantinedImportPreview? = null,
    val runtimeSnapshot: RuntimeSnapshot = RuntimeSnapshot(),
    val runtimeError: RuntimeErrorInfo? = null,
    val blankFrameWarning: String? = null,
    val telemetry: StudioTelemetrySnapshot = StudioTelemetrySnapshot(),
    val exportState: ExportUiState = ExportUiState(),
    val audioFailureMessage: String? = null
)

/**
 * Configuration-change & process-death resilient MVVM ViewModel for CodeToVideo Studio.
 * Delegates persistence to [AutosaveCoordinator] and undo history to [UndoRedoManager].
 */
class StudioViewModel(
    private val repository: ProjectRepository,
    private val savedStateHandle: SavedStateHandle = SavedStateHandle(),
    private val ioDispatcher: CoroutineDispatcher = Dispatchers.IO,
    autosaveDebounceMs: Long = 600L
) : ViewModel() {

    private val undoManager = UndoRedoManager(maxEntries = 30)
    private val frameTimeWindowMs = ArrayDeque<Double>()

    private val initialProject: StudioProject = run {
        val restoredId = savedStateHandle.get<String>(KEY_ACTIVE_PROJECT_ID)
        val restored = restoredId?.let { repository.loadById(it) }
        restored ?: repository.loadOrCreate()
    }

    private val _uiState = MutableStateFlow(
        StudioUiState(
            project = initialProject,
            selectedTabIndex = (savedStateHandle.get<Int>(KEY_SELECTED_TAB) ?: 0).coerceIn(0, 4),
            editorModeIndex = (savedStateHandle.get<Int>(KEY_EDITOR_MODE) ?: 0).coerceIn(0, 1),
            renderSubTabIndex = (savedStateHandle.get<Int>(KEY_RENDER_SUBTAB) ?: 0).coerceIn(0, 3),
            creatorPrompt = savedStateHandle.get<String>(KEY_CREATOR_PROMPT) ?: "",
            creatorStyleKey = savedStateHandle.get<String>(KEY_CREATOR_STYLE) ?: "apple_keynote",
            creatorRevisionPrompt = savedStateHandle.get<String>(KEY_CREATOR_REVISION) ?: "",
            previewFrame = savedStateHandle.get<Int>(KEY_PREVIEW_FRAME) ?: 0,
            telemetry = initialTelemetryFor(initialProject)
        )
    )
    val uiState: StateFlow<StudioUiState> = _uiState.asStateFlow()

    val autosaveCoordinator = AutosaveCoordinator(
        scope = viewModelScope,
        ioDispatcher = ioDispatcher,
        debounceMs = autosaveDebounceMs,
        saveAction = { proj -> repository.save(proj) },
        onStatusChange = { status ->
            _uiState.update { it.copy(autosaveStatus = status) }
        },
        onSaved = { saved ->
            savedStateHandle[KEY_ACTIVE_PROJECT_ID] = saved.projectId
            _uiState.update { it.copy(projectsVersion = it.projectsVersion + 1) }
        }
    )

    init {
        savedStateHandle[KEY_ACTIVE_PROJECT_ID] = initialProject.projectId
    }

    fun selectTab(index: Int) {
        val clamped = index.coerceIn(0, 4)
        savedStateHandle[KEY_SELECTED_TAB] = clamped
        _uiState.update { it.copy(selectedTabIndex = clamped) }
    }

    fun selectEditorMode(index: Int) {
        val clamped = index.coerceIn(0, 1)
        savedStateHandle[KEY_EDITOR_MODE] = clamped
        _uiState.update { it.copy(editorModeIndex = clamped) }
    }

    fun selectRenderSubTab(index: Int) {
        val clamped = index.coerceIn(0, 3)
        savedStateHandle[KEY_RENDER_SUBTAB] = clamped
        _uiState.update { it.copy(renderSubTabIndex = clamped) }
    }

    fun updateCreatorPrompt(text: String) {
        savedStateHandle[KEY_CREATOR_PROMPT] = text
        _uiState.update { it.copy(creatorPrompt = text) }
    }

    fun updateCreatorStyle(styleKey: String) {
        savedStateHandle[KEY_CREATOR_STYLE] = styleKey
        _uiState.update { it.copy(creatorStyleKey = styleKey) }
    }

    fun updateCreatorRevisionPrompt(text: String) {
        savedStateHandle[KEY_CREATOR_REVISION] = text
        _uiState.update { it.copy(creatorRevisionPrompt = text) }
    }

    fun updateExportState(transform: (ExportUiState) -> ExportUiState) {
        _uiState.update { cur -> cur.copy(exportState = transform(cur.exportState)) }
    }

    fun setPreviewFrame(frame: Int) {
        val total = _uiState.value.project.renderSettings.totalFrames().coerceAtLeast(1)
        val clamped = frame.coerceIn(0, total - 1)
        savedStateHandle[KEY_PREVIEW_FRAME] = clamped
        _uiState.update { cur ->
            cur.copy(
                previewFrame = clamped,
                telemetry = cur.telemetry.copy(currentFrame = clamped, totalFrames = total)
            )
        }
    }

    fun setPreviewProfileOverride(profile: PreviewProfile?) {
        _uiState.update { it.copy(previewProfileOverride = profile) }
    }

    fun updateProject(
        nextProject: StudioProject,
        pushUndo: Boolean = false,
        scheduleAutosave: Boolean = true
    ) {
        val current = _uiState.value.project
        if (nextProject == current) return
        val switchingProject = nextProject.projectId != current.projectId
        if (switchingProject) {
            undoManager.clear()
        } else if (pushUndo) {
            undoManager.recordBeforeMutation(current)
        }
        savedStateHandle[KEY_ACTIVE_PROJECT_ID] = nextProject.projectId
        val (outW, outH) = nextProject.renderSettings.dimensions()
        val totalF = nextProject.renderSettings.totalFrames()
        _uiState.update { cur ->
            cur.copy(
                project = nextProject,
                previewFrame = cur.previewFrame.coerceIn(0, (totalF - 1).coerceAtLeast(0)),
                canUndo = undoManager.canUndo,
                canRedo = undoManager.canRedo,
                telemetry = cur.telemetry.copy(
                    outputWidthPx = outW,
                    outputHeightPx = outH,
                    totalFrames = totalF
                )
            )
        }
        if (scheduleAutosave) {
            autosaveCoordinator.schedule(nextProject)
        }
    }

    fun applySourceUpdate(
        newSource: String,
        syncMetaFields: Boolean = false,
        pushUndo: Boolean = true,
        explicitName: String? = null
    ): StudioProject {
        val current = _uiState.value.project
        val rawTrimmed = newSource.take(ProjectMetadataParser.MAX_SOURCE_CHARS)
        val trimmed = if (syncMetaFields) {
            ScriptAutoSanitizer.sanitizeSourceCode(rawTrimmed)
        } else {
            rawTrimmed
        }
        if (pushUndo && trimmed != current.sourceBody) {
            undoManager.recordBeforeMutation(current)
        }
        val syncedName = explicitName?.takeIf { it.isNotBlank() }
            ?: ProjectMetadataParser.resolveSyncedTitle(trimmed, current.name)
        val updated = if (syncMetaFields) {
            val meta = runCatching { ProjectMetadataParser.parse(trimmed) }.getOrNull()
            val compMeta = ScriptAutoSanitizer.extractRemotionCompositionMeta(trimmed)
            val nextDur = meta?.defaultDurationSeconds
                ?: compMeta?.durationSeconds()
                ?: current.renderSettings.durationSeconds
            val nextFps = compMeta?.fps?.takeIf { it in setOf(24, 30, 60) } ?: current.renderSettings.fps
            val nextAspect = compMeta?.aspectRatio() ?: current.renderSettings.aspect
            val nextGrade = meta?.colorGrade?.takeIf { it in StudioProject.COLOR_GRADE_PRESETS } ?: "none"
            val nextBgm = meta?.audio?.bgmPreset ?: "none"
            current.copy(
                name = syncedName,
                sourceBody = trimmed,
                propsValues = emptyMap(),
                audioCueOverrides = null,
                subtitleConfig = StudioSubtitleConfig(),
                renderSettings = current.renderSettings.copy(
                    durationSeconds = nextDur,
                    fps = nextFps,
                    aspect = nextAspect,
                    colorGradePreset = nextGrade,
                    bgmPreset = nextBgm
                )
            )
        } else {
            current.copy(name = syncedName, sourceBody = trimmed)
        }
        updateProject(updated, pushUndo = false, scheduleAutosave = true)
        if (syncMetaFields) {
            _uiState.update { it.copy(runtimeError = null, blankFrameWarning = null) }
        }
        return updated
    }

    fun undo(): StudioProject? {
        val current = _uiState.value.project
        val restored = undoManager.undo(current) ?: return null
        updateProject(restored, pushUndo = false, scheduleAutosave = true)
        return restored
    }

    fun redo(): StudioProject? {
        val current = _uiState.value.project
        val restored = undoManager.redo(current) ?: return null
        updateProject(restored, pushUndo = false, scheduleAutosave = true)
        return restored
    }

    fun pushAiHistory(previousProject: StudioProject, summaryLabel: String = "Revisi AI") {
        _uiState.update { cur ->
            val next = (cur.aiHistory + previousProject).takeLast(12)
            val nextLabels = (cur.aiHistoryLabels + summaryLabel.take(80)).takeLast(12)
            cur.copy(aiHistory = next, aiHistoryLabels = nextLabels)
        }
    }

    fun popAiHistory(): StudioProject? {
        val list = _uiState.value.aiHistory
        if (list.isEmpty()) return null
        val prev = list.last()
        _uiState.update {
            it.copy(
                aiHistory = list.dropLast(1),
                aiHistoryLabels = it.aiHistoryLabels.dropLast(1),
                lastAiChangeSummary = null
            )
        }
        updateProject(prev, pushUndo = true, scheduleAutosave = true)
        return prev
    }

    fun restoreAiHistoryAt(index: Int): StudioProject? {
        val list = _uiState.value.aiHistory
        if (index !in list.indices) return null
        val target = list[index]
        _uiState.update { it.copy(lastAiChangeSummary = null) }
        updateProject(target, pushUndo = true, scheduleAutosave = true)
        return target
    }

    fun setLastAiChangeSummary(summary: String?) {
        _uiState.update { it.copy(lastAiChangeSummary = summary?.take(120)) }
    }

    fun setAiAutoFixState(running: Boolean, status: String = "") {
        _uiState.update { it.copy(isAiAutoFixing = running, aiAutoFixStatus = status) }
    }

    fun setPendingQuarantine(preview: QuarantinedImportPreview?) {
        _uiState.update { it.copy(pendingQuarantine = preview) }
    }

    fun setAudioFailureMessage(message: String?) {
        _uiState.update { it.copy(audioFailureMessage = message) }
    }

    fun notifyProjectsChanged() {
        _uiState.update { it.copy(projectsVersion = it.projectsVersion + 1) }
    }

    fun onRuntimeSnapshotUpdated(
        snapshot: RuntimeSnapshot,
        error: RuntimeErrorInfo?,
        blankWarning: String?,
        lastRenderMs: Double,
        previewWidth: Int,
        previewHeight: Int,
        uses3d: Boolean,
        isSoftwareGpu: Boolean,
        droppedPreviewFrames: Int = _uiState.value.telemetry.droppedPreviewFrames
    ) {
        val avgMs = synchronized(frameTimeWindowMs) {
            if (lastRenderMs > 0.0) {
                frameTimeWindowMs.addLast(lastRenderMs)
                while (frameTimeWindowMs.size > 20) frameTimeWindowMs.removeFirst()
            }
            if (frameTimeWindowMs.isNotEmpty()) frameTimeWindowMs.average() else lastRenderMs
        }
        val measuredFps = if (avgMs > 0.1) (1000.0 / avgMs).coerceAtMost(120.0) else 0.0
        val warnings = buildList {
            if (!blankWarning.isNullOrBlank()) add(blankWarning)
            if (isSoftwareGpu) add("Software GPU fallback terdeteksi (performa 3D lebih lambat)")
            if (error != null) add(error.rawMessage.take(120))
        }
        _uiState.update { cur ->
            val (outW, outH) = cur.project.renderSettings.dimensions()
            val totalF = cur.project.renderSettings.totalFrames()
            val estTotal = if (avgMs > 0.5) ((avgMs * totalF) / 1000.0).toInt().coerceAtLeast(1) else null
            cur.copy(
                runtimeSnapshot = snapshot,
                runtimeError = error,
                blankFrameWarning = blankWarning,
                telemetry = cur.telemetry.copy(
                    outputWidthPx = outW,
                    outputHeightPx = outH,
                    previewWidthPx = if (previewWidth > 0) previewWidth else cur.telemetry.previewWidthPx,
                    previewHeightPx = if (previewHeight > 0) previewHeight else cur.telemetry.previewHeightPx,
                    activeProfile = snapshot.previewProfile,
                    totalFrames = totalF,
                    lastFrameRenderMs = lastRenderMs,
                    avgFrameRenderMs = avgMs,
                    measuredFps = measuredFps,
                    droppedPreviewFrames = droppedPreviewFrames,
                    isSoftwareGpu = isSoftwareGpu,
                    gpuTierLabel = if (isSoftwareGpu) "Software Renderer" else if (uses3d) "Hardware WebGL2 (3D)" else "Hardware Canvas2D",
                    uses3dPipeline = uses3d,
                    activeWarnings = warnings,
                    estimatedTotalExportSec = estTotal
                )
            )
        }
    }

    fun onExportProgressUpdated(
        isExporting: Boolean,
        completedFrames: Int,
        totalFrames: Int,
        measuredExportFps: Double,
        estimatedRemainingSec: Int?
    ) {
        _uiState.update { cur ->
            cur.copy(
                telemetry = cur.telemetry.copy(
                    isExporting = isExporting,
                    exportCompletedFrames = completedFrames,
                    totalFrames = if (totalFrames > 0) totalFrames else cur.telemetry.totalFrames,
                    measuredFps = if (isExporting && measuredExportFps > 0.0) measuredExportFps else cur.telemetry.measuredFps,
                    estimatedRemainingSec = if (isExporting) estimatedRemainingSec else null
                )
            )
        }
    }

    fun onDroppedPreviewFramesUpdated(droppedFrames: Int) {
        _uiState.update { cur ->
            cur.copy(telemetry = cur.telemetry.copy(droppedPreviewFrames = droppedFrames))
        }
    }

    fun flushAutosaveAsync() {
        viewModelScope.launch {
            autosaveCoordinator.flushNow(_uiState.value.project)
        }
    }

    override fun onCleared() {
        autosaveCoordinator.cancelPending()
        super.onCleared()
    }

    private fun initialTelemetryFor(project: StudioProject): StudioTelemetrySnapshot {
        val (w, h) = project.renderSettings.dimensions()
        return StudioTelemetrySnapshot(
            outputWidthPx = w,
            outputHeightPx = h,
            previewWidthPx = w / 2,
            previewHeightPx = h / 2,
            totalFrames = project.renderSettings.totalFrames()
        )
    }

    class Factory(
        private val repository: ProjectRepository
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(
            modelClass: Class<T>,
            extras: androidx.lifecycle.viewmodel.CreationExtras
        ): T {
            val handle = extras.createSavedStateHandle()
            return StudioViewModel(repository = repository, savedStateHandle = handle) as T
        }

        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return StudioViewModel(repository = repository, savedStateHandle = SavedStateHandle()) as T
        }
    }

    companion object {
        private const val KEY_ACTIVE_PROJECT_ID = "active_project_id"
        private const val KEY_SELECTED_TAB = "selected_tab"
        private const val KEY_EDITOR_MODE = "editor_mode"
        private const val KEY_RENDER_SUBTAB = "render_subtab"
        private const val KEY_CREATOR_PROMPT = "creator_prompt"
        private const val KEY_CREATOR_STYLE = "creator_style"
        private const val KEY_CREATOR_REVISION = "creator_revision"
        private const val KEY_PREVIEW_FRAME = "preview_frame"
    }
}
