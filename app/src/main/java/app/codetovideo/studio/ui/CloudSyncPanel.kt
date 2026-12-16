package app.codetovideo.studio.ui

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.credentials.CredentialManager
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import app.codetovideo.studio.cloud.CloudProjectsUiState
import app.codetovideo.studio.cloud.CloudStudioProject
import app.codetovideo.studio.cloud.CloudSyncRepository
import app.codetovideo.studio.cloud.CloudSyncViewModel
import app.codetovideo.studio.cloud.attemptAutoSignIn
import app.codetovideo.studio.cloud.authStateFlow
import app.codetovideo.studio.cloud.isFirebaseAuthConfigured
import app.codetovideo.studio.cloud.onGoogleSignInClicked
import app.codetovideo.studio.cloud.resolveFirestoreDatabaseId
import app.codetovideo.studio.cloud.signOutGoogleAccount
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioConfirmDialog
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import app.codetovideo.studio.ui.theme.StudioStatusBadge
import app.codetovideo.studio.ui.theme.StudioStatusTone
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import java.text.SimpleDateFormat
import java.util.Locale

/**
 * Auth-gated Firebase Firestore Cloud Sync panel embedded inside the Simpan (Projects) tab.
 *
 * Strictly guarantees:
 * - Zero Firestore reads/writes/listeners while unauthenticated.
 * - Exclusive Google Sign-In via Jetpack Credential Manager (GetSignInWithGoogleOption + GetGoogleIdOption).
 * - Per-account key(uid) + viewModel(key = uid) isolation with R.string.firestore_database_id.
 * - 100% offline-first Studio editing & MP4 rendering even when signed out.
 */
@Composable
fun CloudSyncSection(
    currentProject: StudioProject,
    localProjects: List<StudioProject>,
    onOpenCloudProject: (StudioProject) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val firebaseReady = remember(context) { isFirebaseAuthConfigured(context) }

    if (!firebaseReady) {
        val p = LocalStudioPalette.current
        CraftPanel(modifier = Modifier.testTag("cloud_sync_unconfigured_card")) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StudioIcon(CraftIcon.DATABASE, tint = p.textSecondary, size = 16.dp)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "Sinkronisasi Cloud Firestore",
                        color = p.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.5.sp,
                        fontFamily = StudioSansFamily
                    )
                    Text(
                        text = "Mode lokal aktif. Tambahkan konfigurasi google-services.json untuk mengaktifkan cadangan Cloud.",
                        color = p.textSecondary,
                        fontSize = 11.sp,
                        fontFamily = StudioSansFamily
                    )
                }
            }
        }
        return
    }

    val auth = remember { Firebase.auth }
    val authFlow = remember(auth) { auth.authStateFlow() }
    val credentialManager = remember(context) { CredentialManager.create(context) }
    val currentUser by authFlow.collectAsStateWithLifecycle(initialValue = auth.currentUser)

    // Silent startup auto sign-in for previously authorized Google accounts
    LaunchedEffect(Unit) {
        attemptAutoSignIn(
            context = context,
            credentialManager = credentialManager,
            onAuthSuccess = {},
            onUnauthenticated = {},
            scope = scope
        )
    }

    val user = currentUser
    if (user == null) {
        CloudSignInCard(
            credentialManager = credentialManager,
            onAuthSuccess = {
                Toast.makeText(context, "Berhasil masuk dengan Google", Toast.LENGTH_SHORT).show()
            }
        )
    } else {
        key(user.uid) {
            AuthenticatedCloudProjectsPanel(
                user = user,
                currentProject = currentProject,
                localProjects = localProjects,
                credentialManager = credentialManager,
                onOpenCloudProject = onOpenCloudProject
            )
        }
    }
}

