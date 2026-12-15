import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const THREE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const LOADERS_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three-loaders.min.js"), "utf8");
const ENGINE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");

function createCanvas2DStub(w = 1080, h = 1920) {
  const drawOps = [];
  const buf = new Uint8ClampedArray(Math.min(w * h * 4, 64 * 64 * 4));
  const ctx = {
    canvas: null,
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    lineJoin: "miter",
    font: "24px sans-serif",
    textBaseline: "alphabetic",
    textAlign: "left",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    drawOps,
    setTransform() {},
    translate() {},
    scale() {},
    clearRect() { buf.fill(0); },
    fillRect(x, y, rw, rh) {
      drawOps.push({ op: "fillRect", x, y, w: rw, h: rh, fillStyle: this.fillStyle });
      for (let i = 0; i < Math.min(buf.length, 64); i += 4) {
        buf[i] = 180; buf[i + 1] = 190; buf[i + 2] = 200; buf[i + 3] = 255;
      }
    },
    drawImage() {
      for (let i = 0; i < Math.min(buf.length, 64); i += 4) {
        buf[i] = 120; buf[i + 1] = 140; buf[i + 2] = 160; buf[i + 3] = 255;
      }
    },
    getImageData(_x, _y, gw, gh) {
      return { width: gw, height: gh, data: new Uint8ClampedArray(gw * gh * 4).fill(128) };
    },
    putImageData() {},
    save() {}, restore() {}, beginPath() {}, closePath() {},
    rect(x, y, rw, rh) { drawOps.push({ op: "rect", x, y, w: rw, h: rh }); },
    roundRect(x, y, rw, rh, r) { drawOps.push({ op: "roundRect", x, y, w: rw, h: rh, r }); },
    arc() {}, fill() { drawOps.push({ op: "fill", fillStyle: this.fillStyle }); },
    stroke() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(s) { return { width: String(s || "").length * 16 }; },
    fillText(text, x, y) {
      drawOps.push({ op: "fillText", text, x, y, fillStyle: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeText(text, x, y) {
      drawOps.push({ op: "strokeText", text, x, y, strokeStyle: this.strokeStyle });
    }
  };
  const canvas = {
    width: w,
    height: h,
    style: {},
    listeners: new Map(),
    getContext(kind) { return kind === "2d" ? ctx : null; },
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      if (this.listeners.has(type)) this.listeners.get(type).delete(fn);
    }
  };
  ctx.canvas = canvas;
  return { canvas, ctx, drawOps };
}

function loadStudioEngine(previewW = 128, previewH = 128) {
  const { canvas: previewCanvas, ctx: previewCtx, drawOps } = createCanvas2DStub(previewW, previewH);
  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    WeakMap,
    Promise,
    Error,
    TypeError,
    RangeError,
    Float32Array,
    Float64Array,
    Uint8Array,
    Uint8ClampedArray,
    Int16Array,
    Int32Array,
    Uint16Array,
    Uint32Array,
    ArrayBuffer,
    DataView,
    performance: { now: () => 10 },
    requestAnimationFrame: (fn) => fn(16),
    document: {
      fonts: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
      getElementById(id) {
        if (id === "preview") return previewCanvas;
        return null;
      },
      createElement(tag) {
        if (tag === "canvas") return createCanvas2DStub(previewW, previewH).canvas;
        return { style: {} };
      }
    },
    OffscreenCanvas: undefined
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(THREE_SRC, sandbox);
  vm.runInContext(LOADERS_SRC, sandbox);
  vm.runInContext(ENGINE_SRC, sandbox);
  return { StudioEngine: sandbox.StudioEngine, THREE: sandbox.THREE, previewCanvas, previewCtx, drawOps };
}

const SAMPLE_WORD_TIMESTAMPS = {
  format: "codetovideo-word-timestamps",
  schemaVersion: 120,
  projectId: "proj_phase4_demo",
  audioAssetId: "vo_01",
  transcriptSource: "USER_SCRIPT",
  alignmentMethod: "TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT",
  alignmentStatus: "READY",
  language: "id-ID",
  sampleRate: 48000,
  durationSec: 4.0,
  words: [
    { index: 0, word: "Halo,", normalized: "halo", startSec: 0.20, endSec: 0.55, confidence: 0.84, uncertain: false },
    { index: 1, word: "dunia!", normalized: "dunia", startSec: 0.55, endSec: 0.95, confidence: 0.86, uncertain: false },
    { index: 2, word: "Ini", normalized: "ini", startSec: 1.15, endSec: 1.40, confidence: 0.80, uncertain: false },
    { index: 3, word: "momen", normalized: "momen", startSec: 1.40, endSec: 1.85, confidence: 0.82, uncertain: false },
    { index: 4, word: "ledakan", normalized: "ledakan", startSec: 1.85, endSec: 2.35, confidence: 0.88, uncertain: false },
    { index: 5, word: "dan", normalized: "dan", startSec: 2.40, endSec: 2.60, confidence: 0.78, uncertain: false },
    { index: 6, word: "ledakan!", normalized: "ledakan", startSec: 2.60, endSec: 3.15, confidence: 0.89, uncertain: false },
    { index: 7, word: "2026.", normalized: "2026", startSec: 3.25, endSec: 3.80, confidence: 0.75, uncertain: false }
  ],
  metadata: {
    bundledAcousticModelAvailable: false,
    warnings: ["Aligned locally via TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT"]
  }
};

const SAMPLE_DUCKING_CURVE = {
  format: "codetovideo-ducking-curve",
  schemaVersion: 120,
  projectId: "proj_phase4_demo",
  sampleRate: 48000,
  analysisWindowMs: 10,
  points: [
    { timeSec: 0.0, gainDb: 0.0, gainLinear: 1.0 },
    { timeSec: 0.2, gainDb: -4.0, gainLinear: 0.630957 },
    { timeSec: 0.5, gainDb: -8.0, gainLinear: 0.398107 },
    { timeSec: 1.0, gainDb: -8.0, gainLinear: 0.398107 },
    { timeSec: 1.5, gainDb: 0.0, gainLinear: 1.0 }
  ],
  settings: {
    enabled: true,
    duckAmountDb: 8.0,
    attackMs: 80,
    releaseMs: 250,
    thresholdDb: -32.0
  }
};

// =============================================================================
// 10.2 AUTO-KARAOKE TESTS
// =============================================================================

test("Phase 4 (10.2) Auto-Karaoke: exact boundary active word, progress, punctuation, and backward scrubbing", () => {
  const { StudioEngine } = loadStudioEngine();
  const karaoke = StudioEngine.createV12AutoKaraokeSubtitles(SAMPLE_WORD_TIMESTAMPS, {
    maxWordsPerLine: 4,
    animationStyle: "pill"
  });

  assert.equal(karaoke.excludeFromPost, true);
  assert.ok(karaoke.lines.length >= 2, "Sentence punctuation should group lines cleanly");

  // Exact start boundary of word 0 ("Halo,") -> progress = 0, punctuation preserved
  const atStart = karaoke.evaluateAt(0.20);
  assert.equal(atStart.visible, true);
  assert.equal(atStart.activeWord.word, "Halo,");
  assert.equal(atStart.wordProgress, 0);

  // Midpoint of word 0 -> progress = 0.5
  const atMid = karaoke.evaluateAt(0.375);
  assert.equal(atMid.activeWord.word, "Halo,");
  assert.ok(Math.abs(atMid.wordProgress - 0.5) < 1e-6);

  // Exact shared boundary 0.55 between "Halo," [0.20, 0.55] and "dunia!" [0.55, 0.95]
  // Should promote "dunia!" with progress 0 and mark "Halo," as spoken
  const atBoundary = karaoke.evaluateAt(0.55);
  assert.equal(atBoundary.activeWord.word, "dunia!");
  assert.equal(atBoundary.wordProgress, 0);
  assert.equal(atBoundary.words[0].state, "spoken");
  assert.equal(atBoundary.words[1].state, "active");

  // Backward scrubbing from 3.4s back to 0.375s produces identical state
  const later = karaoke.evaluateAt(3.40);
  assert.equal(later.activeWord.word, "2026.");
  const scrubbedBack = karaoke.evaluateAt(0.375);
  assert.deepEqual(scrubbedBack.activeWord, atMid.activeWord);
  assert.equal(scrubbedBack.wordProgress, atMid.wordProgress);
});

test("Phase 4 (10.2) Auto-Karaoke: safe-zone clamping across 9:16 and 16:9, readability, and Canvas 2D render", () => {
  const { StudioEngine } = loadStudioEngine();
  const karaoke = StudioEngine.createV12AutoKaraokeSubtitles(SAMPLE_WORD_TIMESTAMPS, {
    safeZoneProfile: "auto",
    animationStyle: "highlight"
  });

  // Portrait 1080x1920 -> auto selects tiktok_9x16
  const portraitLayout = karaoke.computeSafeLayout(1080, 1920, "Halo, dunia!");
  assert.equal(portraitLayout.profileId, "tiktok_9x16");
  assert.ok(portraitLayout.box.x >= portraitLayout.safeRect.x);
  assert.ok(portraitLayout.box.x + portraitLayout.box.w <= portraitLayout.safeRect.x + portraitLayout.safeRect.w);
  assert.ok(portraitLayout.box.y >= portraitLayout.safeRect.y);
  assert.ok(portraitLayout.box.y + portraitLayout.box.h <= portraitLayout.safeRect.y + portraitLayout.safeRect.h);

  // Landscape 1920x1080 -> auto selects youtube_16x9 (never fixed phone aspect assumption)
  const landscapeLayout = karaoke.computeSafeLayout(1920, 1080, "Halo, dunia!");
  assert.equal(landscapeLayout.profileId, "youtube_16x9");
  assert.ok(landscapeLayout.box.x >= landscapeLayout.safeRect.x);
  assert.ok(landscapeLayout.box.x + landscapeLayout.box.w <= landscapeLayout.safeRect.x + landscapeLayout.safeRect.w);

  // Readability WCAG contrast descriptor for Phase 3 Studio Linter
  const hudDesc = karaoke.getHudLintDescriptor(0.30, 1080, 1920);
  assert.ok(hudDesc);
  assert.equal(hudDesc.excludeFromPost, true);
  assert.ok(hudDesc.contrastRatio >= 7.0, `Expected high WCAG contrast ratio >= 7.0, got ${hudDesc.contrastRatio}`);

  // Canvas 2D render preserves punctuation & draws highlight + base text
  const stub = createCanvas2DStub(1080, 1920);
  const rendered = karaoke.render(stub.ctx, 0.30, 1080, 1920);
  assert.equal(rendered.visible, true);
  const textOps = stub.drawOps.filter((op) => op.op === "fillText");
  assert.equal(textOps.length, 2);
  assert.equal(textOps[0].text, "Halo,");
  assert.equal(textOps[1].text, "dunia!");
  assert.equal(textOps[0].fillStyle, "#FFE14D");
  assert.equal(textOps[1].fillStyle, "#FFFFFF");
});

test("Phase 4 (10.2) Auto-Karaoke: export matches preview timing identically", () => {
  const { StudioEngine } = loadStudioEngine();
  const previewKaraoke = StudioEngine.createV12AutoKaraokeSubtitles(SAMPLE_WORD_TIMESTAMPS);
  const exportKaraoke = StudioEngine.createV12AutoKaraokeSubtitles(SAMPLE_WORD_TIMESTAMPS);
  for (let frame = 0; frame < 120; frame++) {
    const t = frame / 30;
    const p = previewKaraoke.evaluateAt(t);
    const e = exportKaraoke.evaluateAt(t);
    assert.equal(p.visible, e.visible);
    assert.equal(p.lineIndex, e.lineIndex);
    assert.equal(p.activeWordIndexInLine, e.activeWordIndexInLine);
    assert.equal(p.wordProgress, e.wordProgress);
  }
});

// =============================================================================
// 10.3 TIMELINE API TESTS (audio.atWord, audio.betweenWords, timeline.atWord)
// =============================================================================

test("Phase 4 (10.3) audio.atWord & audio.betweenWords: duplicate occurrences, punctuation normalization, missing keyword safety", () => {
  const { StudioEngine } = loadStudioEngine();
  const director = StudioEngine.createV12AudioDirectorRuntime({
    wordTimestamps: SAMPLE_WORD_TIMESTAMPS,
    duckingCurve: SAMPLE_DUCKING_CURVE,
    fps: 30
  });

  // Duplicate word selection ("ledakan" occurs at index 4 [1.85..2.35] and index 6 [2.60..3.15])
  director.setTime(2.10);
  const occ0 = director.atWord("Ledakan!", 0);
  assert.equal(occ0.hit, true);
  assert.equal(occ0.index, 4);
  assert.ok(Math.abs(occ0.progress - 0.5) < 1e-6);
  const occ1Early = director.atWord("ledakan", 1);
  assert.equal(occ1Early.hit, false);

  director.setTime(2.875);
  const occ1 = director.atWord("LEDAKAN", 1);
  assert.equal(occ1.hit, true);
  assert.equal(occ1.index, 6);
  assert.ok(Math.abs(occ1.progress - 0.5) < 1e-6);

  // Missing keyword returns safe no-match without throwing or inventing timestamps
  const missing = director.atWord("nonexistent_keyword", 0);
  assert.equal(missing.hit, false);
  assert.equal(missing.localT, 0);
  assert.equal(missing.progress, 0);
  assert.equal(missing.startSec, 0);
  assert.equal(missing.endSec, 0);
  assert.equal(missing.index, -1);

  // audio.betweenWords ("ini" [1.15] -> "ledakan" occ 0 [2.35])
  director.setTime(1.75);
  const span = director.betweenWords("ini", "ledakan");
  assert.equal(span.active, true);
  assert.equal(span.startSec, 1.15);
  assert.equal(span.endSec, 2.35);
  assert.ok(Math.abs(span.progress - 0.5) < 1e-6);

  // Missing endWord returns safe inactive span
  const badSpan = director.betweenWords("ini", "tidak_ada");
  assert.equal(badSpan.active, false);
  assert.equal(badSpan.progress, 0);
});

test("Phase 4 (10.3) timeline.atWord: deterministic camPulse, scrub-safe triggers, deduplicated SFX, and no serialization leak", () => {
  const { StudioEngine } = loadStudioEngine();
  const director = StudioEngine.createV12AudioDirectorRuntime({
    wordTimestamps: SAMPLE_WORD_TIMESTAMPS,
    fps: 30
  });

  let triggerCalls = 0;
  director.timeline.atWord("ledakan", {
    occurrenceIndex: 0,
    camPulse: { intensity: 1.0, durationSec: 0.4, fovDelta: -4.0, shake: 0.05 },
    sfx: { id: "cine_boom", gain: 0.85 },
    highlightProp: { propId: "hero_product", color: "#FFE14D", scaleBoost: 0.12 },
    onTrigger: () => { triggerCalls++; }
  });

  // Registering identical rule again (e.g. during scrub re-evaluation) must NOT duplicate SFX cues
  director.timeline.atWord("ledakan", {
    occurrenceIndex: 0,
    sfx: { id: "cine_boom", gain: 0.85 }
  });
  const cues = director.timeline.getScheduledSfxCues(48000);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].id, "cine_boom");
  assert.equal(cues[0].sampleIndex, Math.floor(1.85 * 48000));

  // Scrubbing backward & forward does NOT fire onTrigger side effects
  director.timeline.evaluateTriggersAt(1.80, "scrub");
  director.timeline.evaluateTriggersAt(1.90, "scrub");
  director.timeline.evaluateTriggersAt(1.75, "scrub");
  director.timeline.evaluateTriggersAt(1.95, "scrub");
  assert.equal(triggerCalls, 0);

  // Monotonic forward playback fires onTrigger exactly once when crossing 1.85s
  director.timeline.resetPlaybackTriggers();
  director.timeline.evaluateTriggersAt(1.80, "playback");
  assert.equal(triggerCalls, 0);
  director.timeline.evaluateTriggersAt(1.88, "playback");
  assert.equal(triggerCalls, 1);
  director.timeline.evaluateTriggersAt(1.92, "playback");
  assert.equal(triggerCalls, 1, "Must not double-fire in subsequent frames");

  // Pure absolute-time camPulse is scrub-order invariant
  const pulseForward = director.timeline.evaluateCamPulseAt(1.92);
  director.timeline.evaluateCamPulseAt(3.50);
  const pulseAfterBackwardScrub = director.timeline.evaluateCamPulseAt(1.92);
  assert.equal(pulseForward.active, true);
  assert.deepEqual(pulseForward, pulseAfterBackwardScrub);
  assert.equal(director.timeline.evaluateCamPulseAt(0.50).active, false);

  // Pure absolute-time highlight evaluation
  const hlActive = director.timeline.evaluateHighlightAt("hero_product", 2.10);
  assert.equal(hlActive.active, true);
  assert.ok(hlActive.scaleBoost > 0.05);
  assert.equal(director.timeline.evaluateHighlightAt("hero_product", 0.50).active, false);
});

