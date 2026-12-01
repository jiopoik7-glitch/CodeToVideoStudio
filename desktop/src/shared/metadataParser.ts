import type {
  DynamicProp,
  PropType,
  SfxCue,
  SfxReverbMode,
  SubtitleCue,
  TimelineScene,
} from './projectTypes';

export const MAX_SCRIPT_CHARS = 524_288; // 512 KiB parity with Android
export const MAX_DURATION_SECONDS = 180;
export const MAX_PROPS = 48;
export const MAX_SFX_CUES = 256;
export const MAX_SCENES = 36;

export interface ParsedProjectMetadata {
  schemaVersion: number;
  title: string | null;
  defaultDurationSeconds: number | null;
  seed: number | null;
  colorGrade: string | null;
  props: DynamicProp[];
  scenes: TimelineScene[];
  subtitles: SubtitleCue[];
  audioAmbience: string | null;
  musicBed: string | null;
  sfxCues: SfxCue[];
  warnings: string[];
}

export type HealthSeverity = 'OK' | 'WARNING' | 'ERROR';

export interface ScriptHealthIssue {
  severity: Exclude<HealthSeverity, 'OK'>;
  message: string;
  line: number | null;
}

export interface ScriptHealthReport {
  status: HealthSeverity;
  issues: ScriptHealthIssue[];
  uses3d: boolean;
  lineCount: number;
  charCount: number;
}

