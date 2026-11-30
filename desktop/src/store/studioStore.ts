import { create } from 'zustand';
import {
  createUuid,
  type CaptionStylePreset,
  type DynamicProp,
  type ExportProgressEvent,
  type ProjectMediaAsset,
  type SfxCue,
  type StudioAudioConfig,
  type StudioProject,
  type SubtitleCue,
  type VideoFps,
} from '../shared/projectTypes';
import type { RecoverySnapshot, SystemDiagnostics } from '../shared/ipcTypes';
import {
  parseProjectMetadata,
  validateScriptHealth,
  writeBackMetadata,
  type ScriptHealthReport,
} from '../shared/metadataParser';
import {
  buildProjectFromScript,
  clearRecovery,
  getSystemDiagnosticsSafe,
  loadInitialProjects,
  loadRecovery,
  persistProject,
  removeProject,
  saveRecovery,
} from '../engine/engineBridge';

export type ActiveModal = null | 'sfx' | 'ai' | 'export' | 'diagnostics';
export type LeftRailTab = 'projects' | 'templates' | 'media';
export type InspectorTab = 'props' | 'audio' | 'captions' | 'scene';

interface StudioState {
  initialized: boolean;
  projects: StudioProject[];
  activeProjectId: string;
  dirty: boolean;
  saving: boolean;
  lastSavedAt: number | null;
  recoverySnapshot: RecoverySnapshot | null;

  // Playback
  currentFrame: number;
  isPlaying: boolean;
  loopPlayback: boolean;
  previewScale: 0.5 | 0.75 | 1;
  showSafeZone: boolean;
  renderError: string | null;
  lastRenderMs: number;

  // UI Selection
  leftRailTab: LeftRailTab;
  inspectorTab: InspectorTab;
  activeModal: ActiveModal;
  selectedSfxCueId: string | null;
  timelineZoomPxPerSec: number;
  healthReport: ScriptHealthReport;
  exportProgress: ExportProgressEvent | null;
  diagnostics: SystemDiagnostics | null;
  toastMessage: string | null;

  // Actions
  initWorkspace: () => Promise<void>;
  getActiveProject: () => StudioProject | null;
  selectProject: (projectId: string) => void;
  createProjectFromTemplate: (script: string, title: string) => Promise<void>;
  duplicateActiveProject: () => Promise<void>;
  deleteProjectById: (projectId: string) => Promise<void>;
  saveActiveProject: () => Promise<void>;
  importProjectJson: () => Promise<void>;
  exportProjectJson: () => Promise<void>;
  restoreRecoverySnapshot: () => Promise<void>;
  dismissRecoverySnapshot: () => Promise<void>;

  // Editing (two-way script <-> inspector sync)
  updateScript: (script: string) => void;
  updatePropValue: (key: string, value: string) => void;
  updateAudioConfig: (patch: Partial<StudioAudioConfig>) => void;
  addSfxCue: (cue: Omit<SfxCue, 'id'>) => void;
  updateSfxCue: (cueId: string, patch: Partial<SfxCue>) => void;
  deleteSfxCue: (cueId: string) => void;
  setSubtitles: (subtitles: SubtitleCue[], captionStyle?: CaptionStylePreset) => void;
  updateSceneSettings: (patch: {
    name?: string;
    width?: number;
    height?: number;
    fps?: VideoFps;
    durationSeconds?: number;
    seed?: number;
    colorGrade?: string;
  }) => void;
  addMediaAsset: (asset: ProjectMediaAsset) => void;
  removeMediaAsset: (assetId: string) => void;

  // Transport & UI Controls
  setCurrentFrame: (frame: number) => void;
  setPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setLoopPlayback: (loop: boolean) => void;
  setPreviewScale: (scale: 0.5 | 0.75 | 1) => void;
  setShowSafeZone: (show: boolean) => void;
  setRenderStatus: (error: string | null, renderMs: number) => void;
  setLeftRailTab: (tab: LeftRailTab) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setActiveModal: (modal: ActiveModal) => void;
  setSelectedSfxCueId: (id: string | null) => void;
  setTimelineZoom: (pxPerSec: number) => void;
  setExportProgress: (ev: ExportProgressEvent | null) => void;
  refreshDiagnostics: () => Promise<void>;
  showToast: (msg: string) => void;
}

const EMPTY_HEALTH: ScriptHealthReport = {
  status: 'OK',
  issues: [],
  uses3d: false,
  lineCount: 0,
  charCount: 0,
};

let recoveryDebounce: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRecoverySave(project: StudioProject): void {
  if (recoveryDebounce) clearTimeout(recoveryDebounce);
  recoveryDebounce = setTimeout(() => {
    void saveRecovery(project);
  }, 1500);
}

