export type PropType = 'TEXT' | 'COLOR' | 'RANGE' | 'BOOLEAN';

export interface DynamicProp {
  key: string;
  label: string;
  type: PropType;
  value: string;
  min?: number;
  max?: number;
  step?: number;
}

export interface TimelineScene {
  id: string;
  name: string;
  startSec: number;
  endSec: number;
  colorHex: string;
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export type SfxReverbMode = 'none' | 'room' | 'hall' | 'underwater';

export interface SfxCue {
  id: string;
  atSec: number;
  type: string;
  gain: number;
  pan: number;
  pitch: number;
  reverb: SfxReverbMode;
}

export type AspectRatioId = '9:16' | '16:9' | '1:1' | '4:5';
export type VideoFps = 24 | 30 | 60;
export type VideoQualityPreset = 'draft' | 'standard' | 'high' | 'master';
export type EncoderPreference = 'auto' | 'h264_nvenc' | 'h264_qsv' | 'h264_amf' | 'libx264';

export interface ResolutionPreset {
  id: string;
  label: string;
  aspect: AspectRatioId;
  width: number;
  height: number;
}

export const RESOLUTION_PRESETS: readonly ResolutionPreset[] = [
  { id: 'fhd_portrait', label: '1080×1920 (9:16 Reels/TikTok)', aspect: '9:16', width: 1080, height: 1920 },
  { id: 'fhd_landscape', label: '1920×1080 (16:9 YouTube)', aspect: '16:9', width: 1920, height: 1080 },
  { id: 'uhd_landscape', label: '3840×2160 (4K UHD 16:9)', aspect: '16:9', width: 3840, height: 2160 },
  { id: 'uhd_portrait', label: '2160×3840 (4K Portrait 9:16)', aspect: '9:16', width: 2160, height: 3840 },
  { id: 'hd_landscape', label: '1280×720 (720p Fast)', aspect: '16:9', width: 1280, height: 720 },
  { id: 'hd_portrait', label: '720×1280 (720p Vertical)', aspect: '9:16', width: 720, height: 1280 },
  { id: 'square_1080', label: '1080×1080 (1:1 Square)', aspect: '1:1', width: 1080, height: 1080 },
  { id: 'feed_4x5', label: '1080×1350 (4:5 Feed)', aspect: '4:5', width: 1080, height: 1350 },
];

export type CaptionStylePreset = 'pill_highlight' | 'toon_stroke' | 'editorial_glass' | 'minimal_sub';

export interface ProjectMediaAsset {
  id: string;
  alias: string;
  kind: 'image' | 'audio' | 'video';
  fileName: string;
  filePath: string;
  mimeType: string;
  bytes: number;
  addedAtEpochMs: number;
}

export interface StudioAudioConfig {
  enabled: boolean;
  ambienceType: string;
  ambienceGain: number;
  musicBed: string;
  bgmGain: number;
  bgmFilePath: string | null;
  bgmTrimStartSec: number;
  bgmFadeInSec: number;
  bgmFadeOutSec: number;
  voFilePath: string | null;
  voGain: number;
  voTrimStartSec: number;
  sidechainDucking: boolean;
  duckingDepth: number;
  masterGain: number;
  sfxCues: SfxCue[];
}

export interface StudioProject {
  projectId: string;
  schemaVersion: number;
  name: string;
  script: string;
  width: number;
  height: number;
  fps: VideoFps;
  durationSeconds: number;
  seed: number;
  colorGrade: string;
  props: DynamicProp[];
  scenes: TimelineScene[];
  subtitles: SubtitleCue[];
  captionStyle: CaptionStylePreset;
  audio: StudioAudioConfig;
  mediaAssets: ProjectMediaAsset[];
  createdAtEpochMs: number;
  updatedAtEpochMs: number;
}

export function createDefaultAudioConfig(): StudioAudioConfig {
  return {
    enabled: true,
    ambienceType: 'warm_editorial_hum',
    ambienceGain: 0.22,
    musicBed: 'editorial_minimal_pad',
    bgmGain: 0.34,
    bgmFilePath: null,
    bgmTrimStartSec: 0,
    bgmFadeInSec: 0.6,
    bgmFadeOutSec: 1.2,
    voFilePath: null,
    voGain: 1.0,
    voTrimStartSec: 0,
    sidechainDucking: true,
    duckingDepth: 0.72,
    masterGain: 0.96,
    sfxCues: [],
  };
}

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeFps(v: unknown): VideoFps {
  const n = Number(v);
  if (n === 24 || n === 30 || n === 60) return n;
  return 30;
}

function normalizeReverb(v: unknown): SfxReverbMode {
  const s = String(v ?? 'none').toLowerCase();
  if (s === 'room' || s === 'hall' || s === 'underwater') return s;
  return 'none';
}

function normalizePropType(v: unknown): PropType {
  const s = String(v ?? 'TEXT').toUpperCase();
  if (s === 'COLOR' || s === 'RANGE' || s === 'BOOLEAN') return s;
  return 'TEXT';
}

/**
 * Migrates any Android or Desktop project JSON (schemaVersion 11, 21, 30, 31, 40, 50)
 * into a clean, canonical StudioProject v5.0 structure without data loss.
 */
export function migrateStudioProjectJson(rawInput: Record<string, unknown>): StudioProject {
  const now = Date.now();
  const rawAudio = (rawInput.audio && typeof rawInput.audio === 'object'
    ? rawInput.audio
    : {}) as Record<string, unknown>;

  const rawProps = Array.isArray(rawInput.props) ? rawInput.props : [];
  const props: DynamicProp[] = rawProps
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .slice(0, 48)
    .map((p, idx) => ({
      key: String(p.key ?? `prop_${idx}`),
      label: String(p.label ?? p.key ?? `Prop ${idx + 1}`),
      type: normalizePropType(p.type),
      value: String(p.value ?? ''),
      min: p.min !== undefined ? Number(p.min) : undefined,
      max: p.max !== undefined ? Number(p.max) : undefined,
      step: p.step !== undefined ? Number(p.step) : undefined,
    }));

  const rawScenes = Array.isArray(rawInput.scenes) ? rawInput.scenes : [];
  const scenes: TimelineScene[] = rawScenes
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .slice(0, 36)
    .map((s, idx) => ({
      id: String(s.id ?? `scene_${idx}`),
      name: String(s.name ?? `Scene ${idx + 1}`),
      startSec: Math.max(0, Number(s.startSec ?? s.start ?? 0) || 0),
      endSec: Math.max(0.1, Number(s.endSec ?? s.end ?? 2) || 2),
      colorHex: String(s.colorHex ?? s.color ?? '#38BDF8'),
    }));

  const rawSubs = Array.isArray(rawInput.subtitles) ? rawInput.subtitles : [];
  const subtitles: SubtitleCue[] = rawSubs
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => ({
      id: String(s.id ?? `sub_${idx}`),
      startSec: Math.max(0, Number(s.startSec ?? s.start ?? 0) || 0),
      endSec: Math.max(0.1, Number(s.endSec ?? s.end ?? 1.5) || 1.5),
      text: String(s.text ?? ''),
    }))
    .filter((s) => s.text.trim().length > 0);