const META_BLOCK_REGEX = /\/\*<studio-meta>([\s\S]*?)<\/studio-meta>\*\//;
const PROP_USAGE_REGEX = /\bP\.([a-zA-Z_][a-zA-Z0-9_]*)\b/g;
const FX_SCENE_REGEX = /\bfx\.scene\s*\(\s*[^,]+,\s*([0-9]*\.?[0-9]+)\s*,\s*([0-9]*\.?[0-9]+)\s*\)/g;
const RM_SERIES_ITEM_REGEX =
  /\{\s*(?:id\s*:\s*['"]([^'"]+)['"]\s*,\s*)?(?:name\s*:\s*['"]([^'"]+)['"]\s*,\s*)?duration\s*:\s*([0-9]*\.?[0-9]+)/g;
const DRAW_CALL_REGEX =
  /\b(ctx|ui|rm|studio3D|g3d|fx)\s*\.\s*(fillRect|strokeRect|fillText|drawImage|beginPath|drawDisplayText|drawCard|drawKineticRow|createScene|renderTo|series|transitionSeries|captions|grade|glass|scene|panel|badge|pill|title)\b/;
const BLOCKED_API_REGEX =
  /\b(?:window\.open\b|window\.alert\b|document\.cookie\b|localStorage\b|sessionStorage\b|XMLHttpRequest\b|WebSocket\b|fetch\s*\(|eval\s*\(|Function\s*\()/;

const SCENE_PALETTE = ['#38BDF8', '#A78BFA', '#34D399', '#FBBF24', '#F472B6', '#FB923C'];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function parseFlexibleDurationSeconds(input: unknown): number | null {
  if (typeof input === 'number' && Number.isFinite(input) && input > 0) {
    return clamp(input, 1, MAX_DURATION_SECONDS);
  }
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  // MM:SS or HH:MM:SS
  const colonMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (colonMatch) {
    const a = Number(colonMatch[1]);
    const b = Number(colonMatch[2]);
    const c = colonMatch[3] !== undefined ? Number(colonMatch[3]) : null;
    const total = c !== null ? a * 3600 + b * 60 + c : a * 60 + b;
    return total > 0 ? clamp(total, 1, MAX_DURATION_SECONDS) : null;
  }

  // "45s", "1.5m", "90"
  const unitMatch = trimmed.match(/^([0-9]+(?:\.[0-9]+)?)\s*(s|sec|secs|m|min|mins)?$/);
  if (unitMatch) {
    const val = Number(unitMatch[1]);
    if (!Number.isFinite(val) || val <= 0) return null;
    const unit = unitMatch[2] || 's';
    const secs = unit.startsWith('m') ? val * 60 : val;
    return clamp(secs, 1, MAX_DURATION_SECONDS);
  }
  return null;
}

function parseSrtTimestamp(raw: string): number | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const s = Number(m[3]);
  const ms = Number(m[4].padEnd(3, '0'));
  return h * 3600 + min * 60 + s + ms / 1000;
}

/**
 * 1:1 port of SrtSubtitleParser from ProjectMetadataParser.kt:
 * Supports standard SRT, simple "start-end: text" lines, and plain-text auto-timing fallback.
 */
export function parseSubtitlesText(input: string, totalDurationSec = 12): SubtitleCue[] {
  const text = input.replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  // 1. Standard SRT blocks
  if (text.includes('-->')) {
    const cues: SubtitleCue[] = [];
    const blocks = text.split(/\n{2,}/);
    let idx = 0;
    for (const block of blocks) {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const timeIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeIdx === -1) continue;
      const parts = lines[timeIdx].split('-->');
      if (parts.length !== 2) continue;
      const startSec = parseSrtTimestamp(parts[0]);
      const endSec = parseSrtTimestamp(parts[1]);
      if (startSec === null || endSec === null || endSec <= startSec) continue;
      const body = lines
        .slice(timeIdx + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim();
      if (!body) continue;
      cues.push({
        id: `sub_${idx++}`,
        startSec: Number(startSec.toFixed(3)),
        endSec: Number(endSec.toFixed(3)),
        text: body,
      });
    }
    if (cues.length > 0) return cues;
  }

  // 2. Simple "0.5-2.8: Hello world" lines
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const simpleCues: SubtitleCue[] = [];
  let matchedSimple = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([0-9]+(?:\.[0-9]+)?)\s*[-–]\s*([0-9]+(?:\.[0-9]+)?)\s*[:|]\s*(.+)$/);
    if (m) {
      matchedSimple++;
      const startSec = Number(m[1]);
      const endSec = Math.max(startSec + 0.2, Number(m[2]));
      simpleCues.push({
        id: `sub_${i}`,
        startSec,
        endSec,
        text: m[3].trim(),
      });
    }
  }
  if (matchedSimple > 0) return simpleCues;

  // 3. Plain-text auto-timing evenly across totalDurationSec
  const safeDur = Math.max(1, totalDurationSec);
  const perLine = safeDur / lines.length;
  return lines.map((line, idx) => ({
    id: `sub_${idx}`,
    startSec: Number((idx * perLine).toFixed(2)),
    endSec: Number(((idx + 1) * perLine - 0.05).toFixed(2)),
    text: line,
  }));
}

export function formatSubtitlesToSrt(cues: readonly SubtitleCue[]): string {
  const fmt = (sec: number): string => {
    const msTotal = Math.max(0, Math.round(sec * 1000));
    const h = Math.floor(msTotal / 3_600_000);
    const m = Math.floor((msTotal % 3_600_000) / 60_000);
    const s = Math.floor((msTotal % 60_000) / 1000);
    const ms = msTotal % 1000;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };
  return cues
    .map((c, idx) => `${idx + 1}\n${fmt(c.startSec)} --> ${fmt(c.endSec)}\n${c.text.trim()}`)
    .join('\n\n');
}

function inferPropTypeFromValue(key: string, val: unknown): PropType {
  if (typeof val === 'boolean') return 'BOOLEAN';
  if (typeof val === 'number') return 'RANGE';
  const s = String(val ?? '').trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) || /color|bg|accent|tint/i.test(key)) {
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return 'COLOR';
  }
  if (s === 'true' || s === 'false') return 'BOOLEAN';
  return 'TEXT';
}

