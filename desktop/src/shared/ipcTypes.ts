import type {
  EncoderProbeResult,
  ExportJobConfig,
  ExportProgressEvent,
  ProjectMediaAsset,
  StudioAudioConfig,
  StudioProject,
} from './projectTypes';

export interface RecoverySnapshot {
  projectId: string;
  projectName: string;
  savedAtEpochMs: number;
  project: StudioProject;
}

export interface AudioReactFrameVo {
  rms: number;
  peak: number;
  active: boolean;
  mouthOpen: number;
  syllablePulse: number;
}

export interface AudioReactFrameBgm {
  rms: number;
  bass: number;
  mid: number;
  treble: number;
  beat: boolean;
  beatIntensity: number;
  onset: number;
}

/**
 * Array-of-Objects (AoS) audio envelope format consumed directly by
 * StudioEngine's makeAudioReactRuntime() in scripts/worker_parts/05_studio_2d_entry.js.
 */
export interface AudioReactTableAoS {
  fps: number;
  totalFrames: number;
  vo: AudioReactFrameVo[];
  bgm: AudioReactFrameBgm[];
  energy: number[];
}

export interface SystemDiagnostics {
  appVersion: string;
  platform: string;
  arch: string;
  electronVersion: string;
  nodeVersion: string;
  chromeVersion: string;
  projectsDir: string;
  tempDir: string;
  encoderProbe: EncoderProbeResult;
  bundledWavCount: number;
}

export interface DesktopStudioApi {
  // Projects
  listProjects(): Promise<StudioProject[]>;
  saveProject(project: StudioProject): Promise<StudioProject>;
  deleteProject(projectId: string): Promise<{ ok: boolean }>;
  duplicateProject(projectId: string): Promise<StudioProject>;
  importProjectFile(): Promise<StudioProject | null>;
  exportProjectFile(project: StudioProject): Promise<{ ok: boolean; path?: string }>;

  // Autosave & Crash Recovery
  saveRecoverySnapshot(project: StudioProject): Promise<{ ok: boolean }>;
  getRecoverySnapshot(): Promise<RecoverySnapshot | null>;
  clearRecoverySnapshot(): Promise<{ ok: boolean }>;

  // Media Assets
  pickMediaFile(kind: 'image' | 'audio' | 'video'): Promise<ProjectMediaAsset | null>;
  pickSaveVideoPath(defaultFileName: string): Promise<string | null>;
  revealInFolder(targetPath: string): Promise<{ ok: boolean }>;

  // Audio DSP & Audition (48 kHz Offline)
  auditionSfx(sfxId: string, opts?: { pitch?: number; reverb?: string; gain?: number }): Promise<ArrayBuffer>;
  auditionBgm(presetId: string, durationSec?: number): Promise<ArrayBuffer>;
  analyzeAudioEnvelope(
    audio: StudioAudioConfig,
    durationSeconds: number,
    fps: number
  ): Promise<AudioReactTableAoS>;

  // Export Pipeline
  probeEncoders(forceRefresh?: boolean): Promise<EncoderProbeResult>;
  startExport(config: ExportJobConfig): Promise<{ jobId: string }>;
  cancelExport(jobId: string): Promise<{ ok: boolean }>;
  onExportProgress(listener: (event: ExportProgressEvent) => void): () => void;

  // Diagnostics
  getDiagnostics(): Promise<SystemDiagnostics>;
}

export interface CanvasLike {
  width: number;
  height: number;
}

declare global {
  interface Window {
    studio?: DesktopStudioApi;
    StudioEngine?: {
      init: (onProgress?: (stage: string) => void) => Promise<Record<string, unknown>> | Record<string, unknown>;
      needsWarmup?: (sourceBody: string) => boolean;
      getStatus?: () => Record<string, unknown>;
      cancel?: () => void;
      extractLineColumn?: (err: unknown) => { line: number | null; column: number | null };
      inspectCanvasBlankness?: (ctx: unknown, W: number, H: number, overlayMode?: string) => { blankFrame: boolean; blankReason: string | null };
      renderPreviewToCanvas: (
        canvas: CanvasLike,
        payload: Record<string, unknown>
      ) => Promise<{
        frame?: number;
        width?: number;
        height?: number;
        renderMs?: number;
        fontsLoaded?: boolean;
        threeLoaded?: boolean;
        uses3d?: boolean;
        blankFrame?: boolean;
        blankReason?: string | null;
        softwareGpu?: boolean;
        error?: string;
      }>;
      renderExportFrame: (
        payload: Record<string, unknown>
      ) => Promise<{
        frame?: number;
        token?: unknown;
        width?: number;
        height?: number;
        buffer?: ArrayBuffer;
        rgba?: Uint8ClampedArray | Uint8Array;
        renderMs?: number;
        error?: string;
      }>;
    };
  }
}
