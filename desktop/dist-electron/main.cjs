"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// electron/main.ts
var import_node_fs7 = __toESM(require("node:fs"));
var import_node_os = __toESM(require("node:os"));
var import_node_path6 = __toESM(require("node:path"));
var import_electron2 = require("electron");

// src/shared/projectTypes.ts
function createDefaultAudioConfig() {
  return {
    enabled: true,
    ambienceType: "warm_editorial_hum",
    ambienceGain: 0.22,
    musicBed: "editorial_minimal_pad",
    bgmGain: 0.34,
    bgmFilePath: null,
    bgmTrimStartSec: 0,
    bgmFadeInSec: 0.6,
    bgmFadeOutSec: 1.2,
    voFilePath: null,
    voGain: 1,
    voTrimStartSec: 0,
    sidechainDucking: true,
    duckingDepth: 0.72,
    masterGain: 0.96,
    sfxCues: []
  };
}
function createUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : r & 3 | 8;
    return v.toString(16);
  });
}
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function normalizeFps(v) {
  const n = Number(v);
  if (n === 24 || n === 30 || n === 60) return n;
  return 30;
}
function normalizeReverb(v) {
  const s = String(v ?? "none").toLowerCase();
  if (s === "room" || s === "hall" || s === "underwater") return s;
  return "none";
}
function normalizePropType(v) {
  const s = String(v ?? "TEXT").toUpperCase();
  if (s === "COLOR" || s === "RANGE" || s === "BOOLEAN") return s;
  return "TEXT";
}
function migrateStudioProjectJson(rawInput) {
  const now = Date.now();
  const rawAudio = rawInput.audio && typeof rawInput.audio === "object" ? rawInput.audio : {};
  const rawProps = Array.isArray(rawInput.props) ? rawInput.props : [];
  const props = rawProps.filter((p) => Boolean(p && typeof p === "object")).slice(0, 48).map((p, idx) => ({
    key: String(p.key ?? `prop_${idx}`),
    label: String(p.label ?? p.key ?? `Prop ${idx + 1}`),
    type: normalizePropType(p.type),
    value: String(p.value ?? ""),
    min: p.min !== void 0 ? Number(p.min) : void 0,
    max: p.max !== void 0 ? Number(p.max) : void 0,
    step: p.step !== void 0 ? Number(p.step) : void 0
  }));
  const rawScenes = Array.isArray(rawInput.scenes) ? rawInput.scenes : [];
  const scenes = rawScenes.filter((s) => Boolean(s && typeof s === "object")).slice(0, 36).map((s, idx) => ({
    id: String(s.id ?? `scene_${idx}`),
    name: String(s.name ?? `Scene ${idx + 1}`),
    startSec: Math.max(0, Number(s.startSec ?? s.start ?? 0) || 0),
    endSec: Math.max(0.1, Number(s.endSec ?? s.end ?? 2) || 2),
    colorHex: String(s.colorHex ?? s.color ?? "#38BDF8")
  }));
  const rawSubs = Array.isArray(rawInput.subtitles) ? rawInput.subtitles : [];
  const subtitles = rawSubs.filter((s) => Boolean(s && typeof s === "object")).map((s, idx) => ({
    id: String(s.id ?? `sub_${idx}`),
    startSec: Math.max(0, Number(s.startSec ?? s.start ?? 0) || 0),
    endSec: Math.max(0.1, Number(s.endSec ?? s.end ?? 1.5) || 1.5),
    text: String(s.text ?? "")
  })).filter((s) => s.text.trim().length > 0);
  const rawCues = Array.isArray(rawAudio.sfxCues) ? rawAudio.sfxCues : Array.isArray(rawAudio.cues) ? rawAudio.cues : Array.isArray(rawInput.sfxCues) ? rawInput.sfxCues : [];
  const sfxCues = rawCues.filter((c) => Boolean(c && typeof c === "object")).slice(0, 256).map((c, idx) => ({
    id: String(c.id ?? `cue_${idx}_${Math.round((Number(c.atSec ?? c.at ?? 0) || 0) * 1e3)}`),
    atSec: Math.max(0, Number(c.atSec ?? c.at ?? 0) || 0),
    type: String(c.type ?? c.sfx ?? "bubble_pop"),
    gain: clamp(Number(c.gain ?? 0.85) || 0.85, 0, 2),
    pan: clamp(Number(c.pan ?? 0) || 0, -1, 1),
    pitch: clamp(Number(c.pitch ?? 1) || 1, 0.5, 2),
    reverb: normalizeReverb(c.reverb)
  }));
  const rawAssets = Array.isArray(rawInput.mediaAssets) ? rawInput.mediaAssets : [];
  const mediaAssets = rawAssets.filter((a) => Boolean(a && typeof a === "object")).map((a, idx) => ({
    id: String(a.id ?? `asset_${idx}`),
    alias: String(a.alias ?? `asset_${idx}`),
    kind: a.kind === "audio" || a.kind === "video" ? a.kind : "image",
    fileName: String(a.fileName ?? ""),
    filePath: String(a.filePath ?? ""),
    mimeType: String(a.mimeType ?? "application/octet-stream"),
    bytes: Math.max(0, Number(a.bytes ?? 0) || 0),
    addedAtEpochMs: Number(a.addedAtEpochMs ?? now) || now
  }));
  const rawSchema = Number(rawInput.schemaVersion ?? 50);
  const schemaVersion = Number.isFinite(rawSchema) ? clamp(Math.round(rawSchema), 1, 50) : 50;
  const width = clamp(Math.round(Number(rawInput.width ?? 1080) || 1080), 256, 3840);
  const height = clamp(Math.round(Number(rawInput.height ?? 1920) || 1920), 256, 3840);
  const durationSeconds = clamp(Number(rawInput.durationSeconds ?? rawInput.defaultDurationSeconds ?? 12) || 12, 1, 180);
  const defaults = createDefaultAudioConfig();
  const audio = {
    enabled: rawAudio.enabled !== void 0 ? Boolean(rawAudio.enabled) : defaults.enabled,
    ambienceType: String(rawAudio.ambienceType ?? rawAudio.ambience ?? rawInput.audioAmbience ?? defaults.ambienceType),
    ambienceGain: clamp(Number(rawAudio.ambienceGain ?? defaults.ambienceGain) || defaults.ambienceGain, 0, 1.5),
    musicBed: String(rawAudio.musicBed ?? rawAudio.bgmPreset ?? rawInput.musicBed ?? defaults.musicBed),
    bgmGain: clamp(Number(rawAudio.bgmGain ?? defaults.bgmGain) || defaults.bgmGain, 0, 1.5),
    bgmFilePath: typeof rawAudio.bgmFilePath === "string" && rawAudio.bgmFilePath ? rawAudio.bgmFilePath : null,
    bgmTrimStartSec: Math.max(0, Number(rawAudio.bgmTrimStartSec ?? 0) || 0),
    bgmFadeInSec: clamp(Number(rawAudio.bgmFadeInSec ?? defaults.bgmFadeInSec) || 0, 0, 15),
    bgmFadeOutSec: clamp(Number(rawAudio.bgmFadeOutSec ?? defaults.bgmFadeOutSec) || 0, 0, 15),
    voFilePath: typeof rawAudio.voFilePath === "string" && rawAudio.voFilePath ? rawAudio.voFilePath : null,
    voGain: clamp(Number(rawAudio.voGain ?? defaults.voGain) || 1, 0, 2),
    voTrimStartSec: Math.max(0, Number(rawAudio.voTrimStartSec ?? 0) || 0),
    sidechainDucking: rawAudio.sidechainDucking !== void 0 ? Boolean(rawAudio.sidechainDucking) : defaults.sidechainDucking,
    duckingDepth: clamp(Number(rawAudio.duckingDepth ?? defaults.duckingDepth) || defaults.duckingDepth, 0, 0.9),
    masterGain: clamp(Number(rawAudio.masterGain ?? defaults.masterGain) || defaults.masterGain, 0, 1.5),
    sfxCues
  };
  return {
    projectId: String(rawInput.projectId ?? createUuid()),
    schemaVersion: Math.max(schemaVersion, 50),
    name: String(rawInput.name ?? rawInput.title ?? "Untitled Studio Project").trim() || "Untitled Studio Project",
    script: String(rawInput.script ?? rawInput.code ?? ""),
    width,
    height,
    fps: normalizeFps(rawInput.fps),
    durationSeconds,
    seed: Math.round(Number(rawInput.seed ?? 1337) || 1337),
    colorGrade: String(rawInput.colorGrade ?? "none"),
    props,
    scenes,
    subtitles,
    captionStyle: rawInput.captionStyle === "toon_stroke" || rawInput.captionStyle === "editorial_glass" || rawInput.captionStyle === "minimal_sub" ? rawInput.captionStyle : "pill_highlight",
    audio,
    mediaAssets,
    createdAtEpochMs: Number(rawInput.createdAtEpochMs ?? now) || now,
    updatedAtEpochMs: Number(rawInput.updatedAtEpochMs ?? now) || now
  };
}

// electron/protocol/assetProtocol.ts
var import_node_fs = __toESM(require("node:fs"));
var import_node_path = __toESM(require("node:path"));
var import_node_url = require("node:url");
var import_electron = require("electron");
var STUDIO_ASSET_SCHEME = "studio-asset";
var MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff2": "font/woff2",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4"
};
function registerStudioAssetPrivileges() {
  import_electron.protocol.registerSchemesAsPrivileged([
    {
      scheme: STUDIO_ASSET_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true
      }
    }
  ]);
}
function registerStudioAssetHandler(opts) {
  const resolvedAppRoot = import_node_path.default.resolve(opts.appDistDir);
  import_electron.protocol.handle(STUDIO_ASSET_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      const host = url.hostname.toLowerCase();
      const decodedPathname = decodeURIComponent(url.pathname).replace(/^\/+/, "");
      if (host === "media") {
        const assetId = decodedPathname.split("/")[0];
        const targetPath = opts.mediaRegistry.get(assetId);
        if (!targetPath || !import_node_fs.default.existsSync(targetPath)) {
          return new Response("Media asset not found", { status: 404 });
        }
        return import_electron.net.fetch((0, import_node_url.pathToFileURL)(targetPath).toString());
      }
      const relPath = decodedPathname || "index.html";
      const candidate = import_node_path.default.resolve(resolvedAppRoot, relPath);
      if (!candidate.startsWith(resolvedAppRoot + import_node_path.default.sep) && candidate !== resolvedAppRoot) {
        return new Response("Forbidden path", { status: 403 });
      }
      if (!import_node_fs.default.existsSync(candidate) || !import_node_fs.default.statSync(candidate).isFile()) {
        return new Response(`Not found: ${relPath}`, { status: 404 });
      }
      const ext = import_node_path.default.extname(candidate).toLowerCase();
      const data = import_node_fs.default.readFileSync(candidate);
      return new Response(data, {
        status: 200,
        headers: {
          "Content-Type": MIME_MAP[ext] ?? "application/octet-stream",
          "Cache-Control": "no-cache"
        }
      });
    } catch (err) {
      return new Response(`Protocol error: ${err.message}`, { status: 500 });
    }
  });
}

// electron/storage/projectStore.ts
var import_node_fs2 = __toESM(require("node:fs"));
var import_node_path2 = __toESM(require("node:path"));
var import_node_crypto = __toESM(require("node:crypto"));

// src/shared/metadataParser.ts
var MAX_SCRIPT_CHARS = 524288;
var MAX_DURATION_SECONDS = 180;
var MAX_PROPS = 48;
var MAX_SFX_CUES = 256;
var MAX_SCENES = 36;
var META_BLOCK_REGEX = /\/\*<studio-meta>([\s\S]*?)<\/studio-meta>\*\//;
var PROP_USAGE_REGEX = /\bP\.([a-zA-Z_][a-zA-Z0-9_]*)\b/g;
var FX_SCENE_REGEX = /\bfx\.scene\s*\(\s*[^,]+,\s*([0-9]*\.?[0-9]+)\s*,\s*([0-9]*\.?[0-9]+)\s*\)/g;
var RM_SERIES_ITEM_REGEX = /\{\s*(?:id\s*:\s*['"]([^'"]+)['"]\s*,\s*)?(?:name\s*:\s*['"]([^'"]+)['"]\s*,\s*)?duration\s*:\s*([0-9]*\.?[0-9]+)/g;
var SCENE_PALETTE = ["#38BDF8", "#A78BFA", "#34D399", "#FBBF24", "#F472B6", "#FB923C"];
function clamp2(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function parseFlexibleDurationSeconds(input) {
  if (typeof input === "number" && Number.isFinite(input) && input > 0) {
    return clamp2(input, 1, MAX_DURATION_SECONDS);
  }
  if (typeof input !== "string") return null;
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;
  const colonMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (colonMatch) {
    const a = Number(colonMatch[1]);
    const b = Number(colonMatch[2]);
    const c = colonMatch[3] !== void 0 ? Number(colonMatch[3]) : null;
    const total = c !== null ? a * 3600 + b * 60 + c : a * 60 + b;
    return total > 0 ? clamp2(total, 1, MAX_DURATION_SECONDS) : null;
  }
  const unitMatch = trimmed.match(/^([0-9]+(?:\.[0-9]+)?)\s*(s|sec|secs|m|min|mins)?$/);
  if (unitMatch) {
    const val = Number(unitMatch[1]);
    if (!Number.isFinite(val) || val <= 0) return null;
    const unit = unitMatch[2] || "s";
    const secs = unit.startsWith("m") ? val * 60 : val;
    return clamp2(secs, 1, MAX_DURATION_SECONDS);
  }
  return null;
}
function parseSrtTimestamp(raw) {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const s = Number(m[3]);
  const ms = Number(m[4].padEnd(3, "0"));
  return h * 3600 + min * 60 + s + ms / 1e3;
}
function parseSubtitlesText(input, totalDurationSec = 12) {
  const text = input.replace(/\r\n/g, "\n").trim();
  if (!text) return [];
  if (text.includes("-->")) {
    const cues = [];
    const blocks = text.split(/\n{2,}/);
    let idx = 0;
    for (const block of blocks) {
      const lines2 = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const timeIdx = lines2.findIndex((l) => l.includes("-->"));
      if (timeIdx === -1) continue;
      const parts = lines2[timeIdx].split("-->");
      if (parts.length !== 2) continue;
      const startSec = parseSrtTimestamp(parts[0]);
      const endSec = parseSrtTimestamp(parts[1]);
      if (startSec === null || endSec === null || endSec <= startSec) continue;
      const body = lines2.slice(timeIdx + 1).join(" ").replace(/<[^>]+>/g, "").trim();
      if (!body) continue;
      cues.push({
        id: `sub_${idx++}`,
        startSec: Number(startSec.toFixed(3)),
        endSec: Number(endSec.toFixed(3)),
        text: body
      });
    }
    if (cues.length > 0) return cues;
  }
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const simpleCues = [];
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
        text: m[3].trim()
      });
    }
  }
  if (matchedSimple > 0) return simpleCues;
  const safeDur = Math.max(1, totalDurationSec);
  const perLine = safeDur / lines.length;
  return lines.map((line, idx) => ({
    id: `sub_${idx}`,
    startSec: Number((idx * perLine).toFixed(2)),
    endSec: Number(((idx + 1) * perLine - 0.05).toFixed(2)),
    text: line
  }));
}
function inferPropTypeFromValue(key, val) {
  if (typeof val === "boolean") return "BOOLEAN";
  if (typeof val === "number") return "RANGE";
  const s = String(val ?? "").trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) || /color|bg|accent|tint/i.test(key)) {
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return "COLOR";
  }
  if (s === "true" || s === "false") return "BOOLEAN";
  return "TEXT";
}
function parsePropsBlock(rawProps) {
  const out = [];
  if (Array.isArray(rawProps)) {
    for (let i = 0; i < rawProps.length && out.length < MAX_PROPS; i++) {
      const item = rawProps[i];
      if (!item || typeof item !== "object") continue;
      const obj = item;
      const key = String(obj.key ?? obj.id ?? "").trim();
      if (!key) continue;
      const rawType = String(obj.type ?? "").toUpperCase();
      const type = rawType === "COLOR" || rawType === "RANGE" || rawType === "BOOLEAN" || rawType === "TEXT" ? rawType : inferPropTypeFromValue(key, obj.value ?? obj.default);
      out.push({
        key,
        label: String(obj.label ?? key),
        type,
        value: String(obj.value ?? obj.default ?? ""),
        min: obj.min !== void 0 ? Number(obj.min) : type === "RANGE" ? 0 : void 0,
        max: obj.max !== void 0 ? Number(obj.max) : type === "RANGE" ? 100 : void 0,
        step: obj.step !== void 0 ? Number(obj.step) : type === "RANGE" ? 1 : void 0
      });
    }
  } else if (rawProps && typeof rawProps === "object") {
    for (const [key, val] of Object.entries(rawProps)) {
      if (out.length >= MAX_PROPS) break;
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const obj = val;
        const rawType = String(obj.type ?? "").toUpperCase();
        const type = rawType === "COLOR" || rawType === "RANGE" || rawType === "BOOLEAN" || rawType === "TEXT" ? rawType : inferPropTypeFromValue(key, obj.value ?? obj.default);
        out.push({
          key,
          label: String(obj.label ?? key),
          type,
          value: String(obj.value ?? obj.default ?? ""),
          min: obj.min !== void 0 ? Number(obj.min) : type === "RANGE" ? 0 : void 0,
          max: obj.max !== void 0 ? Number(obj.max) : type === "RANGE" ? 100 : void 0,
          step: obj.step !== void 0 ? Number(obj.step) : type === "RANGE" ? 1 : void 0
        });
      } else {
        const type = inferPropTypeFromValue(key, val);
        out.push({
          key,
          label: key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
          type,
          value: String(val ?? ""),
          min: type === "RANGE" ? 0 : void 0,
          max: type === "RANGE" ? Math.max(100, Number(val) * 2 || 100) : void 0,
          step: type === "RANGE" ? 0.1 : void 0
        });
      }
    }
  }
  return out;
}
function inferPropsFromSource(scriptBody, existing) {
  const seen = new Set(existing.map((p) => p.key));
  const out = [...existing];
  PROP_USAGE_REGEX.lastIndex = 0;
  let m;
  while ((m = PROP_USAGE_REGEX.exec(scriptBody)) !== null && out.length < MAX_PROPS) {
    const key = m[1];
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      label: key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
      type: /color|bg|accent/i.test(key) ? "COLOR" : "TEXT",
      value: /color|bg|accent/i.test(key) ? "#38BDF8" : ""
    });
  }
  return out;
}
function inferScenesFromSource(scriptBody, durationSec) {
  const scenes = [];
  if (/\brm\.(?:transitionSeries|series)\b/.test(scriptBody)) {
    RM_SERIES_ITEM_REGEX.lastIndex = 0;
    let cursor = 0;
    let idx2 = 0;
    let m2;
    while ((m2 = RM_SERIES_ITEM_REGEX.exec(scriptBody)) !== null && scenes.length < MAX_SCENES) {
      const dur = Number(m2[3]);
      if (!Number.isFinite(dur) || dur <= 0) continue;
      const name = (m2[2] || m2[1] || `Scene ${idx2 + 1}`).trim();
      scenes.push({
        id: `scene_rm_${idx2}`,
        name,
        startSec: Number(cursor.toFixed(2)),
        endSec: Number((cursor + dur).toFixed(2)),
        colorHex: SCENE_PALETTE[idx2 % SCENE_PALETTE.length]
      });
      cursor += dur;
      idx2++;
    }
    if (scenes.length > 0) return scenes;
  }
  FX_SCENE_REGEX.lastIndex = 0;
  const seenRanges = /* @__PURE__ */ new Set();
  let idx = 0;
  let m;
  while ((m = FX_SCENE_REGEX.exec(scriptBody)) !== null && scenes.length < MAX_SCENES) {
    const a = clamp2(Number(m[1]), 0, 1);
    const b = clamp2(Number(m[2]), 0, 1);
    if (b <= a) continue;
    const sig = `${a.toFixed(3)}-${b.toFixed(3)}`;
    if (seenRanges.has(sig)) continue;
    seenRanges.add(sig);
    scenes.push({
      id: `scene_fx_${idx}`,
      name: `Act ${idx + 1}`,
      startSec: Number((a * durationSec).toFixed(2)),
      endSec: Number((b * durationSec).toFixed(2)),
      colorHex: SCENE_PALETTE[idx % SCENE_PALETTE.length]
    });
    idx++;
  }
  return scenes.sort((a, b) => a.startSec - b.startSec);
}
function normalizeReverb2(raw) {
  const s = String(raw ?? "none").toLowerCase();
  if (s === "room" || s === "hall" || s === "underwater") return s;
  return "none";
}
function parseProjectMetadata(script) {
  const warnings = [];
  const safeScript = script.length > MAX_SCRIPT_CHARS ? script.slice(0, MAX_SCRIPT_CHARS) : script;
  if (script.length > MAX_SCRIPT_CHARS) {
    warnings.push(`Skrip melebihi batas ${MAX_SCRIPT_CHARS} karakter dan dipotong untuk parsing.`);
  }
  let schemaVersion = 50;
  let title = null;
  let defaultDurationSeconds = null;
  let seed = null;
  let colorGrade = null;
  let props = [];
  let scenes = [];
  let subtitles = [];
  let audioAmbience = null;
  let musicBed = null;
  const sfxCues = [];
  const match = safeScript.match(META_BLOCK_REGEX);
  const bodyWithoutMeta = match ? safeScript.replace(META_BLOCK_REGEX, "") : safeScript;
  if (match) {
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed.schemaVersion !== void 0) {
        const sv = Number(parsed.schemaVersion);
        if (Number.isFinite(sv)) schemaVersion = clamp2(Math.round(sv), 1, 50);
      }
      if (typeof parsed.title === "string" && parsed.title.trim()) {
        title = parsed.title.trim();
      }
      defaultDurationSeconds = parseFlexibleDurationSeconds(parsed.defaultDurationSeconds ?? parsed.durationSeconds ?? parsed.duration);
      if (parsed.seed !== void 0 && Number.isFinite(Number(parsed.seed))) {
        seed = Math.round(Number(parsed.seed));
      }
      if (typeof parsed.colorGrade === "string" && parsed.colorGrade.trim()) {
        colorGrade = parsed.colorGrade.trim();
      }
      if (parsed.props) {
        props = parsePropsBlock(parsed.props);
      }
      if (Array.isArray(parsed.scenes)) {
        scenes = parsed.scenes.filter((s) => Boolean(s && typeof s === "object")).slice(0, MAX_SCENES).map((s, idx) => ({
          id: String(s.id ?? `scene_${idx}`),
          name: String(s.name ?? s.label ?? `Scene ${idx + 1}`),
          startSec: Math.max(0, Number(s.startSec ?? s.start ?? 0) || 0),
          endSec: Math.max(0.1, Number(s.endSec ?? s.end ?? 2) || 2),
          colorHex: String(s.colorHex ?? s.color ?? SCENE_PALETTE[idx % SCENE_PALETTE.length])
        }));
      }
      const rawSubtitleArray = Array.isArray(parsed.subtitles) ? parsed.subtitles : parsed.subtitles && typeof parsed.subtitles === "object" && Array.isArray(parsed.subtitles.cues) ? parsed.subtitles.cues : null;
      if (rawSubtitleArray) {
        subtitles = rawSubtitleArray.filter((s) => Boolean(s && typeof s === "object")).map((s, idx) => ({
          id: String(s.id ?? `sub_${idx}`),
          startSec: Math.max(0, Number(s.startSec ?? s.start ?? 0) || 0),
          endSec: Math.max(0.1, Number(s.endSec ?? s.end ?? 1.5) || 1.5),
          text: String(s.text ?? "")
        })).filter((s) => s.text.trim().length > 0);
      } else if (typeof parsed.subtitles === "string") {
        subtitles = parseSubtitlesText(parsed.subtitles, defaultDurationSeconds ?? 12);
      }
      if (parsed.music && typeof parsed.music === "object") {
        const musicObj = parsed.music;
        if (typeof musicObj.bed === "string" && musicObj.bed.trim()) {
          musicBed = musicObj.bed.trim();
        }
      }
      if (typeof parsed.musicBed === "string" && parsed.musicBed.trim()) {
        musicBed = parsed.musicBed.trim();
      }
      if (parsed.audio && typeof parsed.audio === "object") {
        const audioObj = parsed.audio;
        if (typeof audioObj.ambience === "string" && audioObj.ambience.trim()) {
          audioAmbience = audioObj.ambience.trim();
        }
        const audioBgm = typeof audioObj.musicBed === "string" && audioObj.musicBed.trim() || typeof audioObj.bgmPreset === "string" && audioObj.bgmPreset.trim() || typeof audioObj.bgm === "string" && audioObj.bgm.trim() || "";
        if (audioBgm) {
          musicBed = audioBgm;
        }
        const cues = Array.isArray(audioObj.cues) ? audioObj.cues : Array.isArray(audioObj.sfxCues) ? audioObj.sfxCues : [];
        for (let i = 0; i < cues.length && sfxCues.length < MAX_SFX_CUES; i++) {
          const c = cues[i];
          if (!c || typeof c !== "object") continue;
          const obj = c;
          const type = String(obj.type ?? obj.sfx ?? "").trim();
          if (!type) continue;
          sfxCues.push({
            id: String(obj.id ?? `cue_${i}`),
            atSec: Math.max(0, Number(obj.at ?? obj.atSec ?? 0) || 0),
            type,
            gain: clamp2(Number(obj.gain ?? 0.85) || 0.85, 0, 2),
            pan: clamp2(Number(obj.pan ?? 0) || 0, -1, 1),
            pitch: clamp2(Number(obj.pitch ?? 1) || 1, 0.5, 2),
            reverb: normalizeReverb2(obj.reverb)
          });
        }
      }
    } catch (err) {
      warnings.push(`Header /*<studio-meta>*/ JSON tidak valid: ${err.message}`);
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
    warnings
  };
}
function resolveSyncedTitle(projectName, metaTitle) {
  if (metaTitle && metaTitle.trim()) return metaTitle.trim();
  return projectName.trim() || "Untitled Studio Project";
}