function parsePropsBlock(rawProps: unknown): DynamicProp[] {
  const out: DynamicProp[] = [];
  if (Array.isArray(rawProps)) {
    for (let i = 0; i < rawProps.length && out.length < MAX_PROPS; i++) {
      const item = rawProps[i];
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const key = String(obj.key ?? obj.id ?? '').trim();
      if (!key) continue;
      const rawType = String(obj.type ?? '').toUpperCase();
      const type: PropType =
        rawType === 'COLOR' || rawType === 'RANGE' || rawType === 'BOOLEAN' || rawType === 'TEXT'
          ? (rawType as PropType)
          : inferPropTypeFromValue(key, obj.value ?? obj.default);
      out.push({
        key,
        label: String(obj.label ?? key),
        type,
        value: String(obj.value ?? obj.default ?? ''),
        min: obj.min !== undefined ? Number(obj.min) : type === 'RANGE' ? 0 : undefined,
        max: obj.max !== undefined ? Number(obj.max) : type === 'RANGE' ? 100 : undefined,
        step: obj.step !== undefined ? Number(obj.step) : type === 'RANGE' ? 1 : undefined,
      });
    }
  } else if (rawProps && typeof rawProps === 'object') {
    for (const [key, val] of Object.entries(rawProps as Record<string, unknown>)) {
      if (out.length >= MAX_PROPS) break;
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const obj = val as Record<string, unknown>;
        const rawType = String(obj.type ?? '').toUpperCase();
        const type: PropType =
          rawType === 'COLOR' || rawType === 'RANGE' || rawType === 'BOOLEAN' || rawType === 'TEXT'
            ? (rawType as PropType)
            : inferPropTypeFromValue(key, obj.value ?? obj.default);
        out.push({
          key,
          label: String(obj.label ?? key),
          type,
          value: String(obj.value ?? obj.default ?? ''),
          min: obj.min !== undefined ? Number(obj.min) : type === 'RANGE' ? 0 : undefined,
          max: obj.max !== undefined ? Number(obj.max) : type === 'RANGE' ? 100 : undefined,
          step: obj.step !== undefined ? Number(obj.step) : type === 'RANGE' ? 1 : undefined,
        });
      } else {
        const type = inferPropTypeFromValue(key, val);
        out.push({
          key,
          label: key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
          type,
          value: String(val ?? ''),
          min: type === 'RANGE' ? 0 : undefined,
          max: type === 'RANGE' ? Math.max(100, Number(val) * 2 || 100) : undefined,
          step: type === 'RANGE' ? 0.1 : undefined,
        });
      }
    }
  }
  return out;
}

function inferPropsFromSource(scriptBody: string, existing: DynamicProp[]): DynamicProp[] {
  const seen = new Set(existing.map((p) => p.key));
  const out = [...existing];
  PROP_USAGE_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = PROP_USAGE_REGEX.exec(scriptBody)) !== null && out.length < MAX_PROPS) {
    const key = m[1];
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      label: key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
      type: /color|bg|accent/i.test(key) ? 'COLOR' : 'TEXT',
      value: /color|bg|accent/i.test(key) ? '#38BDF8' : '',
    });
  }
  return out;
}

