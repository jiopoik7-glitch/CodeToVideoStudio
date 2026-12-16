package app.codetovideo.studio

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.ViewModelProvider
import app.codetovideo.studio.ai.configureAppCheck
import app.codetovideo.studio.core.ProjectRepository
import app.codetovideo.studio.render.AudioAuditionPlayer
import app.codetovideo.studio.render.RenderController
import app.codetovideo.studio.render.SyncedPreviewPlayer
import app.codetovideo.studio.render.WebCanvasRuntime
import app.codetovideo.studio.security.NetworkModeManager
import app.codetovideo.studio.security.SecureKeyVault
import app.codetovideo.studio.security.SecureWindowGuard
import app.codetovideo.studio.storage.ImportQuarantineManager
import app.codetovideo.studio.ui.StudioApp
import app.codetovideo.studio.ui.StudioViewModel
import app.codetovideo.studio.ui.theme.StudioTheme
import java.io.File

class MainActivity : ComponentActivity() {
    lateinit var projects: ProjectRepository
        private set
    lateinit var quarantineManager: ImportQuarantineManager
        private set
    lateinit var canvasRuntime: WebCanvasRuntime
        private set
    lateinit var renderController: RenderController
        private set
    lateinit var syncedPreviewPlayer: SyncedPreviewPlayer
        private set
    lateinit var studioViewModel: StudioViewModel
        private set

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        // Configure Firebase App Check with launch intent before any UI, ViewModel, or Firebase call
        configureAppCheck(this, intent)
        NetworkModeManager.initialize(this)
        SecureKeyVault.getInstance(this)
        projects = ProjectRepository(filesDir)
        quarantineManager = ImportQuarantineManager(File(cacheDir, "import_quarantine"))
        canvasRuntime = WebCanvasRuntime(this)
        renderController = RenderController(this, canvasRuntime)
        syncedPreviewPlayer = SyncedPreviewPlayer(this)
        studioViewModel = ViewModelProvider(
            this,
            StudioViewModel.Factory(projects)
        )[StudioViewModel::class.java]

        setContent {
            StudioTheme {
                StudioApp(activity = this, viewModel = studioViewModel)
            }
        }
    }

    override fun onStop() {
        AudioAuditionPlayer.stop()
        syncedPreviewPlayer.pause()
        studioViewModel.flushAutosaveAsync()
        super.onStop()
    }

    override fun onDestroy() {
        AudioAuditionPlayer.stop()
        SecureWindowGuard.releaseAll(this)
        syncedPreviewPlayer.shutdown()
        renderController.shutdown()
        canvasRuntime.destroy()
        if (isFinishing) {
            quarantineManager.purgeAll()
        }
        super.onDestroy()
    }
}