test("Phase 4 (10.3) Highlighting works in BOTH legacy scripts and Phase 3 modular projects, and v11.5 SoA v2 remains intact", async () => {
  const { StudioEngine, previewCanvas } = loadStudioEngine(128, 128);

  // 1. Legacy v11.5 script using BOTH audio.react (SoA v2) AND Phase 4 audio.atWord / audio.timeline highlight
  const legacyRes = await StudioEngine.renderPreviewToCanvas(previewCanvas, {
    W: 128,
    H: 128,
    frame: 63, // t = 2.10s -> inside "ledakan" [1.85..2.35]
    fps: 30,
    D: 4.0,
    totalFrames: 120,
    seed: 7,
    wordTimestamps: SAMPLE_WORD_TIMESTAMPS,
    duckingCurve: SAMPLE_DUCKING_CURVE,
    audioReact: {
      version: 2,
      fps: 30,
      sampleCount: 120,
      vo: new Array(120).fill(0.72),
      bgm: new Array(120).fill(0.35),
      energy: new Array(120).fill(0.60),
      beat: new Array(120).fill(0.40)
    },
    sourceBody: `
      const hit = audio.atWord("ledakan", 0);
      const hl = audio.timeline.atWord("ledakan", { highlightProp: "legacy_badge" }).highlight;
      const duckGain = audio.ducking.evaluateGainLinearAt(t);
      if (!hit.hit) throw new Error("Expected legacy audio.atWord hit at t=2.10s");
      if (!hl.active) throw new Error("Expected legacy highlightProp active at t=2.10s");
      if (audio.react.vo < 0.7) throw new Error("Expected v11.5 audio.react SoA v2 intact");
      if (duckGain <= 0 || duckGain > 1) throw new Error("Invalid ducking gain");
      ctx.fillStyle = hl.color;
      ctx.fillRect(10, 10, 80, 80);
    `
  });
  assert.equal(legacyRes.blankFrame, false);

  // 2. Phase 3 Modular multi-scene project using frameState.audio.atWord & frameState.timeline highlight
  const runner = StudioEngine.createV12ModularProjectRunner();
  const loaded = runner.loadProject({
    projectJson: {
      format: "codetovideo-project",
      schemaVersion: 120,
      projectId: "proj_mod_audio_hl",
      projectRevision: 1,
      name: "Modular Audio Highlight",
      settings: {
        width: 128,
        height: 128,
        fps: { numerator: 30, denominator: 1 },
        durationInFrames: 120,
        colorSpace: "srgb",
        renderMode: "VIEWPORT_PREVIEW",
        qualityTier: "MOBILE_BALANCED"
      },
      entry: "scenes/scene_01.js",
      scenes: [{ id: "scene_01", source: "scenes/scene_01.js", startFrame: 0, durationInFrames: 120 }]
    },
    files: {
      "scenes/scene_01.js": `
        export function setup(ctx) {
          ctx.timeline.atWord("ledakan", { highlightProp: "mod_hero" });
        }
        export function onFrame(state) {
          const hit = state.audio.atWord("ledakan", 0);
          const hl = state.timeline.evaluateHighlightAt("mod_hero");
          state.state.lastHit = hit.hit;
          state.state.lastHighlightActive = hl.active;
          state.state.lastHighlightIntensity = hl.intensity;
        }
      `
    },
    wordTimestamps: SAMPLE_WORD_TIMESTAMPS,
    duckingCurve: SAMPLE_DUCKING_CURVE
  });
  assert.equal(loaded.ok, true);

  const evalHit = runner.evaluateGlobalFrame(63); // 2.10s
  assert.equal(evalHit.primary.ok, true);
  assert.equal(runner.getSceneInstance("scene_01").userState.lastHit, true);
  assert.equal(runner.getSceneInstance("scene_01").userState.lastHighlightActive, true);
  assert.ok(runner.getSceneInstance("scene_01").userState.lastHighlightIntensity > 0.5);

  const evalMiss = runner.evaluateGlobalFrame(10); // 0.333s
  assert.equal(evalMiss.primary.ok, true);
  assert.equal(runner.getSceneInstance("scene_01").userState.lastHighlightActive, false);
  runner.unloadProject();
});

