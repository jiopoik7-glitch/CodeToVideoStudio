package app.codetovideo.studio.cloud

import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import org.json.JSONArray
import org.json.JSONObject

enum class OperationType(val value: String) {
    CREATE("create"),
    UPDATE("update"),
    DELETE("delete"),
    LIST("list"),
    GET("get"),
    WRITE("write"),
}

/**
 * Structured Firestore error handler conforming to Firebase Firestore Android guidelines.
 * Logs a structured JSON payload to logcat under "FirestoreError" and returns the JSON string.
 */
fun handleFirestoreError(
    exception: Throwable,
    operationType: OperationType,
    path: String?
): String {
    val causes = generateSequence(exception) { it.cause }
    val rootError = causes.firstOrNull { it is FirebaseFirestoreException }
        ?: causes.firstOrNull { it !is CancellationException }
        ?: exception

    val currentUser = runCatching { FirebaseAuth.getInstance().currentUser }.getOrNull()

    val providerInfoList = currentUser?.providerData?.map { provider ->
        JSONObject().apply {
            put("providerId", provider.providerId)
            put("email", provider.email)
        }
    } ?: emptyList()

    val authInfoJson = JSONObject().apply {
        put("userId", currentUser?.uid)
        put("email", currentUser?.email)
        put("emailVerified", currentUser?.isEmailVerified)
        put("tenantId", currentUser?.tenantId)
        put("providerInfo", JSONArray(providerInfoList))
    }

    val errorInfoJson = JSONObject().apply {
        put("error", rootError.message ?: rootError.toString())
        put("operationType", operationType.value)
        put("path", path)
        put("authInfo", authInfoJson)
    }

    val jsonString = errorInfoJson.toString()
    Log.e("FirestoreError", "Firestore Error: $jsonString")
    return jsonString
}

/**
 * Maps Firestore / network exceptions into concise, friendly Indonesian messages for the UI.
 */
fun friendlyFirestoreErrorId(exception: Throwable): String {
    val causes = generateSequence(exception) { it.cause }
    val fsErr = causes.firstOrNull { it is FirebaseFirestoreException } as? FirebaseFirestoreException
    val msg = (fsErr?.message ?: exception.message).orEmpty()
    return when {
        msg.contains("Quota exceeded", ignoreCase = true) ->
            "Kuota harian Cloud Firestore sedang penuh. Proyek lokal Anda tetap aman dan kuota akan reset besok."
        fsErr?.code == FirebaseFirestoreException.Code.PERMISSION_DENIED ->
            "Akses ditolak oleh aturan keamanan Firestore. Silakan masuk ulang dengan akun Google Anda."
        fsErr?.code == FirebaseFirestoreException.Code.UNAVAILABLE ->
            "Koneksi internet tidak tersedia. Proyek lokal dan render offline tetap berjalan normal."
        fsErr?.code == FirebaseFirestoreException.Code.INVALID_ARGUMENT ->
            "Data proyek melebihi batas ukuran Cloud Firestore (maks. 400 KB kode)."
        else ->
            msg.ifBlank { "Gagal menyinkronkan ke Cloud Firestore." }
    }
}
