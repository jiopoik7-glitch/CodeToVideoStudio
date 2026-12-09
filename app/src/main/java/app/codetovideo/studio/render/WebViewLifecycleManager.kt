package app.codetovideo.studio.render

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Explicit WebView runtime lifecycle state machine (Phase 3 / Q1).
 */
enum class RuntimeLifecycleState {
    Initializing,
    Ready,
    Preflighting,
    Rendering,
    Paused,
    Cancelling,
    Failed,
    Recovering,
    Destroyed
}

/**
 * Immutable snapshot of the WebView runtime state exposed via `StateFlow<RuntimeSnapshot>`.
 */
data class RuntimeSnapshot(
    val state: RuntimeLifecycleState = RuntimeLifecycleState.Initializing,
    val projectSessionId: String = "",
    val previewProfile: PreviewProfile = PreviewProfile.REFERENCE,
    val ready: Boolean = false,
    val engineInitializing: Boolean = true,
    val exportSupported: Boolean = false,
    val webViewSandboxLocked: Boolean = false,
    val recoveryAttempts: Int = 0,
    val lastErrorMessage: String? = null,
    val stageMessage: String = "Menyiapkan Engine 3D…",
    val updatedAtMs: Long = System.currentTimeMillis()
)

/**
 * Hook interface executed by [WebViewLifecycleManager.recoverFromRendererCrash] so the
 * 10-step `onRenderProcessGone` recovery contract is 100% deterministic and JVM unit-testable.
 */
interface RendererRecoveryCallbacks {
    fun cancelPendingBridgeAndFrameRequests(reason: String)
    fun failPendingPreFlight(reason: String)
    fun invalidateProjectSessionAndRefs(): String
    fun releaseOwnedWebViewResources()
    fun recreateWebView(): Boolean
    fun reloadTrustedLocalRuntime(): Boolean
    fun restoreProjectSession(): Boolean
    fun rerunFailClosedPreFlight(): Boolean
    fun resumePreviewIfReady()
}

data class RendererRecoveryReport(
    val recovered: Boolean,
    val completedSteps: List<String>,
    val newSessionId: String,
    val finalState: RuntimeLifecycleState,
    val failureReason: String? = null
)

/**
 * Owns WebView lifecycle transitions, [RuntimeSnapshot] StateFlow emission, and deterministic
 * 10-step `onRenderProcessGone` recovery.
 */
