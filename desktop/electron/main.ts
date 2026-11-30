import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import {
  createUuid,
  type EncoderProbeResult,
  type ExportJobConfig,
  type ExportProgressEvent,
  type ProjectMediaAsset,
  type StudioAudioConfig,
  type StudioProject,
} from '../src/shared/projectTypes';
import type { AudioReactTableAoS, SystemDiagnostics } from '../src/shared/ipcTypes';
import {
  registerStudioAssetHandler,
  registerStudioAssetPrivileges,
  STUDIO_ASSET_SCHEME,
} from './protocol/assetProtocol';
import { ProjectStore } from './storage/projectStore';
import { ProceduralAudioEngineDesktop } from './audio/proceduralAudioEngine';
import { analyzeAudioEnvelopesAoS } from './audio/envelopeAnalyzer';
import { locateFfmpegBinaries } from './render/ffmpegLocator';
import { probeHardwareEncoders, selectBestEncoder } from './render/encoderProbe';
import { FfmpegFramePipeSession } from './render/ffmpegExportPipeline';
import { validateMp4WithFfprobe } from './render/ffprobeValidator';

// Must be called synchronously before app.whenReady()
registerStudioAssetPrivileges();

// GPU acceleration flags for reliable WebGL2 rendering on Windows 11
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

const IS_DEV = Boolean(process.env.VITE_DEV_SERVER_URL);
const DESKTOP_ROOT = path.resolve(__dirname, '..');
const APP_DIST_DIR = path.join(DESKTOP_ROOT, 'dist');
const SFX_DIR = app.isPackaged
  ? path.join(process.resourcesPath, 'sfx')
  : path.join(DESKTOP_ROOT, 'resources', 'sfx');

const mediaRegistry = new Map<string, string>();
let mainWindow: BrowserWindow | null = null;
let cachedProbe: EncoderProbeResult | null = null;

interface ActiveExportJob {
  jobId: string;
  cancelled: boolean;
  pipe: FfmpegFramePipeSession | null;
  exportWin: BrowserWindow | null;
  tempFiles: string[];
}

const activeExports = new Map<string, ActiveExportJob>();

function getTempWorkDir(): string {
  const dir = path.join(os.tmpdir(), 'codetovideostudio-v5');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function cleanupStaleTempFiles(): void {
  const dir = getTempWorkDir();
  try {
    for (const entry of fs.readdirSync(dir)) {
      if (entry.startsWith('export-')) {
        fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
      }
    }
  } catch {
    // non-fatal
  }
}

function emitExportProgress(event: ExportProgressEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('export:progress', event);
  }
}

async function getEncoderProbe(forceRefresh = false): Promise<EncoderProbeResult> {
  if (cachedProbe && !forceRefresh) return cachedProbe;
  const bins = locateFfmpegBinaries({
    resourcesPath: app.isPackaged ? process.resourcesPath : undefined,
    desktopRoot: DESKTOP_ROOT,
  });
  cachedProbe = await probeHardwareEncoders({
    ffmpegPath: bins.ffmpegPath,
    ffprobePath: bins.ffprobePath,
  });
  return cachedProbe;
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1180,
    minHeight: 740,
    backgroundColor: '#0B0E14',
    title: 'CodeToVideoStudio v5.0',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  if (IS_DEV && process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void win.loadURL(`${STUDIO_ASSET_SCHEME}://app/index.html`);
  }

  return win;
}

async function createHiddenExportWindow(width: number, height: number): Promise<BrowserWindow> {
  const exportWin = new BrowserWindow({
    width: Math.min(1920, Math.max(320, width)),
    height: Math.min(1080, Math.max(320, height)),
    show: false,
    backgroundColor: '#000000',
    webPreferences: {
      contextIsolation: false,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      offscreen: false,
    },
  });

  const targetUrl =
    IS_DEV && process.env.VITE_DEV_SERVER_URL
      ? `${process.env.VITE_DEV_SERVER_URL.replace(/\/$/, '')}/export-worker.html`
      : `${STUDIO_ASSET_SCHEME}://app/export-worker.html`;

  await exportWin.loadURL(targetUrl);
  return exportWin;
}