// =============================================================================
// 10.4 CANONICAL DUCKING CURVE PARITY & PHASE 3 LINTER PROVIDER INTEGRATION
// =============================================================================

test("Phase 4 (10.4) Canonical ducking curve evaluator matches exact piecewise-linear dB interpolation", () => {
  const { StudioEngine } = loadStudioEngine();
  const evalr = StudioEngine.createV12DuckingCurveEvaluator(SAMPLE_DUCKING_CURVE);
  assert.equal(evalr.hasCurve, true);
  assert.equal(evalr.evaluateGainDbAt(0.0), 0.0);
  assert.equal(evalr.evaluateGainLinearAt(0.0), 1.0);
  // Halfway between (0.0, 0 dB) and (0.2, -4 dB) -> -2 dB
  assert.ok(Math.abs(evalr.evaluateGainDbAt(0.1) - (-2.0)) < 1e-6);
  assert.ok(Math.abs(evalr.evaluateGainLinearAt(0.1) - Math.pow(10, -2.0 / 20)) < 1e-6);
  // Flat sustain region [0.5, 1.0] -> -8 dB
  assert.ok(Math.abs(evalr.evaluateGainDbAt(0.75) - (-8.0)) < 1e-6);
  // Timeline NLE display sampling is non-destructive and monotonic
  const display = evalr.sampleForTimelineDisplay(16);
  assert.equal(display.length, 16);
  for (let i = 1; i < display.length; i++) {
    assert.ok(display[i].timeSec >= display[i - 1].timeSec);
  }
});