export const useStudioStore = create<StudioState>((set, get) => ({
  initialized: false,
  projects: [],
  activeProjectId: '',
  dirty: false,
  saving: false,
  lastSavedAt: null,
  recoverySnapshot: null,

  currentFrame: 0,
  isPlaying: false,
  loopPlayback: true,
  previewScale: 0.5,
  showSafeZone: false,
  renderError: null,
  lastRenderMs: 0,

  leftRailTab: 'templates',
  inspectorTab: 'props',
  activeModal: null,
  selectedSfxCueId: null,
  timelineZoomPxPerSec: 64,
  healthReport: EMPTY_HEALTH,
  exportProgress: null,
  diagnostics: null,
  toastMessage: null,

  initWorkspace: async () => {
    if (get().initialized) return;
    const [projects, recovery, diagnostics] = await Promise.all([
      loadInitialProjects(),
      loadRecovery(),
      getSystemDiagnosticsSafe(),
    ]);
    const active = projects[0];
    set({
      initialized: true,
      projects,
      activeProjectId: active?.projectId ?? '',
      healthReport: active ? validateScriptHealth(active.script) : EMPTY_HEALTH,
      recoverySnapshot: recovery,
      diagnostics,
      lastSavedAt: active?.updatedAtEpochMs ?? null,
    });
  },

  getActiveProject: () => {
    const { projects, activeProjectId } = get();
    return projects.find((p) => p.projectId === activeProjectId) ?? projects[0] ?? null;
  },

  selectProject: (projectId) => {
    const target = get().projects.find((p) => p.projectId === projectId);
    if (!target) return;
    set({
      activeProjectId: target.projectId,
      currentFrame: 0,
      isPlaying: false,
      dirty: false,
      selectedSfxCueId: null,
      renderError: null,
      healthReport: validateScriptHealth(target.script),
    });
  },

  createProjectFromTemplate: async (script, title) => {
    const created = buildProjectFromScript(script, title);
    const saved = await persistProject(created);
    set((s) => ({
      projects: [saved, ...s.projects],
      activeProjectId: saved.projectId,
      currentFrame: 0,
      isPlaying: false,
      dirty: false,
      lastSavedAt: saved.updatedAtEpochMs,
      selectedSfxCueId: null,
      renderError: null,
      healthReport: validateScriptHealth(saved.script),
    }));
    get().showToast(`Loaded "${saved.name}"`);
  },

  duplicateActiveProject: async () => {
    const active = get().getActiveProject();
    if (!active) return;
    const now = Date.now();
    const dup: StudioProject = {
      ...active,
      projectId: createUuid(),
      name: `${active.name} (Copy)`,
      createdAtEpochMs: now,
      updatedAtEpochMs: now,
    };
    const saved = await persistProject(dup);
    set((s) => ({
      projects: [saved, ...s.projects],
      activeProjectId: saved.projectId,
      dirty: false,
      lastSavedAt: saved.updatedAtEpochMs,
    }));
    get().showToast(`Duplicated "${saved.name}"`);
  },

  deleteProjectById: async (projectId) => {
    const { projects, activeProjectId } = get();
    if (projects.length <= 1) {
      get().showToast('At least one project must remain in the workspace.');
      return;
    }
    await removeProject(projectId);
    const remaining = projects.filter((p) => p.projectId !== projectId);
    const nextActive = activeProjectId === projectId ? remaining[0] : remaining.find((p) => p.projectId === activeProjectId) ?? remaining[0];
    set({
      projects: remaining,
      activeProjectId: nextActive?.projectId ?? '',
      currentFrame: 0,
      isPlaying: false,
      healthReport: nextActive ? validateScriptHealth(nextActive.script) : EMPTY_HEALTH,
    });
    get().showToast('Project deleted.');
  },

  saveActiveProject: async () => {
    const active = get().getActiveProject();
    if (!active) return;
    set({ saving: true });
    try {
      const saved = await persistProject(active);
      await clearRecovery();
      set((s) => ({
        saving: false,
        dirty: false,
        lastSavedAt: saved.updatedAtEpochMs,
        recoverySnapshot: null,
        projects: s.projects.map((p) => (p.projectId === saved.projectId ? saved : p)),
      }));
      get().showToast('Project saved atomically.');
    } catch (err) {
      set({ saving: false });
      get().showToast(`Save failed: ${(err as Error).message}`);
    }
  },

  importProjectJson: async () => {
    if (!window.studio) {
      get().showToast('Native JSON file dialog requires the Electron desktop app.');
      return;
    }
    const imported = await window.studio.importProjectFile();
    if (!imported) return;
    set((s) => ({
      projects: [imported, ...s.projects],
      activeProjectId: imported.projectId,
      currentFrame: 0,
      isPlaying: false,
      dirty: false,
      healthReport: validateScriptHealth(imported.script),
    }));
    get().showToast(`Imported "${imported.name}"`);
  },

  exportProjectJson: async () => {
    const active = get().getActiveProject();
    if (!active) return;
    if (window.studio) {
      const res = await window.studio.exportProjectFile(active);
      if (res.ok) get().showToast('Project JSON exported.');
      return;
    }
    const blob = new Blob([JSON.stringify(active, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${active.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    get().showToast('Project JSON downloaded.');
  },

  restoreRecoverySnapshot: async () => {
    const snap = get().recoverySnapshot;
    if (!snap) return;
    const saved = await persistProject(snap.project);
    await clearRecovery();
    set((s) => {
      const exists = s.projects.some((p) => p.projectId === saved.projectId);
      const nextProjects = exists
        ? s.projects.map((p) => (p.projectId === saved.projectId ? saved : p))
        : [saved, ...s.projects];
      return {
        projects: nextProjects,
        activeProjectId: saved.projectId,
        recoverySnapshot: null,
        dirty: false,
        healthReport: validateScriptHealth(saved.script),
      };
    });
    get().showToast(`Restored unsaved session "${saved.name}".`);
  },

  dismissRecoverySnapshot: async () => {
    await clearRecovery();
    set({ recoverySnapshot: null });
  },

  updateScript: (script) => {
    const active = get().getActiveProject();
    if (!active) return;
    const meta = parseProjectMetadata(script);
    const health = validateScriptHealth(script);

    // Merge parsed metadata while preserving user-chosen media paths & volumes
    const nextProject: StudioProject = {
      ...active,
      script,
      schemaVersion: Math.max(meta.schemaVersion, active.schemaVersion),
      name: meta.title ?? active.name,
      durationSeconds: meta.defaultDurationSeconds ?? active.durationSeconds,
      seed: meta.seed ?? active.seed,
      colorGrade: meta.colorGrade ?? active.colorGrade,
      props: meta.props.length > 0 ? meta.props : active.props,
      scenes: meta.scenes.length > 0 ? meta.scenes : active.scenes,
      subtitles: meta.subtitles.length > 0 ? meta.subtitles : active.subtitles,
      audio: {
        ...active.audio,
        ambienceType: meta.audioAmbience ?? active.audio.ambienceType,
        musicBed: meta.musicBed ?? active.audio.musicBed,
        sfxCues: meta.sfxCues.length > 0 ? meta.sfxCues : active.audio.sfxCues,
      },
      updatedAtEpochMs: Date.now(),
    };

    scheduleRecoverySave(nextProject);
    set((s) => ({
      projects: s.projects.map((p) => (p.projectId === active.projectId ? nextProject : p)),
      dirty: true,
      healthReport: health,
    }));
  },

  updatePropValue: (key, value) => {
    const active = get().getActiveProject();
    if (!active) return;
    const nextProps: DynamicProp[] = active.props.map((p) => (p.key === key ? { ...p, value } : p));
    const nextScript = writeBackMetadata(active.script, { props: nextProps });
    const nextProject: StudioProject = {
      ...active,
      props: nextProps,
      script: nextScript,
      updatedAtEpochMs: Date.now(),
    };
    scheduleRecoverySave(nextProject);
    set((s) => ({
      projects: s.projects.map((p) => (p.projectId === active.projectId ? nextProject : p)),
      dirty: true,
    }));
  },

  updateAudioConfig: (patch) => {
    const active = get().getActiveProject();
    if (!active) return;
    const nextAudio: StudioAudioConfig = { ...active.audio, ...patch };
    const nextScript = writeBackMetadata(active.script, {
      ambience: nextAudio.ambienceType,
      musicBed: nextAudio.musicBed,
      sfxCues: nextAudio.sfxCues,
    });
    const nextProject: StudioProject = {
      ...active,
      audio: nextAudio,
      script: nextScript,
      updatedAtEpochMs: Date.now(),
    };
    scheduleRecoverySave(nextProject);
    set((s) => ({
      projects: s.projects.map((p) => (p.projectId === active.projectId ? nextProject : p)),
      dirty: true,
    }));
  },

  addSfxCue: (cue) => {
    const active = get().getActiveProject();
    if (!active) return;
    const newCue: SfxCue = { ...cue, id: createUuid() };
    const nextCues = [...active.audio.sfxCues, newCue].sort((a, b) => a.atSec - b.atSec);
    get().updateAudioConfig({ sfxCues: nextCues });
    set({ selectedSfxCueId: newCue.id });
    get().showToast(`Added SFX "${cue.type}" at ${cue.atSec.toFixed(2)}s`);
  },

  updateSfxCue: (cueId, patch) => {
    const active = get().getActiveProject();
    if (!active) return;
    const nextCues = active.audio.sfxCues
      .map((c) => (c.id === cueId ? { ...c, ...patch } : c))
      .sort((a, b) => a.atSec - b.atSec);
    get().updateAudioConfig({ sfxCues: nextCues });
  },

  deleteSfxCue: (cueId) => {
    const active = get().getActiveProject();
    if (!active) return;
    const nextCues = active.audio.sfxCues.filter((c) => c.id !== cueId);
    get().updateAudioConfig({ sfxCues: nextCues });
    if (get().selectedSfxCueId === cueId) set({ selectedSfxCueId: null });
  },

  setSubtitles: (subtitles, captionStyle) => {
    const active = get().getActiveProject();
    if (!active) return;
    const nextScript = writeBackMetadata(active.script, { subtitles });
    const nextProject: StudioProject = {
      ...active,
      subtitles,
      captionStyle: captionStyle ?? active.captionStyle,
      script: nextScript,
      updatedAtEpochMs: Date.now(),
    };
    scheduleRecoverySave(nextProject);
    set((s) => ({
      projects: s.projects.map((p) => (p.projectId === active.projectId ? nextProject : p)),
      dirty: true,
    }));
  },

  updateSceneSettings: (patch) => {
    const active = get().getActiveProject();
    if (!active) return;
    const nextProject: StudioProject = {
      ...active,
      ...patch,
      updatedAtEpochMs: Date.now(),
    };
    nextProject.script = writeBackMetadata(active.script, {
      title: nextProject.name,
      durationSeconds: nextProject.durationSeconds,
      seed: nextProject.seed,
      colorGrade: nextProject.colorGrade,
    });
    const maxFrame = Math.max(0, Math.round(nextProject.durationSeconds * nextProject.fps) - 1);
    scheduleRecoverySave(nextProject);
    set((s) => ({
      projects: s.projects.map((p) => (p.projectId === active.projectId ? nextProject : p)),
      currentFrame: Math.min(s.currentFrame, maxFrame),
      dirty: true,
    }));
  },

  addMediaAsset: (asset) => {
    const active = get().getActiveProject();
    if (!active) return;
    const nextProject: StudioProject = {
      ...active,
      mediaAssets: [asset, ...active.mediaAssets],
      updatedAtEpochMs: Date.now(),
    };
    scheduleRecoverySave(nextProject);
    set((s) => ({
      projects: s.projects.map((p) => (p.projectId === active.projectId ? nextProject : p)),
      dirty: true,
    }));
    get().showToast(`Imported media "${asset.fileName}"`);
  },

  removeMediaAsset: (assetId) => {
    const active = get().getActiveProject();
    if (!active) return;
    const nextProject: StudioProject = {
      ...active,
      mediaAssets: active.mediaAssets.filter((a) => a.id !== assetId),
      updatedAtEpochMs: Date.now(),
    };
    scheduleRecoverySave(nextProject);
    set((s) => ({
      projects: s.projects.map((p) => (p.projectId === active.projectId ? nextProject : p)),
      dirty: true,
    }));
  },

  setCurrentFrame: (frame) => {
    const active = get().getActiveProject();
    const maxFrame = active ? Math.max(0, Math.round(active.durationSeconds * active.fps) - 1) : 0;
    set({ currentFrame: Math.max(0, Math.min(maxFrame, Math.round(frame))) });
  },

  setPlaying: (playing) => set({ isPlaying: playing }),
  togglePlaying: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setLoopPlayback: (loop) => set({ loopPlayback: loop }),
  setPreviewScale: (scale) => set({ previewScale: scale }),
  setShowSafeZone: (show) => set({ showSafeZone: show }),
  setRenderStatus: (error, renderMs) => set({ renderError: error, lastRenderMs: renderMs }),
  setLeftRailTab: (tab) => set({ leftRailTab: tab }),
  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  setActiveModal: (modal) => set({ activeModal: modal }),
  setSelectedSfxCueId: (id) => set({ selectedSfxCueId: id }),
  setTimelineZoom: (pxPerSec) => set({ timelineZoomPxPerSec: Math.max(24, Math.min(180, pxPerSec)) }),
  setExportProgress: (ev) => set({ exportProgress: ev }),

  refreshDiagnostics: async () => {
    const diag = await getSystemDiagnosticsSafe();
    set({ diagnostics: diag });
  },

  showToast: (msg) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toastMessage: msg });
    toastTimer = setTimeout(() => {
      set({ toastMessage: null });
    }, 3200);
  },
}));
