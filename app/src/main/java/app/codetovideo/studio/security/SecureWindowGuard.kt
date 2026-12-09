package app.codetovideo.studio.security

import android.app.Activity
import android.view.Window
import android.view.WindowManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import java.util.WeakHashMap

/**
 * Pure, JVM-testable reference-counted state machine for `WindowManager.LayoutParams.FLAG_SECURE`.
 *
 * Guarantees:
 * - Overlapping sensitive modals (e.g. `SecurityCenterModal` + `AiSettingsOverlay`) never drop
 *   `FLAG_SECURE` while at least one sensitive owner remains active.
 * - Pre-existing window `FLAG_SECURE` state is preserved on teardown.
 * - Duplicate acquire/release calls for the same owner token are idempotent.
 * - Forced teardown (`releaseAll`) cleanly restores original non-secure state on `ON_STOP`/`ON_DESTROY`.
 */
class SecureWindowRefCounter {
    private val activeOwners = linkedSetOf<String>()
    private var hadPreExistingFlag: Boolean = false
    private var flagAppliedByGuard: Boolean = false

    val activeCount: Int
        get() = synchronized(this) { activeOwners.size }

    val isSecured: Boolean
        get() = synchronized(this) { hadPreExistingFlag || flagAppliedByGuard }

    fun acquire(
        ownerToken: String,
        currentFlagPresent: Boolean,
        applySecureFlag: () -> Unit
    ): Boolean = synchronized(this) {
        if (ownerToken.isBlank()) return false
        if (activeOwners.isEmpty()) {
            hadPreExistingFlag = currentFlagPresent
        }
        val added = activeOwners.add(ownerToken)
        if (!flagAppliedByGuard) {
            applySecureFlag()
            flagAppliedByGuard = true
        }
        added
    }

    fun release(
        ownerToken: String,
        clearSecureFlag: () -> Unit
    ): Boolean = synchronized(this) {
        val removed = activeOwners.remove(ownerToken)
        if (activeOwners.isEmpty() && flagAppliedByGuard) {
            if (!hadPreExistingFlag) {
                clearSecureFlag()
            }
            flagAppliedByGuard = false
            hadPreExistingFlag = false
        }
        removed
    }

    fun releaseAll(clearSecureFlag: () -> Unit) = synchronized(this) {
        activeOwners.clear()
        if (flagAppliedByGuard) {
            if (!hadPreExistingFlag) {
                clearSecureFlag()
            }
            flagAppliedByGuard = false
            hadPreExistingFlag = false
        }
    }
}

/**
 * Centralized Activity/Window-scoped `FLAG_SECURE` guard shared across all sensitive Studio surfaces
 * (`SecurityCenterModal`, `AiSettingsOverlay`, and BYOK credential entry overlays).
 */
object SecureWindowGuard {
    private val counters = WeakHashMap<Window, SecureWindowRefCounter>()

    private fun counterFor(window: Window): SecureWindowRefCounter = synchronized(counters) {
        counters.getOrPut(window) { SecureWindowRefCounter() }
    }

    fun acquire(activity: Activity?, ownerToken: String) {
        val window = activity?.window ?: return
        val counter = counterFor(window)
        val currentlySecure = ((window.attributes?.flags ?: 0) and WindowManager.LayoutParams.FLAG_SECURE) != 0
        counter.acquire(ownerToken, currentlySecure) {
            runCatching { window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) }
        }
    }

    fun release(activity: Activity?, ownerToken: String) {
        val window = activity?.window ?: return
        val counter = counterFor(window)
        counter.release(ownerToken) {
            runCatching { window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }
        }
    }

    fun releaseAll(activity: Activity?) {
        val window = activity?.window ?: return
        val counter = counterFor(window)
        counter.releaseAll {
            runCatching { window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }
        }
    }

    fun activeOwnerCount(activity: Activity?): Int {
        val window = activity?.window ?: return 0
        return counterFor(window).activeCount
    }
}

/**
 * Composable lifecycle-aware guard that enforces `FLAG_SECURE` while the composable is in the
 * composition and active, releasing cleanly on disposal or `ON_STOP` / `ON_DESTROY` and re-acquiring
 * on `ON_START`.
 */
@Composable
fun SecureWindowEffect(activity: Activity?, ownerToken: String) {
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(activity, lifecycleOwner, ownerToken) {
        SecureWindowGuard.acquire(activity, ownerToken)
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> SecureWindowGuard.acquire(activity, ownerToken)
                Lifecycle.Event.ON_STOP,
                Lifecycle.Event.ON_DESTROY -> SecureWindowGuard.release(activity, ownerToken)
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            SecureWindowGuard.release(activity, ownerToken)
        }
    }
}
