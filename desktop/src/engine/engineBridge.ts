import type { AudioReactTableAoS, RecoverySnapshot, SystemDiagnostics } from '../shared/ipcTypes';
import {
  createUuid,
  migrateStudioProjectJson,
  type EncoderProbeResult,
  type StudioProject,
} from '../shared/projectTypes';
import { ALL_TEMPLATES, FEATURE_DEMOS } from '../shared/masterPromptV50';
import { parseProjectMetadata, resolveSyncedTitle } from '../shared/metadataParser';
import { BUNDLED_WAV_SET } from '../shared/sfxCatalog';

const BROWSER_PROJECTS_KEY = 'ctvs_desktop_projects_v5';
const BROWSER_RECOVERY_KEY = 'ctvs_desktop_recovery_v5';

export function isElectronRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.studio);
}

export function buildProjectFromScript(script: string, fallbackName: string): StudioProject {
  const meta = parseProjectMetadata(script);
  const now = Date.now();
  return migrateStudioProjectJson({
    projectId: createUuid(),
    schemaVersion: Math.max(meta.schemaVersion, 50),
    name: resolveSyncedTitle(fallbackName, meta.title),
    script,
    width: 1080,
    height: 1920,
    fps: 30,
    durationSeconds: meta.defaultDurationSeconds ?? 12,
    seed: meta.seed ?? 1337,
    colorGrade: meta.colorGrade ?? 'none',
    props: meta.props,
    scenes: meta.scenes,
    subtitles: meta.subtitles,
    audio: {
      enabled: true,
      ambienceType: meta.audioAmbience ?? 'warm_editorial_hum',
      musicBed: meta.musicBed ?? 'editorial_minimal_pad',
      sfxCues: meta.sfxCues,
    },
    createdAtEpochMs: now,
    updatedAtEpochMs: now,
  });
}