// src/data/generated/templatesAndPrompts.ts
var STUDIO_TEMPLATES = [
  {
    "id": "REMOTION_KINETIC_MGA",
    "title": "Remotion Kinetic Motion Graphics",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 30,
    "durationSeconds": 10,
    "script": `/*<studio-meta>
{
  "schemaVersion": 30,
  "title": "Remotion Kinetic Motion Graphics",
  "defaultDurationSeconds": 10,
  "seed": 301,
  "colorGrade": "apple_clean",
  "props": [
    {"key":"brand","label":"Nama Brand","type":"text","default":"REMOTION ULTRA"},
    {"key":"headline","label":"Headline Utama","type":"text","default":"Presisi Fisika Pegas & Warna OKLab"},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#38BDF8"},
    {"key":"accent2","label":"Warna Kedua","type":"color","default":"#F43F5E"},
    {"key":"showRings","label":"Tampilkan Ring","type":"boolean","default":true}
  ],
  "scenes": [
    {"id":"s1","label":"1. Hook Kinetic","start":0,"end":3.5},
    {"id":"s2","label":"2. Path & Metrics","start":3.5,"end":7.0},
    {"id":"s3","label":"3. Finale Showcase","start":7.0,"end":10.0}
  ],
  "audio": {
    "ambience": "apple_keynote_minimal",
    "ambienceVolume": 0.18,
    "cues": [
      {"p": 0.02, "sfx": "air_whoosh", "gain": 0.58},
      {"p": 0.12, "sfx": "taptic_thock", "gain": 0.55},
      {"p": 0.35, "sfx": "silk_swoosh", "gain": 0.62},
      {"p": 0.45, "sfx": "checklist_ding", "gain": 0.58},
      {"p": 0.70, "sfx": "whip_pan", "gain": 0.58},
      {"p": 0.85, "sfx": "crystal_bloom", "gain": 0.65}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#38BDF8");
const accent2 = String(P.accent2 || "#F43F5E");
const pad = Math.min(W, H) * 0.07;
const innerW = W - pad * 2;

// Perceptual OKLab color blending background
const bgTop = rm.interpolateColors(p, [0, 0.5, 1], ["#080D1A", "#0F172A", "#140F2D"]);
const bgBot = rm.interpolateColors(p, [0, 0.5, 1], ["#0F2342", "#1E293B", "#1E1B4B"]);
const grad = ctx.createLinearGradient(0, 0, W, H);
grad.addColorStop(0, bgTop);
grad.addColorStop(1, bgBot);
ctx.fillStyle = grad;
ctx.fillRect(0, 0, W, H);

// Subtle Organic Blob with Simplex Noise
const blobCol = rm.interpolateColors(p, [0, 0.5, 1], [accent, "#818CF8", accent2]);
ctx.save();
ctx.globalAlpha = 0.16;
rm.drawOrganicBlob(ctx, W * 0.5, H * 0.42, Math.min(W, H) * 0.32, t * 0.85, {
  fill: blobCol,
  wobble: 0.18,
  points: 12
});
ctx.restore();
fx.grade(ctx, "apple_clean");

// Top Brand Pill with Remotion Spring
const pillPop = rm.spring({ frame, fps, config: rm.SPRINGS.snappy });
ctx.save();
ctx.translate(pad, H * 0.075 + (1 - pillPop) * -35 * S);
ctx.globalAlpha = clampNum(pillPop, 0, 1);
ui.drawPill(ctx, 0, 0, String(P.brand || "REMOTION ULTRA"), accent, "#08101D", Math.round(22 * S));
ctx.restore();

// Kinetic Staggered Headline
rm.drawKineticText(ctx, String(P.headline || "Presisi Fisika Pegas & Warna OKLab"), pad, H * 0.135, {
  maxWidth: innerW,
  fontSize: 64 * S,
  mode: "word_stagger",
  progress: rm.interpolate(p, [0.02, 0.32], [0, 1]),
  color: "#F8FAFC",
  accentColor: accent,
  highlightWord: 2
});

// Squircle Feature Cards + SVG Path Evolution & Ring Progress
const cardY = H * 0.34;
const cardH = H * 0.36;
const cardPop = rm.spring({ frame: frame - 14, fps, config: rm.SPRINGS.bouncy });

ctx.save();
ctx.translate(W * 0.5, cardY + cardH * 0.5);
ctx.scale(Math.max(0.01, cardPop), Math.max(0.01, cardPop));
ctx.translate(-W * 0.5, -(cardY + cardH * 0.5));

rm.drawSquircle(ctx, pad, cardY, innerW, cardH, 40 * S, {
  fill: "rgba(15, 23, 42, 0.78)",
  stroke: "rgba(148, 163, 184, 0.28)",
  lineWidth: 2.5 * S
});

// Evolving B\xE9zier Wave Path inside card
const pathPts = [];
const steps = 28;
for (let i = 0; i <= steps; i++) {
  const u = i / steps;
  const px = pad + 42 * S + u * (innerW - 84 * S);
  const py = cardY + cardH * 0.58 + Math.sin(u * Math.PI * 2.5 - t * 3.0) * (cardH * 0.18) + rm.noise2D(u * 3, t) * 18 * S;
  pathPts.push([px, py]);
}
const pathProg = rm.interpolate(p, [0.10, 0.72], [0.05, 1]);
rm.evolvePath(ctx, pathPts, pathProg, {
  stroke: blobCol,
  lineWidth: 7 * S
});
const headPt = rm.getPointAtLength(pathPts, pathProg);
ctx.fillStyle = "#FFFFFF";
ctx.beginPath();
ctx.arc(headPt[0], headPt[1], 11 * S, 0, Math.PI * 2);
ctx.fill();

// Ring Progress Indicators
if (P.showRings !== false) {
  const rProg = rm.interpolate(p, [0.18, 0.85], [0, 0.96]);
  rm.drawRingProgress(ctx, pad + 115 * S, cardY + 110 * S, 58 * S, rProg, {
    color: accent,
    thickness: 12 * S,
    label: Math.round(rProg * 100) + "%"
  });
}

ctx.fillStyle = "#E2E8F0";
ctx.font = "700 " + Math.round(32 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.fillText("Damped Harmonic Oscillator", pad + 205 * S, cardY + 95 * S, innerW - 230 * S);
ctx.fillStyle = "#94A3B8";
ctx.font = "500 " + Math.round(24 * S) + "px 'JetBrains Mono', monospace";
ctx.fillText("OKLab Blend \u2022 Simplex 3D \u2022 60 FPS", pad + 205 * S, cardY + 136 * S, innerW - 230 * S);
ctx.restore();

// Bottom Glass Summary Banner
fx.glass.pill(ctx, pad, H * 0.76, innerW, 96 * S, "REMOTION ENGINE v3.0 \u2022 100% OFFLINE", {
  ior: 1.48,
  chroma: 0.012,
  blur: 1.0,
  tint: "rgba(56, 189, 248, 0.14)",
  sweep: (p * 1.6) % 1
});`
  },
  {
    "id": "PIXAR_DIORAMA_PBR_3D",
    "title": "3D Pixar/Diorama PBR + Volumetric Light",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 30,
    "durationSeconds": 12,
    "script": '/*<studio-meta>\n{\n  "schemaVersion": 30,\n  "title": "3D Pixar/Diorama PBR + Volumetric Light",\n  "defaultDurationSeconds": 12,\n  "seed": 302,\n  "colorGrade": "pixar_vibrant",\n  "props": [\n    {"key":"title","label":"Judul Cerita","type":"text","default":"STUDIO 3D PBR DIORAMA"},\n    {"key":"outfitColor","label":"Warna Baju Karakter","type":"color","default":"#3B82F6"},\n    {"key":"clayColor","label":"Warna Monumen Clay","type":"color","default":"#F4845F"},\n    {"key":"beamIntensity","label":"Cahaya Volumetrik","type":"range","min":0.05,"max":0.45,"step":0.02,"default":0.22}\n  ],\n  "scenes": [\n    {"id":"intro","label":"1. Golden Reveal","start":0,"end":4.0},\n    {"id":"character","label":"2. Karakter & PBR","start":4.0,"end":8.0},\n    {"id":"climax","label":"3. Orbit Finale","start":8.0,"end":12.0}\n  ],\n  "audio": {\n    "ambience": "acoustic_studio",\n    "ambienceVolume": 0.18,\n    "cues": [\n      {"p": 0.02, "sfx": "swoosh_soft", "gain": 0.55},\n      {"p": 0.18, "sfx": "soft_boing", "gain": 0.56},\n      {"p": 0.42, "sfx": "sparkle_chime", "gain": 0.60},\n      {"p": 0.72, "sfx": "harp_gliss", "gain": 0.62}\n    ]\n  }\n}\n</studio-meta>*/\n\nconst sc = studio3D.createScene({\n  lightingPreset: "pixar_studio",\n  shadows: true,\n  shadowExtent: 14\n});\n\n// Wood & Marble Diorama Platform\nsc.addRoundedBox([0, -0.35, 0], [11.5, 0.7, 11.5], {\n  material: "wood",\n  color: "#A47148",\n  radius: 0.18\n});\nsc.addCylinder([0, 0.08, 0], 4.6, 4.8, 0.16, {\n  material: "marble",\n  color: "#F8FAFC"\n});\n\n// Stylized 3D Character (Blinking eyes, breathing & waving)\nsc.addCharacter3D({\n  pos: [-1.4, 0.16, 0.8],\n  scale: 1.18,\n  outfitColor: String(P.outfitColor || "#3B82F6"),\n  skinColor: "#F7C59F",\n  action: p < 0.45 ? "wave" : "idle",\n  progress: rm.interpolate(p, [0.0, 0.22], [0, 1])\n});\n\n// Sculpted PBR Showcase Objects (Clay, Gold, Glass)\nsc.addRoundedBox([1.5, 1.05, -0.4], [1.65, 1.8, 1.65], {\n  material: "clay",\n  color: String(P.clayColor || "#F4845F"),\n  radius: 0.28,\n  rot: [0, t * 0.45, 0],\n  progress: rm.interpolate(p, [0.06, 0.30], [0, 1]),\n  contactShadow: true\n});\n\nsc.addSphere([1.5, 2.48 + Math.sin(t * 2.5) * 0.14, -0.4], 0.52, {\n  material: "gold",\n  color: "#FFD166"\n});\n\n// 3D Botanical Plant in Ceramic Pot\nsc.addPlant3D({\n  pos: [-2.8, 0.16, -1.8],\n  scale: 1.15,\n  potColor: "#E07A5F",\n  leafColor: "#38A169",\n  growth: rm.interpolate(p, [0.08, 0.45], [0.2, 1])\n});\n\n// Floating 3D Perspective Card\nsc.addFloatingCard3D({\n  pos: [0.3, 3.55, -1.2],\n  width: 3.4,\n  height: 1.55,\n  title: String(P.title || "STUDIO 3D PBR DIORAMA"),\n  value: "ACES + PMREM",\n  subtitle: "Clay \u2022 Wood \u2022 24K Gold \u2022 Volumetric",\n  accentColor: "#38BDF8",\n  progress: rm.interpolate(p, [0.15, 0.40], [0, 1])\n});\n\n// Volumetric God-Ray Spotlight Beam & 3D Floating Dust Motes\nsc.addVolumetricBeam({\n  from: [4.5, 11.0, 3.5],\n  to: [0.2, 0.2, 0.0],\n  topRadius: 0.6,\n  bottomRadius: 4.2,\n  color: "#FFE599",\n  opacity: Number(P.beamIntensity || 0.22)\n});\nsc.addParticleField3D({\n  type: "fireflies",\n  count: 110,\n  area: [10, 7, 10],\n  center: [0, 2.8, 0],\n  color: "#FFE066"\n});\n\n// Cinema Camera v3 Orbit + Organic Handheld Micro-Shake\nsc.cam3D.orbit(p, [0, 1.45, 0], [10.8, 8.6], [4.6, 3.8], -0.55, 0.72, {\n  shake: 0.04\n});\nsc.renderTo(ctx);\n\nfx.grade(ctx, "pixar_vibrant");'
  },
  {
    "id": "BOTANICAL_NATURE_3D",
    "title": "Botanical/Nature 3D Story",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 30,
    "durationSeconds": 12,
    "script": `/*<studio-meta>
{
  "schemaVersion": 30,
  "title": "Botanical/Nature 3D Story",
  "defaultDurationSeconds": 12,
  "seed": 303,
  "colorGrade": "botanical_rich",
  "props": [
    {"key":"species","label":"Nama Tanaman","type":"text","default":"MONSTERA VERDE 3D"},
    {"key":"subtitle","label":"Subjudul","type":"text","default":"Pertumbuhan Organik & Simplex Wind Field"},
    {"key":"leafColor","label":"Warna Daun","type":"color","default":"#38A169"},
    {"key":"windStrength","label":"Hembusan Angin","type":"range","min":0.2,"max":2.5,"step":0.1,"default":1.2}
  ],
  "scenes": [
    {"id":"seed","label":"1. Tunas & Tanah","start":0,"end":4.0},
    {"id":"bloom","label":"2. Pertumbuhan Batang","start":4.0,"end":8.0},
    {"id":"canopy","label":"3. Kanopi & Cahaya","start":8.0,"end":12.0}
  ],
  "audio": {
    "ambience": "lofi_garden",
    "ambienceVolume": 0.20,
    "cues": [
      {"p": 0.03, "sfx": "soil_crunch", "gain": 0.55},
      {"p": 0.28, "sfx": "water_drop", "gain": 0.58},
      {"p": 0.55, "sfx": "leaf_rustle", "gain": 0.56},
      {"p": 0.82, "sfx": "crystal_bloom", "gain": 0.62}
    ]
  }
}
</studio-meta>*/

const leafCol = String(P.leafColor || "#247345");
const wind = Number(P.windStrength || 0.9);
const pad = Math.min(W, H) * 0.065;
const innerW = W - pad * 2;

const sc = studio3D.createScene({
  lightingPreset: "studio_soft",
  shadows: true
});

// Warm Wooden Botanical Table + Soft Contact Shadow (no glaring white water or additive beam)
sc.addCylinder([0, -0.30, 0], 4.6, 4.4, 0.42, { material: "wood", color: "#7C5234", roughness: 0.80 });
sc.addCylinder([0, -0.58, 0], 4.85, 4.85, 0.16, { material: "stone", color: "#36404A", roughness: 0.88 });
sc.addBlobShadow([0, 0, -0.15], { radius: 1.55, opacity: 0.36, y: -0.075 });

// Hero Organic Fenestrated Monstera Deliciosa in Matte Terracotta Pot
const growthProg = rm.interpolate(p, [0.02, 0.58], [0.28, 1.0]);
sc.addPlant3D({
  pos: [0, -0.09, -0.15],
  scale: 1.48,
  leaves: 9,
  stemHeight: 2.05,
  leafColor: leafCol,
  potColor: "#B5603A",
  soilColor: "#38261B",
  wind: wind,
  growth: growthProg,
  seed: 303
});

// Subtle Companion Saplings & Pebbles
sc.addPlant3D({ pos: [-2.15, -0.09, -0.95], scale: 0.78, pot: true, leaves: 5, leafColor: "#2C7E4E", potColor: "#9E5333", wind: wind * 0.85, growth: rm.interpolate(p, [0.10, 0.70], [0.22, 1]), seed: 311 });
sc.addPlant3D({ pos: [2.15, -0.09, -0.85], scale: 0.72, pot: true, leaves: 5, leafColor: "#1E5F3A", potColor: "#A85936", wind: wind * 0.80, growth: rm.interpolate(p, [0.16, 0.76], [0.22, 1]), seed: 319 });

// Gentle Dust Motes (NormalBlending, soft warm cream \u2014 zero white washout)
sc.addParticleField3D({
  type: "dust",
  count: 65,
  area: [9, 6, 9],
  center: [0, 2.4, 0],
  color: "#E8E2CE",
  opacity: 0.38,
  size: 0.065
});

sc.cam3D.splineDolly(p, [
  [-4.4, 2.8, 7.2],
  [0.0, 2.5, 6.4],
  [4.1, 3.0, 7.0]
], [0, 1.45, -0.15], { shake: 0.018 });

// Layer 1: 3D World Render + World-Only Subtle Botanical Grade (STRICTLY BEFORE HUD)
sc.renderTo(ctx);
fx.grade(ctx, "botanical_rich", { intensity: 0.55 });

// Layer 2: Crisp Isolated 2D HUD (never touched by 3D lighting, bloom, or fx.grade)
const titleProg = rm.interpolate(p, [0.03, 0.25], [0, 1]);
ctx.save();
ctx.globalCompositeOperation = "source-over";
ctx.globalAlpha = titleProg;
ctx.fillStyle = "rgba(11, 24, 18, 0.84)";
ctx.beginPath();
ctx.roundRect(pad, H * 0.065, innerW, 108 * S, 22 * S);
ctx.fill();
ctx.strokeStyle = "rgba(134, 239, 172, 0.55)";
ctx.lineWidth = 2.5 * S;
ctx.stroke();

ctx.fillStyle = "#86EFAC";
ctx.font = "700 " + Math.round(22 * S) + "px 'JetBrains Mono', monospace";
ctx.textAlign = "left";
ctx.textBaseline = "middle";
ctx.fillText("STUDIO SOFT PBR \xB7 FENESTRATED LEAF", pad + 26 * S, H * 0.065 + 32 * S, innerW - 52 * S);

ctx.fillStyle = "#F2EFE6";
ctx.font = "800 " + Math.round(42 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.fillText(String(P.species || "MONSTERA VERDE 3D"), pad + 26 * S, H * 0.065 + 74 * S, innerW - 52 * S);

// High-contrast bottom botanical card (>= 10:1 contrast ratio, crisp readable white/mint on deep forest charcoal)
const cardY = H * 0.82;
const cardH = 104 * S;
ctx.fillStyle = "rgba(10, 22, 16, 0.90)";
ctx.beginPath();
ctx.roundRect(pad, cardY, innerW, cardH, 22 * S);
ctx.fill();
ctx.strokeStyle = "#4ADE80";
ctx.lineWidth = 2.5 * S;
ctx.stroke();

ctx.fillStyle = "#4ADE80";
ctx.fillRect(pad + 22 * S, cardY + 22 * S, 7 * S, cardH - 44 * S);

ctx.fillStyle = "#F2EFE6";
ctx.font = "700 " + Math.round(30 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.fillText(String(P.subtitle || "Pertumbuhan Organik & Simplex Wind Field"), pad + 44 * S, cardY + 42 * S, innerW - 68 * S);

ctx.fillStyle = "#A7F3D0";
ctx.font = "600 " + Math.round(21 * S) + "px 'JetBrains Mono', monospace";
ctx.fillText("GROWTH " + Math.round(growthProg * 100) + "%  \xB7  TERRACOTTA POT  \xB7  0% CLIPPING", pad + 44 * S, cardY + 76 * S, innerW - 68 * S);
ctx.restore();`
  },
  {
    "id": "LIQUID_GLASS_COLOR_GRADE",
    "title": "Liquid Glass & Color Grading Showcase",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 30,
    "durationSeconds": 10,
    "script": `/*<studio-meta>
{
  "schemaVersion": 30,
  "title": "Liquid Glass & Color Grading Showcase",
  "defaultDurationSeconds": 10,
  "seed": 304,
  "colorGrade": "cinema_teal_orange",
  "props": [
    {"key":"headline","label":"Judul Utama","type":"text","default":"OPTICAL GLASS & LUT"},
    {"key":"gradePreset","label":"Preset Color Grade","type":"text","default":"cinema_teal_orange"},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#38BDF8"},
    {"key":"glassIor","label":"Indeks Refraksi (IOR)","type":"range","min":1.15,"max":1.85,"step":0.05,"default":1.52}
  ],
  "scenes": [
    {"id":"s1","label":"1. Chrome & Glass 3D","start":0,"end":5.0},
    {"id":"s2","label":"2. Optical Lens & LUT","start":5.0,"end":10.0}
  ],
  "audio": {
    "ambience": "ios_glass_chimes",
    "ambienceVolume": 0.18,
    "cues": [
      {"p": 0.03, "sfx": "glass_slide", "gain": 0.60},
      {"p": 0.32, "sfx": "crystal_tap", "gain": 0.56},
      {"p": 0.64, "sfx": "prism_ping", "gain": 0.58},
      {"p": 0.88, "sfx": "crystal_bloom", "gain": 0.62}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#38BDF8");
const ior = Number(P.glassIor || 1.52);
const pad = Math.min(W, H) * 0.07;
const innerW = W - pad * 2;

const sc = studio3D.createScene({
  lightingPreset: "apple_keynote",
  shadows: true
});

// 3D Chrome, Gold & Glass Sculptures reflecting PMREM Studio Softboxes
sc.addSphere([0, 1.4, 0], 1.15, { material: "chrome", color: "#F8FAFC" });
sc.addRoundedBox([-2.0, 1.2, -0.6], [1.3, 1.3, 1.3], {
  material: "gold",
  color: "#FFD166",
  rot: [t * 0.6, t * 0.8, 0]
});
sc.addLathe([[0.0, 0.0], [0.65, 0.1], [0.42, 0.8], [0.75, 1.6], [0.55, 2.1]], {
  pos: [2.0, 0.2, -0.5],
  material: "glass",
  color: accent,
  rot: [0, -t * 0.5, 0]
});
sc.addParticleField3D({ type: "dust", count: 90, color: "#BAE6FD" });
sc.cam3D.orbit(p, [0, 1.3, 0], 8.8, 3.2, -0.5, 0.65);
sc.renderTo(ctx);
fx.grade(ctx, String(P.gradePreset || "cinema_teal_orange"));

// Foreground WebGL2 Refractive Liquid Glass Card & Moving Optical Lens
const cardW = innerW;
const cardH = H * 0.24;
const cardY = H * 0.56;
fx.glass.refract(ctx, pad, cardY, cardW, cardH, 38 * S, {
  ior: ior,
  chroma: 0.018,
  blur: 1.1,
  rimGlow: 0.95,
  tint: "rgba(15, 23, 42, 0.22)",
  sweep: (p * 1.8) % 1
});

rm.drawKineticText(ctx, String(P.headline || "OPTICAL GLASS & LUT"), pad + 36 * S, cardY + 34 * S, {
  maxWidth: cardW - 72 * S,
  fontSize: 54 * S,
  mode: "char_wave",
  progress: rm.interpolate(p, [0.02, 0.40], [0, 1]),
  color: "#FFFFFF",
  accentColor: accent
});

ctx.fillStyle = "#BAE6FD";
ctx.font = "600 " + Math.round(25 * S) + "px 'JetBrains Mono', monospace";
ctx.fillText("Grade: " + String(P.gradePreset || "cinema_teal_orange") + " \u2022 IOR " + ior.toFixed(2), pad + 36 * S, cardY + cardH - 44 * S);

// Moving Refractive Magnifier Lens
const lensX = W * (0.5 + 0.26 * Math.cos(t * 1.4));
const lensY = H * (0.32 + 0.10 * Math.sin(t * 2.1));
fx.glass.lens(ctx, lensX, lensY, 130 * S, {
  ior: ior + 0.1,
  chroma: 0.024,
  blur: 0.45,
  rimGlow: 1.0
});`
  },
  {
    "id": "LONG_FORM_90S_EXPLAINER",
    "title": "Long-Form 90s Multi-Scene Explainer",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 30,
    "durationSeconds": 90,
    "script": `/*<studio-meta>
{
  "schemaVersion": 30,
  "title": "Long-Form 90s Multi-Scene Explainer",
  "defaultDurationSeconds": 90,
  "seed": 305,
  "colorGrade": "kodak_2383",
  "props": [
    {"key":"topic","label":"Topik Dokumenter","type":"text","default":"ARSITEKTUR ENERGI MASA DEPAN"},
    {"key":"presenter","label":"Nama Narator","type":"text","default":"STUDIO CINEMA v3.0"},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#F59E0B"},
    {"key":"cameraShake","label":"Getaran Kamera","type":"range","default":0.03,"min":0.0,"max":0.15,"step":0.01}
  ],
  "scenes": [
    {"id":"act1","label":"1. Hook & Masalah (0-15s)","start":0,"end":15},
    {"id":"act2","label":"2. Analisis Data (15-30s)","start":15,"end":30},
    {"id":"act3","label":"3. Solusi 3D PBR (30-45s)","start":30,"end":45},
    {"id":"act4","label":"4. Ekosistem Hijau (45-60s)","start":45,"end":60},
    {"id":"act5","label":"5. Dampak Global (60-75s)","start":60,"end":75},
    {"id":"act6","label":"6. Kesimpulan & CTA (75-90s)","start":75,"end":90}
  ],
  "audio": {
    "ambience": "documentary_pulse",
    "ambienceVolume": 0.18,
    "cues": [
      {"t": 0.4, "sfx": "cinema_boom", "gain": 0.65},
      {"t": 15.0, "sfx": "silk_swoosh", "gain": 0.60},
      {"t": 30.0, "sfx": "air_whoosh", "gain": 0.62},
      {"t": 45.0, "sfx": "leaf_rustle", "gain": 0.58},
      {"t": 60.0, "sfx": "sparkle_chime", "gain": 0.60},
      {"t": 75.0, "sfx": "crystal_bloom", "gain": 0.68}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#F59E0B");
const pad = Math.min(W, H) * 0.07;
const innerW = W - pad * 2;
const secFrames = 15 * fps;

function renderChapterBanner(c, chapterNum, title, subtitle, localP) {
  ui.drawPill(c, pad, H * 0.075, "BAB 0" + chapterNum + " \u2022 " + String(P.presenter || "STUDIO CINEMA v3.0"), accent, "#0F172A", Math.round(21 * S));
  rm.drawKineticText(c, title, pad, H * 0.13, {
    maxWidth: innerW,
    fontSize: 58 * S,
    mode: "word_stagger",
    progress: rm.interpolate(localP, [0, 0.25], [0, 1]),
    color: "#F8FAFC",
    accentColor: accent,
    highlightWord: 1
  });
  fx.glass.pill(c, pad, H * 0.82, innerW, 88 * S, subtitle, {
    ior: 1.46,
    blur: 0.95,
    tint: "rgba(15, 23, 42, 0.35)"
  });
}

rm.transitionSeries([
  {
    durationInFrames: secFrames,
    transition: "fade",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp, localFrame: lf }) => {
      const sc = studio3D.createScene({ lightingPreset: "golden_hour" });
      sc.addTerrain({ size: 22, material: "stone", color: "#334155" });
      sc.addVilla({ pos: [0, 0, 0], floors: 2, progress: lp });
      sc.addVolumetricBeam({ from: [6, 12, 4], to: [0, 0, 0], opacity: 0.20 });
      sc.cam3D.orbit(lp, [0, 1.5, 0], 12, 4.5, -0.6, 0.4, { shake: 0.03 });
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 1, String(P.topic || "ARSITEKTUR ENERGI MASA DEPAN"), "Bab 1: Transformasi Kota Berkelanjutan (00:00 - 00:15)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    transition: "slide",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp, localFrame: lf }) => {
      c.fillStyle = "#0B132B";
      c.fillRect(0, 0, W, H);
      const vals = [38, 64, 82, 96];
      const labels = ["2023", "2024", "2025", "2026"];
      vals.forEach((v, idx) => {
        const bp = rm.spring({ frame: lf - idx * 8, fps, config: rm.SPRINGS.snappy });
        const bx = pad + idx * (innerW / 4) + 18 * S;
        const bw = (innerW / 4) - 36 * S;
        const bh = (v / 100) * (H * 0.36) * bp;
        const by = H * 0.68 - bh;
        rm.drawSquircle(c, bx, by, bw, Math.max(12 * S, bh), 18 * S, { fill: idx === 3 ? accent : "#38BDF8" });
        c.fillStyle = "#F8FAFC";
        c.font = "700 " + Math.round(26 * S) + "px 'JetBrains Mono', monospace";
        c.fillText(Math.round(v * bp) + "%", bx + 12 * S, by - 16 * S);
        c.fillStyle = "#94A3B8";
        c.fillText(labels[idx], bx + 12 * S, H * 0.72);
      });
      renderChapterBanner(c, 2, "LONJAKAN EFISIENSI ENERGI +96%", "Bab 2: Analisis Telemetri & Kurva Pertumbuhan (00:15 - 00:30)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    transition: "wipe",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp }) => {
      const sc = studio3D.createScene({ lightingPreset: "pixar_studio" });
      sc.addRoundedBox([0, -0.3, 0], [10, 0.6, 10], { material: "marble" });
      sc.addCharacter3D({ pos: [-1.5, 0, 0.5], scale: 1.2, outfitColor: "#2563EB", action: "wave", progress: lp });
      sc.addFloatingCard3D({ pos: [1.4, 2.4, -0.4], title: "REAKTOR BERSIH", value: "4.8 GW", subtitle: "Zero Emission Core", accentColor: accent, progress: lp });
      sc.cam3D.orbit(lp, [0, 1.4, 0], 10, 3.8, -0.4, 0.5);
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 3, "DESAIN MODULAR & MATERIAL PBR", "Bab 3: Simulasi Karakter & Reaktor Bersih (00:30 - 00:45)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    transition: "iris",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp }) => {
      const sc = studio3D.createScene({ lightingPreset: "sunlit_botanical" });
      sc.addCylinder([0, -0.2, 0], 5.5, 5.2, 0.4, { material: "moss" });
      sc.addPlant3D({ pos: [0, 0, 0], scale: 1.5, leaves: 8, growth: rm.interpolate(lp, [0, 0.6], [0.25, 1]) });
      sc.addParticleField3D({ type: "fireflies", count: 100 });
      sc.cam3D.orbit(lp, [0, 1.5, 0], 9.2, 3.5, -0.5, 0.6);
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 4, "HARMONI EKOSISTEM BOTANI 3D", "Bab 4: Integrasi Alam & Sensor Biometrik (00:45 - 01:00)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    transition: "filmBurn",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp }) => {
      const sc = studio3D.createScene({ lightingPreset: "moonlight_cinema" });
      sc.addSphere([0, 1.6, 0], 1.45, { material: "glass", color: "#38BDF8" });
      sc.addSphere([0, 1.6, 0], 0.85, { material: "gold", color: accent });
      sc.addParticleField3D({ type: "dust", count: 140, color: "#93C5FD" });
      sc.cam3D.orbit(lp, [0, 1.6, 0], 8.5, 3.0, -0.7, 0.7);
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 5, "JARINGAN DISTRIBUSI GLOBAL", "Bab 5: Sinkronisasi Jaringan Lintas Benua (01:00 - 01:15)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    render: ({ ctx: c, progress: lp }) => {
      const sc = studio3D.createScene({ lightingPreset: "apple_keynote" });
      sc.addRoundedBox([0, 1.2, 0], [2.4, 2.4, 2.4], { material: "gold", color: accent, rot: [lp * 1.2, lp * 2.4, 0] });
      sc.addVolumetricBeam({ from: [0, 11, 2], to: [0, 0, 0], color: "#FDE68A", opacity: 0.25 });
      sc.cam3D.orbit(lp, [0, 1.2, 0], 9.0, 3.2, -0.3, 0.5);
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 6, "SIAP MENUJU MASA DEPAN 2030", "Bab 6: Kesimpulan & Implementasi Penuh (01:15 - 01:30)", lp);
    }
  }
]);`
  },
  {
    "id": "TOON_3D_STORY_SHOWCASE",
    "title": "Toon 3D Story Showcase",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 31,
    "durationSeconds": 15,
    "script": '/*<studio-meta>\n{\n  "schemaVersion": 31,\n  "title": "Toon 3D Story Showcase",\n  "defaultDurationSeconds": 15,\n  "seed": 311,\n  "colorGrade": "none",\n  "props": [\n    {"key":"badge","label":"Header Badge","type":"text","default":"FAKTA HEWAN DI LUAR NALAR"},\n    {"key":"stampText","label":"Stamp Penutup","type":"text","default":"DI LUAR NALAR"},\n    {"key":"catName","label":"Nama Kucing","type":"text","default":"Mochi"},\n    {"key":"shrimpPower","label":"Tekanan Jet (dB)","type":"text","default":"210 dB"}\n  ],\n  "scenes": [\n    {"id":"b1","label":"1. Wide Room","start":0,"end":3},\n    {"id":"b2","label":"2. Closeup Worry","start":3,"end":6},\n    {"id":"b3","label":"3. Cutaway Shrimp","start":6,"end":9},\n    {"id":"b4","label":"4. OTS Dossier","start":9,"end":12},\n    {"id":"b5","label":"5. Stamp & Replay","start":12,"end":15}\n  ],\n  "audio": {\n    "ambience": "room_tone",\n    "ambienceVolume": 0.14,\n    "cues": [\n      {"t": 0.15, "sfx": "bubble_pop", "gain": 0.55},\n      {"t": 3.05, "sfx": "comic_zip", "gain": 0.52},\n      {"t": 6.10, "sfx": "water_drop", "gain": 0.60},\n      {"t": 7.55, "sfx": "impact_thud", "gain": 0.72},\n      {"t": 9.10, "sfx": "paper_flip", "gain": 0.58},\n      {"t": 12.20, "sfx": "stamp_hit", "gain": 0.78},\n      {"t": 13.80, "sfx": "sparkle_chime", "gain": 0.60}\n    ]\n  }\n}\n</studio-meta>*/\n\n// 15s 9:16 30fps Toon Cinema Pro 5-Beat Storyboard\nconst beat = t < 3 ? 1 : (t < 6 ? 2 : (t < 9 ? 3 : (t < 12 ? 4 : 5)));\nconst catName = String(P.catName || "Mochi");\nconst badgeTitle = String(P.badge || "FAKTA HEWAN DI LUAR NALAR");\nconst stampLabel = String(P.stampText || "DI LUAR NALAR");\nconst shrimpDb = String(P.shrimpPower || "210 dB");\n\nconst cues = [\n  { start: 0.15, end: 2.90, text: "Kucing ini kira cuma udang kecil biasa!" },\n  { start: 3.10, end: 5.90, text: "Tunggu... kenapa air di akuarium bergetar?" },\n  { start: 6.10, end: 8.90, text: "Udang pistol menembak gelembung sonik 210 dB!" },\n  { start: 9.10, end: 11.90, text: "Suhunya sempat menyamai permukaan matahari!" },\n  { start: 12.10, end: 14.85, text: "Kecil-kecil, kekuatannya benar-benar di luar nalar!" }\n];\n\n// --- LAYER 1 & 2: 3D WORLD (STRICT SINGLE COLOR PATH) ---\nif (beat === 3) {\n  // BEAT 3 (6-9s): Underwater Cutaway + Pistol Shrimp IK Antenna + Snap Claw\n  const sc = studio3D.createScene({ mode: "toon", lightingPreset: "underwater_soft", shadows: true, fov: 44 });\n  sc.post.preset("toon_clean");\n\n  const sandTex = sc.tex.sandCaustics({ seed: 311, repeat: [2, 2] });\n  sandTex.update(t);\n\n  sc.kit.aquarium({ pos: [0, 0, 0], width: 5.2, height: 3.4, depth: 3.6, waterLevel: 0.85, seed: 311 });\n  sc.addCutawayBlock({ pos: [0, -0.45, 0], width: 4.8, height: 1.1, depth: 3.2, topTex: sandTex, sideTex: "soilCutaway", seed: 311 });\n\n  const targetPebble = sc.addSphere([1.15, 0.35, 0.35], 0.24, { material: "stone", color: "#5C6B73" });\n  sc.addBlobShadow(targetPebble, { radius: 0.34, opacity: 0.34 });\n\n  const local3 = t - 6.0;\n  const shrimp = sc.actor.addSeaCreature("shrimp", {\n    pos: [-0.85, 0.28, 0.15],\n    scale: 1.15,\n    color: "#D95D39",\n    accentColor: "#F2A65A",\n    rotY: 0.22,\n    t\n  });\n  shrimp.aimAntenna([1.15, 0.35 + Math.sin(local3 * 3.2) * 0.14, 0.35]);\n  const snapProg = clampNum((local3 - 1.35) / 0.55, 0, 1);\n  shrimp.snapClaw(snapProg);\n  sc.addBlobShadow(shrimp.root, { radius: 0.85, opacity: 0.36 });\n  sc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" });\n\n  // Low-angle hero shot with impact shake right at claw snap\n  sc.cam3D.shotPreset("low_angle", shrimp.root, { distance: 3.85, azimuth: 0.28, elevation: -0.06, fov: 44, t: local3 });\n  if (local3 > 1.40 && local3 < 2.35) {\n    sc.cam3D.shake({ amp: 0.14, freq: 2.4, decay: 2.8, t: local3 - 1.40 });\n  }\n  sc.renderTo(ctx);\n\n  // --- LAYER 3: PURE 2D COMIC HUD (ZERO FX/FILTER) ---\n  const antPt = sc.projectToScreen(shrimp.anchors.antennaTip);\n  const tgtPt = sc.projectToScreen(targetPebble);\n  if (antPt.visible) {\n    ui.comic.drawFloatingAlert(ctx, antPt.x, antPt.y, "signal", {\n      progress: clampNum(local3 / 0.32, 0, 1),\n      radius: 34 * S,\n      t\n    });\n  }\n  if (tgtPt.visible) {\n    ui.comic.drawCrosshairHud(ctx, tgtPt.x, tgtPt.y, {\n      progress: clampNum((local3 - 0.35) / 0.35, 0, 1),\n      radius: 46 * S,\n      label: snapProg > 0.2 ? ("SONIK " + shrimpDb) : "TARGET TERKUNCI",\n      t\n    });\n  }\n  ui.comic.drawNameTag(ctx, W * 0.5, H * 0.13, "Udang Pistol (Alpheidae)", {\n    subtitle: "Kecepatan jepitan 100 km/jam",\n    accent: "#E55934",\n    progress: clampNum(local3 / 0.35, 0, 1)\n  });\n} else {\n  // BEATS 1, 2, 4, 5: Warm Toon Room + Calico Cat\n  const sc = studio3D.createScene({ mode: "toon", lightingPreset: "warm_room", shadows: true, fov: 44 });\n  sc.post.preset("toon_clean");\n\n  sc.kit.room({ width: 7.4, height: 4.8, depth: 6.4, wallColor: "#E8DFC8", floorTex: "ceramicTile", seed: 311 });\n  sc.kit.cardboardBox({ pos: [-1.75, 0, -1.15], size: [1.35, 0.95, 1.15], openLid: true, rotY: 0.32, seed: 311 });\n  sc.kit.aquarium({ pos: [1.55, 0, -1.35], width: 1.9, height: 1.25, depth: 1.15, waterLevel: 0.82, seed: 311 });\n\n  let catMood = "happy";\n  let catTalk = 0;\n  let headYaw = Math.sin(t * 1.4) * 0.15;\n  let headPitch = 0;\n  if (beat === 2) {\n    catMood = "worry";\n    headYaw = 0.28 + Math.sin(t * 3.1) * 0.08;\n    headPitch = -0.06;\n  } else if (beat === 4) {\n    catMood = "shocked";\n    catTalk = 0.45 + 0.35 * Math.abs(Math.sin(t * 9.0));\n    headYaw = -0.16;\n  } else if (beat === 5) {\n    catMood = t < 13.45 ? "crying" : "happy";\n    headPitch = t < 13.45 ? -0.12 : 0.08;\n  }\n\n  const cat = sc.actor.addCat({\n    pos: [-0.15, 0, 0.15],\n    scale: 1.05,\n    fur: "calico",\n    mood: catMood,\n    talk: catTalk,\n    headYaw,\n    headPitch,\n    squash: beat === 5 && t >= 13.45 ? studio3D.anim.squashStretch(clampNum((t - 13.45) / 0.45, 0, 1), 0.18).sy : 1.0,\n    seed: 311,\n    t\n  });\n  sc.addBlobShadow(cat.root, { radius: 0.88, opacity: 0.34 });\n  sc.enableSceneOutlines({ pxWidth: 2.3, color: "#141820" });\n\n  // Story Camera Sequence with overlapping camera chain\n  sc.cam3D.sequence([\n    {\n      from: 0, to: 3, preset: "wide", target: cat.root, distance: 5.2, azimuth: 0.26, elevation: 0.22,\n      moves: [\n        { s: 0, e: 54, dx: -0.35, dz: -0.32, ez: "amTail" },\n        { s: 38, e: 90, dx: 0.28, dy: -0.08, ez: "amMid" }\n      ]\n    },\n    { from: 3, to: 6, preset: "closeup", target: cat.root, distance: 2.35, azimuth: 0.14, elevation: 0.12, blend: 0.45, ease: "amMid" },\n    { from: 6, to: 9, preset: "wide", target: cat.root, distance: 4.5 },\n    { from: 9, to: 12, preset: "ots", target: cat.root, distance: 3.15, azimuth: -0.58, elevation: 0.16, blend: 0.35 },\n    { from: 12, to: 15, preset: "closeup", target: cat.root, distance: 2.75, azimuth: 0.10, elevation: 0.14, blend: 0.40 }\n  ], t);\n  sc.renderTo(ctx);\n\n  // --- LAYER 3: PURE 2D COMIC HUD (ZERO FX/FILTER) ---\n  const headPt = sc.projectToScreen(cat.anchors.headTop);\n  if (beat === 1) {\n    ui.comic.drawBadgeHeader(ctx, badgeTitle, {\n      progress: clampNum(t / 0.40, 0, 1),\n      accent: "#F5B82E",\n      tag: true\n    });\n    ui.comic.drawNameTag(ctx, headPt.x, H * 0.66, catName + " si Kucing", {\n      subtitle: "Saksi mata kejadian",\n      accent: "#26A669",\n      progress: clampNum((t - 0.55) / 0.35, 0, 1)\n    });\n  } else if (beat === 2) {\n    const local2 = t - 3.0;\n    const alertKind = local2 < 1.5 ? "question" : "exclaim";\n    if (headPt.visible) {\n      ui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y, alertKind, {\n        progress: clampNum((local2 % 1.5) / 0.28, 0, 1),\n        radius: 38 * S,\n        t\n      });\n    }\n    ui.comic.drawSpeechBubble(ctx, headPt.x, headPt.y - 44 * S, local2 < 1.5 ? "Suara apa barusan?" : "LHO, AIRNYA BERGETAR!", {\n      progress: clampNum((local2 - 0.25) / 0.30, 0, 1)\n    });\n  } else if (beat === 4) {\n    const local4 = t - 9.0;\n    ui.comic.drawDocumentCard(ctx, "LAPORAN SONIK UDANG PISTOL", [\n      "Suara ledakan mencapai " + shrimpDb + " (lebih keras dari konser).",\n      "Gelembung kavitasi kolaps menghasilkan kilatan panas 4.700\xB0C.",\n      "Cukup untuk melumpuhkan mangsa tanpa menyentuhnya!"\n    ], {\n      y: H * 0.11,\n      highlightIndex: local4 > 1.1 ? 1 : 0,\n      progress: clampNum(local4 / 0.35, 0, 1)\n    });\n    ui.comic.drawComparisonMeter(ctx,\n      { label: "Konser Rock", value: 120, unit: " dB", color: "#2FA4D9" },\n      { label: "Udang Pistol", value: 210, unit: " dB", color: "#E53935" },\n      { y: H * 0.58, max: 230, mode: "bars", progress: clampNum((local4 - 0.45) / 0.38, 0, 1) }\n    );\n  } else if (beat === 5) {\n    const local5 = t - 12.0;\n    ui.comic.drawReplayBadge(ctx, "REPLAY 0.3x", {\n      progress: clampNum(local5 / 0.28, 0, 1),\n      t\n    });\n    ui.comic.drawStamp(ctx, stampLabel, {\n      y: H * 0.28,\n      progress: clampNum((local5 - 0.25) / 0.30, 0, 1),\n      color: "#C81E2B"\n    });\n    if (headPt.visible && t >= 13.45) {\n      ui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y, "heart", {\n        progress: clampNum((t - 13.45) / 0.30, 0, 1),\n        radius: 34 * S,\n        t\n      });\n    }\n  }\n}\n\n// --- LAYER 4: TOON STROKE CAPTIONS (9:16 SAFE BOTTOM) ---\nui.captions(ctx, cues, t, {\n  preset: beat === 5 ? "toon_stroke_yellow" : "toon_stroke",\n  size: 46 * S\n});'
  },
  {
    "id": "V31_API_SMOKE_TEST",
    "title": "v3.1 API Smoke Test (Dev)",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 31,
    "durationSeconds": 6,
    "script": `/*<studio-meta>
{
  "schemaVersion": 31,
  "title": "v3.1 API Smoke Test (Dev)",
  "defaultDurationSeconds": 6,
  "seed": 3199,
  "colorGrade": "none",
  "props": []
}
</studio-meta>*/

// Dev-only comprehensive smoke test exercising every v3.1 API >= 1x
studio3D.tex.preload(["sandCaustics", "cardboard", "wireMesh", "ceramicTile", "woodPlank", "furPattern", "soilCutaway"], 3199);

const sc = studio3D.createScene({ mode: "toon", lightingPreset: "toon_day", shadows: true, fov: 45 });
sc.post.preset("toon_clean");

// All 7 procedural story textures + cutaway + all 5 diorama kits
const tSand = sc.tex.sandCaustics({ seed: 3199 });
tSand.update(t);
const tCard = sc.tex.cardboard({ seed: 3199 });
const tWire = sc.tex.wireMesh({ type: "hex", seed: 3199 });
const tTile = sc.tex.ceramicTile({ seed: 3199 });
const tWood = sc.tex.woodPlank({ seed: 3199 });
const tFur = sc.tex.furPattern({ kind: "calico", seed: 3199 });
const tSoil = sc.tex.soilCutaway({ seed: 3199 });

sc.kit.ground({ pos: [0, -0.05, 0], size: 12, tex: tWood, seed: 3199 });
sc.kit.room({ pos: [0, 0, -2.5], width: 7, height: 4.5, depth: 6, floorTex: tTile, seed: 3199 });
sc.kit.cardboardBox({ pos: [-2.1, 0, -0.6], size: [1.0, 0.8, 0.9], seed: 3199 });
sc.kit.wireCage({ pos: [2.1, 0, -0.6], size: [1.1, 1.0, 1.0], meshType: "hex", seed: 3199 });
sc.kit.aquarium({ pos: [0, 0, -1.6], width: 2.0, height: 1.2, depth: 1.2, seed: 3199 });
sc.addCutawayBlock({ pos: [0, -0.5, 1.2], width: 2.0, height: 0.7, depth: 1.2, topTex: tSand, sideTex: tSoil, seed: 3199 });

// All geo factories + toon mat + outlines + edge lines + blob shadow
const toonMat = sc.mat.toon({ color: studio3D.safe.clampColor("#FFFFFF"), bands: 3, map: tCard });
const gBox = new sc.THREE.Mesh(sc.geo.roundedBox(0.6, 0.6, 0.6, 0.1), toonMat);
gBox.position.set(-1.1, 0.4, 0.6);
sc.scene.add(gBox);
sc.addOutline(gBox, { pxWidth: 2.2 });
sc.addEdgeLines(gBox, "#141820", 28);
sc.addBlobShadow(gBox, { radius: 0.5 });

const gCap = new sc.THREE.Mesh(sc.geo.capsule(0.18, 0.38, 6, 12), sc.mat.toon({ color: "#38BDF8", map: tFur }));
gCap.position.set(1.1, 0.45, 0.6);
sc.scene.add(gCap);

const gBean = new sc.THREE.Mesh(sc.geo.bean(0.24, 0.42), sc.mat.toon({ color: "#F5B82E", map: tWire }));
gBean.position.set(0.0, 0.45, 0.9);
sc.scene.add(gBean);

const gLeaf = new sc.THREE.Mesh(sc.geo.monsteraLeaf({ length: 0.75, holes: 3, seed: 3199 }), sc.mat.toon({ color: "#2D7A4F" }));
gLeaf.position.set(0.55, 0.8, 0.5);
sc.scene.add(gLeaf);

// All 3 expressive actor types
const human = sc.actor.addChibiHuman({ pos: [-0.9, 0, 0.0], mood: "excited", talk: 0.4, seed: 3199, t });
const cat = sc.actor.addCat({ pos: [0.0, 0, 0.1], fur: "calico", mood: "happy", seed: 3199, t });
const shrimp = sc.actor.addSeaCreature("shrimp", { pos: [0.95, 0.3, 0.2], seed: 3199, t });
shrimp.aimAntenna([0.0, 0.6, 0.1]);
shrimp.snapClaw(clampNum(p * 1.4, 0, 1));
sc.enableSceneOutlines({ pxWidth: 2.0 });

// POV prop 2nd pass + Story Camera APIs
const povProp = new sc.THREE.Mesh(sc.geo.roundedBox(0.22, 0.12, 0.34, 0.03), sc.mat.toon({ color: "#2E3A4D" }));
sc.cam3D.attachPovProp(povProp, [0.34, -0.32, -0.82], { fov: 62 });

const chain3 = sc.cam3D.evalCamChain(frame, [
  { s: 0, e: 40, dx: 0.2, dz: -0.3, ez: "amTail" },
  { s: 28, e: 70, dx: -0.2, dy: 0.1, ez: "amMid" }
], { x: 0, y: 0, z: 0 });
sc.cam3D.sequence([
  { from: 0, to: 2, preset: "wide", target: cat.root, distance: 5.0 },
  { from: 2, to: 4, preset: "closeup", target: cat.root, distance: 2.5, blend: 0.3 },
  { from: 4, to: 6, preset: "ots", target: human.root, distance: 3.2, blend: 0.3 }
], t);
if (t > 5.2) sc.cam3D.follow(cat.root, [0, 1.8, 4.2]);
sc.cam3D.shake({ amp: 0.03, freq: 1.8, decay: 1.2, t });
sc.renderTo(ctx);

// 3D->2D projection & bounding rect
const ptHead = sc.projectToScreen(cat.anchors.headTop);
const rectCat = sc.worldToScreenRect(cat.root);

// Remotion Kinetic Mograph Addendum A/C APIs
const cam2 = rm.evalCamChain(frame, [
  { s: 0, e: 30, dx: 24, dy: -8, ds: 0.04, dr: 0.5, ez: rm.EZ.amTail },
  { s: 21, e: 55, dx: -24, dy: 8, ds: -0.02, dr: -0.5, ez: rm.EZ.amMid }
]);
const measW = rm.measureTextWidth("SMOKE TEST", "800 32px 'Plus Jakarta Sans', sans-serif");
rm.drawTile(ctx, W * 0.06, H * 0.72, Math.max(200 * S, measW), 72 * S, { bg: "#F2EFE6" });
rm.drawKineticRow(ctx, ["TOON", "CINEMA", "PRO"], { frame, y: H * 0.67, fontSize: 38 * S, color: "#F2EFE6", strokeColor: "#141820" });
rm.drawWaveform(ctx, frame, [0.2, 0.5, 0.8, 0.6, 0.4, 0.9, 0.5], { y: H * 0.93, dark: true });

// All 9 ui.comic HUD primitives
ui.comic.drawBadgeHeader(ctx, "V3.1 SMOKE TEST", { progress: studio3D.anim.easeOutBack(clampNum(p * 4, 0, 1)) });
ui.comic.drawFloatingAlert(ctx, ptHead.x, ptHead.y, "warning", { progress: 1, t });
ui.comic.drawDocumentCard(ctx, "API CHECK", ["Textures: " + sc.tex.stats().count, "CamSpeed: " + (chain3.speed + cam2.speed).toFixed(2)], { y: H * 0.14, width: W * 0.44, x: W * 0.05 });
ui.comic.drawCrosshairHud(ctx, rectCat.cx, rectCat.cy, { radius: 42 * S, label: "CAT", t });
ui.comic.drawComparisonMeter(ctx, { label: "A", value: 60 }, { label: "B", value: 90 }, { y: H * 0.48, mode: "tug", width: W * 0.44, x: W * 0.52 });
ui.comic.drawStamp(ctx, "VERIFIED", { y: H * 0.34, x: W * 0.74, fontSize: 30 * S });
ui.comic.drawReplayBadge(ctx, "REPLAY 0.3x", { x: W * 0.56, y: H * 0.08, t });
ui.comic.drawSpeechBubble(ctx, ptHead.x, ptHead.y - 30 * S, "Semua API v3.1 aktif!");
ui.comic.drawNameTag(ctx, W * 0.25, H * 0.62, "Mochi", { subtitle: "Calico Actor" });

// toon_stroke & toon_stroke_yellow captions
ui.captions(ctx, [{ start: 0, end: 6, text: "Verifikasi Toon Cinema Pro v3.1 berhasil!" }], t, {
  preset: t < 3 ? "toon_stroke" : "toon_stroke_yellow"
});`
  },
  {
    "id": "V40_DIRECTORS_CUT_LIPSYNC_PHYSICS_3D",
    "title": "v4.0 Director's Cut: Lip-Sync & Physics Toon 3D",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 40,
    "durationSeconds": 15,
    "script": `/*<studio-meta>
{
  "schemaVersion": 40,
  "title": "v4.0 Director's Cut: Lip-Sync & Physics Toon 3D",
  "defaultDurationSeconds": 15,
  "seed": 401,
  "colorGrade": "none",
  "props": [
    {"key":"hostName","label":"Nama Host","type":"text","default":"Alya"},
    {"key":"catName","label":"Nama Kucing","type":"text","default":"Mochi"},
    {"key":"scarfColor","label":"Warna Syal Verlet","type":"color","default":"#EF4444"},
    {"key":"windPower","label":"Angin Fisika","type":"range","min":0.2,"max":2.5,"step":0.1,"default":1.15}
  ],
  "scenes": [
    {"id":"b1","label":"1. Studio Lip-Sync","start":0,"end":5},
    {"id":"b2","label":"2. Verlet Chain & Gravity","start":5,"end":10},
    {"id":"b3","label":"3. Golden Hour Finale","start":10,"end":15}
  ],
  "audio": {
    "ambience": "room_tone",
    "ambienceVolume": 0.14,
    "bgmPreset": "playful_toon_plucks",
    "bgmVolume": 0.22,
    "cues": [
      {"t": 0.20, "sfx": "bubble_pop", "gain": 0.62, "pan": -0.25, "pitch": 1.0, "reverb": "room"},
      {"t": 2.40, "sfx": "cat_meow_cute", "gain": 0.68, "pan": 0.35, "pitch": 1.05, "reverb": "room"},
      {"t": 5.05, "sfx": "boing_cartoon", "gain": 0.65, "pan": 0.0, "pitch": 1.0, "reverb": "none"},
      {"t": 6.40, "sfx": "coin_drop_spin", "gain": 0.62, "pan": -0.3, "pitch": 1.1, "reverb": "room"},
      {"t": 10.10, "sfx": "lightbulb_idea_ding", "gain": 0.66, "pan": 0.2, "pitch": 1.0, "reverb": "hall"},
      {"t": 12.80, "sfx": "stamp_slam", "gain": 0.75, "pan": 0.0, "pitch": 0.95, "reverb": "room"}
    ]
  }
}
</studio-meta>*/

// v4.0 Director's Cut Showcase: 1-Line Auto Lip-Sync VO + Verlet Physics Scarf/Tail + RigidBody Bounce + Weather Time-of-Day
const sc = studio3D.createScene({ mode: "toon", lightingPreset: "warm_room", shadows: true, fov: 44 });
sc.post.preset("toon_clean");

// Dynamic Time-of-Day transition in Scene 3 (Afternoon -> Golden Hour) + Sunbeams
const hour = t < 10 ? 14.5 : rm.interpolate(t, [10, 15], [15.0, 17.8]);
sc.weather.setTimeOfDay(hour);
sc.weather.enable(t < 10 ? "sunbeams" : "fireflies", { intensity: 0.85, t });

// 3D Smart Prop: Room Stage with Window God-Rays & Desk + Animated 3D Book
sc.kit.addRoomStage({ width: 7.8, height: 4.8, depth: 6.4, wallColor: "#EBE2CC", floorTex: "woodPlank", windowGodRays: true, desk: true, seed: 401 });
sc.kit.addAnimatedBook({
  pos: [0, 0.98, -1.65],
  scale: 0.92,
  openProgress: clampNum(t / 1.8, 0.15, 1),
  flipProgress: (t * 0.45) % 1,
  title: "DIRECTOR'S CUT v4.0"
});

// Audio-Reactive VO & BGM Envelopes
const vo = audio.react.vo(frame);
const bgm = audio.react.bgm(frame);
const wind = Number(P.windPower || 1.15);

// Chibi Human Host with 1-Line Auto Lip-Sync + Volume-Preserving Squash-Stretch on Beat
const host = sc.actor.addChibiHuman({
  pos: [-0.95, 0, 0.15],
  scale: 1.08,
  mood: t < 5 ? "excited" : (t < 10 ? "happy" : "smug"),
  autoLipSync: true,
  outfitColor: "#2563EB",
  headYaw: Math.sin(t * 1.6) * 0.18,
  headPitch: vo.syllablePulse * 0.08,
  seed: 401,
  t,
  frame
});
host.enableAutoLipSync(true);
phys3D.squashStretch(host.root, bgm.beatIntensity * 0.10, "y");
sc.addBlobShadow(host.root, { radius: 0.82, opacity: 0.34 });

// Verlet Physics Chain: Flowing Scarf attached to Host's Neck reacting to inertia & wind
const scarfAnchor = [-0.95 + Math.sin(t * 2.2) * 0.08, 1.15, 0.22];
const scarfChain = phys3D.createChain({
  id: "host_scarf",
  anchor: scarfAnchor,
  segments: 6,
  segmentLength: 0.15,
  gravity: [0, -6.5, 0],
  windForce: [wind * 1.4 + Math.sin(t * 3.1) * 0.6, 0.2, 0.35],
  damping: 0.94,
  frame,
  fps,
  seed: 401
});
const scarfColor = String(P.scarfColor || "#EF4444");
scarfChain.points.forEach((pt, idx) => {
  if (idx === 0) return;
  sc.addSphere(pt, 0.085 - idx * 0.007, { material: "clay", color: scarfColor });
});

// Expressive Calico Cat Co-Host with Auto Lip-Sync & Jelly Bounce
const cat = sc.actor.addCat({
  pos: [0.95, 0, 0.25],
  scale: 1.02,
  fur: "calico",
  mood: t < 5 ? "happy" : (t < 10 ? "shocked" : "excited"),
  autoLipSync: true,
  headYaw: -0.22 + Math.cos(t * 1.8) * 0.12,
  seed: 401,
  t,
  frame
});
phys3D.squashStretch(cat.root, Math.sin(t * 4.5) * 0.06 + bgm.beatIntensity * 0.08, "y");
sc.addBlobShadow(cat.root, { radius: 0.82, opacity: 0.34 });

// Deterministic 3D Rigid-Body World: Bouncing Golden Orbs & Cubes in Scene 2+
if (t >= 4.5) {
  const rbWorld = phys3D.world({
    id: "studio_orbs",
    frame: Math.max(0, frame - Math.round(4.5 * fps)),
    fps,
    seed: 401,
    floorY: 0.18,
    restitution: 0.74,
    friction: 0.88,
    bodies: [
      { id: "o1", pos: [-0.3, 2.8, 0.7], vel: [0.35, 0, -0.15], radius: 0.18, mass: 1 },
      { id: "o2", pos: [0.25, 3.3, 0.6], vel: [-0.28, 0, 0.18], radius: 0.18, mass: 1 },
      { id: "o3", pos: [0.0, 3.8, 0.8], vel: [0.12, 0, -0.22], radius: 0.20, mass: 1.2 }
    ]
  });
  rbWorld.bodies.forEach((b, i) => {
    sc.addSphere(b.pos, b.radius, { material: i === 2 ? "gold" : "clay", color: i === 2 ? "#F59E0B" : "#38BDF8" });
  });
}

sc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" });

// Story Camera Sequence + 3D Bokeh Rack Focus + Beat Pump
sc.cam3D.sequence([
  { from: 0, to: 5, preset: "wide", target: [0, 0.9, 0], distance: 5.2, azimuth: 0.18, elevation: 0.18 },
  { from: 5, to: 10, preset: "medium", target: host.root, distance: 3.6, azimuth: -0.22, elevation: 0.15, blend: 0.45 },
  { from: 10, to: 15, preset: "closeup", target: cat.root, distance: 3.1, azimuth: 0.24, elevation: 0.14, blend: 0.45 }
], t);
sc.cam3D.setFocus(t < 10 ? host.root : cat.root, 0.18);
sc.cam3D.beatPump(0.32);

// LAYER 1 & 2: Render 3D World
sc.renderTo(ctx);

// LAYER 3: Pure 2D Comic HUD (Never blurred by 3D DoF or altered by 3D lighting)
const hostPt = sc.projectToScreen(host.anchors.headTop);
const catPt = sc.projectToScreen(cat.anchors.headTop);

ui.comic.drawBadgeHeader(ctx, "DIRECTOR'S CUT v4.0 \u2022 AUTO LIP-SYNC & PHYSICS", {
  progress: clampNum(t / 0.45, 0, 1),
  accent: "#F59E0B",
  tag: true
});

if (t < 5 && hostPt.visible) {
  ui.comic.drawNameTag(ctx, hostPt.x, H * 0.68, String(P.hostName || "Alya") + " & " + String(P.catName || "Mochi"), {
    subtitle: "Auto Lip-Sync VO + Verlet Scarf",
    accent: "#38BDF8",
    progress: clampNum((t - 0.3) / 0.35, 0, 1)
  });
} else if (t >= 5 && t < 10 && hostPt.visible) {
  ui.comic.drawSpeechBubble(ctx, hostPt.x, hostPt.y - 36 * S, "Syal Verlet & bola 3D memantul 100% deterministik!", {
    progress: clampNum((t - 5.1) / 0.35, 0, 1)
  });
} else if (t >= 10 && catPt.visible) {
  ui.comic.drawFloatingAlert(ctx, catPt.x, catPt.y, "heart", {
    progress: clampNum((t - 10.1) / 0.35, 0, 1),
    radius: 36 * S,
    t
  });
  ui.comic.drawStamp(ctx, "100% OFFLINE v4.0", {
    y: H * 0.26,
    progress: clampNum((t - 12.6) / 0.30, 0, 1),
    color: "#E11D48"
  });
}

// Live VO Waveform HUD at bottom
const waveBars = [];
for (let i = -8; i <= 8; i++) {
  waveBars.push(audio.react.vo(Math.max(0, frame + i * 2)).rms);
}
rm.drawWaveform(ctx, frame, waveBars, { y: H * 0.93, dark: true, color: "#38BDF8" });

// LAYER 4: Toon Stroke Captions
ui.captions(ctx, [
  { start: 0.15, end: 4.90, text: "Mulut karakter 3D kini otomatis lip-sync mengikuti suara Voiceover!" },
  { start: 5.05, end: 9.90, text: "Syal Verlet & bola gravitasi bereaksi nyata saat scrubbing timeline!" },
  { start: 10.05, end: 14.85, text: "Director's Cut v4.0: 260+ Spatial SFX & Procedural BGM 100% Offline!" }
], t, { preset: "toon_stroke_yellow", size: 44 * S });`
  },
  {
    "id": "V40_BEAT_SYNC_LIQUID_GLASS_DEVICE_3D",
    "title": "v4.0 Beat-Sync Liquid Glass & 3D Device Showcase",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 40,
    "durationSeconds": 12,
    "script": `/*<studio-meta>
{
  "schemaVersion": 40,
  "title": "v4.0 Beat-Sync Liquid Glass & 3D Device Showcase",
  "defaultDurationSeconds": 12,
  "seed": 402,
  "colorGrade": "apple_clean",
  "props": [
    {"key":"productName","label":"Nama Produk","type":"text","default":"STUDIO OS v4.0"},
    {"key":"tagline","label":"Tagline","type":"text","default":"Beat-Sync 3D Mockup \u2022 Chart 3D \u2022 Liquid Glass"},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#38BDF8"}
  ],
  "scenes": [
    {"id":"s1","label":"1. 3D Phone Reveal","start":0,"end":4},
    {"id":"s2","label":"2. 3D Bar Chart & Laptop","start":4,"end":8},
    {"id":"s3","label":"3. Beat-Sync Glass Finale","start":8,"end":12}
  ],
  "audio": {
    "ambience": "apple_keynote_minimal",
    "ambienceVolume": 0.16,
    "bgmPreset": "upbeat_explainer_marimba",
    "bgmVolume": 0.28,
    "cues": [
      {"t": 0.15, "sfx": "glass_slide", "gain": 0.65, "pan": -0.3, "pitch": 1.0, "reverb": "hall"},
      {"t": 2.10, "sfx": "apple_pay_chime", "gain": 0.65, "pan": 0.2, "pitch": 1.0, "reverb": "hall"},
      {"t": 4.05, "sfx": "whip_pan", "gain": 0.65, "pan": 0.35, "pitch": 1.05, "reverb": "none"},
      {"t": 5.60, "sfx": "notification_harmony", "gain": 0.62, "pan": -0.2, "pitch": 1.0, "reverb": "hall"},
      {"t": 8.05, "sfx": "sub_drop", "gain": 0.72, "pan": 0.0, "pitch": 1.0, "reverb": "hall"},
      {"t": 10.20, "sfx": "crystal_bloom", "gain": 0.68, "pan": 0.0, "pitch": 1.05, "reverb": "hall"}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#38BDF8");
const pad = Math.min(W, H) * 0.065;
const innerW = W - pad * 2;
const bgm = audio.react.bgm(frame);
const beatPulse = rm.beatSpring(frame, { intensity: 0.26 });

const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "apple_keynote", shadows: true, fov: 42 });

// Sleek Dark Studio Stage
sc.addCylinder([0, -0.25, 0], 5.6, 5.8, 0.32, { material: "marble", color: "#1E293B" });

// 3D Smart Prop 1: Smartphone Mockup with Dynamic Canvas Screen + Beat-Sync Float
const phone = sc.kit.addDeviceMockup("phone", {
  pos: [-1.25, 1.35 + Math.sin(t * 2.4) * 0.10, 0.35],
  rot: [-0.08, 0.32 + Math.sin(t * 1.1) * 0.14, 0.03],
  scale: 1.08 + beatPulse * 0.06,
  title: String(P.productName || "STUDIO OS v4.0"),
  subtitle: "60 FPS Offline Render",
  accentColor: accent,
  bodyColor: "#0F172A"
});

// 3D Smart Prop 2: Laptop Mockup
const laptop = sc.kit.addDeviceMockup("laptop", {
  pos: [1.35, 0.35, -0.35],
  rot: [0, -0.36 + Math.cos(t * 0.9) * 0.10, 0],
  scale: 1.02,
  title: "4-TRACK MINI-NLE",
  subtitle: "269 SFX \u2022 Auto-Ducking",
  accentColor: "#22C55E",
  bodyColor: "#1E293B"
});

// 3D Smart Prop 3: Animated 3D Bar Chart growing with spring physics
sc.kit.addChart3D("bar", [48, 72, 91, 100], rm.interpolate(p, [0.15, 0.65], [0.05, 1.0]), {
  pos: [0.1, 0.0, 1.25],
  width: 2.8,
  height: 1.65,
  labels: ["v1.1", "v2.1", "v3.1", "v4.0"],
  colors: ["#64748B", "#38BDF8", "#818CF8", "#22C55E"]
});

sc.weather.enable("fireflies", { intensity: 0.7, t });

// Camera Orbit + Rack Focus + Automatic BGM Beat Pump
sc.cam3D.orbit(p, [0, 1.25, 0], [8.8, 7.6], [3.1, 2.7], -0.42, 0.48, { shake: 0.02 });
sc.cam3D.setFocus(t < 5 ? phone.root : laptop.root, 0.14);
sc.cam3D.beatPump(0.45);

// LAYER 1 & 2: 3D Render + Apple Clean Grade
sc.renderTo(ctx);
fx.grade(ctx, "apple_clean", { intensity: 0.55 });

// LAYER 3: Refractive WebGL2 Liquid Glass HUD synchronized with BGM Beat
const cardH = 148 * S;
const cardY = H * 0.74;
fx.glass.refract(ctx, pad, cardY, innerW, cardH, 32 * S, {
  ior: 1.48 + bgm.bass * 0.08,
  chroma: 0.015,
  blur: 1.0,
  rimGlow: 0.92,
  tint: "rgba(15, 23, 42, 0.34)",
  sweep: (p * 1.8) % 1
});

ui.drawPill(ctx, pad, H * 0.07, "BEAT-SYNC 3D SMART PROPS \u2022 BPM REACTIVE", accent, "#08101D", Math.round(21 * S));

rm.drawKineticText(ctx, String(P.productName || "STUDIO OS v4.0"), pad + 28 * S, cardY + 26 * S, {
  maxWidth: innerW - 56 * S,
  fontSize: (46 + beatPulse * 14) * S,
  mode: "word_stagger",
  progress: rm.interpolate(p, [0.02, 0.30], [0, 1]),
  color: "#F8FAFC",
  accentColor: accent
});

ctx.fillStyle = "#BAE6FD";
ctx.font = "600 " + Math.round(23 * S) + "px 'JetBrains Mono', monospace";
ctx.fillText(String(P.tagline || "Beat-Sync 3D Mockup \u2022 Chart 3D \u2022 Liquid Glass"), pad + 28 * S, cardY + 108 * S, innerW - 56 * S);

// LAYER 4: Captions
ui.captions(ctx, [
  { start: 0.15, end: 3.90, text: "Mockup 3D Phone & Laptop dirender langsung dengan layar kanvas hidup!" },
  { start: 4.05, end: 7.90, text: "Grafik 3D tumbuh presisi sementara kamera memompa sinkron ketukan musik!" },
  { start: 8.05, end: 11.85, text: "Refraksi Liquid Glass & Rack Focus Bokeh 100% deterministik di HP!" }
], t, { preset: "toon_stroke", size: 42 * S });`
  },
  {
    "id": "V40_BOTANICAL_CUTAWAY_ASMR_FOLEY_3D",
    "title": "v4.0 Botanical Cutaway & ASMR Foley",
    "versionTag": "v3.0\u2013v4.0",
    "schemaVersion": 40,
    "durationSeconds": 12,
    "script": '/*<studio-meta>\n{\n  "schemaVersion": 40,\n  "title": "v4.0 Botanical Cutaway & ASMR Foley",\n  "defaultDurationSeconds": 12,\n  "seed": 403,\n  "colorGrade": "botanical_rich",\n  "props": [\n    {"key":"plantTitle","label":"Judul Tanaman","type":"text","default":"ANATOMI AKAR & NUTRISI 3D"},\n    {"key":"leafColor","label":"Warna Daun Monstera","type":"color","default":"#247345"},\n    {"key":"windForce","label":"Angin Verlet","type":"range","min":0.3,"max":2.5,"step":0.1,"default":1.25}\n  ],\n  "scenes": [\n    {"id":"s1","label":"1. Soil Cutaway & Roots","start":0,"end":4},\n    {"id":"s2","label":"2. Water Flow & Sprout","start":4,"end":8},\n    {"id":"s3","label":"3. Golden Canopy & Rain","start":8,"end":12}\n  ],\n  "audio": {\n    "ambience": "lofi_garden",\n    "ambienceVolume": 0.20,\n    "bgmPreset": "lofi_warm_piano",\n    "bgmVolume": 0.24,\n    "cues": [\n      {"t": 0.20, "sfx": "soil_pour", "gain": 0.65, "pan": -0.25, "pitch": 1.0, "reverb": "room"},\n      {"t": 2.10, "sfx": "root_grow_creak", "gain": 0.62, "pan": 0.15, "pitch": 0.95, "reverb": "room"},\n      {"t": 4.10, "sfx": "watering_can_shower", "gain": 0.66, "pan": -0.2, "pitch": 1.0, "reverb": "room"},\n      {"t": 6.20, "sfx": "pruning_snip", "gain": 0.68, "pan": 0.35, "pitch": 1.05, "reverb": "none"},\n      {"t": 8.15, "sfx": "mist_spray", "gain": 0.64, "pan": -0.3, "pitch": 1.0, "reverb": "room"},\n      {"t": 10.10, "sfx": "dew_drop_plink", "gain": 0.68, "pan": 0.2, "pitch": 1.1, "reverb": "hall"}\n    ]\n  }\n}\n</studio-meta>*/\n\nconst leafCol = String(P.leafColor || "#247345");\nconst wind = Number(P.windForce || 1.25);\nconst pad = Math.min(W, H) * 0.065;\nconst innerW = W - pad * 2;\n\nconst sc = studio3D.createScene({ mode: "pbr", lightingPreset: "studio_soft", shadows: true, fov: 44 });\n\n// Dynamic Weather & Time-of-Day: Morning Dawn -> Noon Sunbeams -> Gentle Botanical Mist/Leaves\nsc.weather.setTimeOfDay(rm.interpolate(p, [0, 0.5, 1], [7.2, 11.5, 16.5]));\nsc.weather.enable(t < 8 ? "sunbeams" : "falling_leaves", { intensity: 0.9, t });\n\n// 3D Smart Prop: Multi-Layer Soil Cross-Section with Animated Roots & Water Percolation\nconst waterFlow = rm.interpolate(p, [0.15, 0.85], [0.05, 1.0]);\nsc.kit.addSoilCrossSection({\n  pos: [0, -0.55, 0],\n  width: 4.8,\n  height: 2.3,\n  depth: 3.0,\n  roots: 8,\n  waterFlowProgress: waterFlow\n});\n\n// Hero Fenestrated Monstera growing out of the top humus layer\nconst growthProg = rm.interpolate(p, [0.05, 0.72], [0.25, 1.0]);\nsc.addPlant3D({\n  pos: [0, 0.60, 0],\n  scale: 1.42,\n  pot: false,\n  leaves: 9,\n  stemHeight: 2.0,\n  leafColor: leafCol,\n  wind: wind,\n  growth: growthProg,\n  seed: 403\n});\n\n// Verlet Chain Hanging Vine / Aerial Root swaying in wind\nconst vineChain = phys3D.createChain({\n  id: "aerial_vine",\n  anchor: [0.85, 1.75, 0.45],\n  segments: 7,\n  segmentLength: 0.18,\n  gravity: [0, -5.8, 0],\n  windForce: [wind * 1.1 + Math.sin(t * 2.5) * 0.5, 0, 0.25],\n  frame,\n  fps,\n  seed: 403\n});\nvineChain.points.forEach((pt, idx) => {\n  sc.addSphere(pt, 0.065 - idx * 0.005, { material: "moss", color: "#4ADE80" });\n});\n\nsc.cam3D.splineDolly(p, [\n  [-4.2, 1.6, 6.8],\n  [0.0, 1.3, 6.0],\n  [3.8, 2.2, 6.6]\n], [0, 0.85, 0], { shake: 0.015 });\nsc.cam3D.setFocus([0, 0.9, 0], 0.14);\n\n// LAYER 1 & 2: Render 3D World + Subtle Botanical Rich Grade\nsc.renderTo(ctx);\nfx.grade(ctx, "botanical_rich", { intensity: 0.50 });\n\n// LAYER 3: High-Contrast Isolated 2D Botanical HUD\nui.comic.drawBadgeHeader(ctx, String(P.plantTitle || "ANATOMI AKAR & NUTRISI 3D"), {\n  progress: clampNum(t / 0.45, 0, 1),\n  accent: "#4ADE80",\n  tag: true\n});\n\nui.comic.drawDocumentCard(ctx, "LAPISAN TANAH & ASMR FOLEY v4.0", [\n  "1. Humus Organik: Menyerap semprotan embun & tetesan air (" + Math.round(waterFlow * 100) + "%).",\n  "2. Subsoil Lempung: Jaringan akar tumbuh menembus mineral.",\n  "3. Batuan Dasar: Drainase alami + Verlet Aerial Root."\n], {\n  y: H * 0.64,\n  highlightIndex: t < 4 ? 0 : (t < 8 ? 1 : 2),\n  progress: clampNum((t - 0.4) / 0.4, 0, 1)\n});\n\n// LAYER 4: Captions\nui.captions(ctx, [\n  { start: 0.15, end: 3.90, text: "Penampang tanah 3D memperlihatkan akar menembus 3 lapisan bumi!" },\n  { start: 4.05, end: 7.90, text: "Air mengalir turun memberi nutrisi saat Monstera tumbuh mekar!" },\n  { start: 8.05, end: 11.85, text: "Lengkap dengan ASMR Foley gunting ranting, semprotan kabut & Lofi Piano!" }\n], t, { preset: "toon_stroke", size: 42 * S });'
  },
  {
    "id": "EXPLAINER_2D_PRODUCT",
    "title": "2D Explainer & Produk Pro",
    "versionTag": "v2.1",
    "schemaVersion": 21,
    "durationSeconds": 8,
    "script": `/*<studio-meta>
{
  "schemaVersion": 21,
  "title": "2D Explainer & Produk Pro",
  "defaultDurationSeconds": 8,
  "seed": 42,
  "props": [
    {"key":"brand","label":"Nama Produk","type":"text","default":"AURA SMART CUP"},
    {"key":"headline","label":"Judul Promo","type":"text","default":"3 Alasan Wajib Punya"},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#FF3B5C"}
  ],
  "audio": {
    "ambience": "documentary_pulse",
    "ambienceVolume": 0.16,
    "cues": [
      {"p": 0.02, "sfx": "bubble_pop", "gain": 0.62, "pitch": 1.05},
      {"p": 0.14, "sfx": "soft_boing", "gain": 0.58, "pitch": 1.0},
      {"p": 0.34, "sfx": "checklist_ding", "gain": 0.60, "pitch": 1.0},
      {"p": 0.48, "sfx": "checklist_ding", "gain": 0.60, "pitch": 1.10},
      {"p": 0.62, "sfx": "checklist_ding", "gain": 0.62, "pitch": 1.22},
      {"p": 0.72, "sfx": "magnifier_whoosh", "gain": 0.64, "pitch": 1.0},
      {"p": 0.88, "sfx": "sparkle_chime", "gain": 0.65, "pitch": 1.0}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#FF3B5C");
const pad = Math.min(W, H) * 0.068;
const innerW = W - pad * 2;

rig2D.drawHalftoneBg(ctx, W, H, { bg: "#FFFBF2", dotColor: "rgba(255,59,92,0.12)", step: 34 * S, dotRadius: 4.5 * S });

// Header Pill + Kinetic Title
const headPop = fx.stagger(frame, 0, 3);
ctx.save();
ctx.globalAlpha = ui.clamp(headPop, 0, 1);
ctx.translate(0, (1 - headPop) * 24 * S);
ui.drawPill(ctx, pad, H * 0.08, String(P.brand || "AURA SMART CUP"), accent, "#FFFFFF", Math.round(22 * S));
ctx.fillStyle = "#0F172A";
ctx.font = "800 " + Math.round(64 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.textAlign = "left";
ctx.textBaseline = "top";
ctx.fillText(String(P.headline || "3 Alasan Wajib Punya"), pad, H * 0.135, innerW);
ctx.restore();

// Expressive 2D Character with Squash & Stretch, Auto-Blink, Gaze LookAt & Lip-Sync
const charIn = spring({ frame: frame - 6, fps, config: { damping: 11, stiffness: 160 } });
const bounceSquash = 1 + Math.sin(t * 5.2) * 0.04;
const magX = W * 0.72, magY = H * 0.36;
rig2D.drawCharacter(ctx, {
  x: W * 0.28,
  y: H * 0.40 + (1 - charIn) * 140 * S,
  scale: 1.05 * Math.max(0.01, charIn),
  squash: bounceSquash,
  stretch: 1 / bounceSquash,
  shirtColor: "#2563EB",
  accentColor: accent,
  glasses: true,
  expression: p > 0.70 ? "excited" : (p > 0.30 ? "happy" : "thinking"),
  talk: t > 0.3 && t < 7.4,
  wave: p < 0.28,
  pointRight: p >= 0.28,
  lookAt: [magX, magY]
});

// Speech Bubble
rig2D.drawSpeechBubble(ctx, W * 0.65, H * 0.29, p < 0.45 ? "Suhu kopi pas 62\xB0C seharian!" : "Cek detail sensornya!", {
  progress: ui.seg(p, 0.08, 0.20),
  maxW: innerW * 0.56,
  border: accent,
  tail: "bottom-left"
});

// Product Card (supports imported local asset 'produk' or draws vector smart cup)
const cardX = W * 0.54, cardY = H * 0.31, cardW = innerW * 0.44, cardH = 270 * S;
if (assets.has("produk")) {
  assets.drawImage(ctx, "produk", cardX, cardY, cardW, cardH, { radius: 28 * S, popIn: ui.seg(p, 0.12, 0.26) });
} else {
  const cp = ease.snap(ui.seg(p, 0.12, 0.26));
  ctx.save();
  ctx.globalAlpha = cp;
  ctx.fillStyle = "#1E293B";
  ui.rrect(ctx, cardX, cardY, cardW, cardH, 28 * S);
  ctx.fill();
  // Smart cup illustration inside product card
  const cx = cardX + cardW * 0.5, cy = cardY + cardH * 0.54;
  ctx.fillStyle = "#F8FAFC";
  ui.rrect(ctx, cx - 54 * S, cy - 72 * S, 108 * S, 146 * S, 24 * S);
  ctx.fill();
  ctx.fillStyle = accent;
  ui.rrect(ctx, cx - 34 * S, cy - 16 * S, 68 * S, 36 * S, 10 * S);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 " + Math.round(22 * S) + "px 'JetBrains Mono', monospace";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("62\xB0C", cx, cy + 2 * S);
  ctx.restore();
}

// Animated Checklist Card
const listP = ui.seg(p, 0.28, 0.72);
rig2D.drawChecklist(ctx, pad, H * 0.54, innerW, [
  "Sensor suhu presisi 0.1\xB0C",
  "Baterai tahan 14 jam non-stop",
  "Anti-tumpah & desain titanium"
], listP, {
  title: "FITUR UNGGULAN",
  accent: "#10B981",
  light: true
});

// Magnifier Callout Zoom focusing on the temperature display!
const magIn = ease.snap(ui.seg(p, 0.68, 0.80));
if (magIn > 0.02) {
  ui.drawMagnifier(ctx, W * 0.72, H * 0.34, 118 * S * magIn, {
    srcX: cardX + cardW * 0.5,
    srcY: cardY + cardH * 0.54,
    zoom: 2.35,
    ringColor: accent,
    label: "OLED 62\xB0C"
  });
}

// Viral Karaoke Subtitle (Preset: pill_highlight)
ui.captions(ctx, [
  { start: 0.2, end: 2.5, text: "Kenalin cara baru nikmatin kopi hangat!" },
  { start: 2.6, end: 5.3, text: "Tiga fitur pintar siap nemenin kerja kamu." },
  { start: 5.4, end: 7.8, text: "Lihat detail layar suhu super tajam ini!" }
], t, { preset: "pill_highlight", accent, yRatio: 0.87 });`
  },
  {
    "id": "CUTAWAY_2D_SWARM",
    "title": "2D Cutaway & Koloni Swarm",
    "versionTag": "v2.1",
    "schemaVersion": 21,
    "durationSeconds": 10,
    "script": `/*<studio-meta>
{
  "schemaVersion": 21,
  "title": "2D Cutaway & Koloni Swarm",
  "defaultDurationSeconds": 10,
  "seed": 77,
  "props": [
    {"key":"title","label":"Judul Edukasi","type":"text","default":"Kota Bawah Tanah Semut"},
    {"key":"colonyCount","label":"Jumlah Semut","type":"range","default":85,"min":20,"max":180,"step":5},
    {"key":"glowColor","label":"Cahaya Ruang","type":"color","default":"#FFCA6B"}
  ],
  "audio": {
    "ambience": "soil_nature",
    "ambienceVolume": 0.20,
    "cues": [
      {"p": 0.03, "sfx": "soft_wind_gust", "gain": 0.55, "pitch": 1.0},
      {"p": 0.22, "sfx": "soil_crunch", "gain": 0.58, "pitch": 0.95},
      {"p": 0.45, "sfx": "water_drop", "gain": 0.50, "pitch": 1.08},
      {"p": 0.68, "sfx": "soil_crunch", "gain": 0.54, "pitch": 1.05},
      {"p": 0.86, "sfx": "chime", "gain": 0.52, "pitch": 1.0}
    ]
  }
}
</studio-meta>*/

const count = Math.round(Number(P.colonyCount || 85));
const glowCol = String(P.glowColor || "#FFCA6B");
const pad = Math.min(W, H) * 0.065;

// Infinite 2D Camera diving smoothly from bright surface into underground chambers!
const camState = world2D.keyframeCamera(p, [
  { p: 0.00, x: 0, y: -380 * S, zoom: 0.95, rot: 0 },
  { p: 0.25, x: 0, y: -60 * S,  zoom: 1.05, rot: 0.01 },
  { p: 0.58, x: -90 * S, y: 340 * S, zoom: 1.24, rot: -0.012 },
  { p: 0.82, x: 110 * S, y: 660 * S, zoom: 1.30, rot: 0.01 },
  { p: 1.00, x: 0, y: 420 * S, zoom: 0.92, rot: 0 }
]);

// World-Space Deep Cutaway Scene
ctx.save();
world2D.applyCamera(ctx, camState);

// Sky above surface
const skyG = ctx.createLinearGradient(0, -1100 * S, 0, -120 * S);
skyG.addColorStop(0, "#38BDF8");
skyG.addColorStop(1, "#BAE6FD");
ctx.fillStyle = skyG;
ctx.fillRect(-1400 * S, -1100 * S, 2800 * S, 1020 * S);

// Sun glow
world2D.drawRoomLight(ctx, 260 * S, -560 * S, 280 * S, "#FEF08A", 0.72);

// Grass surface & layered organic underground textures (Topsoil -> Clay -> Deep Rock)
ctx.fillStyle = "#22C55E";
ctx.fillRect(-1400 * S, -140 * S, 2800 * S, 55 * S);
world2D.drawOrganicTexture(ctx, -1400 * S, -95 * S, 2800 * S, 420 * S, "soil", "#6E4730");
world2D.drawOrganicTexture(ctx, -1400 * S, 325 * S, 2800 * S, 440 * S, "soil", "#4B2E1E");
world2D.drawOrganicTexture(ctx, -1400 * S, 765 * S, 2800 * S, 580 * S, "rock", "#2E2522");

// Ant Hill Mound on surface
ctx.fillStyle = "#7C4D32";
ctx.beginPath();
ctx.moveTo(-210 * S, -95 * S);
ctx.quadraticCurveTo(0, -255 * S, 210 * S, -95 * S);
ctx.closePath();
ctx.fill();

// Spline Tunnel Network
const pathMain = [
  [0, -170 * S], [10 * S, 10 * S], [-160 * S, 190 * S], [-210 * S, 380 * S],
  [20 * S, 520 * S], [190 * S, 680 * S], [110 * S, 860 * S]
];
const pathBranch = [
  [10 * S, 10 * S], [190 * S, 160 * S], [240 * S, 350 * S], [20 * S, 520 * S]
];
const pathDeep = [
  [-210 * S, 380 * S], [-280 * S, 610 * S], [-80 * S, 780 * S], [110 * S, 860 * S]
];

world2D.drawTunnel(ctx, pathMain, 72 * S, { rimColor: "#1E110A", fillColor: "#3A2215" });
world2D.drawTunnel(ctx, pathBranch, 58 * S, { rimColor: "#1E110A", fillColor: "#3A2215" });
world2D.drawTunnel(ctx, pathDeep, 54 * S, { rimColor: "#1E110A", fillColor: "#331D12" });

// Underground Chambers with warm radial room lighting
const chambers = [
  { x: -210 * S, y: 380 * S, rx: 120 * S, ry: 74 * S, name: "GUDANG MAKANAN" },
  { x: 240 * S,  y: 350 * S, rx: 105 * S, ry: 68 * S, name: "RUANG LARVA" },
  { x: 110 * S,  y: 860 * S, rx: 145 * S, ry: 84 * S, name: "ISTANA RATU" }
];
for (const ch of chambers) {
  ctx.fillStyle = "#1E110A";
  ctx.beginPath(); ctx.ellipse(ch.x, ch.y, ch.rx + 14 * S, ch.ry + 14 * S, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3E2416";
  ctx.beginPath(); ctx.ellipse(ch.x, ch.y, ch.rx, ch.ry, 0, 0, Math.PI * 2); ctx.fill();
  world2D.drawRoomLight(ctx, ch.x, ch.y, ch.rx * 1.45, glowCol, 0.45);
  ctx.fillStyle = "rgba(255,244,214,0.88)";
  ctx.font = "700 " + Math.round(18 * S) + "px 'JetBrains Mono', monospace";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(ch.name, ch.x, ch.y - ch.ry - 24 * S);
}

// Catmull-Rom Path-Following Swarm Simulation (Dozens to Hundreds of Ants!)
fx.swarm.drawSwarm(ctx, [pathMain, pathBranch, pathDeep], {
  count,
  type: "ant",
  color: "#140A06",
  speed: 0.13,
  spread: 16 * S,
  size: 11 * S,
  carryFood: true,
  bidirectional: true
});

ctx.restore();

// Fixed 2D HUD Header & Viral Universe Bold Subtitles
ui.drawLiquidGlass(ctx, pad, H * 0.055, W - pad * 2, 112 * S, 26 * S, { light: false });
ctx.fillStyle = "#FFFFFF";
ctx.font = "800 " + Math.round(34 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.textAlign = "left"; ctx.textBaseline = "middle";
ctx.fillText(String(P.title || "Kota Bawah Tanah Semut"), pad + 26 * S, H * 0.055 + 42 * S, W - pad * 2 - 52 * S);
ctx.fillStyle = glowCol;
ctx.font = "600 " + Math.round(20 * S) + "px 'JetBrains Mono', monospace";
ctx.fillText("KEDALAMAN: " + Math.round(ui.lerp(0, 4.8, p) * 10) / 10 + " METER \xB7 " + count + " AGEN AKTIF", pad + 26 * S, H * 0.055 + 80 * S);

ui.captions(ctx, [
  { start: 0.3, end: 3.1, text: "Di balik gundukan kecil di permukaan tanah..." },
  { start: 3.3, end: 6.4, text: "Terdapat jaringan terowongan logistik super rapi!" },
  { start: 6.6, end: 9.7, text: "Ratusan semut bekerja tanpa henti menuju Istana Ratu." }
], t, { preset: "universe_bold", accent: "#FFE600", yRatio: 0.86 });`
  },
  {
    "id": "DIORAMA_3D_ARCHITECTURE",
    "title": "3D Diorama Arsitektur Vila",
    "versionTag": "v2.1",
    "schemaVersion": 21,
    "durationSeconds": 9,
    "script": `/*<studio-meta>
{
  "schemaVersion": 21,
  "title": "3D Diorama Arsitektur Vila",
  "defaultDurationSeconds": 9,
  "seed": 2026,
  "props": [
    {"key":"projectName","label":"Nama Vila","type":"text","default":"VILLA SOLIS BALI"},
    {"key":"priceTag","label":"Info Harga/Luas","type":"text","default":"320 m\xB2 \xB7 Private Pool \xB7 Smart Home"},
    {"key":"wallColor","label":"Warna Dinding","type":"color","default":"#F6F1E7"}
  ],
  "audio": {
    "ambience": "keynote_pulse",
    "ambienceVolume": 0.16,
    "cues": [
      {"p": 0.02, "sfx": "silk_swoosh", "gain": 0.56, "pitch": 1.0},
      {"p": 0.14, "sfx": "wood_tap", "gain": 0.52, "pitch": 1.0},
      {"p": 0.28, "sfx": "water_drop", "gain": 0.54, "pitch": 1.1},
      {"p": 0.44, "sfx": "glass_clink", "gain": 0.50, "pitch": 1.0},
      {"p": 0.78, "sfx": "crystal_bloom", "gain": 0.62, "pitch": 1.0}
    ]
  }
}
</studio-meta>*/

const pad = Math.min(W, H) * 0.065;
const innerW = W - pad * 2;

// Real-Time Three.js WebGL2 Diorama with PCFSoftShadowMap, PBR & Exponential Fog
const sc = studio3D.createScene({
  fov: 40,
  skyTop: "#0F2544",
  skyHorizon: "#89C2F0",
  fogColor: "#89C2F0",
  fogDensity: 0.015,
  sunColor: "#FFEBD2",
  sunIntensity: 1.65,
  sunPos: [14, 20, 12],
  shadows: true
});

// Modular Kavling Terrain Grid
sc.addTerrain({ size: 22, color: "#436B47", grid: true, gridCenter: "#A7E3B5", gridColor: "#2C4930" });

// Modular 2-Floor Modern Villa popping in smoothly with damped spring physics!
sc.addVilla({
  pos: [-1.4, 0, -0.8],
  width: 5.4,
  height: 3.1,
  depth: 4.2,
  floors: 2,
  wallColor: String(P.wallColor || "#F6F1E7"),
  roofColor: "#1F2633",
  glowColor: "#FFC57A",
  glowIntensity: 0.65,
  progress: ui.seg(p, 0.04, 0.50),
  delay: 0.02
});

// Rippling Reflective Swimming Pool
sc.addPool({
  pos: [4.2, 0, 1.4],
  width: 4.4,
  depth: 2.8,
  waterColor: "#1EC8F0",
  progress: ui.seg(p, 0.14, 0.56)
});

// Stylized Low-Poly Trees with gentle wind sway
const treeSpots = [
  [-5.6, 0, -3.4, 1.15, "#248F52", 0.08],
  [-6.2, 0,  2.2, 0.95, "#2FA863", 0.14],
  [ 6.4, 0, -3.8, 1.22, "#1F7D47", 0.18],
  [ 1.8, 0, -5.2, 1.05, "#33B36A", 0.22],
  [ 7.0, 0,  3.6, 0.88, "#289958", 0.26]
];
for (const tr of treeSpots) {
  sc.addTree({ pos: [tr[0], tr[1], tr[2]], scale: tr[3], leafColor: tr[4], progress: ui.seg(p, tr[5], tr[5] + 0.35) });
}

// Warm Architectural Garden Lantern Orbs
sc.addGlowOrb([1.5, 0.9, 2.4], 0.18, "#FFD280", 1.2);
sc.addGlowOrb([-4.4, 0.9, 2.2], 0.18, "#FFD280", 1.2);

// Cinematic 3D Spline Dolly Camera (anti-stiff Catmull-Rom path)
sc.cam3D.splineDolly(p, [
  [-11.5, 8.5, 14.5],
  [  2.0, 6.8, 15.2],
  [ 12.8, 5.6, 10.2],
  [  8.2, 9.2, 12.6]
], [0.6, 1.4, 0.0]);

// Composite sharp WebGL2 3D Diorama onto 2D Canvas
sc.renderTo(ctx);

// Hybrid 2D Liquid Glass HUD Card rendered crisp over WebGL2 3D!
const hudIn = fx.stagger(frame, 1, 6);
ctx.save();
ctx.globalAlpha = ui.clamp(hudIn, 0, 1);
ctx.translate(0, (1 - hudIn) * 32 * S);
fx.glass.refract(ctx, pad, H * 0.74, innerW, 210 * S, 34 * S, {
  ior: 1.44,
  chroma: 0.011,
  blur: 1.0,
  rimGlow: 0.9,
  tint: "rgba(18,28,45,0.28)",
  sweep: (p * 1.3) % 1
});
ctx.fillStyle = "#7AC8FF";
ctx.font = "700 " + Math.round(20 * S) + "px 'JetBrains Mono', monospace";
ctx.textAlign = "left"; ctx.textBaseline = "top";
ctx.fillText("3D ARCHITECTURAL SHOWCASE \xB7 THREE.JS WEBGL2", pad + 30 * S, H * 0.74 + 28 * S, innerW - 60 * S);

ctx.fillStyle = "#FFFFFF";
ctx.font = "800 " + Math.round(48 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.fillText(String(P.projectName || "VILLA SOLIS BALI"), pad + 30 * S, H * 0.74 + 62 * S, innerW - 60 * S);

ctx.fillStyle = "rgba(232,242,255,0.88)";
ctx.font = "500 " + Math.round(25 * S) + "px 'Inter', sans-serif";
ctx.fillText(String(P.priceTag || "320 m\xB2 \xB7 Private Pool \xB7 Smart Home"), pad + 30 * S, H * 0.74 + 132 * S, innerW - 60 * S);
ctx.restore();

ui.drawProgressBar(ctx, pad, H - pad - 8 * S, innerW, 8 * S, p, "#FFFFFF", "rgba(255,255,255,0.18)");`
  },
  {
    "id": "LIQUID_GLASS_REFRACTION",
    "title": "Liquid Glass Refraction Pro",
    "versionTag": "v2.1",
    "schemaVersion": 21,
    "durationSeconds": 7,
    "script": `/*<studio-meta>
{
  "schemaVersion": 21,
  "title": "Liquid Glass Refraction Pro",
  "defaultDurationSeconds": 7,
  "seed": 99,
  "props": [
    {"key":"word1","label":"Baris Serif","type":"text","default":"Pure"},
    {"key":"word2","label":"Baris Bold","type":"text","default":"OPTICAL"},
    {"key":"word3","label":"Baris Ketiga","type":"text","default":"Clarity."},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#60A5FA"}
  ],
  "audio": {
    "ambience": "ios_glass_chimes",
    "ambienceVolume": 0.18,
    "cues": [
      {"p": 0.03, "sfx": "glass_slide", "gain": 0.54, "pitch": 1.0},
      {"p": 0.22, "sfx": "glass_clink", "gain": 0.56, "pitch": 1.05},
      {"p": 0.48, "sfx": "cinema_boom", "gain": 0.62, "pitch": 1.0},
      {"p": 0.64, "sfx": "crystal_tap", "gain": 0.54, "pitch": 1.12},
      {"p": 0.84, "sfx": "sparkle_chime", "gain": 0.58, "pitch": 1.0}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#60A5FA");
const pad = Math.min(W, H) * 0.065;
const innerW = W - pad * 2;

// Rich Luminous Backdrop with moving light orbs to showcase optical refraction
ui.drawMeshBg(ctx, W, H, "#060911", [
  { x: 0.20 + Math.sin(t * 0.7) * 0.12, y: 0.22, r: 0.72, col: accent, a: 0.42 },
  { x: 0.80 - Math.cos(t * 0.6) * 0.12, y: 0.76, r: 0.74, col: "#C084FC", a: 0.34 },
  { x: 0.50, y: 0.50, r: 0.56, col: "#34D399", a: 0.20 }
], t);
ui.drawGrid(ctx, W, H, 96 * S, "rgba(255,255,255,0.05)");

// Giant Kinetic Typography behind the refracting glass (Playfair Display Italic + Plus Jakarta Sans ExtraBold)
ctx.save();
ctx.textAlign = "center";
ctx.textBaseline = "middle";
const slide1 = ease.apple(ui.seg(p, 0.02, 0.28));
const slide2 = ease.apple(ui.seg(p, 0.10, 0.36));
const slide3 = ease.apple(ui.seg(p, 0.18, 0.44));

ctx.globalAlpha = slide1;
ctx.fillStyle = "rgba(255,255,255,0.92)";
ctx.font = "italic 700 " + Math.round(138 * S) + "px 'Playfair Display', serif";
ctx.fillText(String(P.word1 || "Pure"), W * 0.5, H * 0.29 + (1 - slide1) * 40 * S, innerW);

ctx.globalAlpha = slide2;
ctx.fillStyle = "#FFFFFF";
ctx.font = "800 " + Math.round(152 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.fillText(String(P.word2 || "OPTICAL"), W * 0.5, H * 0.46 + (1 - slide2) * 45 * S, innerW);

ctx.globalAlpha = slide3;
ctx.fillStyle = accent;
ctx.font = "italic 700 " + Math.round(136 * S) + "px 'Playfair Display', serif";
ctx.fillText(String(P.word3 || "Clarity."), W * 0.5, H * 0.62 + (1 - slide3) * 40 * S, innerW);
ctx.restore();

// Sweeping WebGL2 Optical Refraction Glass Orb bending the giant typography behind it!
const orbX = W * (0.24 + 0.52 * ease.apple(Math.sin(p * Math.PI)));
const orbY = H * (0.34 + 0.26 * Math.sin(p * Math.PI * 2 - 0.5));
fx.glass.lens(ctx, orbX, orbY, 165 * S, {
  ior: 1.62,
  chroma: 0.022,
  blur: 0.7,
  rimGlow: 1.0,
  tint: "rgba(220,240,255,0.10)",
  sweep: (p * 1.8) % 1
});

// Bottom Refracting Frosted Liquid Glass Pill CTA
const pillW = innerW * 0.78;
const pillH = 104 * S;
fx.glass.pill(ctx, (W - pillW) * 0.5, H * 0.76, pillW, pillH, "LIQUID GLASS GLSL \xB7 60 FPS", {
  ior: 1.48,
  chroma: 0.015,
  blur: 1.25,
  rimGlow: 0.92,
  tint: "rgba(255,255,255,0.14)",
  sweep: (p * 1.4 + 0.35) % 1,
  fontSize: 27 * S
});

// Editorial Glass Caption
ui.captions(ctx, [
  { start: 0.4, end: 3.4, text: "Refraksi optik kaca WebGL2 real-time." },
  { start: 3.6, end: 6.7, text: "Chromatic aberration & tipografi editorial offline." }
], t, { preset: "editorial_glass", accent, yRatio: 0.89 });

// Post-FX Bloom, Film Grain & Optical Vignette
fx.shader.postFx(ctx, { bloom: 0.26, vignette: 0.26, grain: 0.024, aberration: 0.002 });`
  },
  {
    "id": "PIXAR_GARDEN_3D",
    "title": "3D Pixar Garden Story",
    "versionTag": "v2.0",
    "schemaVersion": 11,
    "durationSeconds": 15,
    "script": '/*<studio-meta>\n{\n  "schemaVersion": 11,\n  "title": "3D Pixar Garden Story",\n  "defaultDurationSeconds": 15,\n  "seed": 101,\n  "props": [\n    {"key":"brand","label":"Brand","type":"text","default":"Seflorner"},\n    {"key":"roseColor","label":"Warna Mawar","type":"color","default":"#DF2045"},\n    {"key":"overallColor","label":"Warna Baju","type":"color","default":"#1B8A4B"}\n  ],\n  "audio": {\n    "ambience": "lofi_garden",\n    "ambienceVolume": 0.16,\n    "cues": [\n      {"p": 0.01, "sfx": "swoosh_soft", "gain": 0.48},\n      {"p": 0.05, "sfx": "kalimba_note", "gain": 0.54, "pitch": 1.0},\n      {"p": 0.34, "sfx": "air_whoosh", "gain": 0.52},\n      {"p": 0.42, "sfx": "water_drop", "gain": 0.56, "pitch": 1.0},\n      {"p": 0.52, "sfx": "water_drop", "gain": 0.52, "pitch": 1.16},\n      {"p": 0.67, "sfx": "glass_slide", "gain": 0.54},\n      {"p": 0.74, "sfx": "kalimba_note", "gain": 0.56, "pitch": 1.25},\n      {"p": 0.86, "sfx": "crystal_bloom", "gain": 0.60}\n    ]\n  }\n}\n</studio-meta>*/\n\nconst roseCol = String(P.roseColor || "#DF2045");\nconst overallCol = String(P.overallColor || "#1B8A4B");\nconst pad = Math.min(W, H) * 0.068;\nconst innerW = W - pad * 2;\nconst isWide = W > H * 1.15;\n\n// 3-Act Storytelling Timing with Smooth Pose Morphing!\nconst act = p < 0.34 ? 0 : (p < 0.68 ? 1 : 2);\nconst b01 = ui.seg(p, 0.30, 0.38);\nconst b12 = ui.seg(p, 0.64, 0.72);\nconst poseFrom = p < 0.50 ? "wave" : "pour";\nconst poseTo = p < 0.50 ? "pour" : "joy";\nconst poseBlend = p < 0.50 ? b01 : b12;\n\nconst sc = g3d.scene({\n  fov: 0.62,\n  ambient: 0.28,\n  keyDir: [0.62, 0.72, 0.42],\n  keyColor: "#FFEBD0",\n  fillColor: "#8CC4FF",\n  shadowColor: "#2C425E",\n  shadows: true,\n  shadowExtent: 4.2\n});\nsc.sky("golden_hour");\nsc.post({\n  bloom: 0.34,\n  bloomThreshold: 0.74,\n  godRays: 0.24,\n  dofFocus: isWide ? 5.6 : 6.6,\n  dofAperture: 0.26,\n  lut: "pixar_warm",\n  vibrancy: 1.18,\n  vignette: 0.22\n});\n\n// Warm Sunlight Point Fill + Magic Bloom Light near the Flower!\nconst bloomP = ease.apple(ui.seg(p, 0.60, 0.90));\nsc.pointLight([0.72, 1.35, 0.25], "#FFE08A", 0.45 + bloomP * 1.35, 3.8);\nsc.pointLight([-1.2, 1.8, 1.4], "#FFCFA0", 0.75, 5.2);\n\nconst distK = isWide ? 1.0 : 1.24;\nsc.cameraRig(p, [\n  { p: 0.00, az: -0.38, elev: 0.20, dist: 6.2 * distK, target: [-0.05, 0.68, 0.0] },\n  { p: 0.30, az:  0.12, elev: 0.22, dist: 5.8 * distK, target: [ 0.02, 0.66, 0.0] },\n  { p: 0.38, az:  0.34, elev: 0.27, dist: 5.0 * distK, target: [ 0.16, 0.62, 0.06] },\n  { p: 0.64, az:  0.66, elev: 0.30, dist: 4.9 * distK, target: [ 0.18, 0.64, 0.06] },\n  { p: 0.72, az: -0.22, elev: 0.21, dist: 5.6 * distK, target: [ 0.06, 0.76, 0.0] },\n  { p: 1.00, az:  0.76, elev: 0.26, dist: 5.4 * distK, target: [ 0.06, 0.80, 0.0] }\n]);\n\n// Sculpted Garden Hill + Distant Trees + Soft 3D Clouds\nconst island = sc.node({ pos: [0, 0, 0] });\nisland.lathe([\n  [0.0, -1.25], [1.25, -0.82], [2.45, -0.24], [2.58, -0.05], [2.52, 0.0], [0.0, 0.0]\n], [0, 0, 0], [0, 0, 0], { color: "#6E4732", color2: "#288E46", material: "clay", roughness: 0.78 }, 36);\nisland.scatter("grass", { count: 28, radius: 2.25, minRadius: 1.05, scale: 0.95 });\nisland.scatter("wildflowers", { count: 14, radius: 2.20, minRadius: 1.15, scale: 0.9 });\nisland.scatter("pebbles", { count: 10, radius: 2.15, minRadius: 1.10 });\nisland.tree([-1.85, -0.02, -1.25], { scale: 0.95, leafColor: "#1E8449", leafColor2: "#62DA86" });\nisland.tree([ 1.95, -0.02, -1.45], { scale: 0.80, leafColor: "#248E4E", leafColor2: "#72E294" });\nsc.cloud([-2.4 + Math.sin(t * 0.2) * 0.3, 3.6, -5.2], { scale: 1.25, color: "#FFE8CF" });\nsc.cloud([ 2.6 + Math.cos(t * 0.18) * 0.25, 3.2, -6.0], { scale: 1.05, color: "#FFEBD6" });\n\n// 2-Bone Expressive Botanist with Automatic headLookAt, Smooth Pose Blend & Lip-Sync!\nconst potPos = [0.70, 0.55, -0.04];\nconst lookTarget = act === 1 ? potPos : (act === 2 ? [0.70, 1.18, -0.04] : [0.2, 1.1, 3.5]);\nconst charYaw = ui.lerp(0.32, 0.92, b01) - b12 * 0.46;\nconst hero = g3d.character(island, {\n  pos: [-0.72, 0, 0.16],\n  rot: [0, charYaw, 0],\n  scale: 0.96,\n  poseFrom: poseFrom,\n  poseTo: poseTo,\n  blend: poseBlend,\n  headLookAt: lookTarget,\n  expression: act === 2 ? "joy" : (act === 1 ? "focus" : "smile"),\n  talk: (t > 0.4 && t < 4.4) || (t > 5.4 && t < 9.6) || (t > 10.6 && t < 14.2),\n  overallColor: overallCol,\n  apron: true,\n  material: "clay"\n});\n\n// Watering Can gripped physically in Right Hand Socket during Act 2 + Parabolic 3D Water Stream!\nif (p > 0.32 && p < 0.70) {\n  const canA = ease.snap(ui.seg(p, 0.32, 0.38)) * (1 - ease.snap(ui.seg(p, 0.65, 0.70)));\n  const canGrip = hero.rightHand.node({ pos: [0.02, -0.05, 0.18], rot: [0.95, 0.0, 0.0], scale: Math.max(0.01, canA) });\n  canGrip.cylinder([0, 0, 0], 0.15, 0.14, 0.27, [0, 0, 0], { color: "#1C8CD8", color2: "#58C8FF", material: "brushed_metal", metalness: 0.35, roughness: 0.24 }, 24);\n  canGrip.torus([0, 0.02, -0.14], 0.095, 0.020, [0, Math.PI * 0.5, 0], { color: "#1C8CD8", roughness: 0.28 }, 18, 8);\n  canGrip.cylinder([0, 0.11, 0.21], 0.024, 0.042, 0.30, [0.95, 0, 0], { color: "#1C8CD8", roughness: 0.28 }, 14);\n  canGrip.sphere([0, 0.21, 0.34], 0.052, { color: "#F5C242", material: "brushed_metal", metalness: 0.78 }, 14);\n  if (p > 0.39 && p < 0.64) {\n    sc.fx3d("water_stream", { from: [0.02, 0.74, 0.24], to: [0.68, 0.54, -0.04], count: 14, arc: 0.16 });\n  }\n}\n\n// Terracotta Pot & Growing Sculpted 3D Rose\nconst potNode = island.node({ pos: [0.70, 0, -0.04] });\npotNode.shadow([0, 0.005, 0], 0.56, 0.56, 0.38);\npotNode.lathe([\n  [0.0, 0.0], [0.34, 0.0], [0.44, 0.44], [0.50, 0.46],\n  [0.50, 0.56], [0.42, 0.56], [0.40, 0.49], [0.0, 0.50]\n], [0, 0, 0], [0, 0, 0], { color: "#9C3B1E", color2: "#DF6238", material: "terracotta" }, 34);\npotNode.ellipsoid([0, 0.50, 0], [0.39, 0.048, 0.39], [0, 0, 0], { color: "#362016", material: "clay", roughness: 0.92 }, 20);\n\nconst growP = ui.lerp(0.32, 1.0, ease.apple(ui.seg(p, 0.36, 0.76)));\npotNode.flower("rose", [0, 0.48, 0], { grow: growP, bloom: bloomP, color: roseCol, color2: "#FF88A4", stemHeight: 0.78 });\n\n// 3D Atmospheric Fireflies, Floating Dust & Magic Growth Swirl\nsc.fx3d("dust", { count: 18, radius: 2.8, color: "#FFE8B6" });\nsc.fx3d("fireflies", { count: 14, radius: 2.4, center: [0.2, 1.0, 0], color: "#FFD86B" });\nif (act === 2) sc.fx3d("magic_swirl", { center: [0.70, 0.55, -0.04], radius: 0.65, height: 1.25, color: "#FFD166" });\n\nsc.render(ctx);\n\n// 3D-Tracked Callout Pin locking directly onto the Blooming Rose in Act 3!\nif (p > 0.72) {\n  const roseScreen = sc.project([0.70, 1.32, -0.04]);\n  ui.drawCallout(ctx, roseScreen, "Mekar Penuh!", "100% VITALITAS", {\n    dx: -35, dy: -165, color: roseCol, light: true, prog: ui.seg(p, 0.72, 0.84)\n  });\n}\n\n// Kinetic Reels-Style Subtitles synchronized to character lip-sync!\nfx.captions(ctx, [\n  { start: 0.3,  end: 4.8,  text: "Halo! Yuk rawat satu tunas mawar kecil hari ini." },\n  { start: 5.2,  end: 10.0, text: "Siram lembut pagi hari biar akarnya makin kuat." },\n  { start: 10.4, end: 14.8, text: "Rawat dengan sabar, mekarnya bikin hati bahagia!" }\n], t, { y: H * 0.86, size: Math.round((isWide ? 34 : 38) * S), light: true, accent: overallCol });\n\nui.drawPill(ctx, pad, pad, String(P.brand || "Seflorner").toUpperCase() + " \xB7 3D CINEMA", "rgba(255,255,255,0.72)", "#122018", Math.max(11, Math.round(19 * S)));\nui.drawProgressBar(ctx, pad, H - pad - 8 * S, innerW, 8 * S, p, overallCol, "rgba(20,32,24,0.16)");'
  },
  {
    "id": "ANIME_CEL_3D",
    "title": "3D Anime Cel-Shaded Showcase",
    "versionTag": "v2.0",
    "schemaVersion": 11,
    "durationSeconds": 10,
    "script": '/*<studio-meta>\n{\n  "schemaVersion": 11,\n  "title": "3D Anime Cel-Shaded Showcase",\n  "defaultDurationSeconds": 10,\n  "seed": 112,\n  "props": [\n    {"key":"brand","label":"Brand","type":"text","default":"Seflorner"},\n    {"key":"title","label":"Judul Anime","type":"text","default":"MUSIM SEMI"},\n    {"key":"accent","label":"Warna Sakura","type":"color","default":"#FF6E9C"}\n  ],\n  "audio": {\n    "ambience": "botanical_air",\n    "ambienceVolume": 0.16,\n    "cues": [\n      {"p": 0.01, "sfx": "air_whoosh", "gain": 0.52},\n      {"p": 0.12, "sfx": "kalimba_note", "gain": 0.52, "pitch": 1.05},\n      {"p": 0.48, "sfx": "swoosh_soft", "gain": 0.50},\n      {"p": 0.82, "sfx": "crystal_bloom", "gain": 0.56}\n    ]\n  }\n}\n</studio-meta>*/\n\nconst accent = String(P.accent || "#FF6E9C");\nconst pad = Math.min(W, H) * 0.068;\nconst innerW = W - pad * 2;\nconst isWide = W > H * 1.15;\n\nconst sc = g3d.scene({\n  fov: 0.64,\n  ambient: 0.34,\n  keyDir: [0.52, 0.82, 0.44],\n  keyColor: "#FFFDF5",\n  fillColor: "#B0DEFF",\n  shadowColor: "#3D6A96",\n  shadows: true,\n  shadowExtent: 4.8\n});\nsc.sky("ghibli_sky");\nsc.post({ bloom: 0.24, bloomThreshold: 0.82, godRays: 0.16, lut: "ghibli_daylight", vibrancy: 1.24, vignette: 0.12 });\n\nconst distK = isWide ? 1.0 : 1.25;\nsc.cameraRig(p, [\n  { p: 0.00, az: -0.45, elev: 0.14, dist: 6.4 * distK, target: [0, 0.95, 0] },\n  { p: 0.50, az:  0.22, elev: 0.22, dist: 5.4 * distK, target: [0.1, 1.0, 0] },\n  { p: 1.00, az:  0.88, elev: 0.18, dist: 5.9 * distK, target: [0, 0.95, 0] }\n]);\n\n// Rolling Anime Meadow Hill\nsc.terrain({\n  width: 11, depth: 11, segs: 26,\n  heightFn: (x, z) => Math.cos(x * 0.45) * Math.cos(z * 0.45) * 0.42 - 0.38,\n  mat: { color: "#2DA856", color2: "#6CE084", material: "toon", castShadow: false }\n});\n\n// Cel-Shaded Sakura Tree with Ink Outline!\nconst treeNode = sc.node({ pos: [0.95, -0.04, -0.65] });\ntreeNode.shadow([0, 0.04, 0], 1.15, 1.15, 0.28);\ntreeNode.tube([[0, 0, 0], [0.06, 0.9, 0.04], [-0.04, 1.85, 0]], 0.20, 0.10, { color: "#6E4432", material: "toon", outline: 0.024 }, 14);\nconst crown = treeNode.node({ pos: [-0.04, 1.95, 0], rot: [0, 0, Math.sin(t * 1.5) * 0.04] });\nconst sakMat = { color: "#FF8CB4", color2: "#FFD6E6", material: "toon", outline: 0.026, rim: 0.6 };\ncrown.ellipsoid([0, 0.15, 0], [0.95, 0.68, 0.88], [0, 0, 0], sakMat, 22);\ncrown.ellipsoid([0.65, -0.08, 0.25], [0.62, 0.48, 0.56], [0, 0, 0], sakMat, 18);\ncrown.ellipsoid([-0.68, -0.04, -0.20], [0.66, 0.50, 0.58], [0, 0, 0], sakMat, 18);\ncrown.ellipsoid([0.08, 0.58, -0.15], [0.55, 0.44, 0.52], [0, 0, 0], sakMat, 18);\n\n// Fluffy Ghibli Clouds drifting across the 3D Sky\nsc.cloud([-2.6 + p * 0.9, 3.8, -5.2], { scale: 1.4, mat: { color: "#E6F4FF", color2: "#FFFFFF", material: "toon", castShadow: false } });\nsc.cloud([ 2.4 - p * 0.7, 3.3, -6.2], { scale: 1.15, mat: { color: "#E6F4FF", color2: "#FFFFFF", material: "toon", castShadow: false } });\n\n// Anime Cel-Shaded Character with Ink Outlines waving under the Sakura Tree!\ng3d.character(sc, {\n  pos: [-0.62, 0.0, 0.35],\n  rot: [0, 0.35, 0],\n  scale: 1.0,\n  poseFrom: "wave",\n  poseTo: "joy",\n  blend: ui.seg(p, 0.55, 0.72),\n  expression: p > 0.55 ? "joy" : "wink",\n  hairStyle: "bob",\n  hairColor: "#242B3D",\n  shirtColor: "#FFFFFF",\n  overallColor: "#2B78E4",\n  material: "toon",\n  outline: 0.024,\n  glasses: true\n});\n\nsc.scatter("wildflowers", { count: 18, radius: 2.9, minRadius: 1.05, scale: 1.0 });\nsc.fx3d("petals", { count: 28, radius: 3.4, color: accent });\nsc.render(ctx);\n\n// Editorial Display Title + Brand Pill\nconst topY = pad + 18 * S;\nui.drawPill(ctx, pad, topY, "CEL-SHADED 3D \xB7 INK OUTLINE", "rgba(255,255,255,0.82)", "#182436", Math.max(11, Math.round(19 * S)));\nui.drawDisplayText(ctx, String(P.title || "MUSIM SEMI"), pad, topY + 62 * S, innerW, {\n  size: Math.round((isWide ? 74 : 92) * S),\n  color: "#FFFFFF",\n  stroke: "#1B283C",\n  strokeWidth: 7 * S,\n  shadow: "rgba(27,40,60,0.28)"\n});\nfx.captions(ctx, [\n  { start: 0.4, end: 4.8, text: "Gaya 3D Anime cel-shading langsung dari GPU HP." },\n  { start: 5.2, end: 9.7, text: "Lengkap dengan ink outline, langit 3D & kelopak sakura!" }\n], t, { y: H * 0.87, size: Math.round(36 * S), light: true, accent: accent });\nui.drawProgressBar(ctx, pad, H - pad - 8 * S, innerW, 8 * S, p, accent, "rgba(255,255,255,0.35)");'
  },
  {
    "id": "PLANT_VS_PEST_3D",
    "title": "3D Plant vs Pest Story",
    "versionTag": "v2.0",
    "schemaVersion": 11,
    "durationSeconds": 15,
    "script": '/*<studio-meta>\n{\n  "schemaVersion": 11,\n  "title": "3D Plant vs Pest Story",\n  "defaultDurationSeconds": 15,\n  "seed": 124,\n  "props": [\n    {"key":"brand","label":"Brand","type":"text","default":"Seflorner"},\n    {"key":"accent","label":"Warna Aksen","type":"color","default":"#23B85A"}\n  ],\n  "audio": {\n    "ambience": "documentary_pulse",\n    "ambienceVolume": 0.16,\n    "cues": [\n      {"p": 0.01, "sfx": "air_whoosh", "gain": 0.52},\n      {"p": 0.14, "sfx": "taptic_thock", "gain": 0.50, "pitch": 1.0},\n      {"p": 0.36, "sfx": "whip", "gain": 0.54},\n      {"p": 0.44, "sfx": "water_drop", "gain": 0.56, "pitch": 1.06},\n      {"p": 0.54, "sfx": "water_drop", "gain": 0.52, "pitch": 1.18},\n      {"p": 0.68, "sfx": "glass_slide", "gain": 0.54},\n      {"p": 0.84, "sfx": "crystal_bloom", "gain": 0.58}\n    ]\n  }\n}\n</studio-meta>*/\n\nconst accent = String(P.accent || "#23B85A");\nconst pad = Math.min(W, H) * 0.068;\nconst innerW = W - pad * 2;\nconst isWide = W > H * 1.15;\n\nconst act = p < 0.35 ? 0 : (p < 0.68 ? 1 : 2);\nconst sc = g3d.scene({\n  fov: 0.62,\n  ambient: 0.30,\n  keyDir: [0.55, 0.84, 0.46],\n  keyColor: "#FFF5E4",\n  fillColor: "#9ED0FF",\n  shadowColor: "#263D30",\n  shadows: true,\n  shadowExtent: 4.0\n});\nsc.sky("soft_daylight");\nsc.post({ bloom: 0.28, bloomThreshold: 0.78, dofFocus: isWide ? 5.2 : 6.4, dofAperture: 0.24, lut: "botanical_film", vibrancy: 1.22, vignette: 0.18 });\nsc.pointLight([0, 1.6, 1.2], "#FFEAA8", 0.65, 4.5);\n\nconst distK = isWide ? 1.0 : 1.26;\nsc.cameraRig(p, [\n  { p: 0.00, az: -0.30, elev: 0.22, dist: 5.6 * distK, target: [ 0.05, 0.55, 0] },\n  { p: 0.32, az:  0.20, elev: 0.24, dist: 5.0 * distK, target: [ 0.25, 0.50, 0] },\n  { p: 0.40, az:  0.42, elev: 0.26, dist: 4.8 * distK, target: [ 0.10, 0.55, 0] },\n  { p: 0.66, az: -0.15, elev: 0.24, dist: 5.2 * distK, target: [ 0.00, 0.58, 0] },\n  { p: 1.00, az:  0.65, elev: 0.26, dist: 5.4 * distK, target: [-0.25, 0.62, 0] }\n]);\n\n// Garden Table Platform\nconst stage = sc.node({ pos: [0, 0, 0] });\nstage.cylinder([0, -0.24, 0], 2.55, 2.65, 0.48, [0, 0, 0], { color: "#7C5234", color2: "#B68256", material: "wood" }, 40);\nstage.scatter("pebbles", { count: 10, radius: 2.2, minRadius: 1.25 });\n\n// Living Chili Plant Mascot on Left\ng3d.creature(stage, "plant_buddy", {\n  pos: [-0.62, 0, 0.08],\n  rot: [0, 0.35, 0],\n  scale: 1.12,\n  flowerType: "chili_plant",\n  hop: act === 2 ? 0.14 : 0.04\n});\n\n// Expressive Pest Caterpillar on Right \u2014 retreats in Act 2 & vanishes in Act 3!\nconst retreatU = ease.apple(ui.seg(p, 0.52, 0.74));\nif (retreatU < 0.96) {\n  const pestX = ui.lerp(0.68, 2.35, retreatU);\n  g3d.creature(stage, "caterpillar", {\n    pos: [pestX, 0, 0.12],\n    rot: [0, act === 0 ? -0.95 : 1.15, 0],\n    scale: (1 - retreatU * 0.4) * 0.95,\n    expression: act >= 1 ? "scared" : "smile",\n    speed: act >= 1 ? 11.0 : 4.5\n  });\n}\n\n// Botanical Organic Spray Bottle enters in Act 2 and sprays parabolic mist!\nif (p > 0.34 && p < 0.70) {\n  const spIn = ease.outBack(ui.seg(p, 0.34, 0.42)) * (1 - ease.snap(ui.seg(p, 0.64, 0.70)));\n  const lblTex = g3d.texture((c2, tw, th) => {\n    c2.fillStyle = "#F6F8F4"; c2.fillRect(0, 0, tw, th);\n    c2.fillStyle = "#1E8E4E"; c2.fillRect(0, 0, tw, th * 0.28);\n    c2.fillStyle = "#FFFFFF"; c2.font = "800 54px sans-serif"; c2.textAlign = "center";\n    c2.fillText("BIO SPRAY", tw * 0.5, th * 0.19);\n    c2.fillStyle = "#14241A"; c2.font = "700 42px sans-serif";\n    c2.fillText("100% ALAMI", tw * 0.5, th * 0.58);\n  }, 256);\n  stage.bottle3D([0.0, 0.55 + Math.sin(t * 5) * 0.04, 0.85], [0.1, 0.20, -0.35], {\n    scale: 0.48 * Math.max(0.01, spIn), color: "#1B8E4E", color2: "#4CE088", label: lblTex\n  });\n  if (p > 0.42 && p < 0.62) {\n    sc.fx3d("water_stream", { from: [0.18, 1.18, 0.62], to: [0.82, 0.32, 0.12], count: 16, arc: 0.10, color: "#80E8FF" });\n  }\n}\n\nif (act === 2) sc.fx3d("magic_swirl", { center: [-0.62, 0.45, 0.08], radius: 0.72, height: 1.45, color: "#5CE1A8" });\nsc.render(ctx);\n\n// 3D-Tracked Fact Callouts anchored directly onto the 3D creatures!\nif (p > 0.08 && p < 0.35) {\n  const pestPt = sc.project([0.68, 0.48, 0.12]);\n  ui.drawCallout(ctx, pestPt, "Hama Pengganggu", "PENYERANG DAUN MUDA", { dx: -165, dy: -130, color: "#E53935", light: true, prog: ui.seg(p, 0.08, 0.18) });\n}\nif (p > 0.72) {\n  const plantPt = sc.project([-0.62, 1.18, 0.08]);\n  ui.drawCallout(ctx, plantPt, "Cabai Sehat!", "BEBAS HAMA \xB7 SIAP PANEN", { dx: 135, dy: -115, color: accent, light: true, prog: ui.seg(p, 0.72, 0.84) });\n}\n\nfx.captions(ctx, [\n  { start: 0.3,  end: 4.9,  text: "Awas! Hama ulat dan kutu daun suka menyerang pucuk cabai." },\n  { start: 5.3,  end: 10.1, text: "Semprot larutan nabati organik secara rutin tiap sore." },\n  { start: 10.5, end: 14.8, text: "Hama kabur, tanaman cabai kembali subur berbuah lebat!" }\n], t, { y: H * 0.87, size: Math.round((isWide ? 34 : 38) * S), light: true, accent: accent });\n\nui.drawPill(ctx, pad, pad, String(P.brand || "Seflorner").toUpperCase() + " \xB7 PLANT HACKS 3D", "rgba(255,255,255,0.78)", "#122018", Math.max(11, Math.round(19 * S)));\nui.drawProgressBar(ctx, pad, H - pad - 8 * S, innerW, 8 * S, p, accent, "rgba(20,32,24,0.16)");'
  },
  {
    "id": "APPLE_HARDWARE_3D",
    "title": "3D Apple Hardware + Live Screen",
    "versionTag": "v2.0",
    "schemaVersion": 11,
    "durationSeconds": 10,
    "script": '/*<studio-meta>\n{\n  "schemaVersion": 11,\n  "title": "3D Apple Hardware + Live Screen",\n  "defaultDurationSeconds": 10,\n  "seed": 135,\n  "props": [\n    {"key":"brand","label":"Brand","type":"text","default":"STUDIO PRO"},\n    {"key":"accent","label":"Warna Aksen","type":"color","default":"#4AA3FF"}\n  ],\n  "audio": {\n    "ambience": "keynote_pulse",\n    "ambienceVolume": 0.16,\n    "cues": [\n      {"p": 0.01, "sfx": "air_whoosh", "gain": 0.54},\n      {"p": 0.16, "sfx": "taptic_thock", "gain": 0.50, "pitch": 1.0},\n      {"p": 0.45, "sfx": "glass_tap", "gain": 0.48, "pitch": 1.10},\n      {"p": 0.82, "sfx": "crystal_bloom", "gain": 0.58}\n    ]\n  }\n}\n</studio-meta>*/\n\nconst accent = String(P.accent || "#4AA3FF");\nconst pad = Math.min(W, H) * 0.068;\nconst innerW = W - pad * 2;\nconst isWide = W > H * 1.15;\n\n// Live Animated 2D UI Texture rendered dynamically onto the 3D iPhone Screen!\nconst liveScreen = g3d.texture((c2, tw, th) => {\n  const g = c2.createLinearGradient(0, 0, tw, th);\n  g.addColorStop(0, "#09101E"); g.addColorStop(1, "#122645");\n  c2.fillStyle = g; c2.fillRect(0, 0, tw, th);\n  // Dynamic Glowing Wave Ring inside screen\n  const rg = c2.createRadialGradient(tw * 0.5, th * 0.42, 10, tw * 0.5, th * 0.42, tw * 0.42);\n  rg.addColorStop(0, accent); rg.addColorStop(1, "rgba(0,0,0,0)");\n  c2.globalAlpha = 0.42; c2.fillStyle = rg; c2.fillRect(0, 0, tw, th); c2.globalAlpha = 1;\n  c2.strokeStyle = "#FFFFFF"; c2.lineWidth = 14; c2.lineCap = "round";\n  c2.beginPath(); c2.arc(tw * 0.5, th * 0.42, tw * 0.24, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ease.apple(p)); c2.stroke();\n  c2.fillStyle = "#FFFFFF"; c2.font = "800 72px sans-serif"; c2.textAlign = "center"; c2.textBaseline = "middle";\n  c2.fillText(Math.round(ease.apple(p) * 100) + "%", tw * 0.5, th * 0.42);\n  c2.fillStyle = "rgba(220,235,255,0.85)"; c2.font = "700 32px monospace";\n  c2.fillText("GPU RENDER 4K", tw * 0.5, th * 0.72);\n  c2.fillStyle = "rgba(255,255,255,0.16)";\n  c2.fillRect(tw * 0.14, th * 0.80, tw * 0.72, 16);\n  c2.fillStyle = accent;\n  c2.fillRect(tw * 0.14, th * 0.80, tw * 0.72 * p, 16);\n}, 512);\n\nconst sc = g3d.scene({\n  fov: 0.60,\n  ambient: 0.30,\n  keyDir: [0.65, 0.75, 0.55],\n  keyColor: "#FFFFFF",\n  fillColor: "#8CC4FF",\n  shadows: true,\n  shadowExtent: 4.5\n});\nsc.sky("studio_cyc");\nsc.post({ bloom: 0.36, bloomThreshold: 0.72, lut: "apple_studio", vibrancy: 1.16, chromatic: 0.25, vignette: 0.28 });\nsc.pointLight([1.8, 1.4, 2.0], accent, 1.4, 6.0);\nsc.pointLight([-2.0, 0.8, 1.5], "#FFFFFF", 0.9, 5.5);\n\nconst distK = isWide ? 1.0 : 1.28;\nsc.cameraRig(p, [\n  { p: 0.00, az: -0.62, elev: 0.16, dist: 5.8 * distK, target: [0, 0.2, 0] },\n  { p: 0.45, az:  0.38, elev: 0.12, dist: 4.8 * distK, target: [0, 0.2, 0] },\n  { p: 0.78, az: -0.42, elev: 0.24, dist: 5.4 * distK, target: [0, 0.15, 0] },\n  { p: 1.00, az:  0.15, elev: 0.10, dist: 5.0 * distK, target: [0, 0.2, 0] }\n]);\n\n// Floating Brushed Titanium iPhone 3D + Live Animated Screen + Holographic Orbit Ring\nconst floatY = Math.sin(t * 1.8) * 0.10;\nconst introS = spring({ frame, fps, config: { damping: 15, stiffness: 115 } });\nsc.phone3D([0, 0.22 + floatY, 0], [0.06 * Math.sin(t), 0, 0.04 * Math.cos(t)], {\n  scale: 0.95 * ui.clamp(introS, 0.1, 1.04),\n  frameColor: "#9BA5B5",\n  screen: liveScreen\n});\nsc.torus([0, 0.22 + floatY, 0], 1.78, 0.025, [0.58 + t * 0.3, t * 0.4, 0.2], {\n  color: "#E8F0FA", material: "hologram", roughness: 0.10, rim: 0.9\n}, 48, 14);\nsc.text3D(String(P.brand || "STUDIO"), [0, -1.32, 0.2], [-0.15, 0, 0], {\n  size: isWide ? 0.36 : 0.24, color: "#E8F0FA", color2: accent, material: "brushed_metal"\n});\nsc.fx3d("dust", { count: 16, radius: 3.0, color: accent });\nsc.render(ctx);\n\n// 3D-Tracked Apple Keynote Hardware Callouts!\nif (p > 0.14 && p < 0.60) {\n  const topEdge = sc.project([0.55, 1.15 + floatY, 0.05]);\n  ui.drawCallout(ctx, topEdge, "Brushed Titanium", "PBR METAL + HDRI", { dx: 60, dy: -135, color: accent, light: false, prog: ui.seg(p, 0.14, 0.26) });\n}\nif (p > 0.42 && p < 0.88) {\n  const screenCtr = sc.project([-0.45, 0.15 + floatY, 0.08]);\n  ui.drawCallout(ctx, screenCtr, "Live 2D\u21923D Screen", "60FPS CANVAS TEXTURE", { dx: -155, dy: 95, color: "#5CE1A8", light: false, prog: ui.seg(p, 0.42, 0.56) });\n}\n\nui.drawPill(ctx, pad, pad, "APPLE KEYNOTE 3D ENGINE \xB7 V1.1", "rgba(255,255,255,0.12)", "#F5F8FC", Math.max(11, Math.round(19 * S)));\nui.drawProgressBar(ctx, pad, H - pad - 8 * S, innerW, 8 * S, p, accent, "rgba(255,255,255,0.16)");'
  },
  {
    "id": "LIQUID_GLASS_SHADER",
    "title": "3D Liquid Glass Raymarch Shader",
    "versionTag": "v2.0",
    "schemaVersion": 11,
    "durationSeconds": 10,
    "script": '/*<studio-meta>\n{\n  "schemaVersion": 11,\n  "title": "3D Liquid Glass Raymarch Shader",\n  "defaultDurationSeconds": 10,\n  "seed": 144,\n  "props": [\n    {"key":"title","label":"Judul","type":"text","default":"LIQUID GLASS"},\n    {"key":"subtitle","label":"Subjudul","type":"text","default":"REAL-TIME GPU RAYMARCHING"},\n    {"key":"accent","label":"Warna Bias","type":"color","default":"#4AA3FF"}\n  ],\n  "audio": {\n    "ambience": "ios_glass_chimes",\n    "ambienceVolume": 0.18,\n    "cues": [\n      {"p": 0.01, "sfx": "liquid_morph", "gain": 0.54},\n      {"p": 0.30, "sfx": "glass_tap", "gain": 0.46, "pitch": 1.05},\n      {"p": 0.60, "sfx": "glass_shimmer", "gain": 0.48},\n      {"p": 0.85, "sfx": "crystal_bloom", "gain": 0.56}\n    ]\n  }\n}\n</studio-meta>*/\n\nconst accent = String(P.accent || "#4AA3FF");\nconst pad = Math.min(W, H) * 0.068;\nconst innerW = W - pad * 2;\n\nconst glsl = [\n  "uniform vec3 uAccent;",\n  "float mapScene(vec3 p) {",\n  "  vec3 q = p;",\n  "  q.xz *= rot2(uTime * 0.45);",\n  "  q.xy *= rot2(uTime * 0.28);",\n  "  float d1 = sdSphere(q - vec3(sin(uTime*1.2)*0.48, cos(uTime*0.9)*0.32, 0.0), 0.58);",\n  "  float d2 = sdSphere(q + vec3(cos(uTime*1.1)*0.52, sin(uTime*1.3)*0.38, sin(uTime)*0.25), 0.48);",\n  "  float d3 = sdTorus(q.xzy, vec2(0.88, 0.16));",\n  "  return smin(smin(d1, d2, 0.45), d3, 0.35);",\n  "}",\n  "vec3 calcNorm(vec3 p) {",\n  "  vec2 e = vec2(0.0025, 0.0);",\n  "  return normalize(vec3(",\n  "    mapScene(p+e.xyy)-mapScene(p-e.xyy),",\n  "    mapScene(p+e.yxy)-mapScene(p-e.yxy),",\n  "    mapScene(p+e.yyx)-mapScene(p-e.yyx)",\n  "  ));",\n  "}",\n  "vec4 renderShader(vec2 uv) {",\n  "  float aspect = uRes.x / max(1.0, uRes.y);",\n  "  vec3 ro = vec3(0.0, 0.0, aspect < 0.85 ? 4.4 : 3.2);",\n  "  vec3 rd = normalize(vec3(uv, -1.65));",\n  "  vec3 bg = mix(vec3(0.03, 0.05, 0.09), uAccent * 0.28, smoothstep(-0.6, 0.8, uv.y));",\n  "  bg += uAccent * 0.18 * exp(-length(uv - vec2(0.32, 0.25)) * 2.8);",\n  "  float dist = 0.0; bool hit = false;",\n  "  for (int i = 0; i < 64; i++) {",\n  "    vec3 p = ro + rd * dist;",\n  "    float d = mapScene(p);",\n  "    if (d < 0.002) { hit = true; break; }",\n  "    if (dist > 7.0) break;",\n  "    dist += d;",\n  "  }",\n  "  if (!hit) return vec4(bg, 1.0);",\n  "  vec3 p = ro + rd * dist;",\n  "  vec3 N = calcNorm(p);",\n  "  vec3 V = -rd;",\n  "  vec3 L = normalize(vec3(0.6, 0.8, 0.7));",\n  "  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);",\n  "  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 48.0);",\n  "  vec3 irid = cosPalette(fres * 0.85 + uTime * 0.15, vec3(0.55), vec3(0.45), vec3(1.0), vec3(0.0, 0.22, 0.45));",\n  "  vec3 refl = cosPalette(dot(reflect(rd, N), vec3(0.3, 0.7, 0.4)) * 0.5 + 0.5 + uTime * 0.12, vec3(0.28,0.34,0.46), vec3(0.35,0.42,0.52), vec3(1.0), vec3(0.05, 0.18, 0.36));",\n  "  vec3 col = mix(bg * 0.9 + refl * 0.85, irid, 0.32 + 0.58 * fres) + vec3(1.0) * spec * 1.55 + uAccent * fres * 0.72;",\n  "  col = col / (1.0 + col * 0.35);",\n  "  return vec4(clamp(col, 0.0, 1.0), 1.0);",\n  "}"\n].join("\\n");\n\ng3d.shader(ctx, glsl, { uAccent: accent });\nui.drawVignette(ctx, W, H, 0.32, false);\n\n// Floating Liquid Glass Editorial Overlay\nconst footH = 196 * S, footY = H - pad - footH - 24 * S;\nui.drawLiquidGlass(ctx, pad, footY, innerW, footH, 28 * S, { light: false, sweep: (p * 1.5) % 1 });\nui.drawDisplayText(ctx, String(P.title || "LIQUID GLASS"), pad + 32 * S, footY + 34 * S, innerW - 64 * S, {\n  size: Math.round(62 * S), gradient: ["#FFFFFF", accent]\n});\nfx.text.typewriter(ctx, String(P.subtitle || "REAL-TIME GPU RAYMARCHING"), pad + 32 * S, footY + 124 * S, Math.round(22 * S), "#CBE4FF", ui.seg(p, 0.10, 0.65), true);\nui.drawProgressBar(ctx, pad, H - pad - 8 * S, innerW, 8 * S, p, accent, "rgba(255,255,255,0.18)");'
  }
];
var FEATURE_DEMOS_V50 = [
  {
    "id": "swiss_editorial_safe",
    "category": "Layout & Tipografi",
    "title": "Swiss Editorial + Safe-Zone",
    "apiTag": "ui.safeRect + rm.fx",
    "purpose": "Menjaga tata letak headline, kartu data, dan CTA selalu berada di area aman 9:16 maupun 16:9 tanpa pernah terpotong tombol sosial media.",
    "snippet": 'const safe = ui.safeRect(W, H);\nctx.fillStyle = "#F6F7F9";\nctx.fillRect(0, 0, W, H);\nui.drawDisplayText(ctx, "STUDIO CRAFT", safe.x, safe.y + 40 * S, safe.w, {\n  size: 76 * S, color: "#0F172A", weight: "800"\n});',
    "demoScript": `/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Demo: Swiss Editorial Safe-Zone",
  "defaultDurationSeconds": 6,
  "seed": 501,
  "colorGrade": "none",
  "props": [
    { "key": "headline", "label": "Judul Utama", "type": "text", "default": "PRESISI TANPA NOISE" },
    { "key": "sub", "label": "Subjudul", "type": "text", "default": "Layout otomatis aman di Reels, Shorts, dan YouTube 16:9." },
    { "key": "accent", "label": "Warna Aksen", "type": "color", "default": "#2563EB" }
  ],
  "scenes": [
    { "id": "s1", "label": "Hero Editorial", "start": 0.0, "end": 3.0 },
    { "id": "s2", "label": "Metrik Presisi", "start": 3.0, "end": 6.0 }
  ],
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.28,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.14,
    "cues": [
      { "at": 0.2, "sfx": "editorial_paper_fold", "gain": 0.72 },
      { "at": 3.0, "sfx": "kinetic_split_slide", "gain": 0.78 },
      { "at": 4.4, "sfx": "apple_pay_chime", "gain": 0.65 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
const accent = P.accent || "#2563EB";

function drawSceneA(sc) {
  ctx.fillStyle = "#F6F7F9";
  ctx.fillRect(0, 0, W, H);
  ui.drawGrid(ctx, W, H, 96 * S, "rgba(15,23,42,0.045)");

  const kIn = rm.spring({ frame: sc.localFrame, fps, config: "apple" });
  const kCard = rm.spring({ frame: sc.localFrame, fps, delay: 8, config: "snappy" });

  // Header tag
  ctx.fillStyle = accent;
  ui.rrect(ctx, safe.x, safe.y, 210 * S * kIn, 42 * S, 10 * S);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 " + Math.round(20 * S) + "px 'JetBrains Mono', monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("STUDIO CRAFT 5.0", safe.x + 18 * S, safe.y + 21 * S);

  // Main Headline inside safe zone
  ctx.save();
  ctx.globalAlpha = clamp(kIn, 0, 1);
  ui.drawDisplayText(ctx, P.headline || "PRESISI TANPA NOISE", safe.x, safe.y + 76 * S + (1 - kIn) * 32 * S, safe.w, {
    size: 84 * S, color: "#0F172A", weight: "800", font: "'Plus Jakarta Sans', sans-serif"
  });
  ctx.restore();

  // Editorial card
  const cardY = safe.y + 240 * S;
  const cardH = Math.min(safe.h * 0.44, 420 * S);
  rm.drawTile(ctx, safe.x, cardY + (1 - kCard) * 44 * S, safe.w, cardH, {
    bg: "#FFFFFF",
    borderColor: "rgba(15,23,42,0.10)",
    radius: 26 * S,
    renderContent: (c, x, y, w, h) => {
      c.fillStyle = "#475569";
      c.font = "500 " + Math.round(28 * S) + "px 'Inter', sans-serif";
      const lines = ui.wrapText(c, P.sub || "Layout otomatis aman di semua rasio layar.", w - 64 * S);
      lines.forEach((ln, idx) => {
        c.fillText(ln, x + 32 * S, y + 48 * S + idx * 40 * S);
      });
      const barProg = ease.apple(clamp((sc.localTime - 0.5) / 1.4, 0, 1));
      ui.drawProgressBar(c, x + 32 * S, y + h - 72 * S, w - 64 * S, 16 * S, barProg, accent, "rgba(15,23,42,0.08)");
    }
  });
}

function drawSceneB(sc) {
  ctx.fillStyle = "#0B0D11";
  ctx.fillRect(0, 0, W, H);
  ui.drawGrid(ctx, W, H, 96 * S, "rgba(255,255,255,0.04)");

  const kIn = rm.spring({ frame: sc.localFrame, fps, config: "snappy" });
  ui.drawDisplayText(ctx, "100% PRESISI", safe.x, safe.y + 24 * S, safe.w, {
    size: 72 * S, color: "#F3F5F8", weight: "800", font: "'Plus Jakarta Sans', sans-serif"
  });

  const barY = safe.y + 180 * S;
  const barH = Math.min(safe.h * 0.48, 440 * S);
  fx.chart.bars(ctx, [
    { label: "2D", value: 0.96, color: accent },
    { label: "3D", value: 0.92, color: "#22C55E" },
    { label: "SFX", value: 1.0, color: "#F59E0B" }
  ], safe.x, barY, safe.w, barH, Math.max(0, frame - sc.localFrame), { light: false });

  ctx.save();
  ctx.globalAlpha = clamp(kIn, 0, 1);
  ctx.fillStyle = "#8B95A7";
  ctx.font = "600 " + Math.round(24 * S) + "px 'JetBrains Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText("SAFE AREA: " + safe.ratio + " \u2022 READY", safe.x, safe.bottom - 36 * S);
  ctx.restore();
}

rm.transitionSeries([
  { id: "s1", label: "Hero", durationInSeconds: 3.3, transition: "kineticSplit", transitionFrames: 16, transitionOpts: { accentColor: accent }, render: drawSceneA },
  { id: "s2", label: "Metrik", durationInSeconds: 3.3, render: drawSceneB }
]);`
  },
  {
    "id": "cam2d_director_demo",
    "category": "Kamera & Gerak",
    "title": "Kamera 2D Auto-Director",
    "apiTag": "cam2D.follow + rm.spring",
    "purpose": "Mengarahkan fokus kamera 2D ke objek berbeda dengan zoom dan panning mulus tanpa menulis matriks transform manual.",
    "snippet": "const focus = cam2D.follow(targetX, targetY, 1.35, ease.apple(p));\nctx.save();\ncam2D.apply(ctx, focus);\n// Gambar diagram / panggung di sini\nctx.restore();",
    "demoScript": `/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Demo: Kamera 2D Auto-Director",
  "defaultDurationSeconds": 6,
  "seed": 502,
  "colorGrade": "none",
  "props": [
    { "key": "zoomLevel", "label": "Kekuatan Zoom", "type": "range", "default": "1.55", "min": 1.1, "max": 2.2, "step": 0.05 }
  ],
  "audio": {
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.28,
    "cues": [
      { "at": 0.3, "sfx": "soft_ui_focus", "gain": 0.7 },
      { "at": 2.4, "sfx": "match_cut_whoosh", "gain": 0.75 },
      { "at": 4.4, "sfx": "haptic_confirm_double", "gain": 0.7 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
ctx.fillStyle = "#0E1218";
ctx.fillRect(0, 0, W, H);

const nodes = [
  { x: W * 0.28, y: H * 0.34, label: "INPUT", val: "01", col: "#3B82F6" },
  { x: W * 0.72, y: H * 0.50, label: "PROSES", val: "02", col: "#22C55E" },
  { x: W * 0.42, y: H * 0.68, label: "EXPORT", val: "03", col: "#F59E0B" }
];
const segIdx = p < 0.35 ? 0 : (p < 0.70 ? 1 : 2);
const nextIdx = Math.min(2, segIdx + 1);
const localU = segIdx === 0 ? ease.apple(p / 0.35) : (segIdx === 1 ? ease.apple((p - 0.35) / 0.35) : ease.apple((p - 0.70) / 0.30));
const fxX = lerp(nodes[segIdx].x, nodes[nextIdx].x, segIdx === 2 ? 0 : localU * 0.25);
const fxY = lerp(nodes[segIdx].y, nodes[nextIdx].y, segIdx === 2 ? 0 : localU * 0.25);
const zoomMax = Number(P.zoomLevel || 1.55);

const camState = cam2D.follow(fxX, fxY, lerp(1.05, zoomMax, Math.sin(p * Math.PI)), 0.85);
ctx.save();
cam2D.apply(ctx, camState);
ui.drawGrid(ctx, W, H, 72 * S, "rgba(255,255,255,0.05)");
ui.drawTrimPath(ctx, nodes.map((n) => [n.x, n.y]), clamp(p * 1.35, 0, 1), { color: "#3B82F6", width: 5 * S, dot: true });
nodes.forEach((n, idx) => {
  const active = idx === segIdx;
  const r = (active ? 68 : 54) * S;
  ctx.fillStyle = active ? n.col : "#1A202C";
  ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = n.col; ctx.lineWidth = 3 * S; ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 " + Math.round(30 * S) + "px 'JetBrains Mono', monospace";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(n.val, n.x, n.y - 8 * S);
  ctx.font = "700 " + Math.round(16 * S) + "px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(n.label, n.x, n.y + 22 * S);
});
ctx.restore();

// Fixed HUD outside camera transform
ui.comic.drawBadgeHeader(ctx, "CAM2D AUTO-DIRECTOR", { progress: clamp(t / 0.6, 0, 1), accent: "#3B82F6", tag: "NODE " + nodes[segIdx].val });`
  },
  {
    "id": "audio_react_physics",
    "category": "Audio & Fisika",
    "title": "Beat-Sync + Fisika Pantulan 2D",
    "apiTag": "audio.react + rm.beatSpring + phys2D",
    "purpose": "Menggerakkan visual dan partikel secara deterministik mengikuti beat BGM, suara VO, dan gravitasi pantulan.",
    "snippet": "const beatScale = rm.beatSpring(frame, { base: 1.0, intensity: 0.22 });\nconst vo = audio.react.vo(frame);\nconst bounceY = phys2D.bounceY(t, { height: 220 * S, restitution: 0.72 });",
    "demoScript": '/*<studio-meta>\n{\n  "schemaVersion": 50,\n  "title": "Demo: Beat-Sync & Fisika 2D",\n  "defaultDurationSeconds": 6,\n  "seed": 503,\n  "colorGrade": "none",\n  "props": [\n    { "key": "title", "label": "Judul", "type": "text", "default": "AUDIO + FISIKA" },\n    { "key": "accent", "label": "Warna Energi", "type": "color", "default": "#22C55E" }\n  ],\n  "audio": {\n    "bgmPreset": "upbeat_explainer_marimba",\n    "bgmVolume": 0.40,\n    "cues": [\n      { "at": 0.4, "sfx": "shutter_flash_snap", "gain": 0.75 },\n      { "at": 2.0, "sfx": "haptic_confirm_double", "gain": 0.7 },\n      { "at": 4.2, "sfx": "stinger_clean_resolve", "gain": 0.75 }\n    ]\n  }\n}\n</studio-meta>*/\nconst safe = ui.safeRect(W, H);\nconst accent = P.accent || "#22C55E";\nconst bgm = audio.react.bgm(frame);\nconst vo = audio.react.vo(frame);\nconst pulse = rm.beatSpring(frame, { base: 1.0, intensity: 0.24 });\n\nctx.fillStyle = "#0B0D11";\nctx.fillRect(0, 0, W, H);\nui.drawGrid(ctx, W, H, 84 * S, "rgba(255,255,255,0.035)");\n\n// Beat-reactive center ring\nconst cy = safe.cy - 40 * S;\nui.drawGlow(ctx, safe.cx, cy, 240 * S * pulse, accent, 0.35 + bgm.bass * 0.25);\nui.drawRing(ctx, safe.cx, cy, 132 * S * pulse, clamp(0.25 + bgm.rms * 0.75, 0.1, 1), accent, Math.round(bgm.bass * 100) + "%", "rgba(255,255,255,0.10)", "#F3F5F8", 14 * S);\n\n// Deterministic bouncing physics spheres\nconst floorY = safe.bottom - 140 * S;\nctx.strokeStyle = "rgba(255,255,255,0.14)";\nctx.lineWidth = 2 * S;\nctx.beginPath(); ctx.moveTo(safe.x, floorY); ctx.lineTo(safe.right, floorY); ctx.stroke();\n\nfor (let i = 0; i < 4; i++) {\n  const bx = lerp(safe.x + 80 * S, safe.right - 80 * S, i / 3);\n  const drop = phys2D.bounceY((t + i * 0.35) % 2.4, { height: 220 * S, gravity: 1500 * S, restitution: 0.68 });\n  const by = floorY - 26 * S - Math.max(0, drop.y);\n  ctx.fillStyle = i % 2 === 0 ? accent : "#3B82F6";\n  ctx.beginPath(); ctx.arc(bx, by, 24 * S, 0, Math.PI * 2); ctx.fill();\n}\n\nui.drawDisplayText(ctx, P.title || "AUDIO + FISIKA", safe.cx, safe.y + 24 * S, safe.w, {\n  size: 64 * S, align: "center", color: "#F3F5F8", weight: "800"\n});\nrm.drawWaveform(ctx, frame, [vo.rms, bgm.bass, bgm.mid, bgm.treble], { y: safe.bottom - 52 * S, color: accent, dark: true });'
  },
  {
    "id": "toon_3d_stage",
    "category": "3D Cinema (Three.js)",
    "title": "3D Toon Actor + Proyeksi HUD",
    "apiTag": "studio3D.createScene + sc.actor + ui.comic",
    "purpose": "Membangun panggung 3D cel-shaded offline lengkap dengan karakter ekspresif, kamera sinema, dan label 2D yang menempel akurat pada posisi 3D.",
    "snippet": 'const sc = studio3D.createScene({ mode: "toon", lightingPreset: "toon_day" });\nconst cat = sc.actor.addCat({ pos: [0, 0, 0], fur: "calico", mood: "happy", talk: audio.react.vo(frame).mouthOpen, t });\nsc.cam3D.shotPreset("medium", cat.anchors.chest, { distance: 4.2 });\nsc.renderTo(ctx);\nconst headPt = sc.projectToScreen(cat.anchors.headTop);\nui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y - 40 * S, "exclaim", { progress: 1, t });',
    "demoScript": '/*<studio-meta>\n{\n  "schemaVersion": 50,\n  "title": "Demo: 3D Toon Actor & HUD",\n  "defaultDurationSeconds": 6,\n  "seed": 504,\n  "colorGrade": "none",\n  "props": [\n    { "key": "badge", "label": "Judul Header", "type": "text", "default": "TOON CINEMA 3D" },\n    { "key": "mood", "label": "Ekspresi (happy/shocked/smug)", "type": "text", "default": "happy" }\n  ],\n  "audio": {\n    "bgmPreset": "playful_toon_plucks",\n    "bgmVolume": 0.34,\n    "cues": [\n      { "at": 0.4, "sfx": "cat_meow_cute", "gain": 0.72 },\n      { "at": 3.0, "sfx": "magic_poof", "gain": 0.70 }\n    ]\n  }\n}\n</studio-meta>*/\nctx.fillStyle = "#DDE8F4";\nctx.fillRect(0, 0, W, H);\n\nconst sc = studio3D.createScene({ mode: "toon", lightingPreset: "toon_day", shadows: true, fov: 44 });\nsc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" });\nsc.kit.ground({ pos: [0, 0, 0], size: 12, color: "#C8D9EC" });\n\nconst vo = audio.react.vo(frame);\nconst cat = sc.actor.addCat({\n  pos: [0, 0, 0],\n  scale: 1.15,\n  fur: "calico",\n  mood: P.mood || "happy",\n  talk: vo.mouthOpen,\n  headYaw: Math.sin(t * 2.2) * 0.25,\n  t\n});\nsc.addBlobShadow(cat.root, { radius: 0.9, opacity: 0.26 });\nsc.cam3D.shotPreset("medium", cat.anchors.chest, { distance: 4.1, azimuth: Math.sin(t * 0.7) * 0.35, elevation: 0.24 });\nsc.renderTo(ctx);\n\n// HUD drawn strictly AFTER sc.renderTo(ctx)\nconst headPt = sc.projectToScreen(cat.anchors.headTop);\nif (headPt.visible) {\n  ui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y - 46 * S, "heart", { progress: clamp(t / 0.5, 0, 1), t });\n}\nui.comic.drawBadgeHeader(ctx, P.badge || "TOON CINEMA 3D", { progress: clamp(t / 0.5, 0, 1), accent: "#2563EB", tag: "THREE.JS" });'
  },
  {
    "id": "smart_transitions_showcase",
    "category": "Transisi Pintar",
    "title": "5 Transisi Pintar rm.fx",
    "apiTag": "rm.fx (whipPan, matchCutZoom, irisReveal, shutterFlash, kineticSplit)",
    "purpose": "Berpindah antar adegan secara mulus tanpa layar hitam sekejap (zero black-flash).",
    "snippet": 'rm.transitionSeries([\n  { durationInSeconds: 2.2, transition: "whipPan", transitionFrames: 14, render: scene1 },\n  { durationInSeconds: 2.2, transition: "shutterFlash", transitionFrames: 12, render: scene2 },\n  { durationInSeconds: 2.2, render: scene3 }\n]);',
    "demoScript": '/*<studio-meta>\n{\n  "schemaVersion": 50,\n  "title": "Demo: 5 Transisi Pintar rm.fx",\n  "defaultDurationSeconds": 6,\n  "seed": 505,\n  "colorGrade": "none",\n  "audio": {\n    "bgmPreset": "editorial_minimal_pad",\n    "bgmVolume": 0.26,\n    "cues": [\n      { "at": 1.8, "sfx": "whip_pan", "gain": 0.75 },\n      { "at": 3.8, "sfx": "shutter_flash_snap", "gain": 0.78 }\n    ]\n  }\n}\n</studio-meta>*/\nconst safe = ui.safeRect(W, H);\nfunction makeCardScene(bg, accent, num, title) {\n  return (sc) => {\n    ctx.fillStyle = bg;\n    ctx.fillRect(0, 0, W, H);\n    const k = rm.spring({ frame: sc.localFrame, fps, config: "snappy" });\n    ui.drawDisplayText(ctx, num, safe.x, safe.y + 40 * S, safe.w, { size: 128 * S, color: accent, weight: "800" });\n    ui.drawDisplayText(ctx, title, safe.x, safe.y + 200 * S + (1 - k) * 28 * S, safe.w, { size: 70 * S, color: "#F3F5F8", weight: "800" });\n  };\n}\nrm.transitionSeries([\n  { durationInSeconds: 2.2, transition: "whipPan", transitionFrames: 14, render: makeCardScene("#0B0D11", "#3B82F6", "01", "WHIP PAN") },\n  { durationInSeconds: 2.2, transition: "shutterFlash", transitionFrames: 12, render: makeCardScene("#131720", "#22C55E", "02", "SHUTTER FLASH") },\n  { durationInSeconds: 2.2, render: makeCardScene("#0F172A", "#F59E0B", "03", "ZERO BLACK FLASH") }\n]);'
  },
  {
    "id": "comic_hud_karaoke",
    "category": "HUD & Subtitle",
    "title": "HUD Komik + Subtitle Karaoke",
    "apiTag": "ui.comic + ui.captions",
    "purpose": "Menampilkan badge header, meter perbandingan, kartu dokumen, dan subtitle karaoke sorotan per kata di area aman.",
    "snippet": 'const safe = ui.safeRect(W, H);\nui.comic.drawBadgeHeader(ctx, "FAKTA SAINS", { progress: 1, accent: "#2563EB", tag: "EDUKASI" });\nui.comic.drawComparisonMeter(\n  ctx,\n  { label: "Efisiensi", value: 78, color: "#2563EB", unit: "%" },\n  { label: "Baseline", value: 42, color: "#F59E0B", unit: "%" },\n  { mode: "bars", x: safe.x, y: safe.cy - 60 * S, width: safe.w, max: 100, progress: 1 }\n);\nui.captions(ctx, [{ start: 0, end: 5, text: "Subtitle karaoke otomatis selalu tajam" }], t, { preset: "pill_highlight" });',
    "demoScript": '/*<studio-meta>\n{\n  "schemaVersion": 50,\n  "title": "Demo: HUD Komik & Subtitle Karaoke",\n  "defaultDurationSeconds": 6,\n  "seed": 506,\n  "colorGrade": "none",\n  "audio": {\n    "bgmPreset": "editorial_minimal_pad",\n    "bgmVolume": 0.24,\n    "cues": [\n      { "at": 0.3, "sfx": "haptic_confirm_double", "gain": 0.65 },\n      { "at": 2.4, "sfx": "apple_pay_chime", "gain": 0.68 }\n    ]\n  }\n}\n</studio-meta>*/\nconst safe = ui.safeRect(W, H);\nctx.fillStyle = "#F5F7FA";\nctx.fillRect(0, 0, W, H);\nconst k = rm.spring({ frame, fps, config: "apple" });\nconst reliability = Math.round(clamp(18 + k * 74, 0, 100));\nui.comic.drawBadgeHeader(ctx, "STUDIO CRAFT HUD", { progress: k, accent: "#2563EB", tag: "v5.0" });\nui.comic.drawComparisonMeter(\n  ctx,\n  { label: "Studio Craft v5.0", value: reliability, color: "#2563EB", unit: "%" },\n  { label: "Legacy Draft", value: Math.round(18 + k * 34), color: "#F59E0B", unit: "%" },\n  { mode: "bars", x: safe.x, y: safe.cy - 80 * S, width: safe.w, max: 100, progress: k }\n);\nui.captions(ctx, [\n  { start: 0.0, end: 3.0, text: "HUD komik dan subtitle karaoke selalu tajam" },\n  { start: 3.0, end: 6.0, text: "Otomatis berada di zona aman layar vertikal" }\n], t, { preset: "pill_highlight", accent: "#2563EB" });'
  }
];

