package app.codetovideo.studio.cloud

import androidx.annotation.Keep
import app.codetovideo.studio.core.RenderSettings
import app.codetovideo.studio.core.StudioProject
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

/**
 * Private creator profile stored at /users/{userId}.
 */
@Keep
@IgnoreExtraProperties
data class UserProfile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val displayName: String = "",
    val email: String? = null,
    val photoUrl: String? = null,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

/**
 * Cloud-synced CodeToVideo Studio project stored at /users/{userId}/projects/{projectId}.
 * Uses @DocumentId so "id" is never serialized inside the Firestore document body.
 */
@Keep
@IgnoreExtraProperties
data class CloudStudioProject(
    @DocumentId val id: String = "",
    val userId: String = "",
    val name: String = "",
    val sourceBody: String = "",
    val aspect: String = "9:16",
    val fps: Long = 30L,
    val durationSeconds: Long = 15L,
    val longEdge: Long = 1080L,
    val runtimeMode: String = "auto",
    val colorGradePreset: String = "none",
    val bgmPreset: String = "none",
    val ambiencePreset: String = "none",
    val propsValues: Map<String, String> = emptyMap(),
    val schemaVersion: Long = 125L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun toStudioProject(): StudioProject = StudioProject(
        projectId = id.ifBlank { sanitizeCloudProjectId(name) },
        name = name.ifBlank { "Proyek Cloud" },
        sourceBody = sourceBody,
        propsValues = propsValues,
        renderSettings = RenderSettings(
            aspect = aspect.ifBlank { "9:16" },
            fps = fps.toInt().coerceIn(15, 120),
            durationSeconds = durationSeconds.toInt().coerceIn(1, 600),
            longEdge = longEdge.toInt().coerceIn(240, 3840),
            runtimeMode = runtimeMode.ifBlank { "auto" },
            colorGradePreset = colorGradePreset.ifBlank { "none" },
            bgmPreset = bgmPreset.ifBlank { "none" },
            ambiencePreset = ambiencePreset.ifBlank { "none" }
        ),
        updatedAtEpochMs = (updatedAt ?: createdAt)?.toDate()?.time ?: System.currentTimeMillis()
    )

    companion object {
        const val MAX_SOURCE_CHARS = 400_000
        const val MAX_NAME_CHARS = 120
        const val MAX_PROPS_ENTRIES = 40

        private val VALID_DOC_ID_REGEX = Regex("^[a-zA-Z0-9_\\-]{1,128}$")

        fun sanitizeCloudProjectId(rawId: String): String {
            val cleaned = rawId.trim().replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(128)
            return if (VALID_DOC_ID_REGEX.matches(cleaned)) cleaned else "proj_${System.currentTimeMillis()}"
        }

        fun boundedPropsMap(raw: Map<String, String>): Map<String, String> {
            return raw.entries
                .asSequence()
                .filter { it.key.isNotBlank() }
                .take(MAX_PROPS_ENTRIES)
                .associate { it.key.take(64) to it.value.take(512) }
        }
    }
}