function inferScenesFromSource(scriptBody: string, durationSec: number): TimelineScene[] {
  const scenes: TimelineScene[] = [];

  // 1. Check rm.series / rm.transitionSeries durations
  if (/\brm\.(?:transitionSeries|series)\b/.test(scriptBody)) {
    RM_SERIES_ITEM_REGEX.lastIndex = 0;
    let cursor = 0;
    let idx = 0;
    let m: RegExpExecArray | null;
    while ((m = RM_SERIES_ITEM_REGEX.exec(scriptBody)) !== null && scenes.length < MAX_SCENES) {
      const dur = Number(m[3]);
      if (!Number.isFinite(dur) || dur <= 0) continue;
      const name = (m[2] || m[1] || `Scene ${idx + 1}`).trim();
      scenes.push({
        id: `scene_rm_${idx}`,
        name,
        startSec: Number(cursor.toFixed(2)),
        endSec: Number((cursor + dur).toFixed(2)),
        colorHex: SCENE_PALETTE[idx % SCENE_PALETTE.length],
      });
      cursor += dur;
      idx++;
    }
    if (scenes.length > 0) return scenes;
  }

  // 2. Check fx.scene(p, a, b) normalized ranges
  FX_SCENE_REGEX.lastIndex = 0;
  const seenRanges = new Set<string>();
  let idx = 0;
  let m: RegExpExecArray | null;
  while ((m = FX_SCENE_REGEX.exec(scriptBody)) !== null && scenes.length < MAX_SCENES) {
    const a = clamp(Number(m[1]), 0, 1);
    const b = clamp(Number(m[2]), 0, 1);
    if (b <= a) continue;
    const sig = `${a.toFixed(3)}-${b.toFixed(3)}`;
    if (seenRanges.has(sig)) continue;
    seenRanges.add(sig);
    scenes.push({
      id: `scene_fx_${idx}`,
      name: `Act ${idx + 1}`,
      startSec: Number((a * durationSec).toFixed(2)),
      endSec: Number((b * durationSec).toFixed(2)),
      colorHex: SCENE_PALETTE[idx % SCENE_PALETTE.length],
    });
    idx++;
  }
  return scenes.sort((a, b) => a.startSec - b.startSec);
}

function normalizeReverb(raw: unknown): SfxReverbMode {
  const s = String(raw ?? 'none').toLowerCase();
  if (s === 'room' || s === 'hall' || s === 'underwater') return s;
  return 'none';
}

