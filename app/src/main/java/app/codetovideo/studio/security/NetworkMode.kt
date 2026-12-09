package app.codetovideo.studio.security

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Single Source of Truth for Hybrid Cloud-Asset Studio network connectivity mode.
 *
 * Invariants:
 * - Default mode is strictly [NetworkMode.OFFLINE] (0 network bytes, 100% v8.0 parity).
 * - Even when [NetworkMode.ONLINE] is active, WebView remains 100% isolated from the internet (I1);
 *   only the native Kotlin pre-flight module in package `net/` may perform network requests (I2).
 * - Switching from [NetworkMode.ONLINE] to [NetworkMode.OFFLINE] immediately invokes all
 *   registered abort listeners to cancel in-flight OkHttp calls and background pre-fetchers.
 */
enum class NetworkMode {
    OFFLINE,
    ONLINE;

    companion object {
        fun fromStringOrDefault(raw: String?): NetworkMode {
            return when (raw?.trim()?.uppercase()) {
                "ONLINE" -> ONLINE
                else -> OFFLINE
            }
        }
    }
}

fun interface OfflineSwitchListener {
    fun onSwitchedToOffline()
}

/**
 * Thrown immediately by [app.codetovideo.studio.net.SecureAssetDownloader] when any network request
 * is attempted while [NetworkMode.OFFLINE] is active (Hard Offline Kill-Switch, Invariant I2).
 */
class OfflineBlockedException(
    message: String = "Koneksi jaringan diblokir oleh Hard Kill-Switch karena Mode Offline aktif."
) : SecurityException(message)

class NetworkModeController(
    private val preferences: SharedPreferences? = null,
    initialFeatureFlagUnlocked: Boolean = true
) {
    private val _mode = MutableStateFlow(loadInitialMode())
    val mode: StateFlow<NetworkMode> = _mode.asStateFlow()

    @Volatile
    var onlineFeatureEnabled: Boolean = initialFeatureFlagUnlocked

    private val offlineListeners = CopyOnWriteArrayList<OfflineSwitchListener>()

    private fun loadInitialMode(): NetworkMode {
        val raw = runCatching { preferences?.getString(PREF_KEY_NETWORK_MODE, null) }.getOrNull()
        return NetworkMode.fromStringOrDefault(raw)
    }

    val currentMode: NetworkMode
        get() = if (!onlineFeatureEnabled) NetworkMode.OFFLINE else _mode.value

    val isOnlineAllowed: Boolean
        get() = onlineFeatureEnabled && _mode.value == NetworkMode.ONLINE

    @Synchronized
    fun setMode(target: NetworkMode): NetworkMode {
        val effective = if (!onlineFeatureEnabled) NetworkMode.OFFLINE else target
        val previous = _mode.value
        _mode.value = effective
        runCatching {
            preferences?.edit()?.putString(PREF_KEY_NETWORK_MODE, effective.name)?.apply()
        }
        if (effective == NetworkMode.OFFLINE && previous != NetworkMode.OFFLINE) {
            notifyOfflineSwitch()
        } else if (effective == NetworkMode.OFFLINE) {
            // Always fire abort listeners on explicit OFFLINE request as a hard kill-switch guarantee
            notifyOfflineSwitch()
        }
        return effective
    }

    fun forceOfflineKillSwitch() {
        setMode(NetworkMode.OFFLINE)
    }

    fun registerOfflineSwitchListener(listener: OfflineSwitchListener) {
        if (!offlineListeners.contains(listener)) {
            offlineListeners.add(listener)
        }
    }

    fun unregisterOfflineSwitchListener(listener: OfflineSwitchListener) {
        offlineListeners.remove(listener)
    }

    fun snapshotListeners(): List<OfflineSwitchListener> = offlineListeners.toList()

    fun clearListeners() {
        offlineListeners.clear()
    }

    private fun notifyOfflineSwitch() {
        for (listener in offlineListeners) {
            runCatching { listener.onSwitchedToOffline() }
        }
    }

    companion object {
        const val PREFS_NAME = "ctv_security_prefs_v9"
        const val PREF_KEY_NETWORK_MODE = "network_mode"
    }
}

/**
 * Process-wide singleton access point for [NetworkMode] state and offline kill-switch listeners.
 */
object NetworkModeManager {
    @Volatile
    private var controller: NetworkModeController = NetworkModeController(preferences = null)

    val currentController: NetworkModeController
        get() = controller

    @Synchronized
    fun initialize(context: Context) {
        val prefs = context.applicationContext.getSharedPreferences(
            NetworkModeController.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        val existingListeners = controller.snapshotListeners()
        controller = NetworkModeController(preferences = prefs).also { next ->
            existingListeners.forEach { next.registerOfflineSwitchListener(it) }
        }
    }

    @Synchronized
    fun replaceControllerForTesting(custom: NetworkModeController) {
        controller = custom
    }

    val modeFlow: StateFlow<NetworkMode>
        get() = controller.mode

    val currentMode: NetworkMode
        get() = controller.currentMode

    val isOnlineAllowed: Boolean
        get() = controller.isOnlineAllowed

    fun setMode(target: NetworkMode): NetworkMode = controller.setMode(target)

    fun forceOfflineKillSwitch() = controller.forceOfflineKillSwitch()

    fun registerOfflineSwitchListener(listener: OfflineSwitchListener) {
        controller.registerOfflineSwitchListener(listener)
    }

    fun unregisterOfflineSwitchListener(listener: OfflineSwitchListener) {
        controller.unregisterOfflineSwitchListener(listener)
    }
}