export async function loadInitialProjects(): Promise<StudioProject[]> {
  if (window.studio) {
    return window.studio.listProjects();
  }
  try {
    const raw = localStorage.getItem(BROWSER_PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(migrateStudioProjectJson);
      }
    }
  } catch {
    // fallback to defaults
  }

  const starter1 = buildProjectFromScript(
    FEATURE_DEMOS[0]?.demoScript ?? ALL_TEMPLATES[0]?.script ?? '',
    'Swiss Editorial Safe-Zone (v5.0)'
  );
  const starter2 = buildProjectFromScript(
    ALL_TEMPLATES.find((t) => t.id === 'REMOTION_KINETIC_MGA')?.script ?? ALL_TEMPLATES[0]?.script ?? '',
    'Remotion Kinetic Motion'
  );
  const initial = [starter1, starter2];
  try {
    localStorage.setItem(BROWSER_PROJECTS_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

export async function persistProject(project: StudioProject): Promise<StudioProject> {
  if (window.studio) {
    return window.studio.saveProject(project);
  }
  const updated = { ...project, updatedAtEpochMs: Date.now() };
  try {
    const raw = localStorage.getItem(BROWSER_PROJECTS_KEY);
    const list: StudioProject[] = raw ? JSON.parse(raw) : [];
    const idx = list.findIndex((p) => p.projectId === updated.projectId);
    if (idx >= 0) list[idx] = updated;
    else list.unshift(updated);
    localStorage.setItem(BROWSER_PROJECTS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  return updated;
}

export async function removeProject(projectId: string): Promise<void> {
  if (window.studio) {
    await window.studio.deleteProject(projectId);
    return;
  }
  try {
    const raw = localStorage.getItem(BROWSER_PROJECTS_KEY);
    const list: StudioProject[] = raw ? JSON.parse(raw) : [];
    localStorage.setItem(
      BROWSER_PROJECTS_KEY,
      JSON.stringify(list.filter((p) => p.projectId !== projectId))
    );
  } catch {
    // ignore
  }
}

export async function saveRecovery(project: StudioProject): Promise<void> {
  if (window.studio) {
    await window.studio.saveRecoverySnapshot(project);
    return;
  }
  try {
    const snap: RecoverySnapshot = {
      projectId: project.projectId,
      projectName: project.name,
      savedAtEpochMs: Date.now(),
      project,
    };
    localStorage.setItem(BROWSER_RECOVERY_KEY, JSON.stringify(snap));
  } catch {
    // ignore
  }
}

export async function loadRecovery(): Promise<RecoverySnapshot | null> {
  if (window.studio) {
    return window.studio.getRecoverySnapshot();
  }
  try {
    const raw = localStorage.getItem(BROWSER_RECOVERY_KEY);
    return raw ? (JSON.parse(raw) as RecoverySnapshot) : null;
  } catch {
    return null;
  }
}

export async function clearRecovery(): Promise<void> {
  if (window.studio) {
    await window.studio.clearRecoverySnapshot();
    return;
  }
  try {
    localStorage.removeItem(BROWSER_RECOVERY_KEY);
  } catch {
    // ignore
  }
}

export async function getSystemDiagnosticsSafe(): Promise<SystemDiagnostics> {
  if (window.studio) {
    return window.studio.getDiagnostics();
  }
  const mockProbe: EncoderProbeResult = {
    ffmpegPath: null,
    ffprobePath: null,
    ffmpegVersion: 'Browser Preview Mode (Electron Main offline)',
    selectedEncoder: 'libx264',
    availableEncoders: {
      h264_nvenc: false,
      h264_qsv: false,
      h264_amf: false,
      libx264: true,
    },
    probeNotes: [
      'Running renderer in standalone browser preview mode.',
      'Launch inside Electron desktop app on Windows 11 for native FFmpeg NVENC/QSV/AMF export.',
    ],
    probedAtIso: new Date().toISOString(),
  };
  return {
    appVersion: '5.0.0',
    platform: navigator.platform || 'web',
    arch: 'x64',
    electronVersion: 'browser-preview',
    nodeVersion: 'n/a',
    chromeVersion: navigator.userAgent.match(/Chrome\/([0-9.]+)/)?.[1] ?? 'unknown',
    projectsDir: 'localStorage (browser preview)',
    tempDir: 'n/a',
    encoderProbe: mockProbe,
    bundledWavCount: BUNDLED_WAV_SET.size,
  };
}

let activeAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!activeAudioCtx || activeAudioCtx.state === 'closed') {
    activeAudioCtx = new AudioContext({ sampleRate: 48000 });
  }
  if (activeAudioCtx.state === 'suspended') {
    void activeAudioCtx.resume();
  }
  return activeAudioCtx;
}

/**
 * Auditions any of the 317 SFX/Ambience entries or 6 Procedural BGM presets.
 * In Electron: renders exact 48 kHz DSP WAV in Main Process.
 * In standalone browser preview: loads bundled WAV if available or synthesizes clean Web Audio tone.
 */
export async function playAuditionSfx(
  sfxId: string,
  opts?: { pitch?: number; reverb?: string; gain?: number }
): Promise<void> {
  const ctx = getAudioContext();
  if (window.studio) {
    const ab = await window.studio.auditionSfx(sfxId, opts);
    const decoded = await ctx.decodeAudioData(ab.slice(0));
    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.connect(ctx.destination);
    src.start();
    return;
  }

  // Standalone browser preview fallback
  const id = sfxId.trim().toLowerCase();
  if (BUNDLED_WAV_SET.has(id)) {
    try {
      const res = await fetch(`./sfx/${id}.wav`);
      if (res.ok) {
        const ab = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(ab);
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.playbackRate.value = opts?.pitch ?? 1.0;
        const g = ctx.createGain();
        g.gain.value = opts?.gain ?? 0.85;
        src.connect(g);
        g.connect(ctx.destination);
        src.start();
        return;
      }
    } catch {
      // fall through to synth
    }
  }

  // Lightweight deterministic synth preview when outside Electron
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const baseFreq = /boom|sub|impact|thud/.test(id)
    ? 90
    : /chime|sparkle|ding|bell/.test(id)
      ? 660
      : /whoosh|swoosh|wind/.test(id)
        ? 260
        : 440;
  osc.type = /boom|sub/.test(id) ? 'sine' : 'triangle';
  osc.frequency.setValueAtTime(baseFreq * (opts?.pitch ?? 1), now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, baseFreq * 0.5), now + 0.28);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime((opts?.gain ?? 0.8) * 0.3, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.34);
}

export async function playAuditionBgm(presetId: string): Promise<void> {
  if (!presetId || presetId === 'none') return;
  const ctx = getAudioContext();
  if (window.studio) {
    const ab = await window.studio.auditionBgm(presetId, 4.0);
    const decoded = await ctx.decodeAudioData(ab.slice(0));
    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.connect(ctx.destination);
    src.start();
    return;
  }
  // Short chord arpeggio preview in browser mode
  const notes = [261.63, 329.63, 392.0, 493.88];
  const now = ctx.currentTime;
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.14);
    g.gain.setValueAtTime(0.001, now + idx * 0.14);
    g.gain.linearRampToValueAtTime(0.14, now + idx * 0.14 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.65);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + idx * 0.14);
    osc.stop(now + idx * 0.14 + 0.7);
  });
}