// src/data/generated/sfxCatalogData.ts
var BUNDLED_WAV_IDS = ["air_whoosh", "bubble_pop", "checklist_ding", "chime", "cinema_boom", "crystal_tap", "glass_clink", "glass_slide", "glass_tap", "glitch_burst", "haptic_tick", "impact_thud", "magnifier_whoosh", "mech_key_click", "paper_flip", "silk_swoosh", "soft_boing", "sparkle_chime", "sub_drop", "taptic_thock", "tension_riser", "water_drop", "whip_pan", "wood_tap"];
var SFX_CATALOG_DATA = [
  {
    "id": "bubble_pop",
    "desc": "Gelembung pop bersih untuk ikon/bullet",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soft_boing",
    "desc": "Pantulan elastis lembut (squash & stretch)",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "checklist_ding",
    "desc": "Centang selesai dua nada cerah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "magnifier_whoosh",
    "desc": "Sapuan kaca pembesar zoom-in",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "paper_flip",
    "desc": "Balik kartu/kertas explainer cepat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sparkle_chime",
    "desc": "Kilau magis penekanan poin penting",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pop",
    "desc": "Pop bulat serbaguna",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bubble",
    "desc": "Gelembung air organik",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "boing_high",
    "desc": "Pantulan karakter ceria nada tinggi",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "boing_low",
    "desc": "Pantulan objek berat nada rendah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "comic_zip",
    "desc": "Geseran cepat teks/karakter masuk",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bulb_idea",
    "desc": "Lampu ide menyala hangat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pencil_sketch",
    "desc": "Goresan pensil sketsa singkat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marker_swipe",
    "desc": "Sapuan stabilo/highlighter",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "badge_unlock",
    "desc": "Lencana prestasi terbuka",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "step_complete",
    "desc": "Langkah checklist selesai",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "counter_tick",
    "desc": "Detik cepat angka counter naik",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "chart_rise",
    "desc": "Grafik naik halus",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "card_flip",
    "desc": "Kartu berbalik mulus",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "card_deal",
    "desc": "Membagikan kartu cepat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sticky_note",
    "desc": "Menempel catatan kertas",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stamp_hit",
    "desc": "Cap stempel tegas",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "chalk_write",
    "desc": "Goresan kapur papan tulis",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bell_soft",
    "desc": "Lonceng tipis ramah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marimba_up",
    "desc": "Dua nada marimba naik",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marimba_down",
    "desc": "Dua nada marimba turun",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "record_scratch",
    "desc": "Garukan piringan hitam berhenti mendadak (komedi)",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "anime_glint",
    "desc": "Kilatan mata/kacamata anime tajam",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cartoon_zip",
    "desc": "Lesatan kartun cepat dengan ekor frekuensi",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cartoon_skid",
    "desc": "Rem selip karakter kartun mendadak",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "comic_bonk",
    "desc": "Ketukan kepala komedi kayu/kelapa bulat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "suspense_heartbeat",
    "desc": "Detak jantung tegang ganda (lub-dub)",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "dramatic_sting",
    "desc": "Aksen dramatis pengungkapan fakta/plot twist",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "stamp_slam",
    "desc": "Hentakan stempel raksasa bergetar",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "notification_ping",
    "desc": "Ping notifikasi pesan masuk bersih",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "slide_whistle_up",
    "desc": "Peluit luncur naik ekspresif",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "slide_whistle_down",
    "desc": "Peluit luncur turun kecewa/jatuh",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "plunger_pop",
    "desc": "Tarikan karet hisap komedi",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "confetti_burst",
    "desc": "Semburan konfeti perayaan meriah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "party_horn_soft",
    "desc": "Aksen terompet perayaan hangat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "eye_blink",
    "desc": "Kedipan mata karakter kartun imut",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "head_shake_wobble",
    "desc": "Goyangan kepala bingung elastis",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "rubber_stretch",
    "desc": "Tarikan karet ketapel/elastis tegang",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "spring_bounce_double",
    "desc": "Pantulan per ganda ceria",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "balloon_inflate",
    "desc": "Tiupan balon membesar bertahap",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "balloon_squeak",
    "desc": "Decitan balon karet halus",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "quiz_correct",
    "desc": "Jawaban kuis benar cerah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "quiz_wrong_soft",
    "desc": "Jawaban salah rendah namun tidak kasar",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "timer_ding",
    "desc": "Bel waktu habis jernih",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "page_turn_crisp",
    "desc": "Balikan halaman buku cerita renyah",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "highlighter_squeak",
    "desc": "Sapuan spidol di kaca/papan",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "speech_bubble_appear",
    "desc": "Balon dialog komik muncul kenyal",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_clink",
    "desc": "Dentingan kaca optik jernih",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "crystal_tap",
    "desc": "Ketukan kristal halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "mech_key_click",
    "desc": "Klik tombol keyboard mekanik taktil",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "haptic_tick",
    "desc": "Detik haptic mikro presisi",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_slide",
    "desc": "Geseran panel kaca buram",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "taptic_thock",
    "desc": "Pop bulat lembut ala iOS Taptic",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "tactile_tick",
    "desc": "Detik dial mekanik halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_tap",
    "desc": "Ketukan kaca frosted singkat",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "click",
    "desc": "Klik antarmuka rapat",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "type_key",
    "desc": "Ketikan mikro lembut",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "snap",
    "desc": "Jentikan fokus tajam",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_shimmer",
    "desc": "Kilau harmonik kaca",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "crystal_bloom",
    "desc": "Swell Cmaj9 lebar & kristalin",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "prism_ping",
    "desc": "Ping prisma refraksi halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ice_chime",
    "desc": "Dentingan kristal es lembut",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "lens_focus",
    "desc": "Motor fokus lensa optik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shutter",
    "desc": "Rana kamera klasik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "camera_focus",
    "desc": "Kunci fokus kamera cepat",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dial_notch",
    "desc": "Putaran klik dial presisi",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "toggle_on",
    "desc": "Saklar aktif naik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "toggle_off",
    "desc": "Saklar nonaktif turun",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "drawer_open",
    "desc": "Panel meluncur terbuka",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "drawer_close",
    "desc": "Panel meluncur tertutup",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "frosted_brush",
    "desc": "Sapuan kaca es lembut",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "harmonic_swell",
    "desc": "Swell harmoni kaca Keynote elegan",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "chime_resolve",
    "desc": "Dentingan resolusi kaca premium",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "vision_pinch",
    "desc": "Klik cubitan jari spasial VisionOS",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "vision_release",
    "desc": "Lepasan cubitan spasial lembut",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "airdrop_ripple",
    "desc": "Riak gelombang kirim data kristal",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "faceid_confirm",
    "desc": "Konfirmasi biometrik dua nada mulus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "mag_attach",
    "desc": "Kunci magnetik MagSafe presisi",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "crown_scroll_fast",
    "desc": "Putaran cepat Digital Crown",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_card_dock",
    "desc": "Kartu kaca merapat ke dock",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_card_float",
    "desc": "Kartu kaca melayang naik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "spacebar_thock",
    "desc": "Tombol spasi mekanik lubed dalam",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "enter_key_clack",
    "desc": "Tombol Enter mekanik tegas",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "trackpad_force_click",
    "desc": "Force-click trackpad dua tahap",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "hud_radar_blip",
    "desc": "Blip telemetri HUD halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "hud_lock_target",
    "desc": "Kunci target fokus optik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "quartz_tick",
    "desc": "Detik jam kuarsa ultra-bersih",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "velvet_swipe",
    "desc": "Geseran kartu beludru halus",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dynamic_island_expand",
    "desc": "Ekspansi kapsul UI organik",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dynamic_island_collapse",
    "desc": "Penutupan kapsul UI rapat",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "liquid_drop_ui",
    "desc": "Tetesan cairan antarmuka jernih",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "specular_sweep",
    "desc": "Sapuan kilau cahaya di tepi kaca",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "button_hover_air",
    "desc": "Hembusan mikro saat fokus tombol",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "modal_chime_open",
    "desc": "Akor pembuka jendela kaca",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "modal_chime_close",
    "desc": "Akor penutup jendela kaca",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sub_drop",
    "desc": "Jatuhan bass sub sinematik dalam",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "silk_swoosh",
    "desc": "Sapuan udara sutra sinematik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "whip_pan",
    "desc": "Transisi kamera whip-pan cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "tension_riser",
    "desc": "Riser ketegangan menuju klimaks",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "impact_thud",
    "desc": "Hentakan berat teredam tajam",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "tape_stop",
    "desc": "Efek pita berhenti dramatis",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glitch_burst",
    "desc": "Ledakan glitch digital singkat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "cinema_boom",
    "desc": "Dentuman sub trailer bioskop",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "air_whoosh",
    "desc": "Angin sinematik Doppler",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "whoosh",
    "desc": "Transisi udara standar",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "whip",
    "desc": "Whip-pan tajam",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "swoosh_soft",
    "desc": "Hembusan transisi super lembut",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "swoosh_deep",
    "desc": "Transisi udara rendah & dalam",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "liquid_morph",
    "desc": "Transisi cair organik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bass_hit",
    "desc": "Pukulan bass punchy",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "thud",
    "desc": "Hentakan singkat tegas",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "riser",
    "desc": "Sapuan naik halus",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "braam_low",
    "desc": "Horn bass trailer rendah",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "reverse_cymbal",
    "desc": "Simbal terbalik menuju drop",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "trailer_hit",
    "desc": "Benturan dramatis pembuka",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "metal_slam",
    "desc": "Hentakan logam berat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "power_down",
    "desc": "Energi turun perlahan",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "power_up",
    "desc": "Energi menyala cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "warp_sweep",
    "desc": "Sapuan dimensi cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "metallic_impact",
    "desc": "Benturan baja sinematik bergema",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "anamorphic_flare_swell",
    "desc": "Desiran cahaya lensa anamorphic",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shutter_gate_clap",
    "desc": "Klep proyektor film 35mm",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "film_reel_spin",
    "desc": "Putaran rol proyektor analog",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "vinyl_crackle_hit",
    "desc": "Sentuhan jarum vinyl hangat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cyber_data_stream",
    "desc": "Aliran telemetri matriks cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "hologram_hum_burst",
    "desc": "Aktivasi proyeksi hologram 3D",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "portal_open_whoosh",
    "desc": "Pusaran dimensi terbuka lebar",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "gravity_wave_drop",
    "desc": "Gelombang gravitasi sub-30Hz",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "dolly_zoom_vertigo",
    "desc": "Tarikan frekuensi dolly-zoom",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "rack_focus_pull",
    "desc": "Desiran cincin fokus kamera sinema",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "speed_ramp_in",
    "desc": "Akselerasi waktu time-warp masuk",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "speed_ramp_out",
    "desc": "Deselerasi slow-motion keluar",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "flashbulb_pop",
    "desc": "Kilatan lampu flash kamera vintage",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "neon_flicker_buzz",
    "desc": "Dengung lampu neon menyala",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "thunder_crack_distant",
    "desc": "Sambaran petir sinematik jauh",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "thunder_strike_close",
    "desc": "Sambaran petir dekat menggelegar",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "underwater_submerge",
    "desc": "Transisi masuk ke bawah permukaan air",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "underwater_emerge",
    "desc": "Transisi muncul dari dalam air",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wind_howl_sweep",
    "desc": "Hembusan badai melintas stereo",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "flame_whoosh_heavy",
    "desc": "Semburan api obor sinematik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ice_freeze_crack",
    "desc": "Retakan pembekuan kristal es cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "earth_rumble_short",
    "desc": "Getaran tanah tektonik pendek",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "shockwave_air",
    "desc": "Gelombang kejut udara supersonik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "reverse_piano_suck",
    "desc": "Hisapan akor piano terbalik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "reverse_vocal_air",
    "desc": "Hembusan harmoni terbalik halus",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cinema_taiko_hit",
    "desc": "Tabuhan drum Taiko raksasa",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "cinema_timpani_roll",
    "desc": "Gulungan timpani pembuka babak",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cinema_riser_braam",
    "desc": "Riser sinematik halus ke braam tegas",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cinema_impact_deep",
    "desc": "Hentakan sub-bass bioskop bersih",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "sub_swell_clean",
    "desc": "Swell sub-bass hangat pembuka judul",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shutter_flash_snap",
    "desc": "Jepretan rana kamera + kilatan cahaya",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "match_cut_whoosh",
    "desc": "Transisi match-cut udara presisi",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "kinetic_split_slide",
    "desc": "Geseran tirai split-screen presisi",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "iris_portal_open",
    "desc": "Bukaan lensa iris lembut sinematik",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "tape_rewind",
    "desc": "Putaran balik pita kaset analog cepat",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "camera_shutter_pro",
    "desc": "Klik rana kamera mirrorless profesional",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "apple_pay_chime",
    "desc": "Denting konfirmasi bersih dua nada",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "notification_harmony",
    "desc": "Notifikasi harmonis lembut tanpa tajam",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soft_ui_focus",
    "desc": "Sentuhan fokus halus antar kartu",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "haptic_confirm_double",
    "desc": "Ketukan haptik ganda konfirmasi",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "haptic_subtle_tick",
    "desc": "Tick mikro presisi dial kontrol",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "haptic_error_thud",
    "desc": "Hentakan rendah lembut sinyal gagal",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dial_detent_pro",
    "desc": "Klik presisi cincin lensa Leica",
    "category": "LIQUID_GLASS",
    "categoryTitle": "Liquid Glass & Micro-UI",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "editorial_paper_fold",
    "desc": "Lipatan kertas editorial premium",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "blueprint_ruler_slide",
    "desc": "Geseran penggaris teknis di atas kertas",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "drafting_pen_stroke",
    "desc": "Goresan halus pena arsitek blueprint",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "lab_pipette_drop",
    "desc": "Tetesan pipet kaca laboratorium jernih",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "microscope_dial_click",
    "desc": "Putaran fokus mikroskop klik halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glass_beaker_tap",
    "desc": "Sentuhan gelas ukur kaca laboratorium",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cardboard_open",
    "desc": "Bukaan lipatan kardus kemasan bersih",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "scissor_cut",
    "desc": "Potongan gunting tajam rapi",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "root_grow_creak",
    "desc": "Derit halus pertumbuhan akar tanaman",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dew_drop_plink",
    "desc": "Tetes embun jernih mengenai daun",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "seed_pop",
    "desc": "Letupan kecil benih berkecambah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "branch_snap",
    "desc": "Patahan ranting kayu kering natural",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cat_meow_cute",
    "desc": "Suara meong halus ekspresif animasi",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cat_meow_shock",
    "desc": "Meong kaget naik nada cepat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cat_hiss_short",
    "desc": "Desis kucing pendek dramatis",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shrimp_sonic_snap",
    "desc": "Jentikan kavitasi udang pistol tajam",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "sonar_ping",
    "desc": "Pantulan sonar bawah laut jernih",
    "category": "CINEMA_TRANSITION",
    "categoryTitle": "Cinema & Transisi",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "whale_distant_call",
    "desc": "Gema nyanyian paus laut dalam",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "crab_claw_click",
    "desc": "Jepitan capit kepiting klik organik",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bee_buzz_pass",
    "desc": "Dengung lebah melintas stereo cepat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sad_trombone",
    "desc": "Trombon turun komedi klasik halus",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cricket_awkward",
    "desc": "Suara jangkrik momen canggung",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "jaw_drop_slide",
    "desc": "Slide turun dramatis ekspresi kaget",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "thought_cloud_puff",
    "desc": "Kepulan lembut awan pikiran muncul",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "slapstick_whack",
    "desc": "Pukulan komedi ringan tidak kasar",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cartoon_tiptoe",
    "desc": "Langkah mengendap pizzicato lucu",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "magic_poof",
    "desc": "Kilau kepulan sulap hangat",
    "category": "EXPLAINER_POP",
    "categoryTitle": "Explainer, Comedy & Pop",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stinger_clean_resolve",
    "desc": "Akor stinger penutup bersih modern",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marimba_editorial_cue",
    "desc": "Aksen marimba hangat pembuka bab",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "felt_piano_cadence",
    "desc": "Kadens piano felt penutup tenang",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "acoustic_snap_clean",
    "desc": "Jentikan jari akustik studio bersih",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "harp_bloom_soft",
    "desc": "Mekar akor harpa lembut transisi",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "water_drop",
    "desc": "Satu tetes embun bersih",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soil_crunch",
    "desc": "Tekstur tanah & pasir digali",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soft_wind_gust",
    "desc": "Hembusan angin alami lembut",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wood_tap",
    "desc": "Ketukan kayu akustik hangat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "paper_slide",
    "desc": "Geseran kertas editorial",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "page_flip",
    "desc": "Balik halaman buku singkat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "leaf_rustle",
    "desc": "Gemerisik dedaunan segar",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stone_clack",
    "desc": "Benturan batu kecil organik",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "footstep_gravel",
    "desc": "Langkah kaki di kerikil",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "footstep_wood",
    "desc": "Langkah kaki di lantai kayu",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "rain_plip",
    "desc": "Tetes hujan di permukaan air",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stream_splash",
    "desc": "Cipratan air jernih singkat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ceramic_clink",
    "desc": "Sentuhan keramik halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "fabric_brush",
    "desc": "Gesekan kain lembut",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "zipper_fast",
    "desc": "Tarikan ritsleting cepat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "coin_spin",
    "desc": "Putaran koin metalik halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "match_strike",
    "desc": "Goresan korek api",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "fire_crackle",
    "desc": "Letupan kecil api unggun",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "heartbeat_sub",
    "desc": "Detak jantung rendah dramatis",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "clock_tick",
    "desc": "Detak jam dinding akurat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pruning_snip",
    "desc": "Gunting pangkas ranting tanaman tajam (ASMR)",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "mist_spray",
    "desc": "Semprotan kabut air sprayer daun halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soil_pour",
    "desc": "Menuang tanah kompos/media tanam ke pot",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "soil_squeeze",
    "desc": "Meremas tanah lembab subur (ASMR)",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "leaf_crunch_dry",
    "desc": "Meremas daun kering renyah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "dew_drop",
    "desc": "Tetesan embun pagi jatuh dari ujung daun",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "root_grow",
    "desc": "Keriut organik akar menembus tanah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cardboard_rub",
    "desc": "Gesekan kardus kemasan unboxing",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "terracotta_tap",
    "desc": "Ketukan pot tanah liat terakota",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "terracotta_slide",
    "desc": "Geseran pot keramik di meja kayu",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "watering_can_shower",
    "desc": "Kucuran gemericik penyiram tanaman",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "seed_scatter",
    "desc": "Taburan benih biji-bijian ke tanah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "trowel_dig",
    "desc": "Sekop kecil menggali media tanam",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "stem_snap_fresh",
    "desc": "Patahan batang tanaman segar berair",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "moss_press",
    "desc": "Menekan lumut basah lembut",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pebble_drop_soil",
    "desc": "Kerikil drainase jatuh ke dasar pot",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wood_branch_creak",
    "desc": "Derit dahan pohon tertiup angin",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bamboo_clack",
    "desc": "Ketukan bambu taman zen",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "water_bubble_up",
    "desc": "Gelembung udara naik dari tanah basah",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "fertilizer_fizz",
    "desc": "Desis larut nutrisi pupuk cair",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "coffee_pour",
    "desc": "Tuangan cairan hangat ke cangkir",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ice_cubes_glass",
    "desc": "Es batu beradu di dalam gelas",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "book_close_thump",
    "desc": "Menutup buku tebal bersampul kulit",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "fountain_pen_write",
    "desc": "Goresan pena tinta di kertas tekstur",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wax_seal_press",
    "desc": "Menekan segel lilin surat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "scissors_paper_cut",
    "desc": "Gunting memotong kertas bersih",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "box_tape_peel",
    "desc": "Menarik lakban kardus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "velcro_rip_soft",
    "desc": "Bukaan perekat velcro pendek",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "leather_creak",
    "desc": "Derit kursi/tas kulit",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "coin_drop_table",
    "desc": "Koin jatuh memantul di meja kayu",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "keys_jingle_soft",
    "desc": "Gemerincing halus kunci saku",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cup_set_saucer",
    "desc": "Meletakkan cangkir di piring kecil",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "brush_sweep_dust",
    "desc": "Kuas membersihkan debu halus",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sand_pour_hourglass",
    "desc": "Aliran pasir jam pasir",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shell_clink",
    "desc": "Kerang pantai bersentuhan",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bird_wing_flutter",
    "desc": "Kepakan sayap burung terbang",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cat_purr_short",
    "desc": "Dengkuran kucing hangat singkat",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "shrimp_tail_flick",
    "desc": "Kibasan air udang/ikan di akuarium",
    "category": "FOLEY_NATURE",
    "categoryTitle": "Botanical, ASMR & Foley",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "felt_pluck",
    "desc": "Petikan piano felt hangat",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "kalimba_note",
    "desc": "Nada kalimba organik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "chime",
    "desc": "Akor harpa penutup halus",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ding",
    "desc": "Aksen dua nada bersih",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bloom",
    "desc": "Swell harmoni hangat",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "sparkle",
    "desc": "Arpeggio berkilau tinggi",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "harp_gliss",
    "desc": "Glissando harpa naik elegan",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_warm",
    "desc": "Akor piano hangat sinematik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_high",
    "desc": "Nada piano atas jernih",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cello_swell",
    "desc": "Gesekan cello rendah ekspresif",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "guitar_harmonic",
    "desc": "Harmonik gitar akustik bersih",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "celesta_twinkle",
    "desc": "Kilauan celesta dongeng",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "bell_crystal",
    "desc": "Lonceng kristal murni",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "chord_resolve",
    "desc": "Akor penutup resolusi mayor",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "rhodes_chord_warm",
    "desc": "Akor Rhodes neo-soul hangat",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "marimba_roll_happy",
    "desc": "Trill marimba kayu bahagia",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "vibraphone_shimmer",
    "desc": "Akor vibraphone jazz lembut",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pizzicato_pluck",
    "desc": "Petikan biola pizzicato ceria",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "pizzicato_walk",
    "desc": "Dua langkah pizzicato bercerita",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "nylon_guitar_strum",
    "desc": "Genjrengan lembut gitar nilon",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "ukulele_bright_chord",
    "desc": "Akor ukulele cerah tropis",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "kalimba_arpeggio",
    "desc": "Arpeggio kalimba menenangkan",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "music_box_phrase",
    "desc": "Frasa kotak musik nostalgia",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "singing_bowl_zen",
    "desc": "Dengung mangkuk Tibet meditasi",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "wind_chime_breeze",
    "desc": "Lonceng angin teras teduh",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_mystery_minor",
    "desc": "Akor piano minor penuh tanda tanya",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_discovery_maj9",
    "desc": "Akor piano pencerahan Cmaj9",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "piano_octave_drop",
    "desc": "Nada bass piano oktaf tegas",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": true,
    "isAmbience": false
  },
  {
    "id": "violin_harmonic_high",
    "desc": "Harmonik biola tinggi tegang",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "brass_warm_swell",
    "desc": "Swell French horn sinematik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "flute_air_note",
    "desc": "Tiupan suling bambu organik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "handpan_ding",
    "desc": "Ketukan nada handpan eksotis",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "glockenspiel_star",
    "desc": "Kilau glockenspiel bintang jatuh",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "harp_mystery_down",
    "desc": "Glissando harpa turun mimpi",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "acoustic_bass_slide",
    "desc": "Slide bass akustik hangat",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "cajon_soft_groove",
    "desc": "Ketukan kayu cajon akustik",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "brush_snare_swirl",
    "desc": "Sapuan sikat snare jazz",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "outro_logo_mnemonic",
    "desc": "Akor identitas brand penutup video",
    "category": "ACOUSTIC_MELODIC",
    "categoryTitle": "Akustik & Nada",
    "isImpact": false,
    "isAmbience": false
  },
  {
    "id": "keynote_pulse",
    "desc": "Akor hangat berjalan + denyut lembut",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "documentary_pulse",
    "desc": "Petikan ritmis ala Vox / edukasi",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "botanical_air",
    "desc": "Angin halus + harmoni organik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "lofi_garden",
    "desc": "Rhodes santai + tekstur hangat",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "ios_glass_chimes",
    "desc": "Pad kaca kristalin ala Keynote",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "warm_pad",
    "desc": "Pad Cmaj9 hangat serbaguna",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "dark_cinema",
    "desc": "Sub drone gelap sinematik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "warm_editorial_hum",
    "desc": "Hum editorial hangat untuk narasi",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "room_tone",
    "desc": "Room tone studio natural halus",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "soft_wind",
    "desc": "Angin alam lembut & luas",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "soil_nature",
    "desc": "Tekstur alam bawah tanah & hutan",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "night_rain",
    "desc": "Hujan malam tenang teredam",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "deep_space",
    "desc": "Drone kosmik atmosfer dalam",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "tech_minimal",
    "desc": "Denyut teknologi minimalis bersih",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "acoustic_studio",
    "desc": "Harmoni akustik hangat organik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "soft_rain",
    "desc": "Rintik hujan lembut menenangkan & atmosfer basah",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "heavy_thunder_rumble",
    "desc": "Gemuruh petir kejauhan & badai sinematik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "underwater_bubbles",
    "desc": "Arus bawah air dalam & gelembung organik",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "night_crickets",
    "desc": "Suasana malam pedesaan & jangkrik harmonis",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "warm_room_tone",
    "desc": "Atmosfer ruangan akustik kayu hangat",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  },
  {
    "id": "dark_cinema_drone",
    "desc": "Drone ketegangan bioskop IMAX sub-bass",
    "category": "AMBIENCE_BEDS",
    "categoryTitle": "Ambience & Weather Beds",
    "isImpact": false,
    "isAmbience": true
  }
];