function buildPropsObject(project: StudioProject): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of project.props) {
    if (p.type === 'BOOLEAN') out[p.key] = p.value === 'true';
    else if (p.type === 'RANGE') out[p.key] = Number(p.value) || 0;
    else out[p.key] = p.value;
  }
  return out;
}

async function runExportJob(config: ExportJobConfig, audioEngine: ProceduralAudioEngineDesktop): Promise<void> {
  const job: ActiveExportJob = {
    jobId: config.jobId,
    cancelled: false,
    pipe: null,
    exportWin: null,
    tempFiles: [],
  };
  activeExports.set(config.jobId, job);

  const totalFrames = Math.max(1, Math.min(10800, Math.round(config.project.durationSeconds * config.fps)));
  const startWallMs = Date.now();

  try {
    // Stage 1: Probe FFmpeg + Hardware Encoders
    emitExportProgress({
      jobId: config.jobId,
      stage: 'probing',
      frame: 0,
      totalFrames,
      percent: 2,
      fpsActual: 0,
      etaSeconds: 0,
      encoder: config.encoderPreference,
      message: 'Probing FFmpeg hardware encoders (NVENC / QSV / AMF / libx264)...',
    });

    const probe = await getEncoderProbe(false);
    if (!probe.ffmpegPath) {
      throw new Error('FFmpeg binary not available. Run fetch:ffmpeg or configure CTVS_FFMPEG_PATH.');
    }
    const chosenEncoder = selectBestEncoder(probe.availableEncoders, config.encoderPreference);

    // Stage 2: Offline 48 kHz 4-Track Audio Render + AoS Envelope Analysis
    let wavTempPath: string | null = null;
    let audioEnvelope: AudioReactTableAoS | null = null;

    if (config.includeAudio && config.project.audio.enabled) {
      emitExportProgress({
        jobId: config.jobId,
        stage: 'audio',
        frame: 0,
        totalFrames,
        percent: 8,
        fpsActual: 0,
        etaSeconds: 0,
        encoder: chosenEncoder,
        message: 'Rendering 4-track 48 kHz stereo audio mix & audio.react envelopes...',
      });

      const mix = await audioEngine.renderFullProjectMix(config.project.audio, config.project.durationSeconds);
      audioEnvelope = analyzeAudioEnvelopesAoS({
        sampleRate: mix.sampleRate,
        fps: config.fps,
        totalFrames,
        voLeft: mix.voLeft,
        voRight: mix.voRight,
        bgmLeft: mix.bgmLeft,
        bgmRight: mix.bgmRight,
      });

      wavTempPath = path.join(getTempWorkDir(), `export-${config.jobId}.wav`);
      fs.writeFileSync(wavTempPath, mix.wavBuffer);
      job.tempFiles.push(wavTempPath);
    }

    if (job.cancelled) throw new Error('Export cancelled by user.');

    // Stage 3: Launch Hidden WebGL2 Export Window + FFmpeg Raw RGBA Pipe
    job.exportWin = await createHiddenExportWindow(config.width, config.height);
    job.pipe = new FfmpegFramePipeSession({
      ffmpegPath: probe.ffmpegPath,
      width: config.width,
      height: config.height,
      fps: config.fps,
      encoder: chosenEncoder,
      quality: config.quality,
      outputPath: config.outputPath,
      audioWavPath: wavTempPath,
      audioBitrateKbps: config.audioBitrateKbps,
    });

    const propsMap = buildPropsObject(config.project);
    const captions = config.project.subtitles.map((s) => ({
      start: s.startSec,
      end: s.endSec,
      text: s.text,
    }));

    const renderStartMs = Date.now();

    for (let frame = 0; frame < totalFrames; frame++) {
      if (job.cancelled) throw new Error('Export cancelled by user.');

      const payload = {
        sourceBody: config.project.script,
        width: config.width,
        height: config.height,
        fps: config.fps,
        frame,
        totalFrames,
        durationSec: config.project.durationSeconds,
        seed: config.project.seed,
        colorGradePreset: config.project.colorGrade,
        props: propsMap,
        subtitles: {
          enabled: captions.length > 0 && String(config.project.captionStyle) !== 'none',
          cues: captions,
          preset: config.project.captionStyle || 'pill_highlight',
          accentColor: '#38BDF8',
          yRatio: 0.82,
        },
        audioReact: audioEnvelope,
        overlayExportMode: 'normal',
        motionBlurSamples: 1,
      };

      // Deterministic single-frame RGBA extraction from hidden WebGL2 BrowserWindow
      const rawRgba: unknown = await job.exportWin.webContents.executeJavaScript(
        `window.__ctvsRenderSingleFrame(${JSON.stringify(payload)})`,
        true
      );
      const rgbaArray =
        rawRgba instanceof Uint8Array
          ? rawRgba
          : rawRgba instanceof ArrayBuffer
            ? new Uint8Array(rawRgba)
            : ArrayBuffer.isView(rawRgba)
              ? new Uint8Array(rawRgba.buffer, rawRgba.byteOffset, rawRgba.byteLength)
              : new Uint8Array(rawRgba as ArrayLike<number>);
      await job.pipe.writeFrameRgba(rgbaArray);

      if (frame % 3 === 0 || frame === totalFrames - 1) {
        const elapsedSec = Math.max(0.05, (Date.now() - renderStartMs) / 1000);
        const fpsActual = Number(((frame + 1) / elapsedSec).toFixed(1));
        const remainingFrames = totalFrames - (frame + 1);
        const etaSeconds = fpsActual > 0 ? Math.round(remainingFrames / fpsActual) : 0;
        const pct = Math.min(94, 10 + Math.round(((frame + 1) / totalFrames) * 84));
        emitExportProgress({
          jobId: config.jobId,
          stage: 'rendering',
          frame: frame + 1,
          totalFrames,
          percent: pct,
          fpsActual,
          etaSeconds,
          encoder: chosenEncoder,
          message: `Encoding frame ${frame + 1}/${totalFrames} via ${chosenEncoder}...`,
        });
      }
    }

    // Stage 4: Finalize MP4 Muxing
    emitExportProgress({
      jobId: config.jobId,
      stage: 'muxing',
      frame: totalFrames,
      totalFrames,
      percent: 96,
      fpsActual: 0,
      etaSeconds: 1,
      encoder: chosenEncoder,
      message: 'Finalizing MP4 container (+faststart)...',
    });
    await job.pipe.finish();

    // Stage 5: Automated ffprobe Stream Verification
    let validation;
    if (config.verifyWithFfprobe) {
      emitExportProgress({
        jobId: config.jobId,
        stage: 'verifying',
        frame: totalFrames,
        totalFrames,
        percent: 98,
        fpsActual: 0,
        etaSeconds: 0,
        encoder: chosenEncoder,
        message: 'Verifying MP4 video/audio streams with ffprobe...',
      });
      validation = await validateMp4WithFfprobe({
        ffprobePath: probe.ffprobePath,
        filePath: config.outputPath,
        expectedWidth: config.width,
        expectedHeight: config.height,
        expectedFps: config.fps,
        expectedDurationSeconds: config.project.durationSeconds,
        expectAudio: Boolean(wavTempPath),
      });
      if (!validation.valid) {
        throw new Error(`ffprobe verification failed: ${validation.errors.join('; ')}`);
      }
    }

    const totalSec = ((Date.now() - startWallMs) / 1000).toFixed(1);
    emitExportProgress({
      jobId: config.jobId,
      stage: 'done',
      frame: totalFrames,
      totalFrames,
      percent: 100,
      fpsActual: Number((totalFrames / Math.max(0.1, Number(totalSec))).toFixed(1)),
      etaSeconds: 0,
      encoder: chosenEncoder,
      message: `Export complete in ${totalSec}s (${chosenEncoder}).`,
      outputPath: config.outputPath,
      ffprobeSummary: validation,
    });
  } catch (err) {
    const isCancel = job.cancelled || /cancel/i.test((err as Error).message);
    emitExportProgress({
      jobId: config.jobId,
      stage: isCancel ? 'cancelled' : 'error',
      frame: 0,
      totalFrames,
      percent: 0,
      fpsActual: 0,
      etaSeconds: 0,
      encoder: config.encoderPreference,
      message: isCancel ? 'Export cancelled and cleaned up.' : `Export failed: ${(err as Error).message}`,
      errorDetails: isCancel ? undefined : (err as Error).stack || (err as Error).message,
    });
  } finally {
    if (job.exportWin && !job.exportWin.isDestroyed()) {
      job.exportWin.destroy();
    }
    for (const f of job.tempFiles) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
    activeExports.delete(config.jobId);
  }
}