  const rawCues = Array.isArray(rawAudio.sfxCues)
    ? rawAudio.sfxCues
    : Array.isArray(rawAudio.cues)
      ? rawAudio.cues
      : Array.isArray(rawInput.sfxCues)
        ? rawInput.sfxCues
        : [];

  const sfxCues: SfxCue[] = rawCues
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .slice(0, 256)
    .map((c, idx) => ({
      id: String(c.id ?? `cue_${idx}_${Math.round((Number(c.atSec ?? c.at ?? 0) || 0) * 1000)}`),
      atSec: Math.max(0, Number(c.atSec ?? c.at ?? 0) || 0),
      type: String(c.type ?? c.sfx ?? 'bubble_pop'),
      gain: clamp(Number(c.gain ?? 0.85) || 0.85, 0, 2),
      pan: clamp(Number(c.pan ?? 0) || 0, -1, 1),
      pitch: clamp(Number(c.pitch ?? 1) || 1, 0.5, 2.0),
      reverb: normalizeReverb(c.reverb),
    }));

  const rawAssets = Array.isArray(rawInput.mediaAssets) ? rawInput.mediaAssets : [];
  const mediaAssets: ProjectMediaAsset[] = rawAssets
    .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
    .map((a, idx) => ({
      id: String(a.id ?? `asset_${idx}`),
      alias: String(a.alias ?? `asset_${idx}`),
      kind: a.kind === 'audio' || a.kind === 'video' ? a.kind : 'image',
      fileName: String(a.fileName ?? ''),
      filePath: String(a.filePath ?? ''),
      mimeType: String(a.mimeType ?? 'application/octet-stream'),
      bytes: Math.max(0, Number(a.bytes ?? 0) || 0),
      addedAtEpochMs: Number(a.addedAtEpochMs ?? now) || now,
    }));

  const rawSchema = Number(rawInput.schemaVersion ?? 50);
  const schemaVersion = Number.isFinite(rawSchema) ? clamp(Math.round(rawSchema), 1, 50) : 50;

  const width = clamp(Math.round(Number(rawInput.width ?? 1080) || 1080), 256, 3840);
  const height = clamp(Math.round(Number(rawInput.height ?? 1920) || 1920), 256, 3840);
  const durationSeconds = clamp(Number(rawInput.durationSeconds ?? rawInput.defaultDurationSeconds ?? 12) || 12, 1, 180);