test("Phase 4 Audio Lint Provider reports honest measured LUFS/TruePeak vs NOT_AVAILABLE", () => {
  const { StudioEngine } = loadStudioEngine();

  // 1. Unmeasured -> NOT_AVAILABLE (never fabricated)
  const unmeasuredProvider = StudioEngine.createV12Phase4AudioLintProvider({});
  const unmeasured = unmeasuredProvider();
  assert.equal(unmeasured.integratedLoudnessLufs, "NOT_AVAILABLE");
  assert.equal(unmeasured.truePeakDbtp, "NOT_AVAILABLE");
  assert.equal(unmeasured.duckingMeasured, false);

  // 2. Measured passing master (-14.05 LUFS, -1.02 dBTP) + canonical ducking curve
  const passProvider = StudioEngine.createV12Phase4AudioLintProvider({
    masteringResult: {
      ok: true,
      target: { integratedLufs: -14.0, truePeakDbtp: -1.0 },
      measured: { integratedLufs: -14.05, truePeakDbtp: -1.02 }
    },
    duckingCurve: SAMPLE_DUCKING_CURVE
  });
  const passReport = passProvider();
  assert.equal(passReport.integratedLoudnessLufs, -14.05);
  assert.equal(passReport.truePeakDbtp, -1.02);
  assert.equal(passReport.duckingMeasured, true);
  assert.equal(passReport.issues.length, 0);

  // 3. Measured exceeding true-peak ceiling -> flags AUDIO_TRUE_PEAK_EXCEEDED error
  const clipProvider = StudioEngine.createV12Phase4AudioLintProvider({
    masteringResult: {
      ok: true,
      target: { integratedLufs: -14.0, truePeakDbtp: -1.0 },
      measured: { integratedLufs: -11.5, truePeakDbtp: -0.2 }
    }
  });
  const clipReport = clipProvider();
  assert.ok(clipReport.issues.some((i) => i.code === "AUDIO_TRUE_PEAK_EXCEEDED"));
  assert.ok(clipReport.issues.some((i) => i.code === "AUDIO_LOUDNESS_DEVIATION"));
});