export function parseProjectMetadata(script: string): ParsedProjectMetadata {
  const warnings: string[] = [];
  const safeScript = script.length > MAX_SCRIPT_CHARS ? script.slice(0, MAX_SCRIPT_CHARS) : script;
  if (script.length > MAX_SCRIPT_CHARS) {
    warnings.push(`Skrip melebihi batas ${MAX_SCRIPT_CHARS} karakter dan dipotong untuk parsing.`);
  }

  let schemaVersion = 50;
  let title: string | null = null;
  let defaultDurationSeconds: number | null = null;
  let seed: number | null = null;
  let colorGrade: string | null = null;
  let props: DynamicProp[] = [];
  let scenes: TimelineScene[] = [];
  let subtitles: SubtitleCue[] = [];
  let audioAmbience: string | null = null;
  let musicBed: string | null = null;
  const sfxCues: SfxCue[] = [];

  const match = safeScript.match(META_BLOCK_REGEX);
  const bodyWithoutMeta = match ? safeScript.replace(META_BLOCK_REGEX, '') : safeScript;

  if (match) {
    try {
      const parsed = JSON.parse(match[1]) as Record<string, unknown>;
      if (parsed.schemaVersion !== undefined) {
        const sv = Number(parsed.schemaVersion);
        if (Number.isFinite(sv)) schemaVersion = clamp(Math.round(sv), 1, 50);
      }
      if (typeof parsed.title === 'string' && parsed.title.trim()) {
        title = parsed.title.trim();
      }
      defaultDurationSeconds =
        parseFlexibleDurationSeconds(parsed.defaultDurationSeconds ?? parsed.durationSeconds ?? parsed.duration);
      if (parsed.seed !== undefined && Number.isFinite(Number(parsed.seed))) {
        seed = Math.round(Number(parsed.seed));
      }
      if (typeof parsed.colorGrade === 'string' && parsed.colorGrade.trim()) {
        colorGrade = parsed.colorGrade.trim();
      }
      if (parsed.props) {
        props = parsePropsBlock(parsed.props);
      }
      if (Array.isArray(parsed.scenes)) {
        scenes = parsed.scenes
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .slice(0, MAX_SCENES)
          .map((s, idx) => ({
            id: String(s.id ?? `scene_${idx}`),
            name: String(s.name ?? s.label ?? `Scene ${idx + 1}`),
            startSec: Math.max(0, Number(s.startSec ?? s.start ?? 0) || 0),
            endSec: Math.max(0.1, Number(s.endSec ?? s.end ?? 2) || 2),
            colorHex: String(s.colorHex ?? s.color ?? SCENE_PALETTE[idx % SCENE_PALETTE.length]),
          }));
      }
      const rawSubtitleArray = Array.isArray(parsed.subtitles)
        ? parsed.subtitles
        : parsed.subtitles &&
            typeof parsed.subtitles === 'object' &&
            Array.isArray((parsed.subtitles as Record<string, unknown>).cues)
          ? ((parsed.subtitles as Record<string, unknown>).cues as unknown[])
          : null;

      if (rawSubtitleArray) {
        subtitles = rawSubtitleArray
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .map((s, idx) => ({
            id: String(s.id ?? `sub_${idx}`),
            startSec: Math.max(0, Number(s.startSec ?? s.start ?? 0) || 0),
            endSec: Math.max(0.1, Number(s.endSec ?? s.end ?? 1.5) || 1.5),
            text: String(s.text ?? ''),
          }))
          .filter((s) => s.text.trim().length > 0);
      } else if (typeof parsed.subtitles === 'string') {
        subtitles = parseSubtitlesText(parsed.subtitles, defaultDurationSeconds ?? 12);
      }

      if (parsed.music && typeof parsed.music === 'object') {
        const musicObj = parsed.music as Record<string, unknown>;
        if (typeof musicObj.bed === 'string' && musicObj.bed.trim()) {
          musicBed = musicObj.bed.trim();
        }
      }
      if (typeof parsed.musicBed === 'string' && parsed.musicBed.trim()) {
        musicBed = parsed.musicBed.trim();
      }

      if (parsed.audio && typeof parsed.audio === 'object') {
        const audioObj = parsed.audio as Record<string, unknown>;
        if (typeof audioObj.ambience === 'string' && audioObj.ambience.trim()) {
          audioAmbience = audioObj.ambience.trim();
        }
        const audioBgm =
          (typeof audioObj.musicBed === 'string' && audioObj.musicBed.trim()) ||
          (typeof audioObj.bgmPreset === 'string' && audioObj.bgmPreset.trim()) ||
          (typeof audioObj.bgm === 'string' && audioObj.bgm.trim()) ||
          '';
        if (audioBgm) {
          musicBed = audioBgm;
        }
        const cues = Array.isArray(audioObj.cues)
          ? audioObj.cues
          : Array.isArray(audioObj.sfxCues)
            ? audioObj.sfxCues
            : [];
        for (let i = 0; i < cues.length && sfxCues.length < MAX_SFX_CUES; i++) {
          const c = cues[i];
          if (!c || typeof c !== 'object') continue;
          const obj = c as Record<string, unknown>;
          const type = String(obj.type ?? obj.sfx ?? '').trim();
          if (!type) continue;
          sfxCues.push({
            id: String(obj.id ?? `cue_${i}`),
            atSec: Math.max(0, Number(obj.at ?? obj.atSec ?? 0) || 0),
            type,
            gain: clamp(Number(obj.gain ?? 0.85) || 0.85, 0, 2),
            pan: clamp(Number(obj.pan ?? 0) || 0, -1, 1),
            pitch: clamp(Number(obj.pitch ?? 1) || 1, 0.5, 2),
            reverb: normalizeReverb(obj.reverb),
          });
        }
      }
    } catch (err) {
      warnings.push(`Header /*<studio-meta>*/ JSON tidak valid: ${(err as Error).message}`);
    }
  }

  props = inferPropsFromSource(bodyWithoutMeta, props);
  if (scenes.length === 0) {
    scenes = inferScenesFromSource(bodyWithoutMeta, defaultDurationSeconds ?? 12);
  }

  return {
    schemaVersion,
    title,
    defaultDurationSeconds,
    seed,
    colorGrade,
    props,
    scenes,
    subtitles,
    audioAmbience,
    musicBed,
    sfxCues,
    warnings,
  };
}

/**
 * Two-way metadata synchronization: updates the studio-meta header block inside the script
 * while preserving the user's code body intact.
 */