let engineInitPromise: Promise<void> | null = null;

export async function ensureStudioEngineInitialized(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.StudioEngine) return false;
  if (!engineInitPromise) {
    engineInitPromise = Promise.resolve(window.StudioEngine.init?.())
      .then(() => undefined)
      .catch(() => undefined);
  }
  await engineInitPromise;
  return true;
}

export interface PreviewRenderResult {
  ok: boolean;
  error?: string;
  renderMs: number;
  blankFrame?: boolean;
  blankReason?: string | null;
}

export async function renderFrameToPreviewCanvas(opts: {
  canvas: HTMLCanvasElement;
  project: StudioProject;
  frame: number;
  previewScale: number;
  audioReact?: AudioReactTableAoS | null;
}): Promise<PreviewRenderResult> {
  const ready = await ensureStudioEngineInitialized();
  if (!ready || !window.StudioEngine) {
    return { ok: false, error: 'StudioEngine runtime belum termuat.', renderMs: 0 };
  }

  const { canvas, project, frame, previewScale, audioReact } = opts;
  const W = Math.max(240, Math.round((project.width * previewScale) / 2) * 2);
  const H = Math.max(240, Math.round((project.height * previewScale) / 2) * 2);
  const totalFrames = Math.max(1, Math.min(10800, Math.round(project.durationSeconds * project.fps)));
  const clampedFrame = Math.max(0, Math.min(totalFrames - 1, Math.round(frame)));

  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }

  const propsMap: Record<string, unknown> = {};
  for (const p of project.props) {
    if (p.type === 'BOOLEAN') propsMap[p.key] = p.value === 'true';
    else if (p.type === 'RANGE') propsMap[p.key] = Number(p.value) || 0;
    else propsMap[p.key] = p.value;
  }

  const subtitleCues = project.subtitles.map((s) => ({
    start: s.startSec,
    end: s.endSec,
    text: s.text,
  }));

  const t0 = performance.now();
  try {
    const res = await window.StudioEngine.renderPreviewToCanvas(canvas, {
      sourceBody: project.script,
      width: W,
      height: H,
      fps: project.fps,
      frame: clampedFrame,
      totalFrames,
      durationSec: project.durationSeconds,
      seed: project.seed,
      colorGradePreset: project.colorGrade,
      props: propsMap,
      subtitles: {
        enabled: subtitleCues.length > 0 && String(project.captionStyle) !== 'none',
        cues: subtitleCues,
        preset: project.captionStyle || 'pill_highlight',
        accentColor: '#38BDF8',
        yRatio: 0.82,
      },
      audioReact: audioReact ?? undefined,
      overlayExportMode: 'normal',
    });
    const renderMs = performance.now() - t0;
    if (res && typeof res === 'object' && 'error' in res && res.error) {
      return { ok: false, error: String(res.error), renderMs };
    }
    return {
      ok: true,
      renderMs,
      blankFrame: Boolean(res?.blankFrame),
      blankReason: res?.blankReason ?? null,
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message, renderMs: performance.now() - t0 };
  }
}