// src/shared/sfxCatalog.ts
var SFX_ONLY = SFX_CATALOG_DATA.filter((e) => !e.isAmbience);
var AMBIENCE_ONLY = SFX_CATALOG_DATA.filter((e) => e.isAmbience);
var BUNDLED_WAV_SET = new Set(BUNDLED_WAV_IDS);
var IMPACT_ID_SET = new Set(
  SFX_CATALOG_DATA.filter((e) => e.isImpact).map((e) => e.id.toLowerCase())
);
var BY_ID_MAP = new Map(
  SFX_CATALOG_DATA.map((e) => [e.id.toLowerCase(), e])
);
function isImpactSfx(id) {
  return IMPACT_ID_SET.has(id.trim().toLowerCase());
}

// src/shared/masterPromptV50.ts
var FEATURE_DEMOS = FEATURE_DEMOS_V50;
var ALL_TEMPLATES = STUDIO_TEMPLATES;

// electron/storage/projectStore.ts
var MAX_IMPORT_JSON_BYTES = 2 * 1024 * 1024;
function sanitizeProjectId(id) {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleaned || cleaned.length > 128) {
    throw new Error("Invalid projectId format.");
  }
  return cleaned;
}
function writeFileAtomicSync(destPath, data) {
  const dir = import_node_path2.default.dirname(destPath);
  import_node_fs2.default.mkdirSync(dir, { recursive: true });
  const tmpPath = `${destPath}.${process.pid}.${import_node_crypto.default.randomBytes(4).toString("hex")}.tmp`;
  let fd = null;
  try {
    fd = import_node_fs2.default.openSync(tmpPath, "w", 384);
    if (typeof data === "string") {
      import_node_fs2.default.writeFileSync(fd, data, "utf8");
    } else {
      import_node_fs2.default.writeFileSync(fd, data);
    }
    import_node_fs2.default.fsyncSync(fd);
    import_node_fs2.default.closeSync(fd);
    fd = null;
    import_node_fs2.default.renameSync(tmpPath, destPath);
  } catch (err) {
    if (fd !== null) {
      try {
        import_node_fs2.default.closeSync(fd);
      } catch {
      }
    }
    try {
      if (import_node_fs2.default.existsSync(tmpPath)) import_node_fs2.default.unlinkSync(tmpPath);
    } catch {
    }
    throw new Error(`Atomic write failed for ${import_node_path2.default.basename(destPath)}: ${err.message}`);
  }
}
function createStarterProjectFromScript(script, fallbackName = "Studio Craft v5.0") {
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
    colorGrade: meta.colorGrade ?? "none",
    props: meta.props,
    scenes: meta.scenes,
    subtitles: meta.subtitles,
    audio: {
      enabled: true,
      ambienceType: meta.audioAmbience ?? "warm_editorial_hum",
      musicBed: meta.musicBed ?? "editorial_minimal_pad",
      sfxCues: meta.sfxCues
    },
    createdAtEpochMs: now,
    updatedAtEpochMs: now
  });
}
var ProjectStore = class {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.projectsDir = import_node_path2.default.join(rootDir, "projects");
    this.recoveryPath = import_node_path2.default.join(rootDir, "recovery-snapshot.json");
    import_node_fs2.default.mkdirSync(this.projectsDir, { recursive: true });
  }
  projectsDir;
  recoveryPath;
  resolveProjectPath(projectId) {
    const safeId = sanitizeProjectId(projectId);
    const full = import_node_path2.default.resolve(this.projectsDir, `${safeId}.json`);
    const resolvedBase = import_node_path2.default.resolve(this.projectsDir) + import_node_path2.default.sep;
    if (!full.startsWith(resolvedBase)) {
      throw new Error("Blocked path traversal attempt on project store.");
    }
    return full;
  }
  save(project) {
    const normalized = migrateStudioProjectJson(project);
    const updated = {
      ...normalized,
      projectId: sanitizeProjectId(normalized.projectId),
      updatedAtEpochMs: Date.now()
    };
    const dest = this.resolveProjectPath(updated.projectId);
    writeFileAtomicSync(dest, JSON.stringify(updated, null, 2));
    return updated;
  }
  list() {
    if (!import_node_fs2.default.existsSync(this.projectsDir)) return [];
    const files = import_node_fs2.default.readdirSync(this.projectsDir).filter((f) => f.endsWith(".json"));
    const projects = [];
    for (const file of files) {
      try {
        const raw = import_node_fs2.default.readFileSync(import_node_path2.default.join(this.projectsDir, file), "utf8");
        const parsed = JSON.parse(raw);
        projects.push(migrateStudioProjectJson(parsed));
      } catch {
      }
    }
    return projects.sort((a, b) => b.updatedAtEpochMs - a.updatedAtEpochMs);
  }
  getById(projectId) {
    try {
      const p = this.resolveProjectPath(projectId);
      if (!import_node_fs2.default.existsSync(p)) return null;
      const raw = import_node_fs2.default.readFileSync(p, "utf8");
      return migrateStudioProjectJson(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  loadOrCreateDefault() {
    const existing = this.list();
    if (existing.length > 0) return existing;
    const firstDemo = FEATURE_DEMOS[0]?.demoScript ?? ALL_TEMPLATES[0]?.script ?? "";
    const starter = createStarterProjectFromScript(firstDemo, "Swiss Editorial Safe-Zone (v5.0)");
    this.save(starter);
    return [starter];
  }
  delete(projectId) {
    const dest = this.resolveProjectPath(projectId);
    if (import_node_fs2.default.existsSync(dest)) {
      import_node_fs2.default.unlinkSync(dest);
      return true;
    }
    return false;
  }
  duplicate(projectId) {
    const source = this.getById(projectId);
    if (!source) {
      throw new Error(`Project not found: ${projectId}`);
    }
    const now = Date.now();
    return this.save({
      ...source,
      projectId: createUuid(),
      name: `${source.name} (Copy)`,
      createdAtEpochMs: now,
      updatedAtEpochMs: now
    });
  }
  importFromJsonString(jsonText) {
    const bytes = Buffer.byteLength(jsonText, "utf8");
    if (bytes > MAX_IMPORT_JSON_BYTES) {
      throw new Error(`Project file exceeds ${MAX_IMPORT_JSON_BYTES} bytes limit.`);
    }
    const parsed = JSON.parse(jsonText);
    const migrated = migrateStudioProjectJson(parsed);
    const now = Date.now();
    return this.save({
      ...migrated,
      projectId: createUuid(),
      name: `${migrated.name} (Imported)`,
      createdAtEpochMs: now,
      updatedAtEpochMs: now
    });
  }
  exportToJsonString(project) {
    const normalized = migrateStudioProjectJson(project);
    return JSON.stringify(normalized, null, 2);
  }
  saveRecoverySnapshot(project) {
    const snap = {
      projectId: project.projectId,
      projectName: project.name,
      savedAtEpochMs: Date.now(),
      project: migrateStudioProjectJson(project)
    };
    writeFileAtomicSync(this.recoveryPath, JSON.stringify(snap, null, 2));
  }
  getRecoverySnapshot() {
    if (!import_node_fs2.default.existsSync(this.recoveryPath)) return null;
    try {
      const raw = import_node_fs2.default.readFileSync(this.recoveryPath, "utf8");
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.project) return null;
      return {
        ...parsed,
        project: migrateStudioProjectJson(parsed.project)
      };
    } catch {
      return null;
    }
  }
  clearRecoverySnapshot() {
    if (import_node_fs2.default.existsSync(this.recoveryPath)) {
      import_node_fs2.default.unlinkSync(this.recoveryPath);
    }
  }
};

// electron/audio/proceduralAudioEngine.ts
var import_node_fs3 = __toESM(require("node:fs"));
var import_node_path3 = __toESM(require("node:path"));
var import_node_child_process = require("node:child_process");
var import_node_util = require("node:util");

// electron/audio/wavEncoder.ts
function encodeStereoPcm16Wav(left, right, sampleRate = 48e3) {
  const numFrames = Math.min(left.length, right.length);
  const numChannels = 2;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const buf = Buffer.allocUnsafe(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(l < 0 ? Math.round(l * 32768) : Math.round(l * 32767), offset);
    buf.writeInt16LE(r < 0 ? Math.round(r * 32768) : Math.round(r * 32767), offset + 2);
    offset += 4;
  }
  return buf;
}
function decodeWavBufferToStereo(wavBuf) {
  if (wavBuf.length < 44) return null;
  if (wavBuf.toString("ascii", 0, 4) !== "RIFF" || wavBuf.toString("ascii", 8, 12) !== "WAVE") {
    return null;
  }
  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;
  let offset = 12;
  while (offset + 8 <= wavBuf.length) {
    const chunkId = wavBuf.toString("ascii", offset, offset + 4);
    const chunkSize = wavBuf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    if (bodyStart + chunkSize > wavBuf.length && chunkId !== "data") break;
    if (chunkId === "fmt ") {
      audioFormat = wavBuf.readUInt16LE(bodyStart);
      numChannels = wavBuf.readUInt16LE(bodyStart + 2);
      sampleRate = wavBuf.readUInt32LE(bodyStart + 4);
      bitsPerSample = wavBuf.readUInt16LE(bodyStart + 14);
    } else if (chunkId === "data") {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, wavBuf.length - bodyStart);
      break;
    }
    offset = bodyStart + chunkSize + chunkSize % 2;
  }
  if (dataOffset < 0 || dataSize <= 0 || numChannels < 1) return null;
  const bytesPerSample = bitsPerSample / 8;
  const frameBytes = numChannels * bytesPerSample;
  if (frameBytes <= 0) return null;
  const totalFrames = Math.floor(dataSize / frameBytes);
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);
  for (let i = 0; i < totalFrames; i++) {
    const base = dataOffset + i * frameBytes;
    const readChannel = (ch) => {
      const pos = base + ch * bytesPerSample;
      if (audioFormat === 3 && bitsPerSample === 32) {
        return wavBuf.readFloatLE(pos);
      }
      if (bitsPerSample === 16) {
        return wavBuf.readInt16LE(pos) / 32768;
      }
      if (bitsPerSample === 24) {
        const b0 = wavBuf[pos];
        const b1 = wavBuf[pos + 1];
        const b2 = wavBuf[pos + 2];
        let v = b0 | b1 << 8 | b2 << 16;
        if (v & 8388608) v |= 4278190080;
        return v / 8388608;
      }
      if (bitsPerSample === 8) {
        return (wavBuf[pos] - 128) / 128;
      }
      return 0;
    };
    const l = readChannel(0);
    const r = numChannels > 1 ? readChannel(1) : l;
    left[i] = l;
    right[i] = r;
  }
  return { sampleRate, left, right };
}
function resampleStereo(src, targetSampleRate = 48e3, pitchRatio = 1) {
  const effectiveRatio = src.sampleRate / targetSampleRate * Math.max(0.25, Math.min(4, pitchRatio));
  if (Math.abs(effectiveRatio - 1) < 1e-6) {
    return {
      sampleRate: targetSampleRate,
      left: new Float32Array(src.left),
      right: new Float32Array(src.right)
    };
  }
  const srcLen = src.left.length;
  const dstLen = Math.max(1, Math.floor(srcLen / effectiveRatio));
  const outL = new Float32Array(dstLen);
  const outR = new Float32Array(dstLen);
  for (let i = 0; i < dstLen; i++) {
    const pos = i * effectiveRatio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const idx1 = Math.min(srcLen - 1, idx + 1);
    outL[i] = src.left[idx] * (1 - frac) + src.left[idx1] * frac;
    outR[i] = src.right[idx] * (1 - frac) + src.right[idx1] * frac;
  }
  return { sampleRate: targetSampleRate, left: outL, right: outR };
}