export function writeBackMetadata(
  script: string,
  patch: {
    title?: string;
    durationSeconds?: number;
    seed?: number;
    colorGrade?: string;
    props?: DynamicProp[];
    ambience?: string;
    musicBed?: string;
    sfxCues?: SfxCue[];
    subtitles?: SubtitleCue[];
  }
): string {
  const match = script.match(META_BLOCK_REGEX);
  let metaObj: Record<string, unknown> = { schemaVersion: 50 };

  if (match) {
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed && typeof parsed === 'object') {
        metaObj = { ...(parsed as Record<string, unknown>) };
      }
    } catch {
      // rebuild clean block
    }
  }

  if (patch.title !== undefined) metaObj.title = patch.title;
  if (patch.durationSeconds !== undefined) metaObj.defaultDurationSeconds = patch.durationSeconds;
  if (patch.seed !== undefined) metaObj.seed = patch.seed;
  if (patch.colorGrade !== undefined) metaObj.colorGrade = patch.colorGrade;
  if (patch.props !== undefined) {
    metaObj.props = patch.props.map((p) => ({
      key: p.key,
      label: p.label,
      type: p.type,
      value: p.value,
      ...(p.min !== undefined ? { min: p.min } : {}),
      ...(p.max !== undefined ? { max: p.max } : {}),
      ...(p.step !== undefined ? { step: p.step } : {}),
    }));
  }
  if (patch.musicBed !== undefined) {
    metaObj.music = {
      ...(metaObj.music && typeof metaObj.music === 'object' ? (metaObj.music as Record<string, unknown>) : {}),
      bed: patch.musicBed,
    };
  }
  if (patch.ambience !== undefined || patch.sfxCues !== undefined) {
    const prevAudio =
      metaObj.audio && typeof metaObj.audio === 'object' ? (metaObj.audio as Record<string, unknown>) : {};
    metaObj.audio = {
      ...prevAudio,
      ...(patch.ambience !== undefined ? { ambience: patch.ambience } : {}),
      ...(patch.sfxCues !== undefined
        ? {
            cues: patch.sfxCues.map((c) => ({
              at: Number(c.atSec.toFixed(2)),
              type: c.type,
              gain: Number(c.gain.toFixed(2)),
              ...(c.pan !== 0 ? { pan: Number(c.pan.toFixed(2)) } : {}),
              ...(c.pitch !== 1 ? { pitch: Number(c.pitch.toFixed(2)) } : {}),
              ...(c.reverb !== 'none' ? { reverb: c.reverb } : {}),
            })),
          }
        : {}),
    };
  }
  if (patch.subtitles !== undefined) {
    metaObj.subtitles = patch.subtitles.map((s) => ({
      start: Number(s.startSec.toFixed(2)),
      end: Number(s.endSec.toFixed(2)),
      text: s.text,
    }));
  }

  const block = `/*<studio-meta>\n${JSON.stringify(metaObj, null, 2)}\n</studio-meta>*/`;
  if (match) {
    return script.replace(META_BLOCK_REGEX, block);
  }
  return `${block}\n\n${script}`;
}

export function resolveSyncedTitle(projectName: string, metaTitle: string | null): string {
  if (metaTitle && metaTitle.trim()) return metaTitle.trim();
  return projectName.trim() || 'Untitled Studio Project';
}

/**
 * 1:1 port of ScriptHealthValidator from ProjectMetadataParser.kt
 */
