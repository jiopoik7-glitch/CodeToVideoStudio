import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { ALL_TEMPLATES, FEATURE_DEMOS } from '../src/shared/masterPromptV50';
import { analyzeAudioEnvelopesAoS } from '../electron/audio/envelopeAnalyzer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_PATH = path.resolve(__dirname, '..', 'public', 'engine', 'studio-engine.js');

function createStubCanvas(w: number, h: number) {
  let drawCalls = 0;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Seed non-black pixel when any fill/stroke occurs so inspectCanvasBlankness sees painted output
  const markPainted = () => {
    drawCalls++;
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 48;
      rgba[i + 1] = 160;
      rgba[i + 2] = 240;
      rgba[i + 3] = 255;
    }
  };
  const gradStub = { addColorStop() {} };
  const ctx: Record<string, unknown> = {
    canvas: null as unknown,
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'medium',
    save() {},
    restore() {},
    scale() {},
    rotate() {},
    translate() {},
    transform() {},
    setTransform() {},
    resetTransform() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    bezierCurveTo() {},
    quadraticCurveTo() {},
    arc() {},
    arcTo() {},
    ellipse() {},
    rect() {},
    roundRect() {},
    clip() {},
    setLineDash() {},
    getLineDash: () => [],
    clearRect() {
      rgba.fill(0);
    },
    fillRect() {
      markPainted();
    },
    strokeRect() {
      markPainted();
    },
    fill() {
      markPainted();
    },
    stroke() {
      markPainted();
    },
    fillText() {
      markPainted();
    },
    strokeText() {
      markPainted();
    },
    drawImage() {
      markPainted();
    },
    measureText: (txt: string) => ({ width: String(txt || '').length * 10 }),
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
    createPattern: () => ({}),
    getImageData: (_x: number, _y: number, sw: number, sh: number) => ({
      width: sw,
      height: sh,
      data: sw === w && sh === h ? rgba : rgba.subarray(0, sw * sh * 4),
    }),
    putImageData() {
      markPainted();
    },
  };

  const canvas = {
    width: w,
    height: h,
    getContext(kind: string) {
      if (kind === '2d') return ctx;
      return null;
    },
    getDrawCalls: () => drawCalls,
  };
  ctx.canvas = canvas;
  return canvas;
}

function loadStudioEngineInVm() {
  const code = fs.readFileSync(ENGINE_PATH, 'utf8');
  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Date,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Map,
    Set,
    WeakMap,
    Promise,
    Error,
    TypeError,
    RangeError,
    Uint8Array,
    Uint8ClampedArray,
    Int16Array,
    Int32Array,
    Float32Array,
    Float64Array,
    ArrayBuffer,
    DataView,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (cb: () => void) => setTimeout(cb, 0),
    OffscreenCanvas: class MockOffscreenCanvas {
      width: number;
      height: number;
      private inner: ReturnType<typeof createStubCanvas>;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
        this.inner = createStubCanvas(w, h);
      }
      getContext(kind: string) {
        return this.inner.getContext(kind);
      }
    },
    document: {
      createElement(tag: string) {
        if (tag === 'canvas') return createStubCanvas(320, 568);
        return {};
      },
      fonts: { add() {} },
    },
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'studio-engine.js' });
  return sandbox.StudioEngine as {
    init: () => Promise<Record<string, unknown>>;
    renderPreviewToCanvas: (canvas: unknown, msg: Record<string, unknown>) => Promise<Record<string, unknown>>;
    renderExportFrame: (msg: Record<string, unknown>) => Promise<Record<string, unknown>>;
  };
}

test('Desktop payload contract executes cleanly against real synced StudioEngine (preview + export + audioReact AoS)', async () => {
  const engine = loadStudioEngineInVm();
  assert.ok(engine, 'StudioEngine must load in VM');
  assert.equal(typeof engine.renderPreviewToCanvas, 'function');
  assert.equal(typeof engine.renderExportFrame, 'function');

  const W = 320;
  const H = 568;
  const fps = 30;
  const totalFrames = 30;

  // Build real AoS audio.react envelope from synthetic 1s 48kHz audio buffers
  const len = 48000;
  const vo = new Float32Array(len);
  const bgm = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    vo[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / 48000);
    bgm[i] = 0.25 * Math.sin((2 * Math.PI * 80 * i) / 48000);
  }
  const audioReact = analyzeAudioEnvelopesAoS({
    sampleRate: 48000,
    fps,
    totalFrames,
    voLeft: vo,
    voRight: vo,
    bgmLeft: bgm,
    bgmRight: bgm,
  });

  // Verify the default 2D feature demo executes cleanly with exact Desktop payload schema
  const script = FEATURE_DEMOS[0]?.demoScript ?? ALL_TEMPLATES[0]?.script ?? '';
  assert.ok(script.length > 50, 'Feature demo script must exist');

  const previewCanvas = createStubCanvas(W, H);
  const previewRes = await engine.renderPreviewToCanvas(previewCanvas, {
    sourceBody: script,
    width: W,
    height: H,
    fps,
    frame: 12,
    totalFrames,
    durationSec: 1,
    seed: 1337,
    colorGradePreset: 'none',
    props: { title: 'Desktop Parity Check' },
    subtitles: {
      enabled: true,
      cues: [{ start: 0, end: 1, text: 'CodeToVideoStudio v5.0 Desktop' }],
      preset: 'pill_highlight',
      accentColor: '#38BDF8',
      yRatio: 0.82,
    },
    audioReact,
    overlayExportMode: 'normal',
  });

  assert.equal(previewRes.frame, 12);
  assert.equal(previewRes.width, W);
  assert.equal(previewRes.height, H);
  assert.equal(previewRes.blankFrame, false, 'Rendered preview frame must not be blank');
  assert.ok(previewCanvas.getDrawCalls() > 0, 'StudioEngine must issue 2D draw calls');

  // Verify deterministic export RGBA buffer return contract
  const exportRes = await engine.renderExportFrame({
    sourceBody: script,
    width: W,
    height: H,
    fps,
    frame: 12,
    totalFrames,
    durationSec: 1,
    seed: 1337,
    colorGradePreset: 'none',
    props: { title: 'Desktop Parity Check' },
    subtitles: {
      enabled: true,
      cues: [{ start: 0, end: 1, text: 'Export Test' }],
      preset: 'pill_highlight',
      accentColor: '#38BDF8',
      yRatio: 0.82,
    },
    audioReact,
    overlayExportMode: 'normal',
    motionBlurSamples: 1,
  });

  assert.ok(exportRes.buffer instanceof ArrayBuffer, 'renderExportFrame must return ArrayBuffer');
  assert.equal(exportRes.buffer.byteLength, W * H * 4, 'RGBA buffer must equal W*H*4 bytes');
});