  const defaults = createDefaultAudioConfig();
  const audio: StudioAudioConfig = {
    enabled: rawAudio.enabled !== undefined ? Boolean(rawAudio.enabled) : defaults.enabled,
    ambienceType: String(rawAudio.ambienceType ?? rawAudio.ambience ?? rawInput.audioAmbience ?? defaults.ambienceType),
    ambienceGain: clamp(Number(rawAudio.ambienceGain ?? defaults.ambienceGain) || defaults.ambienceGain, 0, 1.5),
    musicBed: String(rawAudio.musicBed ?? rawAudio.bgmPreset ?? rawInput.musicBed ?? defaults.musicBed),
    bgmGain: clamp(Number(rawAudio.bgmGain ?? defaults.bgmGain) || defaults.bgmGain, 0, 1.5),
    bgmFilePath: typeof rawAudio.bgmFilePath === 'string' && rawAudio.bgmFilePath ? rawAudio.bgmFilePath : null,
    bgmTrimStartSec: Math.max(0, Number(rawAudio.bgmTrimStartSec ?? 0) || 0),
    bgmFadeInSec: clamp(Number(rawAudio.bgmFadeInSec ?? defaults.bgmFadeInSec) || 0, 0, 15),
    bgmFadeOutSec: clamp(Number(rawAudio.bgmFadeOutSec ?? defaults.bgmFadeOutSec) || 0, 0, 15),
    voFilePath: typeof rawAudio.voFilePath === 'string' && rawAudio.voFilePath ? rawAudio.voFilePath : null,
    voGain: clamp(Number(rawAudio.voGain ?? defaults.voGain) || 1, 0, 2),
    voTrimStartSec: Math.max(0, Number(rawAudio.voTrimStartSec ?? 0) || 0),
    sidechainDucking:
      rawAudio.sidechainDucking !== undefined ? Boolean(rawAudio.sidechainDucking) : defaults.sidechainDucking,
    duckingDepth: clamp(Number(rawAudio.duckingDepth ?? defaults.duckingDepth) || defaults.duckingDepth, 0, 0.9),
    masterGain: clamp(Number(rawAudio.masterGain ?? defaults.masterGain) || defaults.masterGain, 0, 1.5),
    sfxCues,
  };

  return {
    projectId: String(rawInput.projectId ?? createUuid()),
    schemaVersion: Math.max(schemaVersion, 50),
    name: String(rawInput.name ?? rawInput.title ?? 'Untitled Studio Project').trim() || 'Untitled Studio Project',
    script: String(rawInput.script ?? rawInput.code ?? ''),
    width,
    height,
    fps: normalizeFps(rawInput.fps),
    durationSeconds,
    seed: Math.round(Number(rawInput.seed ?? 1337) || 1337),
    colorGrade: String(rawInput.colorGrade ?? 'none'),
    props,
    scenes,
    subtitles,
    captionStyle:
      rawInput.captionStyle === 'toon_stroke' ||
      rawInput.captionStyle === 'editorial_glass' ||
      rawInput.captionStyle === 'minimal_sub'
        ? rawInput.captionStyle
        : 'pill_highlight',
    audio,
    mediaAssets,
    createdAtEpochMs: Number(rawInput.createdAtEpochMs ?? now) || now,
    updatedAtEpochMs: Number(rawInput.updatedAtEpochMs ?? now) || now,
  };
}

export interface ExportJobConfig {
  jobId: string;
  project: StudioProject;
  outputPath: string;
  width: number;
  height: number;
  fps: VideoFps;
  quality: VideoQualityPreset;
  encoderPreference: EncoderPreference;
  includeAudio: boolean;
  audioSampleRate: 48000;
  audioBitrateKbps: 192;
  verifyWithFfprobe: boolean;
}

export interface EncoderProbeResult {
  ffmpegPath: string | null;
  ffprobePath: string | null;
  ffmpegVersion: string;
  selectedEncoder: Exclude<EncoderPreference, 'auto'>;
  availableEncoders: {
    h264_nvenc: boolean;
    h264_qsv: boolean;
    h264_amf: boolean;
    libx264: boolean;
  };
  probeNotes: string[];
  probedAtIso: string;
}

export interface ExportProgressEvent {
  jobId: string;
  stage: 'probing' | 'audio' | 'rendering' | 'muxing' | 'verifying' | 'done' | 'cancelled' | 'error';
  frame: number;
  totalFrames: number;
  percent: number;
  fpsActual: number;
  etaSeconds: number;
  encoder: string;
  message: string;
  outputPath?: string;
  ffprobeSummary?: FfprobeValidationResult;
  errorDetails?: string;
}

export interface FfprobeValidationResult {
  valid: boolean;
  filePath: string;
  fileSizeBytes: number;
  durationSeconds: number;
  videoCodec: string;
  width: number;
  height: number;
  pixelFormat: string;
  fps: number;
  frameCount: number;
  hasAudio: boolean;
  audioCodec: string;
  audioSampleRate: number;
  audioChannels: number;
  errors: string[];
}