// electron/audio/proceduralAudioEngine.ts
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
var DESKTOP_AUDIO_SAMPLE_RATE = 48e3;
var FastRng = class {
  state;
  constructor(seed) {
    this.state = (seed | 0) === 0 ? 1831565813 : seed | 0;
  }
  nextU32() {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x;
    return x >>> 0;
  }
  nextFloat() {
    return this.nextU32() / 4294967296;
  }
  nextSigned() {
    return this.nextFloat() * 2 - 1;
  }
};
function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1337;
}
var StateVariableFilter = class {
  ic1 = 0;
  ic2 = 0;
  process(input, cutoffHz, q, sampleRate) {
    const fc = Math.max(20, Math.min(sampleRate * 0.44, cutoffHz));
    const g = Math.tan(Math.PI * fc / sampleRate);
    const k = 1 / Math.max(0.5, q);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = input - this.ic2;
    const v1 = a1 * this.ic1 + a2 * v3;
    const v2 = this.ic2 + a2 * this.ic1 + a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    const hp = input - k * v1 - v2;
    return { lp: v2, bp: v1, hp };
  }
};
var DampedComb = class {
  constructor(delaySamples, feedback, damp) {
    this.feedback = feedback;
    this.damp = damp;
    this.buf = new Float32Array(Math.max(16, Math.round(delaySamples)));
  }
  buf;
  idx = 0;
  filterStore = 0;
  process(input) {
    const output = this.buf[this.idx];
    this.filterStore = output * (1 - this.damp) + this.filterStore * this.damp;
    this.buf[this.idx] = input + this.filterStore * this.feedback;
    this.idx = (this.idx + 1) % this.buf.length;
    return output;
  }
};
var AllpassFilter = class {
  constructor(delaySamples, feedback = 0.5) {
    this.feedback = feedback;
    this.buf = new Float32Array(Math.max(8, Math.round(delaySamples)));
  }
  buf;
  idx = 0;
  process(input) {
    const bufOut = this.buf[this.idx];
    const output = -input + bufOut;
    this.buf[this.idx] = input + bufOut * this.feedback;
    this.idx = (this.idx + 1) % this.buf.length;
    return output;
  }
};
var StereoReverb = class {
  combsL;
  combsR;
  allpassL;
  allpassR;
  constructor(sampleRate) {
    const scale = sampleRate / 44100;
    const combLengths = [1116, 1188, 1277, 1356];
    const apLengths = [556, 441];
    this.combsL = combLengths.map((len) => new DampedComb(len * scale, 0.78, 0.28));
    this.combsR = combLengths.map((len) => new DampedComb((len + 23) * scale, 0.78, 0.28));
    this.allpassL = apLengths.map((len) => new AllpassFilter(len * scale, 0.5));
    this.allpassR = apLengths.map((len) => new AllpassFilter((len + 23) * scale, 0.5));
  }
  processSample(inL, inR) {
    const mono = (inL + inR) * 0.5;
    let outL = 0;
    let outR = 0;
    for (let i = 0; i < this.combsL.length; i++) {
      outL += this.combsL[i].process(mono);
      outR += this.combsR[i].process(mono);
    }
    outL *= 0.25;
    outR *= 0.25;
    for (let i = 0; i < this.allpassL.length; i++) {
      outL = this.allpassL[i].process(outL);
      outR = this.allpassR[i].process(outR);
    }
    return [outL, outR];
  }
};
function softLimit(x) {
  const abs = Math.abs(x);
  if (abs <= 0.85) return x;
  return Math.sign(x) * (0.85 + 0.14 * Math.tanh((abs - 0.85) / 0.14));
}
var ProceduralAudioEngineDesktop = class {
  sampleRate;
  sfxDir;
  ffmpegPath;
  wavCache = /* @__PURE__ */ new Map();
  constructor(opts) {
    this.sfxDir = opts.sfxDir;
    this.ffmpegPath = opts.ffmpegPath ?? null;
    this.sampleRate = opts.sampleRate ?? DESKTOP_AUDIO_SAMPLE_RATE;
  }
  loadBundledWav(sfxId) {
    const key = sfxId.trim().toLowerCase();
    if (this.wavCache.has(key)) return this.wavCache.get(key);
    const wavPath = import_node_path3.default.join(this.sfxDir, `${key}.wav`);
    if (!import_node_fs3.default.existsSync(wavPath)) return null;
    try {
      const buf = import_node_fs3.default.readFileSync(wavPath);
      const decoded = decodeWavBufferToStereo(buf);
      if (decoded) {
        this.wavCache.set(key, decoded);
        return decoded;
      }
    } catch {
    }
    return null;
  }
  /**
   * Decodes any external audio file (WAV, MP3, AAC, M4A, OGG) into 48 kHz Stereo Float32.
   */
  async decodeExternalAudioFile(filePath) {
    if (!filePath || !import_node_fs3.default.existsSync(filePath)) return null;
    if (filePath.toLowerCase().endsWith(".wav")) {
      try {
        const decoded = decodeWavBufferToStereo(import_node_fs3.default.readFileSync(filePath));
        if (decoded) {
          return resampleStereo(decoded, this.sampleRate, 1);
        }
      } catch {
      }
    }
    if (!this.ffmpegPath) return null;
    try {
      const { stdout } = await execFileAsync(
        this.ffmpegPath,
        [
          "-v",
          "error",
          "-i",
          filePath,
          "-f",
          "s16le",
          "-acodec",
          "pcm_s16le",
          "-ac",
          "2",
          "-ar",
          String(this.sampleRate),
          "pipe:1"
        ],
        { encoding: "buffer", maxBuffer: 128 * 1024 * 1024 }
      );
      const frames = Math.floor(stdout.length / 4);
      const left = new Float32Array(frames);
      const right = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        left[i] = stdout.readInt16LE(i * 4) / 32768;
        right[i] = stdout.readInt16LE(i * 4 + 2) / 32768;
      }
      return { sampleRate: this.sampleRate, left, right };
    } catch {
      return null;
    }
  }
  /**
   * Physical-modeling procedural synthesis covering all 296 SFX IDs in SfxCatalog.kt
   * parameterized strictly for 48 kHz sampleRate.
   */
  synthesizeProceduralSfx(sfxId, pitch = 1) {
    const id = sfxId.trim().toLowerCase();
    const sr = this.sampleRate;
    const p = Math.max(0.5, Math.min(2, pitch || 1));
    const bundled = this.loadBundledWav(id);
    if (bundled) {
      return resampleStereo(bundled, sr, p);
    }
    const rng = new FastRng(hashString(id));
    const svf = new StateVariableFilter();
    let durationSec = 0.42;
    if (/whoosh|swoosh|whip|swipe|slide|wind|sweep|riser|build|swell/.test(id)) durationSec = 0.68;
    else if (/boom|impact|sub|drop|thunder|hit|slam|thud|explosion|punch/.test(id)) durationSec = 0.92;
    else if (/chime|bell|sparkle|ding|piano|harp|marimba|kalimba|chord|mnemonic|unlock|badge|success/.test(id))
      durationSec = 0.85;
    else if (/tick|click|tap|thock|key|snap|pop|bubble|switch|toggle|haptic|shutter|mouse/.test(id))
      durationSec = 0.22;
    else if (/water|rain|drop|splash|leaf|rustle|paper|page|pencil|sketch|footstep|wood|glass|ceramic/.test(id))
      durationSec = 0.48;
    else if (/glitch|static|digital|beep|alert|error|warning|scan|radar|laser|ui|notif/.test(id))
      durationSec = 0.36;
    const total = Math.max(256, Math.round(durationSec * sr));
    const left = new Float32Array(total);
    const right = new Float32Array(total);
    const seedFreqOffset = 0.92 + hashString(id) % 1e3 / 6e3;
    if (/boom|impact|sub|drop|thunder|slam|thud|punch/.test(id)) {
      let phase = 0;
      const startFreq = (135 + hashString(id) % 55) * p;
      const endFreq = 36 * p;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 4.2) * (1 - Math.exp(-t * 280));
        const freq = endFreq + (startFreq - endFreq) * Math.exp(-t * 14);
        phase += 2 * Math.PI * freq / sr;
        const body = Math.sin(phase) * 0.78 + Math.sin(phase * 2.01) * 0.16 * Math.exp(-t * 12);
        const noise = svf.process(rng.nextSigned(), 420 + 1800 * Math.exp(-t * 18), 0.9, sr).lp * Math.exp(-t * 16) * 0.45;
        const val = (body + noise) * env;
        left[i] = val;
        right[i] = val * 0.98 + noise * 0.05;
      }
    } else if (/whoosh|swoosh|whip|swipe|slide|riser|sweep|wind/.test(id)) {
      const isRiser = /riser|swell|build|up/.test(id);
      for (let i = 0; i < total; i++) {
        const u = i / total;
        const env = isRiser ? Math.pow(u, 1.5) * Math.sin(Math.min(1, (1 - u) * 8) * (Math.PI / 2)) : Math.sin(Math.PI * Math.pow(u, 0.85));
        const cutoff = isRiser ? (260 + u * u * 3800) * p : (320 + Math.sin(u * Math.PI) * 2800 * seedFreqOffset) * p;
        const nL = svf.process(rng.nextSigned(), cutoff, 2.2, sr).bp;
        const nR = svf.process(rng.nextSigned(), cutoff * 1.04, 2, sr).bp;
        left[i] = nL * env * 0.85;
        right[i] = nR * env * 0.85;
      }
    } else if (/chime|bell|sparkle|ding|piano|harp|marimba|kalimba|chord|mnemonic|unlock|badge|success|apple|confirm/.test(id)) {
      const baseFreq = 523.25 * seedFreqOffset * p;
      const ratios = /sparkle|chime|mnemonic|unlock/.test(id) ? [1, 1.25, 1.5, 2, 2.5] : [1, 1.5, 2, 3.01];
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        let sumL = 0;
        let sumR = 0;
        for (let r = 0; r < ratios.length; r++) {
          const delay = r * 0.035;
          if (t < delay) continue;
          const lt = t - delay;
          const env = Math.exp(-lt * (3.2 + r * 1.1)) * (1 - Math.exp(-lt * 450));
          const f = baseFreq * ratios[r];
          const s = Math.sin(2 * Math.PI * f * lt);
          const stereo = r % 2 === 0 ? 0.62 : 0.38;
          sumL += s * env * stereo;
          sumR += s * env * (1 - stereo);
        }
        left[i] = sumL * 0.45;
        right[i] = sumR * 0.45;
      }
    } else if (/boing|spring|elastic|jump|bounce/.test(id)) {
      let phase = 0;
      const base = (/high/.test(id) ? 340 : /low/.test(id) ? 140 : 220) * p;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 6.5) * (1 - Math.exp(-t * 350));
        const freq = base * (1 + 0.45 * Math.sin(2 * Math.PI * 14 * t) * Math.exp(-t * 5));
        phase += 2 * Math.PI * freq / sr;
        const v = (Math.sin(phase) + 0.25 * Math.sin(phase * 2)) * env * 0.65;
        left[i] = v;
        right[i] = v;
      }
    } else if (/pop|bubble|water|drop/.test(id)) {
      let phase = 0;
      const f0 = 320 * seedFreqOffset * p;
      const f1 = f0 * 2.4;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 24) * (1 - Math.exp(-t * 700));
        const freq = f0 + (f1 - f0) * (1 - Math.exp(-t * 38));
        phase += 2 * Math.PI * freq / sr;
        const v = Math.sin(phase) * env * 0.85;
        left[i] = v;
        right[i] = v;
      }
    } else if (/glitch|digital|laser|scan|alert|error|warning|beep/.test(id)) {
      const base = 640 * seedFreqOffset * p;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 11) * (1 - Math.exp(-t * 500));
        const mod = Math.sin(2 * Math.PI * base * 0.25 * t) * 140;
        const s = Math.sin(2 * Math.PI * (base + mod) * t);
        const burst = (i >> 8 & 1) === 0 ? 1 : 0.45;
        left[i] = s * env * burst * 0.55;
        right[i] = s * env * (1.2 - burst * 0.4) * 0.55;
      }
    } else {
      const f1 = 980 * seedFreqOffset * p;
      const f2 = f1 * 2.31;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const clickEnv = Math.exp(-t * 68);
        const bodyEnv = Math.exp(-t * 22);
        const noise = svf.process(rng.nextSigned(), 2400 * p, 1.6, sr).bp * clickEnv * 0.65;
        const modal = (Math.sin(2 * Math.PI * f1 * t) * 0.5 + Math.sin(2 * Math.PI * f2 * t) * 0.28) * bodyEnv * 0.48;
        const v = noise + modal;
        left[i] = v;
        right[i] = v * 0.96 + noise * 0.08;
      }
    }
    return { sampleRate: sr, left, right };
  }
  /**
   * Renders Track 4: Offline Procedural Ambience & Weather Beds (all 21 IDs).
   */
  renderAmbienceBed(ambienceId, totalSamples, outL, outR, gain) {
    const id = ambienceId.trim().toLowerCase();
    if (!id || id === "none" || gain <= 1e-3) return;
    const sr = this.sampleRate;
    const rng = new FastRng(hashString(`amb_${id}`));
    const svfL = new StateVariableFilter();
    const svfR = new StateVariableFilter();
    const isRainOrWater = /rain|water|bubble|storm|thunder/.test(id);
    const isWindOrNature = /wind|soil|botanical|cricket|garden/.test(id);
    const isDark = /dark|space|drone/.test(id);
    const baseNote = isDark ? 65.41 : /keynote|glass|tech/.test(id) ? 130.81 : 110;
    const chordRatios = isDark ? [1, 1.5, 2] : [1, 1.25, 1.5, 1.875];
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sr;
      const fadeIn = Math.min(1, t / 0.8);
      const fadeOut = Math.min(1, (totalSamples - 1 - i) / (sr * 0.8));
      const env = fadeIn * fadeOut * gain;
      let l = 0;
      let r = 0;
      if (isRainOrWater) {
        const cut = /underwater/.test(id) ? 460 : 1850 + Math.sin(t * 0.6) * 350;
        const nL = svfL.process(rng.nextSigned(), cut, 0.9, sr).lp;
        const nR = svfR.process(rng.nextSigned(), cut * 1.05, 0.9, sr).lp;
        l += nL * 0.42;
        r += nR * 0.42;
        if (/thunder/.test(id)) {
          const rumble = Math.sin(2 * Math.PI * 44 * t) * (0.25 + 0.25 * Math.sin(t * 0.9));
          l += rumble * 0.35;
          r += rumble * 0.35;
        }
      } else if (isWindOrNature) {
        const swell = 0.55 + 0.45 * Math.sin(t * 0.45);
        const cut = 520 + swell * 640;
        l += svfL.process(rng.nextSigned(), cut, 1.4, sr).bp * 0.38 * swell;
        r += svfR.process(rng.nextSigned(), cut * 1.07, 1.4, sr).bp * 0.38 * swell;
        if (/cricket/.test(id)) {
          const chirpEnv = Math.max(0, Math.sin(t * Math.PI * 6)) * Math.max(0, Math.sin(t * 1.8));
          const chirp = Math.sin(2 * Math.PI * 4250 * t) * chirpEnv * 0.08;
          l += chirp;
          r += chirp * 0.85;
        }
      }
      const padWeight = isRainOrWater ? 0.09 : isWindOrNature ? 0.14 : 0.34;
      const breathe = 0.82 + 0.18 * Math.sin(t * 0.7);
      for (let c = 0; c < chordRatios.length; c++) {
        const freq = baseNote * chordRatios[c];
        const detune = c % 2 === 0 ? 1.0018 : 0.9982;
        l += Math.sin(2 * Math.PI * freq * t) * padWeight * breathe * 0.3;
        r += Math.sin(2 * Math.PI * freq * detune * t + c * 0.4) * padWeight * breathe * 0.3;
      }
      outL[i] += l * env;
      outR[i] += r * env;
    }
  }
  /**
   * Renders Track 2: Offline Procedural BGM Composer (all 6 presets from SfxCatalog.kt).
   */
  renderProceduralBgm(presetId, totalSamples, outL, outR, gain, fadeInSec = 0.5, fadeOutSec = 1) {
    const id = presetId.trim().toLowerCase();
    if (!id || id === "none" || gain <= 1e-3) return;
    const sr = this.sampleRate;
    const presetConfig = {
      lofi_warm_piano: { bpm: 84, roots: [130.81, 146.83, 164.81, 174.61], scale: [1, 1.25, 1.5, 1.875], bright: 0.35 },
      editorial_minimal_pad: { bpm: 108, roots: [110, 130.81, 146.83, 164.81], scale: [1, 1.5, 2, 2.5], bright: 0.48 },
      upbeat_explainer_marimba: { bpm: 116, roots: [196, 220, 261.63, 293.66], scale: [1, 1.25, 1.5, 2], bright: 0.78 },
      dark_suspense_pulse: { bpm: 96, roots: [65.41, 73.42, 61.74, 65.41], scale: [1, 1.2, 1.5, 1.8], bright: 0.28 },
      cinematic_emotional_strings: { bpm: 78, roots: [98, 110, 130.81, 146.83], scale: [1, 1.25, 1.5, 2], bright: 0.42 },
      playful_toon_plucks: { bpm: 120, roots: [220, 261.63, 293.66, 329.63], scale: [1, 1.25, 1.5, 2], bright: 0.85 }
    };
    const cfg = presetConfig[id] ?? presetConfig.editorial_minimal_pad;
    const beatSec = 60 / cfg.bpm;
    const barSec = beatSec * 4;
    const stepSec = beatSec * 0.5;
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sr;
      const barIdx = Math.floor(t / barSec) % cfg.roots.length;
      const root = cfg.roots[barIdx];
      const beatLocal = t % beatSec;
      const stepIdx = Math.floor(t / stepSec);
      const stepLocal = t % stepSec;
      const kickEnv = Math.exp(-beatLocal * 16);
      const kickFreq = 48 + 75 * Math.exp(-beatLocal * 35);
      const kick = Math.sin(2 * Math.PI * kickFreq * beatLocal) * kickEnv * (id === "dark_suspense_pulse" ? 0.42 : 0.24);
      const noteRatio = cfg.scale[stepIdx % cfg.scale.length];
      const noteFreq = root * 2 * noteRatio;
      const pluckDecay = id.includes("strings") ? 2.4 : id.includes("marimba") || id.includes("toon") ? 9.5 : 5.2;
      const pluckEnv = Math.exp(-stepLocal * pluckDecay) * (1 - Math.exp(-stepLocal * 220));
      const pluck = (Math.sin(2 * Math.PI * noteFreq * stepLocal) + cfg.bright * 0.28 * Math.sin(2 * Math.PI * noteFreq * 2 * stepLocal)) * pluckEnv * 0.26;
      let padL = 0;
      let padR = 0;
      for (let c = 0; c < 3; c++) {
        const f = root * cfg.scale[c];
        padL += Math.sin(2 * Math.PI * f * t) * 0.09;
        padR += Math.sin(2 * Math.PI * f * (1 + (c - 1) * 2e-3) * t + c * 0.7) * 0.09;
      }
      const fadeIn = fadeInSec > 0 ? Math.min(1, t / fadeInSec) : 1;
      const remaining = (totalSamples - 1 - i) / sr;
      const fadeOut = fadeOutSec > 0 ? Math.min(1, remaining / fadeOutSec) : 1;
      const env = fadeIn * fadeOut * gain;
      const panL = stepIdx % 2 === 0 ? 0.62 : 0.38;
      const panR = 1 - panL;
      outL[i] += (kick + padL + pluck * panL) * env;
      outR[i] += (kick + padR + pluck * panR) * env;
    }
  }
  /**
   * Renders a short audition WAV buffer (48 kHz Stereo 16-bit) for SFX Studio Modal.
   */
  renderAuditionSfxWav(sfxId, opts) {
    const pitch = opts?.pitch ?? 1;
    const reverbMode = opts?.reverb ?? "none";
    const gain = opts?.gain ?? 0.9;
    const raw = this.synthesizeProceduralSfx(sfxId, pitch);
    const tailSamples = reverbMode === "none" ? 0 : Math.round(this.sampleRate * 0.9);
    const total = raw.left.length + tailSamples;
    const outL = new Float32Array(total);
    const outR = new Float32Array(total);
    const verb = reverbMode !== "none" ? new StereoReverb(this.sampleRate) : null;
    const lp = new StateVariableFilter();
    const wetAmount = reverbMode === "hall" ? 0.42 : reverbMode === "underwater" ? 0.38 : reverbMode === "room" ? 0.24 : 0;
    for (let i = 0; i < total; i++) {
      let l = i < raw.left.length ? raw.left[i] * gain : 0;
      let r = i < raw.right.length ? raw.right[i] * gain : 0;
      if (reverbMode === "underwater") {
        l = lp.process(l, 720, 0.8, this.sampleRate).lp;
        r = lp.process(r, 720, 0.8, this.sampleRate).lp;
      }
      if (verb) {
        const [wl, wr] = verb.processSample(l, r);
        l += wl * wetAmount;
        r += wr * wetAmount;
      }
      outL[i] = softLimit(l);
      outR[i] = softLimit(r);
    }
    return encodeStereoPcm16Wav(outL, outR, this.sampleRate);
  }
  renderAuditionBgmWav(presetId, durationSec = 5) {
    const total = Math.max(1024, Math.round(Math.max(1, Math.min(15, durationSec)) * this.sampleRate));
    const l = new Float32Array(total);
    const r = new Float32Array(total);
    this.renderProceduralBgm(presetId, total, l, r, 0.85, 0.25, 0.5);
    for (let i = 0; i < total; i++) {
      l[i] = softLimit(l[i]);
      r[i] = softLimit(r[i]);
    }
    return encodeStereoPcm16Wav(l, r, this.sampleRate);
  }
  /**
   * Full 4-Track Offline Mastering Pipeline (48 kHz Stereo 16-bit PCM WAV):
   * Track 1: Voice Over (VO)
   * Track 2: BGM (External file OR 6 Procedural BGM presets)
   * Track 3: SFX Timeline Cues (up to 256 cues, pan/pitch/reverb/gain)
   * Track 4: Ambience Bed (21 procedural atmosphere beds)
   * + Dynamic Sidechain Ducking + Stereo Freeverb + Soft Brickwall Limiter
   */
  async renderFullProjectMix(audio, durationSeconds) {
    const sr = this.sampleRate;
    const safeDuration = Math.max(0.5, Math.min(180, durationSeconds));
    const totalSamples = Math.max(1024, Math.round(safeDuration * sr));
    const voL = new Float32Array(totalSamples);
    const voR = new Float32Array(totalSamples);
    const bgmL = new Float32Array(totalSamples);
    const bgmR = new Float32Array(totalSamples);
    const sfxDryL = new Float32Array(totalSamples);
    const sfxDryR = new Float32Array(totalSamples);
    const sfxWetSendL = new Float32Array(totalSamples);
    const sfxWetSendR = new Float32Array(totalSamples);
    const ambL = new Float32Array(totalSamples);
    const ambR = new Float32Array(totalSamples);
    const impactMask = new Float32Array(totalSamples);
    if (!audio.enabled) {
      const masterLeft2 = new Float32Array(totalSamples);
      const masterRight2 = new Float32Array(totalSamples);
      return {
        sampleRate: sr,
        totalSamples,
        durationSeconds: safeDuration,
        masterLeft: masterLeft2,
        masterRight: masterRight2,
        voLeft: voL,
        voRight: voR,
        bgmLeft: bgmL,
        bgmRight: bgmR,
        wavBuffer: encodeStereoPcm16Wav(masterLeft2, masterRight2, sr)
      };
    }
    if (audio.voFilePath) {
      const decodedVo = await this.decodeExternalAudioFile(audio.voFilePath);
      if (decodedVo) {
        const startOffset = Math.max(0, Math.round(audio.voTrimStartSec * sr));
        const copyLen = Math.min(totalSamples, Math.max(0, decodedVo.left.length - startOffset));
        for (let i = 0; i < copyLen; i++) {
          voL[i] = decodedVo.left[startOffset + i] * audio.voGain;
          voR[i] = decodedVo.right[startOffset + i] * audio.voGain;
        }
      }
    }
    if (audio.bgmFilePath) {
      const decodedBgm = await this.decodeExternalAudioFile(audio.bgmFilePath);
      if (decodedBgm && decodedBgm.left.length > 0) {
        const startOffset = Math.max(0, Math.round(audio.bgmTrimStartSec * sr)) % decodedBgm.left.length;
        for (let i = 0; i < totalSamples; i++) {
          const srcIdx = (startOffset + i) % decodedBgm.left.length;
          const t = i / sr;
          const fadeIn = audio.bgmFadeInSec > 0 ? Math.min(1, t / audio.bgmFadeInSec) : 1;
          const rem = (totalSamples - 1 - i) / sr;
          const fadeOut = audio.bgmFadeOutSec > 0 ? Math.min(1, rem / audio.bgmFadeOutSec) : 1;
          const g = audio.bgmGain * fadeIn * fadeOut;
          bgmL[i] = decodedBgm.left[srcIdx] * g;
          bgmR[i] = decodedBgm.right[srcIdx] * g;
        }
      }
    } else if (audio.musicBed && audio.musicBed !== "none") {
      this.renderProceduralBgm(
        audio.musicBed,
        totalSamples,
        bgmL,
        bgmR,
        audio.bgmGain,
        audio.bgmFadeInSec,
        audio.bgmFadeOutSec
      );
    }
    if (audio.ambienceType && audio.ambienceType !== "none") {
      this.renderAmbienceBed(audio.ambienceType, totalSamples, ambL, ambR, audio.ambienceGain);
    }
    const cues = audio.sfxCues.slice(0, 256);
    for (const cue of cues) {
      const startSample = Math.round(cue.atSec * sr);
      if (startSample >= totalSamples || startSample < 0) continue;
      const sample = this.synthesizeProceduralSfx(cue.type, cue.pitch);
      const pan = Math.max(-1, Math.min(1, cue.pan));
      const panAngle = (pan + 1) * Math.PI / 4;
      const gainL = Math.cos(panAngle) * cue.gain;
      const gainR = Math.sin(panAngle) * cue.gain;
      const reverbSend = cue.reverb === "hall" ? 0.58 : cue.reverb === "underwater" ? 0.48 : cue.reverb === "room" ? 0.3 : 0;
      const isUnderwater = cue.reverb === "underwater";
      const uwFilterL = isUnderwater ? new StateVariableFilter() : null;
      const uwFilterR = isUnderwater ? new StateVariableFilter() : null;
      const impact = isImpactSfx(cue.type);
      const len = Math.min(sample.left.length, totalSamples - startSample);
      for (let i = 0; i < len; i++) {
        let sl = sample.left[i] * gainL;
        let srVal = sample.right[i] * gainR;
        if (uwFilterL && uwFilterR) {
          sl = uwFilterL.process(sl, 720, 0.8, sr).lp;
          srVal = uwFilterR.process(srVal, 720, 0.8, sr).lp;
        }
        const idx = startSample + i;
        sfxDryL[idx] += sl;
        sfxDryR[idx] += srVal;
        if (reverbSend > 0) {
          sfxWetSendL[idx] += sl * reverbSend;
          sfxWetSendR[idx] += srVal * reverbSend;
        }
        if (impact) {
          impactMask[idx] = Math.min(1, impactMask[idx] + Math.max(Math.abs(sl), Math.abs(srVal)));
        }
      }
    }
    const reverb = new StereoReverb(sr);
    const masterLeft = new Float32Array(totalSamples);
    const masterRight = new Float32Array(totalSamples);
    const attackCoeff = 8e-3 * (44100 / sr);
    const releaseCoeff = 22e-5 * (44100 / sr);
    const maxDuck = Math.max(0, Math.min(0.85, audio.duckingDepth || 0.72));
    let sidechainEnv = 0;
    for (let i = 0; i < totalSamples; i++) {
      const voLevel = Math.max(Math.abs(voL[i]), Math.abs(voR[i]));
      const trigger = Math.min(1, voLevel * 2.4 + impactMask[i] * 0.75);
      const coeff = trigger > sidechainEnv ? attackCoeff : releaseCoeff;
      sidechainEnv += (trigger - sidechainEnv) * coeff;
      const duckGain = audio.sidechainDucking ? 1 - Math.min(maxDuck, sidechainEnv * maxDuck * 1.35) : 1;
      const [wetL, wetR] = reverb.processSample(sfxWetSendL[i], sfxWetSendR[i]);
      const sumL = (voL[i] + sfxDryL[i] + wetL * 0.42 + (bgmL[i] + ambL[i]) * duckGain) * audio.masterGain;
      const sumR = (voR[i] + sfxDryR[i] + wetR * 0.42 + (bgmR[i] + ambR[i]) * duckGain) * audio.masterGain;
      masterLeft[i] = softLimit(sumL);
      masterRight[i] = softLimit(sumR);
    }
    const wavBuffer = encodeStereoPcm16Wav(masterLeft, masterRight, sr);
    return {
      sampleRate: sr,
      totalSamples,
      durationSeconds: safeDuration,
      masterLeft,
      masterRight,
      voLeft: voL,
      voRight: voR,
      bgmLeft: bgmL,
      bgmRight: bgmR,
      wavBuffer
    };
  }
};