function registerIpcHandlers(store: ProjectStore, audioEngine: ProceduralAudioEngineDesktop): void {
  ipcMain.handle('projects:list', () => store.loadOrCreateDefault());
  ipcMain.handle('projects:save', (_e, project: StudioProject) => store.save(project));
  ipcMain.handle('projects:delete', (_e, projectId: string) => ({ ok: store.delete(projectId) }));
  ipcMain.handle('projects:duplicate', (_e, projectId: string) => store.duplicate(projectId));

  ipcMain.handle('projects:import', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Import CodeToVideoStudio Project (.json)',
      filters: [{ name: 'Studio Project JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const content = fs.readFileSync(res.filePaths[0], 'utf8');
    return store.importFromJsonString(content);
  });

  ipcMain.handle('projects:export', async (_e, project: StudioProject) => {
    const res = await dialog.showSaveDialog({
      title: 'Export Project JSON',
      defaultPath: `${project.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.json`,
      filters: [{ name: 'Studio Project JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false };
    fs.writeFileSync(res.filePath, store.exportToJsonString(project), 'utf8');
    return { ok: true, path: res.filePath };
  });

  ipcMain.handle('recovery:save', (_e, project: StudioProject) => {
    store.saveRecoverySnapshot(project);
    return { ok: true };
  });
  ipcMain.handle('recovery:get', () => store.getRecoverySnapshot());
  ipcMain.handle('recovery:clear', () => {
    store.clearRecoverySnapshot();
    return { ok: true };
  });

  ipcMain.handle('media:pick', async (_e, kind: 'image' | 'audio' | 'video'): Promise<ProjectMediaAsset | null> => {
    const filterMap = {
      image: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }],
      audio: [{ name: 'Audio Files', extensions: ['wav', 'mp3', 'm4a', 'aac', 'ogg'] }],
      video: [{ name: 'Video Files', extensions: ['mp4', 'mov', 'webm'] }],
    };
    const res = await dialog.showOpenDialog({
      title: `Import ${kind.toUpperCase()} Asset`,
      filters: filterMap[kind],
      properties: ['openFile'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    const stat = fs.statSync(filePath);
    const id = createUuid();
    mediaRegistry.set(id, filePath);
    const fileName = path.basename(filePath);
    return {
      id,
      alias: fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_]/g, '_'),
      kind,
      fileName,
      filePath,
      mimeType: kind === 'audio' ? 'audio/*' : kind === 'video' ? 'video/*' : 'image/*',
      bytes: stat.size,
      addedAtEpochMs: Date.now(),
    };
  });

  ipcMain.handle('export:pick-path', async (_e, defaultFileName: string) => {
    const res = await dialog.showSaveDialog({
      title: 'Export Rendered Video (MP4)',
      defaultPath: path.join(app.getPath('videos'), defaultFileName || 'studio_export.mp4'),
      filters: [{ name: 'MP4 Video (H.264 + AAC)', extensions: ['mp4'] }],
    });
    return res.canceled ? null : (res.filePath ?? null);
  });

  ipcMain.handle('system:reveal', (_e, targetPath: string) => {
    if (targetPath && fs.existsSync(targetPath)) {
      shell.showItemInFolder(targetPath);
      return { ok: true };
    }
    return { ok: false };
  });

  ipcMain.handle('audio:audition-sfx', (_e, sfxId: string, opts?: { pitch?: number; reverb?: string; gain?: number }) => {
    const wav = audioEngine.renderAuditionSfxWav(sfxId, {
      pitch: opts?.pitch,
      reverb: (opts?.reverb as 'none' | 'room' | 'hall' | 'underwater') ?? 'none',
      gain: opts?.gain,
    });
    return wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength);
  });

  ipcMain.handle('audio:audition-bgm', (_e, presetId: string, durationSec?: number) => {
    const wav = audioEngine.renderAuditionBgmWav(presetId, durationSec ?? 4.5);
    return wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength);
  });

  ipcMain.handle(
    'audio:analyze-envelope',
    async (_e, audio: StudioAudioConfig, durationSeconds: number, fps: number) => {
      const mix = await audioEngine.renderFullProjectMix(audio, durationSeconds);
      return analyzeAudioEnvelopesAoS({
        sampleRate: mix.sampleRate,
        fps,
        totalFrames: Math.max(1, Math.round(durationSeconds * fps)),
        voLeft: mix.voLeft,
        voRight: mix.voRight,
        bgmLeft: mix.bgmLeft,
        bgmRight: mix.bgmRight,
      });
    }
  );

  ipcMain.handle('export:probe-encoders', (_e, forceRefresh: boolean) => getEncoderProbe(forceRefresh));

  ipcMain.handle('export:start', (_e, config: ExportJobConfig) => {
    void runExportJob(config, audioEngine);
    return { jobId: config.jobId };
  });

  ipcMain.handle('export:cancel', (_e, jobId: string) => {
    const job = activeExports.get(jobId);
    if (!job) return { ok: false };
    job.cancelled = true;
    job.pipe?.cancel();
    if (job.exportWin && !job.exportWin.isDestroyed()) {
      job.exportWin.destroy();
    }
    return { ok: true };
  });

  ipcMain.handle('system:diagnostics', async (): Promise<SystemDiagnostics> => {
    const probe = await getEncoderProbe(false);
    const wavCount = fs.existsSync(SFX_DIR)
      ? fs.readdirSync(SFX_DIR).filter((f) => f.endsWith('.wav')).length
      : 0;
    return {
      appVersion: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      electronVersion: process.versions.electron,
      nodeVersion: process.versions.node,
      chromeVersion: process.versions.chrome,
      projectsDir: store.projectsDir,
      tempDir: getTempWorkDir(),
      encoderProbe: probe,
      bundledWavCount: wavCount,
    };
  });
}

app.whenReady().then(async () => {
  cleanupStaleTempFiles();
  registerStudioAssetHandler({ appDistDir: APP_DIST_DIR, mediaRegistry });

  const userDataDir = path.join(app.getPath('userData'), 'CodeToVideoStudioV5');
  const store = new ProjectStore(userDataDir);
  const probe = await getEncoderProbe(false);
  const audioEngine = new ProceduralAudioEngineDesktop({
    sfxDir: SFX_DIR,
    ffmpegPath: probe.ffmpegPath,
    sampleRate: 48_000,
  });

  registerIpcHandlers(store, audioEngine);
  mainWindow = createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  for (const job of activeExports.values()) {
    job.cancelled = true;
    job.pipe?.cancel();
    if (job.exportWin && !job.exportWin.isDestroyed()) {
      job.exportWin.destroy();
    }
  }
  cleanupStaleTempFiles();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