@Composable
private fun CloudSignInCard(
    credentialManager: CredentialManager,
    onAuthSuccess: () -> Unit
) {
    val p = LocalStudioPalette.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var isLoading by remember { mutableStateOf(false) }
    var authError by remember { mutableStateOf<String?>(null) }

    CraftPanel(modifier = Modifier.testTag("cloud_auth_card")) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StudioIcon(CraftIcon.DATABASE, tint = p.accent, size = 16.dp)
                Text(
                    text = "Sinkronisasi Cloud Firestore",
                    color = p.textPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.5.sp,
                    fontFamily = StudioSansFamily
                )
            }
            StudioStatusBadge(label = "Opsional", tone = StudioStatusTone.NEUTRAL)
        }

        Text(
            text = "Masuk dengan akun Google untuk mencadangkan dan membuka proyek video Anda di berbagai perangkat. Proyek lokal dan render MP4 tetap bekerja 100% offline.",
            color = p.textSecondary,
            fontSize = 11.5.sp,
            lineHeight = 16.sp,
            fontFamily = StudioSansFamily
        )

        if (!authError.isNullOrBlank()) {
            Text(
                text = authError.orEmpty(),
                color = p.errorRed,
                fontSize = 11.sp,
                fontFamily = StudioSansFamily,
                modifier = Modifier.testTag("cloud_auth_error_text")
            )
        }

        CraftPrimaryCta(
            text = if (isLoading) "Menghubungkan ke Google..." else "Masuk dengan Google",
            icon = CraftIcon.GLOBE,
            enabled = !isLoading,
            onClick = {
                isLoading = true
                authError = null
                onGoogleSignInClicked(
                    context = context,
                    credentialManager = credentialManager,
                    onAuthSuccess = {
                        isLoading = false
                        onAuthSuccess()
                    },
                    onAuthError = { msg ->
                        isLoading = false
                        authError = msg
                    },
                    scope = scope,
                    onAuthCancelled = {
                        isLoading = false
                    }
                )
            },
            modifier = Modifier
                .fillMaxWidth()
                .testTag("google_sign_in_btn")
        )
    }
}