// electron/audio/envelopeAnalyzer.ts
function analyzeAudioEnvelopesAoS(opts) {
  const { sampleRate, fps, totalFrames, voLeft, voRight, bgmLeft, bgmRight } = opts;
  const safeFrames = Math.max(1, Math.round(totalFrames));
  const samplesPerFrame = sampleRate / Math.max(1, fps);
  const vo = new Array(safeFrames);
  const bgm = new Array(safeFrames);
  const energy = new Array(safeFrames);
  const alphaBass = 1 - Math.exp(-2 * Math.PI * 220 / sampleRate);
  const alphaMid = 1 - Math.exp(-2 * Math.PI * 2400 / sampleRate);
  let lpBass = 0;
  let lpMid = 0;
  let prevVoRms = 0;
  let smoothMouth = 0;
  let rollingBassAvg = 0.05;
  let prevBgmRms = 0;
  for (let f = 0; f < safeFrames; f++) {
    const s0 = Math.floor(f * samplesPerFrame);
    const s1 = Math.min(Math.max(voLeft.length, bgmLeft.length), Math.floor((f + 1) * samplesPerFrame));
    const count = Math.max(1, s1 - s0);
    let voSq = 0;
    let voPeak = 0;
    let bgmSq = 0;
    let bassSq = 0;
    let midSq = 0;
    let trebSq = 0;
    for (let i = s0; i < s1; i++) {
      const vl = i < voLeft.length ? (voLeft[i] + voRight[i]) * 0.5 : 0;
      const va = Math.abs(vl);
      voSq += vl * vl;
      if (va > voPeak) voPeak = va;
      const bl = i < bgmLeft.length ? (bgmLeft[i] + bgmRight[i]) * 0.5 : 0;
      bgmSq += bl * bl;
      lpBass += alphaBass * (bl - lpBass);
      lpMid += alphaMid * (bl - lpMid);
      const bassSample = lpBass;
      const midSample = lpMid - lpBass;
      const trebSample = bl - lpMid;
      bassSq += bassSample * bassSample;
      midSq += midSample * midSample;
      trebSq += trebSample * trebSample;
    }
    const voRms = Math.min(1, Math.sqrt(voSq / count) * 2.6);
    const voActive = voRms > 0.045;
    const targetMouth = voActive ? Math.min(1, Math.pow(voRms, 0.72) * 1.25) : 0;
    smoothMouth = smoothMouth * 0.45 + targetMouth * 0.55;
    const syllablePulse = Math.max(0, Math.min(1, (voRms - prevVoRms) * 3.8));
    prevVoRms = voRms;
    vo[f] = {
      rms: Number(voRms.toFixed(4)),
      peak: Number(Math.min(1, voPeak).toFixed(4)),
      active: voActive,
      mouthOpen: Number(smoothMouth.toFixed(4)),
      syllablePulse: Number(syllablePulse.toFixed(4))
    };
    const bgmRms = Math.min(1, Math.sqrt(bgmSq / count) * 2.8);
    const bass = Math.min(1, Math.sqrt(bassSq / count) * 3.8);
    const mid = Math.min(1, Math.sqrt(midSq / count) * 3.4);
    const treble = Math.min(1, Math.sqrt(trebSq / count) * 4.2);
    rollingBassAvg = rollingBassAvg * 0.92 + bass * 0.08;
    const beatIntensity = Math.max(0, Math.min(1, (bass - rollingBassAvg * 1.15) * 3.2));
    const beat = beatIntensity > 0.22;
    const onset = Math.max(0, Math.min(1, (bgmRms - prevBgmRms) * 4.5));
    prevBgmRms = bgmRms;
    bgm[f] = {
      rms: Number(bgmRms.toFixed(4)),
      bass: Number(bass.toFixed(4)),
      mid: Number(mid.toFixed(4)),
      treble: Number(treble.toFixed(4)),
      beat,
      beatIntensity: Number(beatIntensity.toFixed(4)),
      onset: Number(onset.toFixed(4))
    };
    energy[f] = Number(Math.min(1, Math.max(voRms, bgmRms)).toFixed(4));
  }
  return {
    fps,
    totalFrames: safeFrames,
    vo,
    bgm,
    energy
  };
}