class WebViewLifecycleManager(
    initialSessionId: String = BridgeRequestTracker.newSessionId(),
    private val clockMs: () -> Long = { System.currentTimeMillis() }
) {
    private val lock = Any()
    private val _snapshot = MutableStateFlow(
        RuntimeSnapshot(
            state = RuntimeLifecycleState.Initializing,
            projectSessionId = initialSessionId,
            updatedAtMs = clockMs()
        )
    )
    val snapshot: StateFlow<RuntimeSnapshot> = _snapshot.asStateFlow()

    val currentState: RuntimeLifecycleState
        get() = _snapshot.value.state

    fun canTransition(from: RuntimeLifecycleState, to: RuntimeLifecycleState): Boolean {
        if (from == to) return true
        return ALLOWED_TRANSITIONS[from]?.contains(to) == true
    }

    fun transitionTo(
        target: RuntimeLifecycleState,
        stageMessage: String? = null,
        errorMessage: String? = null,
        sessionId: String? = null
    ): Boolean = synchronized(lock) {
        val current = _snapshot.value
        if (!canTransition(current.state, target)) {
            return false
        }
        val nextReady = when (target) {
            RuntimeLifecycleState.Ready,
            RuntimeLifecycleState.Preflighting,
            RuntimeLifecycleState.Rendering,
            RuntimeLifecycleState.Paused,
            RuntimeLifecycleState.Cancelling -> true
            RuntimeLifecycleState.Initializing,
            RuntimeLifecycleState.Failed,
            RuntimeLifecycleState.Recovering,
            RuntimeLifecycleState.Destroyed -> false
        }
        val nextInit = target == RuntimeLifecycleState.Initializing || target == RuntimeLifecycleState.Recovering
        _snapshot.value = current.copy(
            state = target,
            projectSessionId = sessionId ?: current.projectSessionId,
            ready = nextReady,
            engineInitializing = nextInit,
            lastErrorMessage = if (target == RuntimeLifecycleState.Ready) null else (errorMessage ?: current.lastErrorMessage),
            stageMessage = stageMessage ?: current.stageMessage,
            updatedAtMs = clockMs()
        )
        true
    }

    fun updateMetadata(
        previewProfile: PreviewProfile? = null,
        projectSessionId: String? = null,
        exportSupported: Boolean? = null,
        webViewSandboxLocked: Boolean? = null,
        engineInitializing: Boolean? = null,
        stageMessage: String? = null,
        lastErrorMessage: String? = null,
        clearError: Boolean = false
    ) = synchronized(lock) {
        val cur = _snapshot.value
        _snapshot.value = cur.copy(
            previewProfile = previewProfile ?: cur.previewProfile,
            projectSessionId = projectSessionId ?: cur.projectSessionId,
            exportSupported = exportSupported ?: cur.exportSupported,
            webViewSandboxLocked = webViewSandboxLocked ?: cur.webViewSandboxLocked,
            engineInitializing = engineInitializing ?: cur.engineInitializing,
            stageMessage = stageMessage ?: cur.stageMessage,
            lastErrorMessage = if (clearError) null else (lastErrorMessage ?: cur.lastErrorMessage),
            updatedAtMs = clockMs()
        )
    }

    /**
     * Executes the mandatory 10-step `onRenderProcessGone` crash recovery flow:
     * 1. Mark runtime unavailable (`Recovering`)
     * 2. Cancel pending frame/bridge requests
     * 3. Fail/terminate `pendingPreFlight` with fail-closed error
     * 4. Invalidate stale `projectSessionId` and native bridge refs
     * 5. Release owned WebView resources
     * 6. Recreate WebView
     * 7. Reload trusted local runtime
     * 8. Restore project session
     * 9. Re-run fail-closed preflight
     * 10. Resume preview ONLY after state returns to `Ready`
     */
    fun recoverFromRendererCrash(
        reason: String,
        callbacks: RendererRecoveryCallbacks
    ): RendererRecoveryReport {
        val steps = mutableListOf<String>()
        val nextAttempts = synchronized(lock) {
            val cur = _snapshot.value
            val attempts = cur.recoveryAttempts + 1
            _snapshot.value = cur.copy(
                state = RuntimeLifecycleState.Recovering,
                ready = false,
                engineInitializing = true,
                exportSupported = false,
                recoveryAttempts = attempts,
                lastErrorMessage = reason,
                stageMessage = "Memulihkan WebView Renderer…",
                updatedAtMs = clockMs()
            )
            attempts
        }
        // Step 1
        steps += "1:mark_unavailable"

        // Step 2
        runCatching { callbacks.cancelPendingBridgeAndFrameRequests(reason) }
        steps += "2:cancel_pending_requests"

        // Step 3
        runCatching { callbacks.failPendingPreFlight(reason) }
        steps += "3:terminate_pending_preflight"

        // Step 4
        val newSessionId = runCatching { callbacks.invalidateProjectSessionAndRefs() }
            .getOrElse { BridgeRequestTracker.newSessionId() }
        updateMetadata(projectSessionId = newSessionId)
        steps += "4:invalidate_session_and_refs"

        // Step 5
        runCatching { callbacks.releaseOwnedWebViewResources() }
        steps += "5:release_webview_resources"

        // Step 6
        val recreated = runCatching { callbacks.recreateWebView() }.getOrDefault(false)
        if (!recreated) {
            transitionTo(
                RuntimeLifecycleState.Failed,
                stageMessage = "Gagal membuat ulang WebView.",
                errorMessage = "Pemulihan renderer gagal pada langkah 6 (recreate WebView). Attempt #$nextAttempts."
            )
            return RendererRecoveryReport(
                recovered = false,
                completedSteps = steps,
                newSessionId = newSessionId,
                finalState = currentState,
                failureReason = "recreateWebView returned false"
            )
        }
        steps += "6:recreate_webview"

        // Step 7
        val reloaded = runCatching { callbacks.reloadTrustedLocalRuntime() }.getOrDefault(false)
        if (!reloaded) {
            transitionTo(
                RuntimeLifecycleState.Failed,
                stageMessage = "Gagal memuat ulang runtime lokal.",
                errorMessage = "Pemulihan renderer gagal pada langkah 7 (reload trusted runtime)."
            )
            return RendererRecoveryReport(
                recovered = false,
                completedSteps = steps,
                newSessionId = newSessionId,
                finalState = currentState,
                failureReason = "reloadTrustedLocalRuntime returned false"
            )
        }
        steps += "7:reload_trusted_runtime"

        // Step 8
        val restored = runCatching { callbacks.restoreProjectSession() }.getOrDefault(false)
        if (!restored) {
            transitionTo(
                RuntimeLifecycleState.Failed,
                stageMessage = "Gagal memulihkan sesi proyek.",
                errorMessage = "Pemulihan renderer gagal pada langkah 8 (restore project session)."
            )
            return RendererRecoveryReport(
                recovered = false,
                completedSteps = steps,
                newSessionId = newSessionId,
                finalState = currentState,
                failureReason = "restoreProjectSession returned false"
            )
        }
        steps += "8:restore_project_session"

        // Step 9
        val preflightOk = runCatching { callbacks.rerunFailClosedPreFlight() }.getOrDefault(false)
        if (!preflightOk) {
            transitionTo(
                RuntimeLifecycleState.Failed,
                stageMessage = "Pre-Flight gagal setelah pemulihan renderer.",
                errorMessage = "Pemulihan renderer diblokir pada langkah 9 (fail-closed preflight)."
            )
            return RendererRecoveryReport(
                recovered = false,
                completedSteps = steps,
                newSessionId = newSessionId,
                finalState = currentState,
                failureReason = "rerunFailClosedPreFlight returned false"
            )
        }
        steps += "9:rerun_fail_closed_preflight"

        // Step 10: Transition to Ready first, THEN resume preview
        transitionTo(
            RuntimeLifecycleState.Ready,
            stageMessage = "Engine dipulihkan.",
            sessionId = newSessionId
        )
        if (currentState == RuntimeLifecycleState.Ready) {
            runCatching { callbacks.resumePreviewIfReady() }
            steps += "10:resume_preview_after_ready"
        }

        return RendererRecoveryReport(
            recovered = currentState == RuntimeLifecycleState.Ready,
            completedSteps = steps,
            newSessionId = newSessionId,
            finalState = currentState
        )
    }

    companion object {
        val ALLOWED_TRANSITIONS: Map<RuntimeLifecycleState, Set<RuntimeLifecycleState>> = mapOf(
            RuntimeLifecycleState.Initializing to setOf(
                RuntimeLifecycleState.Ready,
                RuntimeLifecycleState.Failed,
                RuntimeLifecycleState.Recovering,
                RuntimeLifecycleState.Destroyed
            ),
            RuntimeLifecycleState.Ready to setOf(
                RuntimeLifecycleState.Preflighting,
                RuntimeLifecycleState.Rendering,
                RuntimeLifecycleState.Paused,
                RuntimeLifecycleState.Cancelling,
                RuntimeLifecycleState.Failed,
                RuntimeLifecycleState.Recovering,
                RuntimeLifecycleState.Destroyed
            ),
            RuntimeLifecycleState.Preflighting to setOf(
                RuntimeLifecycleState.Ready,
                RuntimeLifecycleState.Rendering,
                RuntimeLifecycleState.Cancelling,
                RuntimeLifecycleState.Failed,
                RuntimeLifecycleState.Recovering,
                RuntimeLifecycleState.Destroyed
            ),
            RuntimeLifecycleState.Rendering to setOf(
                RuntimeLifecycleState.Ready,
                RuntimeLifecycleState.Paused,
                RuntimeLifecycleState.Cancelling,
                RuntimeLifecycleState.Failed,
                RuntimeLifecycleState.Recovering,
                RuntimeLifecycleState.Destroyed
            ),
            RuntimeLifecycleState.Paused to setOf(
                RuntimeLifecycleState.Ready,
                RuntimeLifecycleState.Preflighting,
                RuntimeLifecycleState.Rendering,
                RuntimeLifecycleState.Failed,
                RuntimeLifecycleState.Recovering,
                RuntimeLifecycleState.Destroyed
            ),
            RuntimeLifecycleState.Cancelling to setOf(
                RuntimeLifecycleState.Ready,
                RuntimeLifecycleState.Paused,
                RuntimeLifecycleState.Failed,
                RuntimeLifecycleState.Recovering,
                RuntimeLifecycleState.Destroyed
            ),
            RuntimeLifecycleState.Failed to setOf(
                RuntimeLifecycleState.Recovering,
                RuntimeLifecycleState.Initializing,
                RuntimeLifecycleState.Ready,
                RuntimeLifecycleState.Destroyed
            ),
            RuntimeLifecycleState.Recovering to setOf(
                RuntimeLifecycleState.Ready,
                RuntimeLifecycleState.Failed,
                RuntimeLifecycleState.Destroyed
            ),
            RuntimeLifecycleState.Destroyed to emptySet()
        )
    }
}
