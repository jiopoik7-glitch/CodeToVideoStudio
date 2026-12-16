package app.codetovideo.studio.cloud

import android.content.Context
import app.codetovideo.studio.core.StudioProject
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

/**
 * Authenticated Cloud Firestore repository for CodeToVideo Studio projects.
 *
 * CRITICAL INVARIANTS:
 * - Always resolves the provisioned named database via R.string.firestore_database_id.
 * - Never self-authenticates; relies exclusively on UI-layer Google Sign-In.
 * - Every write validates bounds against firestore.rules, uses FieldValue.serverTimestamp(),
 *   strips null optional keys, and preserves immutable fields (userId, createdAt).
 */
class CloudSyncRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth
) {
    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            resolveFirestoreDatabaseId(context.applicationContext)
        )
    )

    private fun requireUserId(): String {
        return auth.currentUser?.uid?.takeIf { it.isNotBlank() }
            ?: throw IllegalStateException("Silakan masuk dengan Google sebelum mengakses Cloud Firestore.")
    }

    /**
     * Real-time stream of the authenticated user's cloud-synced Studio projects.
     * Uses ServerTimestampBehavior.ESTIMATE so pending local server timestamps never resolve null.
     */
    fun observeProjects(userId: String): Flow<List<CloudStudioProject>> = flow {
        val uid = requireUserId()
        check(uid == userId) { "Akun aktif berubah; menghentikan akses lintas akun." }
        val path = "users/$uid/projects"
        emitAll(
            db.collection("users")
                .document(uid)
                .collection("projects")
                .orderBy("updatedAt", Query.Direction.DESCENDING)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        CloudStudioProject::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedByDescending { it.updatedAt ?: it.createdAt ?: Timestamp(0, 0) }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    /**
     * Upserts the signed-in user's private profile document (/users/{uid}).
     */
    suspend fun upsertUserProfile(user: FirebaseUser): Result<Unit> {
        val uid = user.uid
        val path = "users/$uid"
        return try {
            val activeUid = requireUserId()
            check(activeUid == uid) { "User ID mismatch." }
            val docRef = db.collection("users").document(uid)
            val displayName = (user.displayName?.trim()?.takeIf { it.isNotBlank() }
                ?: user.email?.substringBefore('@')?.takeIf { it.isNotBlank() }
                ?: "Kreator Studio").take(120)
            val email = user.email?.trim()?.takeIf { it.isNotBlank() }?.take(200)
            val photoUrl = user.photoUrl?.toString()?.trim()?.takeIf { it.isNotBlank() }?.take(500)

            val snap = docRef.get().await()
            if (snap.exists()) {
                val updatePayload = buildMap<String, Any> {
                    put("displayName", displayName)
                    if (email != null) put("email", email)
                    if (photoUrl != null) put("photoUrl", photoUrl)
                    put("updatedAt", FieldValue.serverTimestamp())
                }
                docRef.update(updatePayload).await()
            } else {
                val createPayload = buildMap<String, Any> {
                    put("userId", uid)
                    put("displayName", displayName)
                    if (email != null) put("email", email)
                    if (photoUrl != null) put("photoUrl", photoUrl)
                    put("createdAt", FieldValue.serverTimestamp())
                    put("updatedAt", FieldValue.serverTimestamp())
                }
                docRef.set(createPayload).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    /**
     * Saves or updates a StudioProject in /users/{uid}/projects/{projectId}.
     * Automatically distinguishes create vs partial update so createdAt & userId stay immutable.
     */
    suspend fun saveProject(userId: String, project: StudioProject): Result<String> {
        val safeDocId = CloudStudioProject.sanitizeCloudProjectId(project.projectId)
        val path = "users/$userId/projects/$safeDocId"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Akun aktif berubah; tidak dapat menyimpan ke akun lain." }
            require(project.sourceBody.isNotBlank()) { "Kode skrip proyek tidak boleh kosong." }
            require(project.sourceBody.length <= CloudStudioProject.MAX_SOURCE_CHARS) {
                "Ukuran skrip (${project.sourceBody.length} karakter) melebihi batas Cloud Firestore (${CloudStudioProject.MAX_SOURCE_CHARS} karakter)."
            }

            val cleanName = project.name.trim().ifBlank { "Proyek Studio" }.take(CloudStudioProject.MAX_NAME_CHARS)
            val rs = project.renderSettings
            val cleanAspect = rs.aspect.trim().ifBlank { "9:16" }.take(16)
            val cleanFps = rs.fps.coerceIn(15, 120)
            val cleanDuration = rs.durationSeconds.coerceIn(1, 600)
            val cleanLongEdge = rs.longEdge.coerceIn(240, 3840)
            val cleanRuntimeMode = rs.runtimeMode.trim().ifBlank { "auto" }.take(32)
            val cleanColorGrade = rs.colorGradePreset.trim().ifBlank { "none" }.take(40)
            val cleanBgm = rs.bgmPreset.trim().ifBlank { "none" }.take(64)
            val cleanAmbience = rs.ambiencePreset.trim().ifBlank { "none" }.take(64)
            val cleanProps = CloudStudioProject.boundedPropsMap(project.propsValues)

            val docRef = db.collection("users")
                .document(uid)
                .collection("projects")
                .document(safeDocId)

            val existingSnap = docRef.get().await()
            if (existingSnap.exists()) {
                val updatePayload = buildMap<String, Any> {
                    put("name", cleanName)
                    put("sourceBody", project.sourceBody)
                    put("aspect", cleanAspect)
                    put("fps", cleanFps)
                    put("durationSeconds", cleanDuration)
                    put("longEdge", cleanLongEdge)
                    put("runtimeMode", cleanRuntimeMode)
                    put("colorGradePreset", cleanColorGrade)
                    put("bgmPreset", cleanBgm)
                    put("ambiencePreset", cleanAmbience)
                    if (cleanProps.isNotEmpty()) put("propsValues", cleanProps)
                    put("schemaVersion", 125)
                    put("updatedAt", FieldValue.serverTimestamp())
                }
                docRef.update(updatePayload).await()
            } else {
                val createPayload = buildMap<String, Any> {
                    put("userId", uid)
                    put("name", cleanName)
                    put("sourceBody", project.sourceBody)
                    put("aspect", cleanAspect)
                    put("fps", cleanFps)
                    put("durationSeconds", cleanDuration)
                    put("longEdge", cleanLongEdge)
                    put("runtimeMode", cleanRuntimeMode)
                    put("colorGradePreset", cleanColorGrade)
                    put("bgmPreset", cleanBgm)
                    put("ambiencePreset", cleanAmbience)
                    if (cleanProps.isNotEmpty()) put("propsValues", cleanProps)
                    put("schemaVersion", 125)
                    put("createdAt", FieldValue.serverTimestamp())
                    put("updatedAt", FieldValue.serverTimestamp())
                }
                docRef.set(createPayload).await()
            }
            Result.success(safeDocId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    /**
     * Deletes a cloud-synced project document under /users/{uid}/projects/{projectId}.
     */
    suspend fun deleteProject(userId: String, projectId: String): Result<Unit> {
        val safeDocId = CloudStudioProject.sanitizeCloudProjectId(projectId)
        val path = "users/$userId/projects/$safeDocId"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Akun aktif berubah; tidak dapat menghapus proyek akun lain." }
            db.collection("users")
                .document(uid)
                .collection("projects")
                .document(safeDocId)
                .delete()
                .await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }
}

/**
 * Resolves `firestore_database_id` dynamically at runtime so external CI builds
 * remain compilable even if `firebase_applet_config.xml` is omitted.
 */
fun resolveFirestoreDatabaseId(context: Context): String = runCatching {
    val resId = context.resources.getIdentifier(
        "firestore_database_id",
        "string",
        context.packageName
    )
    if (resId != 0) context.getString(resId).trim().takeIf { it.isNotBlank() } else null
}.getOrNull() ?: "(default)"