// electron/render/ffmpegLocator.ts
var import_node_fs4 = __toESM(require("node:fs"));
var import_node_path4 = __toESM(require("node:path"));
var import_node_child_process2 = require("node:child_process");
function isExecutableFile(p) {
  if (!p) return false;
  try {
    const st = import_node_fs4.default.statSync(p);
    return st.isFile() && st.size > 0;
  } catch {
    return false;
  }
}
function whichBinary(name) {
  try {
    const cmd = process.platform === "win32" ? "where" : "which";
    const out = (0, import_node_child_process2.execFileSync)(cmd, [name], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split(/\r?\n/).map((l) => l.trim()).find(Boolean);
    return out && isExecutableFile(out) ? out : null;
  } catch {
    return null;
  }
}
function locateFfmpegBinaries(opts) {
  const exeSuffix = process.platform === "win32" ? ".exe" : "";
  const ffmpegName = `ffmpeg${exeSuffix}`;
  const ffprobeName = `ffprobe${exeSuffix}`;
  if (isExecutableFile(process.env.CTVS_FFMPEG_PATH)) {
    const envFfmpeg = process.env.CTVS_FFMPEG_PATH;
    const siblingProbe = import_node_path4.default.join(import_node_path4.default.dirname(envFfmpeg), ffprobeName);
    const envProbe = isExecutableFile(process.env.CTVS_FFPROBE_PATH) ? process.env.CTVS_FFPROBE_PATH : isExecutableFile(siblingProbe) ? siblingProbe : whichBinary(ffprobeName);
    return { ffmpegPath: envFfmpeg, ffprobePath: envProbe, source: "env" };
  }
  if (opts?.resourcesPath) {
    const binDir = import_node_path4.default.join(opts.resourcesPath, "bin", `${process.platform}-${process.arch}`);
    const bundledFfmpeg = import_node_path4.default.join(binDir, ffmpegName);
    const bundledFfprobe = import_node_path4.default.join(binDir, ffprobeName);
    if (isExecutableFile(bundledFfmpeg)) {
      return {
        ffmpegPath: bundledFfmpeg,
        ffprobePath: isExecutableFile(bundledFfprobe) ? bundledFfprobe : whichBinary(ffprobeName),
        source: "bundled"
      };
    }
  }
  if (opts?.desktopRoot) {
    const devDir = import_node_path4.default.join(opts.desktopRoot, "resources", "bin", `${process.platform}-${process.arch}`);
    const devFfmpeg = import_node_path4.default.join(devDir, ffmpegName);
    const devFfprobe = import_node_path4.default.join(devDir, ffprobeName);
    if (isExecutableFile(devFfmpeg)) {
      return {
        ffmpegPath: devFfmpeg,
        ffprobePath: isExecutableFile(devFfprobe) ? devFfprobe : whichBinary(ffprobeName),
        source: "dev-resources"
      };
    }
  }
  const sysFfmpeg = whichBinary(ffmpegName);
  const sysFfprobe = whichBinary(ffprobeName);
  if (sysFfmpeg) {
    return { ffmpegPath: sysFfmpeg, ffprobePath: sysFfprobe, source: "system-path" };
  }
  return { ffmpegPath: null, ffprobePath: null, source: "missing" };
}

// electron/render/encoderProbe.ts
var import_node_child_process3 = require("node:child_process");
var import_node_util2 = require("node:util");
var execFileAsync2 = (0, import_node_util2.promisify)(import_node_child_process3.execFile);
var ENCODER_PRIORITY = [
  "h264_nvenc",
  "h264_qsv",
  "h264_amf",
  "libx264"
];
async function getFfmpegVersion(ffmpegPath) {
  try {
    const { stdout } = await execFileAsync2(ffmpegPath, ["-version"], { timeout: 5e3 });
    const firstLine = stdout.split(/\r?\n/)[0] ?? "unknown";
    return firstLine.trim();
  } catch {
    return "unavailable";
  }
}
async function listCompiledEncoders(ffmpegPath) {
  const set = /* @__PURE__ */ new Set();
  try {
    const { stdout } = await execFileAsync2(ffmpegPath, ["-hide_banner", "-encoders"], { timeout: 5e3 });
    for (const enc of ENCODER_PRIORITY) {
      if (new RegExp(`\\b${enc}\\b`).test(stdout)) {
        set.add(enc);
      }
    }
  } catch {
  }
  return set;
}
async function testEncoderRuntime(ffmpegPath, encoder) {
  try {
    await execFileAsync2(
      ffmpegPath,
      [
        "-hide_banner",
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=black:s=256x256:r=30:d=0.14",
        "-frames:v",
        "4",
        "-c:v",
        encoder,
        "-pix_fmt",
        "yuv420p",
        "-f",
        "null",
        "-"
      ],
      { timeout: 6e3 }
    );
    return { ok: true };
  } catch (err) {
    const msg = err?.stderr || err.message || "probe failed";
    return { ok: false, reason: msg.split(/\r?\n/).find(Boolean)?.slice(0, 140) || "probe failed" };
  }
}
function selectBestEncoder(available, preference = "auto") {
  if (preference !== "auto" && available[preference]) {
    return preference;
  }
  for (const enc of ENCODER_PRIORITY) {
    if (available[enc]) return enc;
  }
  return "libx264";
}
async function probeHardwareEncoders(opts) {
  const notes = [];
  const available = {
    h264_nvenc: false,
    h264_qsv: false,
    h264_amf: false,
    libx264: false
  };
  if (!opts.ffmpegPath) {
    notes.push("FFmpeg binary not found. Place ffmpeg.exe in resources/bin/win32-x64 or set CTVS_FFMPEG_PATH.");
    return {
      ffmpegPath: null,
      ffprobePath: opts.ffprobePath,
      ffmpegVersion: "not installed",
      selectedEncoder: "libx264",
      availableEncoders: available,
      probeNotes: notes,
      probedAtIso: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  const version = await getFfmpegVersion(opts.ffmpegPath);
  const compiled = opts.runtimeTester ? new Set(ENCODER_PRIORITY) : await listCompiledEncoders(opts.ffmpegPath);
  const tester = opts.runtimeTester ?? testEncoderRuntime;
  for (const enc of ENCODER_PRIORITY) {
    if (!compiled.has(enc)) {
      notes.push(`${enc}: not compiled in this FFmpeg build`);
      continue;
    }
    const res = await tester(opts.ffmpegPath, enc);
    available[enc] = res.ok;
    if (res.ok) {
      notes.push(`${enc}: verified working`);
    } else {
      notes.push(`${enc}: unavailable (${res.reason ?? "driver not detected"})`);
    }
  }
  const selectedEncoder = selectBestEncoder(available, "auto");
  return {
    ffmpegPath: opts.ffmpegPath,
    ffprobePath: opts.ffprobePath,
    ffmpegVersion: version,
    selectedEncoder,
    availableEncoders: available,
    probeNotes: notes,
    probedAtIso: (/* @__PURE__ */ new Date()).toISOString()
  };
}

// electron/render/ffmpegExportPipeline.ts
var import_node_fs5 = __toESM(require("node:fs"));
var import_node_path5 = __toESM(require("node:path"));
var import_node_child_process4 = require("node:child_process");
function buildFfmpegExportArgs(opts) {
  const args = [
    "-y",
    "-hide_banner",
    "-v",
    "error",
    // Input 0: Raw RGBA frames piped deterministically over stdin
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgba",
    "-s",
    `${opts.width}x${opts.height}`,
    "-r",
    String(opts.fps),
    "-i",
    "pipe:0"
  ];
  if (opts.audioWavPath) {
    args.push("-i", opts.audioWavPath);
  }
  const bitrateMap = {
    draft: { crf: 25, cq: 27, bitrate: "6M" },
    standard: { crf: 20, cq: 22, bitrate: "12M" },
    high: { crf: 17, cq: 19, bitrate: "20M" },
    master: { crf: 14, cq: 16, bitrate: "35M" }
  };
  const tier = bitrateMap[opts.quality] ?? bitrateMap.high;
  args.push("-map", "0:v:0");
  if (opts.audioWavPath) {
    args.push("-map", "1:a:0");
  }
  args.push("-c:v", opts.encoder);
  if (opts.encoder === "h264_nvenc") {
    args.push("-preset", opts.quality === "draft" ? "p3" : "p5", "-rc", "vbr", "-cq", String(tier.cq), "-b:v", "0");
  } else if (opts.encoder === "h264_qsv") {
    args.push("-preset", opts.quality === "draft" ? "veryfast" : "medium", "-global_quality", String(tier.cq));
  } else if (opts.encoder === "h264_amf") {
    args.push(
      "-quality",
      opts.quality === "draft" ? "speed" : "quality",
      "-rc",
      "cqp",
      "-qp_i",
      String(tier.cq),
      "-qp_p",
      String(tier.cq)
    );
  } else {
    args.push(
      "-preset",
      opts.quality === "draft" ? "veryfast" : opts.quality === "master" ? "slow" : "medium",
      "-crf",
      String(tier.crf)
    );
  }
  args.push(
    "-pix_fmt",
    "yuv420p",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-colorspace",
    "bt709"
  );
  if (opts.audioWavPath) {
    args.push(
      "-c:a",
      "aac",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-b:a",
      `${opts.audioBitrateKbps ?? 192}k`,
      "-shortest"
    );
  }
  args.push("-movflags", "+faststart", opts.outputPath);
  return args;
}
function forceKillProcessTree(proc) {
  if (!proc || proc.killed || !proc.pid) return;
  try {
    if (process.platform === "win32") {
      (0, import_node_child_process4.execFileSync)("taskkill", ["/F", "/T", "/PID", String(proc.pid)], { stdio: "ignore" });
    } else {
      proc.kill("SIGKILL");
    }
  } catch {
    try {
      proc.kill();
    } catch {
    }
  }
}
var FfmpegFramePipeSession = class {
  constructor(opts) {
    this.opts = opts;
    import_node_fs5.default.mkdirSync(import_node_path5.default.dirname(opts.outputPath), { recursive: true });
    const args = buildFfmpegExportArgs(opts);
    this.proc = (0, import_node_child_process4.spawn)(opts.ffmpegPath, args, {
      stdio: ["pipe", "ignore", "pipe"],
      windowsHide: true
    });
    this.exitPromise = new Promise((resolve, reject) => {
      this.resolveExit = resolve;
      this.rejectExit = reject;
    });
    this.proc.stderr?.on("data", (chunk) => {
      const text = chunk.toString("utf8").trim();
      if (text) {
        this.stderrLines.push(text);
        if (this.stderrLines.length > 40) this.stderrLines.shift();
      }
    });
    this.proc.on("error", (err) => {
      this.closed = true;
      this.rejectExit(err);
    });
    this.proc.on("close", (code) => {
      this.closed = true;
      this.resolveExit(code ?? -1);
    });
  }
  proc = null;
  stderrLines = [];
  closed = false;
  cancelled = false;
  exitPromise;
  resolveExit;
  rejectExit;
  async writeFrameRgba(rgba) {
    if (this.cancelled) {
      throw new Error("Export cancelled by user.");
    }
    if (this.closed || !this.proc || !this.proc.stdin) {
      throw new Error(`FFmpeg stdin closed unexpectedly. ${this.getStderrSummary()}`);
    }
    const expectedBytes = this.opts.width * this.opts.height * 4;
    if (rgba.byteLength !== expectedBytes) {
      throw new Error(`Frame RGBA byte size mismatch: expected ${expectedBytes}, got ${rgba.byteLength}`);
    }
    const buf = Buffer.isBuffer(rgba) ? rgba : Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
    const stdin = this.proc.stdin;
    if (!stdin.write(buf)) {
      await new Promise((resolve, reject) => {
        const onDrain = () => {
          cleanup();
          resolve();
        };
        const onError = (err) => {
          cleanup();
          reject(err);
        };
        const onClose = () => {
          cleanup();
          reject(new Error(`FFmpeg closed while waiting for stdin drain. ${this.getStderrSummary()}`));
        };
        const cleanup = () => {
          stdin.off("drain", onDrain);
          stdin.off("error", onError);
          stdin.off("close", onClose);
        };
        stdin.once("drain", onDrain);
        stdin.once("error", onError);
        stdin.once("close", onClose);
      });
    }
  }
  async finish() {
    if (this.cancelled) {
      throw new Error("Export cancelled.");
    }
    if (this.proc?.stdin && !this.proc.stdin.writableEnded) {
      this.proc.stdin.end();
    }
    const code = await this.exitPromise;
    if (code !== 0) {
      throw new Error(`FFmpeg exited with code ${code}: ${this.getStderrSummary()}`);
    }
  }
  cancel() {
    this.cancelled = true;
    if (this.proc) {
      try {
        this.proc.stdin?.destroy();
      } catch {
      }
      forceKillProcessTree(this.proc);
    }
  }
  getStderrSummary() {
    return this.stderrLines.join(" | ").slice(-500);
  }
};

// electron/render/ffprobeValidator.ts
var import_node_fs6 = __toESM(require("node:fs"));
var import_node_child_process5 = require("node:child_process");
var import_node_util3 = require("node:util");
var execFileAsync3 = (0, import_node_util3.promisify)(import_node_child_process5.execFile);
function parseFraction(rate) {
  if (!rate) return 0;
  const parts = rate.split("/");
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) return num / den;
  }
  const n = Number(rate);
  return Number.isFinite(n) ? n : 0;
}
async function validateMp4WithFfprobe(opts) {
  const errors = [];
  if (!import_node_fs6.default.existsSync(opts.filePath)) {
    return {
      valid: false,
      filePath: opts.filePath,
      fileSizeBytes: 0,
      durationSeconds: 0,
      videoCodec: "",
      width: 0,
      height: 0,
      pixelFormat: "",
      fps: 0,
      frameCount: 0,
      hasAudio: false,
      audioCodec: "",
      audioSampleRate: 0,
      audioChannels: 0,
      errors: ["Output MP4 file does not exist."]
    };
  }
  const fileSizeBytes = import_node_fs6.default.statSync(opts.filePath).size;
  if (fileSizeBytes < 1024) {
    errors.push(`Output MP4 file size is too small (${fileSizeBytes} bytes).`);
  }
  if (!opts.ffprobePath) {
    return {
      valid: errors.length === 0,
      filePath: opts.filePath,
      fileSizeBytes,
      durationSeconds: opts.expectedDurationSeconds,
      videoCodec: "unverified (ffprobe missing)",
      width: opts.expectedWidth,
      height: opts.expectedHeight,
      pixelFormat: "yuv420p",
      fps: opts.expectedFps,
      frameCount: Math.round(opts.expectedDurationSeconds * opts.expectedFps),
      hasAudio: opts.expectAudio,
      audioCodec: opts.expectAudio ? "aac" : "",
      audioSampleRate: opts.expectAudio ? 48e3 : 0,
      audioChannels: opts.expectAudio ? 2 : 0,
      errors
    };
  }
  const { stdout } = await execFileAsync3(
    opts.ffprobePath,
    [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      "-count_frames",
      opts.filePath
    ],
    { timeout: 15e3 }
  );
  const parsed = JSON.parse(stdout);
  const streams = parsed.streams ?? [];
  const vStream = streams.find((s) => s.codec_type === "video");
  const aStream = streams.find((s) => s.codec_type === "audio");
  if (!vStream) {
    errors.push("No video stream found in output MP4.");
  }
  const videoCodec = String(vStream?.codec_name ?? "");
  const width = Number(vStream?.width ?? 0);
  const height = Number(vStream?.height ?? 0);
  const pixelFormat = String(vStream?.pix_fmt ?? "");
  const fps = Number(parseFraction(String(vStream?.avg_frame_rate ?? vStream?.r_frame_rate ?? "0")).toFixed(2));
  const frameCount = Number(vStream?.nb_read_frames ?? vStream?.nb_frames ?? 0);
  const durationSeconds = Number(Number(parsed.format?.duration ?? vStream?.duration ?? 0).toFixed(3));
  const hasAudio = Boolean(aStream);
  const audioCodec = String(aStream?.codec_name ?? "");
  const audioSampleRate = Number(aStream?.sample_rate ?? 0);
  const audioChannels = Number(aStream?.channels ?? 0);
  if (videoCodec !== "h264") errors.push(`Expected H.264 video codec, got '${videoCodec}'.`);
  if (width !== opts.expectedWidth || height !== opts.expectedHeight) {
    errors.push(`Resolution mismatch: expected ${opts.expectedWidth}x${opts.expectedHeight}, got ${width}x${height}.`);
  }
  if (pixelFormat !== "yuv420p") {
    errors.push(`Expected pixel format yuv420p for Windows/social compatibility, got '${pixelFormat}'.`);
  }
  if (Math.abs(durationSeconds - opts.expectedDurationSeconds) > 0.35) {
    errors.push(`Duration drift: expected ~${opts.expectedDurationSeconds}s, got ${durationSeconds}s.`);
  }
  if (opts.expectAudio) {
    if (!hasAudio) errors.push("Expected audio stream, but none was muxed.");
    else if (audioCodec !== "aac") errors.push(`Expected AAC audio codec, got '${audioCodec}'.`);
    else if (audioSampleRate !== 48e3) errors.push(`Expected 48000 Hz audio sample rate, got ${audioSampleRate} Hz.`);
  }
  return {
    valid: errors.length === 0,
    filePath: opts.filePath,
    fileSizeBytes,
    durationSeconds,
    videoCodec,
    width,
    height,
    pixelFormat,
    fps,
    frameCount,
    hasAudio,
    audioCodec,
    audioSampleRate,
    audioChannels,
    errors
  };
}

// electron/main.ts
registerStudioAssetPrivileges();
import_electron2.app.commandLine.appendSwitch("enable-webgl");
import_electron2.app.commandLine.appendSwitch("ignore-gpu-blocklist");
var IS_DEV = Boolean(process.env.VITE_DEV_SERVER_URL);
var DESKTOP_ROOT = import_node_path6.default.resolve(__dirname, "..");
var APP_DIST_DIR = import_node_path6.default.join(DESKTOP_ROOT, "dist");
var SFX_DIR = import_electron2.app.isPackaged ? import_node_path6.default.join(process.resourcesPath, "sfx") : import_node_path6.default.join(DESKTOP_ROOT, "resources", "sfx");
var mediaRegistry = /* @__PURE__ */ new Map();
var mainWindow = null;
var cachedProbe = null;
var activeExports = /* @__PURE__ */ new Map();
function getTempWorkDir() {
  const dir = import_node_path6.default.join(import_node_os.default.tmpdir(), "codetovideostudio-v5");
  import_node_fs7.default.mkdirSync(dir, { recursive: true });
  return dir;
}
function cleanupStaleTempFiles() {
  const dir = getTempWorkDir();
  try {
    for (const entry of import_node_fs7.default.readdirSync(dir)) {
      if (entry.startsWith("export-")) {
        import_node_fs7.default.rmSync(import_node_path6.default.join(dir, entry), { recursive: true, force: true });
      }
    }
  } catch {
  }
}
function emitExportProgress(event) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("export:progress", event);
  }
}
async function getEncoderProbe(forceRefresh = false) {
  if (cachedProbe && !forceRefresh) return cachedProbe;
  const bins = locateFfmpegBinaries({
    resourcesPath: import_electron2.app.isPackaged ? process.resourcesPath : void 0,
    desktopRoot: DESKTOP_ROOT
  });
  cachedProbe = await probeHardwareEncoders({
    ffmpegPath: bins.ffmpegPath,
    ffprobePath: bins.ffprobePath
  });
  return cachedProbe;
}
function createMainWindow() {
  const win = new import_electron2.BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1180,
    minHeight: 740,
    backgroundColor: "#0B0E14",
    title: "CodeToVideoStudio v5.0",
    show: false,
    webPreferences: {
      preload: import_node_path6.default.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });
  win.once("ready-to-show", () => win.show());
  if (IS_DEV && process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void win.loadURL(`${STUDIO_ASSET_SCHEME}://app/index.html`);
  }
  return win;
}
async function createHiddenExportWindow(width, height) {
  const exportWin = new import_electron2.BrowserWindow({
    width: Math.min(1920, Math.max(320, width)),
    height: Math.min(1080, Math.max(320, height)),
    show: false,
    backgroundColor: "#000000",
    webPreferences: {
      contextIsolation: false,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      offscreen: false
    }
  });
  const targetUrl = IS_DEV && process.env.VITE_DEV_SERVER_URL ? `${process.env.VITE_DEV_SERVER_URL.replace(/\/$/, "")}/export-worker.html` : `${STUDIO_ASSET_SCHEME}://app/export-worker.html`;
  await exportWin.loadURL(targetUrl);
  return exportWin;
}
function buildPropsObject(project) {
  const out = {};
  for (const p of project.props) {
    if (p.type === "BOOLEAN") out[p.key] = p.value === "true";
    else if (p.type === "RANGE") out[p.key] = Number(p.value) || 0;
    else out[p.key] = p.value;
  }
  return out;
}
async function runExportJob(config, audioEngine) {
  const job = {
    jobId: config.jobId,
    cancelled: false,
    pipe: null,
    exportWin: null,
    tempFiles: []
  };
  activeExports.set(config.jobId, job);
  const totalFrames = Math.max(1, Math.min(10800, Math.round(config.project.durationSeconds * config.fps)));
  const startWallMs = Date.now();
  try {
    emitExportProgress({
      jobId: config.jobId,
      stage: "probing",
      frame: 0,
      totalFrames,
      percent: 2,
      fpsActual: 0,
      etaSeconds: 0,
      encoder: config.encoderPreference,
      message: "Probing FFmpeg hardware encoders (NVENC / QSV / AMF / libx264)..."
    });
    const probe = await getEncoderProbe(false);
    if (!probe.ffmpegPath) {
      throw new Error("FFmpeg binary not available. Run fetch:ffmpeg or configure CTVS_FFMPEG_PATH.");
    }
    const chosenEncoder = selectBestEncoder(probe.availableEncoders, config.encoderPreference);
    let wavTempPath = null;
    let audioEnvelope = null;
    if (config.includeAudio && config.project.audio.enabled) {
      emitExportProgress({
        jobId: config.jobId,
        stage: "audio",
        frame: 0,
        totalFrames,
        percent: 8,
        fpsActual: 0,
        etaSeconds: 0,
        encoder: chosenEncoder,
        message: "Rendering 4-track 48 kHz stereo audio mix & audio.react envelopes..."
      });
      const mix = await audioEngine.renderFullProjectMix(config.project.audio, config.project.durationSeconds);
      audioEnvelope = analyzeAudioEnvelopesAoS({
        sampleRate: mix.sampleRate,
        fps: config.fps,
        totalFrames,
        voLeft: mix.voLeft,
        voRight: mix.voRight,
        bgmLeft: mix.bgmLeft,
        bgmRight: mix.bgmRight
      });
      wavTempPath = import_node_path6.default.join(getTempWorkDir(), `export-${config.jobId}.wav`);
      import_node_fs7.default.writeFileSync(wavTempPath, mix.wavBuffer);
      job.tempFiles.push(wavTempPath);
    }
    if (job.cancelled) throw new Error("Export cancelled by user.");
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
      audioBitrateKbps: config.audioBitrateKbps
    });
    const propsMap = buildPropsObject(config.project);
    const captions = config.project.subtitles.map((s) => ({
      start: s.startSec,
      end: s.endSec,
      text: s.text
    }));
    const renderStartMs = Date.now();
    for (let frame = 0; frame < totalFrames; frame++) {
      if (job.cancelled) throw new Error("Export cancelled by user.");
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
          enabled: captions.length > 0 && String(config.project.captionStyle) !== "none",
          cues: captions,
          preset: config.project.captionStyle || "pill_highlight",
          accentColor: "#38BDF8",
          yRatio: 0.82
        },
        audioReact: audioEnvelope,
        overlayExportMode: "normal",
        motionBlurSamples: 1
      };
      const rawRgba = await job.exportWin.webContents.executeJavaScript(
        `window.__ctvsRenderSingleFrame(${JSON.stringify(payload)})`,
        true
      );
      const rgbaArray = rawRgba instanceof Uint8Array ? rawRgba : rawRgba instanceof ArrayBuffer ? new Uint8Array(rawRgba) : ArrayBuffer.isView(rawRgba) ? new Uint8Array(rawRgba.buffer, rawRgba.byteOffset, rawRgba.byteLength) : new Uint8Array(rawRgba);
      await job.pipe.writeFrameRgba(rgbaArray);
      if (frame % 3 === 0 || frame === totalFrames - 1) {
        const elapsedSec = Math.max(0.05, (Date.now() - renderStartMs) / 1e3);
        const fpsActual = Number(((frame + 1) / elapsedSec).toFixed(1));
        const remainingFrames = totalFrames - (frame + 1);
        const etaSeconds = fpsActual > 0 ? Math.round(remainingFrames / fpsActual) : 0;
        const pct = Math.min(94, 10 + Math.round((frame + 1) / totalFrames * 84));
        emitExportProgress({
          jobId: config.jobId,
          stage: "rendering",
          frame: frame + 1,
          totalFrames,
          percent: pct,
          fpsActual,
          etaSeconds,
          encoder: chosenEncoder,
          message: `Encoding frame ${frame + 1}/${totalFrames} via ${chosenEncoder}...`
        });
      }
    }
    emitExportProgress({
      jobId: config.jobId,
      stage: "muxing",
      frame: totalFrames,
      totalFrames,
      percent: 96,
      fpsActual: 0,
      etaSeconds: 1,
      encoder: chosenEncoder,
      message: "Finalizing MP4 container (+faststart)..."
    });
    await job.pipe.finish();
    let validation;
    if (config.verifyWithFfprobe) {
      emitExportProgress({
        jobId: config.jobId,
        stage: "verifying",
        frame: totalFrames,
        totalFrames,
        percent: 98,
        fpsActual: 0,
        etaSeconds: 0,
        encoder: chosenEncoder,
        message: "Verifying MP4 video/audio streams with ffprobe..."
      });
      validation = await validateMp4WithFfprobe({
        ffprobePath: probe.ffprobePath,
        filePath: config.outputPath,
        expectedWidth: config.width,
        expectedHeight: config.height,
        expectedFps: config.fps,
        expectedDurationSeconds: config.project.durationSeconds,
        expectAudio: Boolean(wavTempPath)
      });
      if (!validation.valid) {
        throw new Error(`ffprobe verification failed: ${validation.errors.join("; ")}`);
      }
    }
    const totalSec = ((Date.now() - startWallMs) / 1e3).toFixed(1);
    emitExportProgress({
      jobId: config.jobId,
      stage: "done",
      frame: totalFrames,
      totalFrames,
      percent: 100,
      fpsActual: Number((totalFrames / Math.max(0.1, Number(totalSec))).toFixed(1)),
      etaSeconds: 0,
      encoder: chosenEncoder,
      message: `Export complete in ${totalSec}s (${chosenEncoder}).`,
      outputPath: config.outputPath,
      ffprobeSummary: validation
    });
  } catch (err) {
    const isCancel = job.cancelled || /cancel/i.test(err.message);
    emitExportProgress({
      jobId: config.jobId,
      stage: isCancel ? "cancelled" : "error",
      frame: 0,
      totalFrames,
      percent: 0,
      fpsActual: 0,
      etaSeconds: 0,
      encoder: config.encoderPreference,
      message: isCancel ? "Export cancelled and cleaned up." : `Export failed: ${err.message}`,
      errorDetails: isCancel ? void 0 : err.stack || err.message
    });
  } finally {
    if (job.exportWin && !job.exportWin.isDestroyed()) {
      job.exportWin.destroy();
    }
    for (const f of job.tempFiles) {
      try {
        if (import_node_fs7.default.existsSync(f)) import_node_fs7.default.unlinkSync(f);
      } catch {
      }
    }
    activeExports.delete(config.jobId);
  }
}
function registerIpcHandlers(store, audioEngine) {
  import_electron2.ipcMain.handle("projects:list", () => store.loadOrCreateDefault());
  import_electron2.ipcMain.handle("projects:save", (_e, project) => store.save(project));
  import_electron2.ipcMain.handle("projects:delete", (_e, projectId) => ({ ok: store.delete(projectId) }));
  import_electron2.ipcMain.handle("projects:duplicate", (_e, projectId) => store.duplicate(projectId));
  import_electron2.ipcMain.handle("projects:import", async () => {
    const res = await import_electron2.dialog.showOpenDialog({
      title: "Import CodeToVideoStudio Project (.json)",
      filters: [{ name: "Studio Project JSON", extensions: ["json"] }],
      properties: ["openFile"]
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const content = import_node_fs7.default.readFileSync(res.filePaths[0], "utf8");
    return store.importFromJsonString(content);
  });
  import_electron2.ipcMain.handle("projects:export", async (_e, project) => {
    const res = await import_electron2.dialog.showSaveDialog({
      title: "Export Project JSON",
      defaultPath: `${project.name.replace(/[^a-zA-Z0-9_-]+/g, "_")}.json`,
      filters: [{ name: "Studio Project JSON", extensions: ["json"] }]
    });
    if (res.canceled || !res.filePath) return { ok: false };
    import_node_fs7.default.writeFileSync(res.filePath, store.exportToJsonString(project), "utf8");
    return { ok: true, path: res.filePath };
  });
  import_electron2.ipcMain.handle("recovery:save", (_e, project) => {
    store.saveRecoverySnapshot(project);
    return { ok: true };
  });
  import_electron2.ipcMain.handle("recovery:get", () => store.getRecoverySnapshot());
  import_electron2.ipcMain.handle("recovery:clear", () => {
    store.clearRecoverySnapshot();
    return { ok: true };
  });
  import_electron2.ipcMain.handle("media:pick", async (_e, kind) => {
    const filterMap = {
      image: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "svg"] }],
      audio: [{ name: "Audio Files", extensions: ["wav", "mp3", "m4a", "aac", "ogg"] }],
      video: [{ name: "Video Files", extensions: ["mp4", "mov", "webm"] }]
    };
    const res = await import_electron2.dialog.showOpenDialog({
      title: `Import ${kind.toUpperCase()} Asset`,
      filters: filterMap[kind],
      properties: ["openFile"]
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    const stat = import_node_fs7.default.statSync(filePath);
    const id = createUuid();
    mediaRegistry.set(id, filePath);
    const fileName = import_node_path6.default.basename(filePath);
    return {
      id,
      alias: fileName.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_]/g, "_"),
      kind,
      fileName,
      filePath,
      mimeType: kind === "audio" ? "audio/*" : kind === "video" ? "video/*" : "image/*",
      bytes: stat.size,
      addedAtEpochMs: Date.now()
    };
  });
  import_electron2.ipcMain.handle("export:pick-path", async (_e, defaultFileName) => {
    const res = await import_electron2.dialog.showSaveDialog({
      title: "Export Rendered Video (MP4)",
      defaultPath: import_node_path6.default.join(import_electron2.app.getPath("videos"), defaultFileName || "studio_export.mp4"),
      filters: [{ name: "MP4 Video (H.264 + AAC)", extensions: ["mp4"] }]
    });
    return res.canceled ? null : res.filePath ?? null;
  });
  import_electron2.ipcMain.handle("system:reveal", (_e, targetPath) => {
    if (targetPath && import_node_fs7.default.existsSync(targetPath)) {
      import_electron2.shell.showItemInFolder(targetPath);
      return { ok: true };
    }
    return { ok: false };
  });
  import_electron2.ipcMain.handle("audio:audition-sfx", (_e, sfxId, opts) => {
    const wav = audioEngine.renderAuditionSfxWav(sfxId, {
      pitch: opts?.pitch,
      reverb: opts?.reverb ?? "none",
      gain: opts?.gain
    });
    return wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength);
  });
  import_electron2.ipcMain.handle("audio:audition-bgm", (_e, presetId, durationSec) => {
    const wav = audioEngine.renderAuditionBgmWav(presetId, durationSec ?? 4.5);
    return wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength);
  });
  import_electron2.ipcMain.handle(
    "audio:analyze-envelope",
    async (_e, audio, durationSeconds, fps) => {
      const mix = await audioEngine.renderFullProjectMix(audio, durationSeconds);
      return analyzeAudioEnvelopesAoS({
        sampleRate: mix.sampleRate,
        fps,
        totalFrames: Math.max(1, Math.round(durationSeconds * fps)),
        voLeft: mix.voLeft,
        voRight: mix.voRight,
        bgmLeft: mix.bgmLeft,
        bgmRight: mix.bgmRight
      });
    }
  );
  import_electron2.ipcMain.handle("export:probe-encoders", (_e, forceRefresh) => getEncoderProbe(forceRefresh));
  import_electron2.ipcMain.handle("export:start", (_e, config) => {
    void runExportJob(config, audioEngine);
    return { jobId: config.jobId };
  });
  import_electron2.ipcMain.handle("export:cancel", (_e, jobId) => {
    const job = activeExports.get(jobId);
    if (!job) return { ok: false };
    job.cancelled = true;
    job.pipe?.cancel();
    if (job.exportWin && !job.exportWin.isDestroyed()) {
      job.exportWin.destroy();
    }
    return { ok: true };
  });
  import_electron2.ipcMain.handle("system:diagnostics", async () => {
    const probe = await getEncoderProbe(false);
    const wavCount = import_node_fs7.default.existsSync(SFX_DIR) ? import_node_fs7.default.readdirSync(SFX_DIR).filter((f) => f.endsWith(".wav")).length : 0;
    return {
      appVersion: import_electron2.app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      electronVersion: process.versions.electron,
      nodeVersion: process.versions.node,
      chromeVersion: process.versions.chrome,
      projectsDir: store.projectsDir,
      tempDir: getTempWorkDir(),
      encoderProbe: probe,
      bundledWavCount: wavCount
    };
  });
}
import_electron2.app.whenReady().then(async () => {
  cleanupStaleTempFiles();
  registerStudioAssetHandler({ appDistDir: APP_DIST_DIR, mediaRegistry });
  const userDataDir = import_node_path6.default.join(import_electron2.app.getPath("userData"), "CodeToVideoStudioV5");
  const store = new ProjectStore(userDataDir);
  const probe = await getEncoderProbe(false);
  const audioEngine = new ProceduralAudioEngineDesktop({
    sfxDir: SFX_DIR,
    ffmpegPath: probe.ffmpegPath,
    sampleRate: 48e3
  });
  registerIpcHandlers(store, audioEngine);
  mainWindow = createMainWindow();
  import_electron2.app.on("activate", () => {
    if (import_electron2.BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});
import_electron2.app.on("before-quit", () => {
  for (const job of activeExports.values()) {
    job.cancelled = true;
    job.pipe?.cancel();
    if (job.exportWin && !job.exportWin.isDestroyed()) {
      job.exportWin.destroy();
    }
  }
  cleanupStaleTempFiles();
});
import_electron2.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    import_electron2.app.quit();
  }
});