export function validateScriptHealth(script: string): ScriptHealthReport {
  const issues: ScriptHealthIssue[] = [];
  const charCount = script.length;
  const lineCount = script ? script.split('\n').length : 0;

  if (!script.trim()) {
    issues.push({ severity: 'ERROR', message: 'Skrip video masih kosong.', line: 1 });
    return { status: 'ERROR', issues, uses3d: false, lineCount, charCount };
  }

  if (charCount > MAX_SCRIPT_CHARS) {
    issues.push({
      severity: 'ERROR',
      message: `Ukuran skrip (${charCount} karakter) melampaui batas aman ${MAX_SCRIPT_CHARS}.`,
      line: null,
    });
  }

  // Validate studio-meta JSON if present
  const metaMatch = script.match(META_BLOCK_REGEX);
  if (metaMatch) {
    try {
      JSON.parse(metaMatch[1]);
    } catch (err) {
      issues.push({
        severity: 'ERROR',
        message: `Blok /*<studio-meta>*/ JSON tidak valid: ${(err as Error).message}`,
        line: 1,
      });
    }
  }

  let braces = 0;
  let parens = 0;
  let brackets = 0;
  let curLine = 1;
  let firstNegativeLine: number | null = null;
  let inLineComment = false;
  let inBlockComment = false;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escape = false;
  let codeWithoutComments = '';

  for (let i = 0; i < script.length; ) {
    const ch = script[i];
    const next = i + 1 < script.length ? script[i + 1] : '';

    if (ch === '\n') {
      curLine++;
      inLineComment = false;
      codeWithoutComments += '\n';
      i++;
      continue;
    }

    if (inLineComment) {
      i++;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    if (escape) {
      escape = false;
      i++;
      continue;
    }
    if (inSingle) {
      if (ch === '\\') escape = true;
      else if (ch === "'") inSingle = false;
      i++;
      continue;
    }
    if (inDouble) {
      if (ch === '\\') escape = true;
      else if (ch === '"') inDouble = false;
      i++;
      continue;
    }
    if (inTemplate) {
      if (ch === '\\') escape = true;
      else if (ch === '`') inTemplate = false;
      i++;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      i++;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      i++;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      i++;
      continue;
    }

    codeWithoutComments += ch;
    if (ch === '{') braces++;
    else if (ch === '}') {
      braces--;
      if (braces < 0 && firstNegativeLine === null) firstNegativeLine = curLine;
    } else if (ch === '(') parens++;
    else if (ch === ')') {
      parens--;
      if (parens < 0 && firstNegativeLine === null) firstNegativeLine = curLine;
    } else if (ch === '[') brackets++;
    else if (ch === ']') {
      brackets--;
      if (brackets < 0 && firstNegativeLine === null) firstNegativeLine = curLine;
    }
    i++;
  }

  if (braces !== 0) {
    issues.push({
      severity: 'ERROR',
      message: `Kurung kurawal { } tidak seimbang (selisih ${braces}).`,
      line: firstNegativeLine ?? lineCount,
    });
  }
  if (parens !== 0) {
    issues.push({
      severity: 'ERROR',
      message: `Tanda kurung ( ) tidak seimbang (selisih ${parens}).`,
      line: firstNegativeLine ?? lineCount,
    });
  }
  if (brackets !== 0) {
    issues.push({
      severity: 'ERROR',
      message: `Kurung siku [ ] tidak seimbang (selisih ${brackets}).`,
      line: firstNegativeLine ?? lineCount,
    });
  }

  const uses3d = codeWithoutComments.includes('studio3D.') || codeWithoutComments.includes('g3d.');

  if (!DRAW_CALL_REGEX.test(codeWithoutComments)) {
    issues.push({
      severity: 'WARNING',
      message: 'Tidak terdeteksi panggilan gambar ke ctx / ui / rm / studio3D — layar bisa kosong.',
      line: null,
    });
  }

  const blocked = codeWithoutComments.match(BLOCKED_API_REGEX);
  if (blocked && blocked.index !== undefined) {
    const ln = codeWithoutComments.slice(0, blocked.index).split('\n').length;
    issues.push({
      severity: 'WARNING',
      message: `API browser '${blocked[0]}' tidak tersedia di sandbox offline.`,
      line: ln,
    });
  }

  const status: HealthSeverity = issues.some((it) => it.severity === 'ERROR')
    ? 'ERROR'
    : issues.some((it) => it.severity === 'WARNING')
      ? 'WARNING'
      : 'OK';

  return { status, issues, uses3d, lineCount, charCount };
}