@Composable
private fun AuthenticatedCloudProjectsPanel(
    user: FirebaseUser,
    currentProject: StudioProject,
    localProjects: List<StudioProject>,
    credentialManager: CredentialManager,
    onOpenCloudProject: (StudioProject) -> Unit
) {
    val p = LocalStudioPalette.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val uid = user.uid

    // Per-account ViewModel keyed by uid so account switches never leak Firestore listeners
    val cloudVm: CloudSyncViewModel = viewModel(
        key = uid,
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[ViewModelProvider.AndroidViewModelFactory.APPLICATION_KEY]) {
                    "APPLICATION_KEY missing from CreationExtras"
                }
                val databaseId = resolveFirestoreDatabaseId(app)
                val db = FirebaseFirestore.getInstance(databaseId)
                CloudSyncViewModel(CloudSyncRepository(db), uid)
            }
        }
    )

    val projectsState by cloudVm.projectsState.collectAsStateWithLifecycle()
    val actionStatus by cloudVm.actionStatus.collectAsStateWithLifecycle()
    var deleteTarget by remember { mutableStateOf<CloudStudioProject?>(null) }
    val dateFormatter = remember { SimpleDateFormat("dd MMM yyyy, HH:mm", Locale.getDefault()) }

    LaunchedEffect(uid) {
        cloudVm.syncUserProfile(user)
    }

    CraftPanel(modifier = Modifier.testTag("cloud_synced_panel")) {
        // Account Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    StudioIcon(CraftIcon.DATABASE, tint = p.readyGreen, size = 15.dp)
                    Text(
                        text = user.displayName?.takeIf { it.isNotBlank() } ?: "Akun Google",
                        color = p.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.5.sp,
                        fontFamily = StudioSansFamily,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    StudioStatusBadge(label = "Cloud Aktif", tone = StudioStatusTone.READY)
                }
                if (!user.email.isNullOrBlank()) {
                    Text(
                        text = user.email.orEmpty(),
                        color = p.textSecondary,
                        fontSize = 10.5.sp,
                        fontFamily = StudioMonoFamily,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            CraftActionChip(
                label = "Keluar",
                onClick = {
                    signOutGoogleAccount(
                        credentialManager = credentialManager,
                        scope = scope,
                        onSignOutComplete = {
                            Toast.makeText(context, "Keluar dari akun Google", Toast.LENGTH_SHORT).show()
                        }
                    )
                },
                modifier = Modifier.testTag("google_sign_out_btn")
            )
        }

        // Sync Action Row
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            CraftPrimaryCta(
                text = if (actionStatus.busy) "Menyinkronkan..." else "Cadangkan Aktif",
                icon = CraftIcon.UPLOAD,
                enabled = !actionStatus.busy,
                onClick = {
                    cloudVm.syncCurrentProject(currentProject) { _, msg ->
                        Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                    }
                },
                modifier = Modifier
                    .weight(1f)
                    .testTag("cloud_backup_current_btn")
            )
            CraftSecondaryCta(
                text = "Sinkron Semua (${localProjects.size})",
                icon = CraftIcon.REFRESH,
                enabled = !actionStatus.busy && localProjects.isNotEmpty(),
                onClick = {
                    cloudVm.syncAllLocalProjects(localProjects) { ok, fail ->
                        val msg = if (fail == 0) "$ok proyek disinkronkan ke Cloud" else "$ok berhasil, $fail gagal"
                        Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                    }
                },
                modifier = Modifier
                    .weight(1f)
                    .testTag("cloud_sync_all_btn")
            )
        }

        if (!actionStatus.message.isNullOrBlank()) {
            Text(
                text = actionStatus.message.orEmpty(),
                color = if (actionStatus.isError) p.errorRed else p.readyGreen,
                fontSize = 11.sp,
                fontFamily = StudioSansFamily
            )
        }

        // Real-time Firestore Projects List
        when (val state = projectsState) {
            is CloudProjectsUiState.Loading -> {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.padding(vertical = 4.dp)
                ) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp,
                        color = p.accent
                    )
                    Text(
                        text = "Memuat proyek Cloud Firestore...",
                        color = p.textSecondary,
                        fontSize = 11.5.sp,
                        fontFamily = StudioSansFamily
                    )
                }
            }

            is CloudProjectsUiState.Error -> {
                Text(
                    text = state.message,
                    color = p.errorRed,
                    fontSize = 11.5.sp,
                    fontFamily = StudioSansFamily,
                    modifier = Modifier.testTag("cloud_projects_error_text")
                )
            }

            is CloudProjectsUiState.Success -> {
                if (state.projects.isEmpty()) {
                    Text(
                        text = "Belum ada proyek di Cloud. Tekan 'Cadangkan Aktif' untuk menyimpan proyek Anda ke Firestore.",
                        color = p.textMuted,
                        fontSize = 11.5.sp,
                        fontFamily = StudioSansFamily
                    )
                } else {
                    Text(
                        text = "Proyek di Cloud (${state.projects.size})",
                        color = p.accent,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        state.projects.forEach { cloudItem ->
                            val ts = cloudItem.updatedAt ?: cloudItem.createdAt ?: Timestamp.now()
                            val dateStr = remember(ts) {
                                runCatching { dateFormatter.format(ts.toDate()) }.getOrDefault("")
                            }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(p.surfaceTier2)
                                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(2.dp)
                                ) {
                                    Text(
                                        text = cloudItem.name.ifBlank { "Proyek Cloud" },
                                        color = p.textPrimary,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 12.5.sp,
                                        fontFamily = StudioSansFamily,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = "${cloudItem.aspect} • ${cloudItem.fps} FPS • ${cloudItem.durationSeconds}s" +
                                            if (dateStr.isNotBlank()) " • $dateStr" else "",
                                        color = p.textSecondary,
                                        fontSize = 10.sp,
                                        fontFamily = StudioMonoFamily,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                CraftActionChip(
                                    label = "Buka",
                                    filled = true,
                                    onClick = {
                                        onOpenCloudProject(cloudItem.toStudioProject())
                                        Toast.makeText(context, "Proyek '${cloudItem.name}' dimuat dari Cloud", Toast.LENGTH_SHORT).show()
                                    }
                                )
                                CraftActionChip(
                                    label = "Hapus",
                                    icon = CraftIcon.TRASH,
                                    onClick = { deleteTarget = cloudItem }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    val target = deleteTarget
    if (target != null) {
        StudioConfirmDialog(
            title = "Hapus dari Cloud Firestore?",
            message = "Proyek '${target.name}' akan dihapus dari cadangan Cloud Anda. Salinan lokal di perangkat tidak terpengaruh.",
            confirmLabel = "Hapus Cloud",
            dismissLabel = "Batal",
            isDestructive = true,
            onConfirm = {
                deleteTarget = null
                cloudVm.deleteCloudProject(target.id, target.name) { _, msg ->
                    Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                }
            },
            onDismiss = { deleteTarget = null }
        )
    }
}
