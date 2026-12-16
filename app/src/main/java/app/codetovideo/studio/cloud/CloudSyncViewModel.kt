package app.codetovideo.studio.cloud

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.codetovideo.studio.core.StudioProject
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

sealed interface CloudProjectsUiState {
    data object Loading : CloudProjectsUiState
    data class Success(val projects: List<CloudStudioProject>) : CloudProjectsUiState
    data class Error(val message: String) : CloudProjectsUiState
}

data class CloudActionStatus(
    val busy: Boolean = false,
    val message: String? = null,
    val isError: Boolean = false
)

/**
 * Per-account ViewModel instantiated ONLY when authenticated via
 * `viewModel(key = currentUserId, factory = viewModelFactory { ... })`.
 */
class CloudSyncViewModel(
    private val repository: CloudSyncRepository,
    private val currentUserId: String
) : ViewModel() {

    val projectsState: StateFlow<CloudProjectsUiState> = repository.observeProjects(currentUserId)
        .map<List<CloudStudioProject>, CloudProjectsUiState> { CloudProjectsUiState.Success(it) }
        .catch { error ->
            val firestoreError = generateSequence(error) { it.cause }
                .filterIsInstance<FirebaseFirestoreException>()
                .firstOrNull()
            if (firestoreError == null && error is CancellationException) throw error
            val rootError = firestoreError ?: error
            Log.w(TAG, "Error observing cloud projects", rootError)
            emit(CloudProjectsUiState.Error(friendlyFirestoreErrorId(rootError)))
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
            initialValue = CloudProjectsUiState.Loading
        )

    private val _actionStatus = MutableStateFlow(CloudActionStatus())
    val actionStatus: StateFlow<CloudActionStatus> = _actionStatus.asStateFlow()

    fun syncUserProfile(user: FirebaseUser) {
        viewModelScope.launch {
            repository.upsertUserProfile(user)
        }
    }

    fun syncCurrentProject(project: StudioProject, onComplete: (Boolean, String) -> Unit = { _, _ -> }) {
        if (_actionStatus.value.busy) return
        viewModelScope.launch {
            _actionStatus.value = CloudActionStatus(busy = true, message = "Mencadangkan '${project.name}' ke Cloud...")
            val res = repository.saveProject(currentUserId, project)
            res.onSuccess {
                val msg = "Proyek '${project.name}' berhasil dicadangkan ke Cloud Firestore."
                _actionStatus.value = CloudActionStatus(busy = false, message = msg, isError = false)
                onComplete(true, msg)
            }.onFailure { err ->
                val msg = friendlyFirestoreErrorId(err)
                _actionStatus.value = CloudActionStatus(busy = false, message = msg, isError = true)
                onComplete(false, msg)
            }
        }
    }

    fun syncAllLocalProjects(projects: List<StudioProject>, onComplete: (Int, Int) -> Unit = { _, _ -> }) {
        if (_actionStatus.value.busy || projects.isEmpty()) return
        viewModelScope.launch {
            _actionStatus.value = CloudActionStatus(busy = true, message = "Menyinkronkan ${projects.size} proyek lokal...")
            var ok = 0
            var fail = 0
            for (proj in projects) {
                val res = repository.saveProject(currentUserId, proj)
                if (res.isSuccess) ok++ else fail++
            }
            val msg = if (fail == 0) {
                "$ok proyek lokal berhasil disinkronkan ke Cloud."
            } else {
                "$ok proyek tersinkronkan, $fail gagal (cek ukuran/koneksi)."
            }
            _actionStatus.value = CloudActionStatus(busy = false, message = msg, isError = fail > 0)
            onComplete(ok, fail)
        }
    }

    fun deleteCloudProject(projectId: String, name: String, onComplete: (Boolean, String) -> Unit = { _, _ -> }) {
        if (_actionStatus.value.busy) return
        viewModelScope.launch {
            _actionStatus.value = CloudActionStatus(busy = true, message = "Menghapus '$name' dari Cloud...")
            val res = repository.deleteProject(currentUserId, projectId)
            res.onSuccess {
                val msg = "'$name' dihapus dari Cloud Firestore."
                _actionStatus.value = CloudActionStatus(busy = false, message = msg, isError = false)
                onComplete(true, msg)
            }.onFailure { err ->
                val msg = friendlyFirestoreErrorId(err)
                _actionStatus.value = CloudActionStatus(busy = false, message = msg, isError = true)
                onComplete(false, msg)
            }
        }
    }

    fun clearStatusMessage() {
        _actionStatus.value = _actionStatus.value.copy(message = null, isError = false)
    }

    private companion object {
        const val TAG = "CloudSyncVM"
        const val STOP_TIMEOUT_MILLIS = 5000L
    }
}
