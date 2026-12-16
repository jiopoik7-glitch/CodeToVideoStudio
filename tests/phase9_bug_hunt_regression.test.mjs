import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const THREE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const ENGINE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");

function create2DCanvas(w = 320, h = 180) {
  const ops = [];
  const data = new Uint8ClampedArray(w * h * 4);
  const ctx = {
    canvas: null,
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "16px sans-serif",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    setTransform() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    rect() {},
    roundRect() {},
    fill() {
      ops.push("fill");
      for (let i = 0; i < Math.min(data.length, 256); i += 4) {
        data[i] = 220; data[i + 1] = 180; data[i + 2] = 90; data[i + 3] = 255;
      }
    },
    stroke() { ops.push("stroke"); },
    clearRect() { data.fill(0); },
    fillRect(x, y, rw, rh) {
      ops.push(`fillRect:${rw}x${rh}`);
      for (let i = 0; i < Math.min(data.length, 256); i += 4) {
        data[i] = 48; data[i + 1] = 120; data[i + 2] = 210; data[i + 3] = 255;
      }
    },
    strokeRect() {},
    fillText(txt) { ops.push(`fillText:${txt}`); },
    measureText(txt) { return { width: String(txt || "").length * 9 }; },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage() { ops.push("drawImage"); },
    getImageData(_x, _y, gw, gh) {
      const out = new Uint8ClampedArray(gw * gh * 4);
      for (let i = 0; i < out.length; i += 4) {
        out[i] = 80; out[i + 1] = 140; out[i + 2] = 220; out[i + 3] = 255;
      }
      return { width: gw, height: gh, data: out };
    },
    putImageData() {}
  };
  const canvas = {
    width: w,
    height: h,
    style: {},
    _ops: ops,
    getContext(kind) {
      return kind === "2d" ? ctx : null;
    }
  };
  ctx.canvas = canvas;
  return canvas;
}

function loadEngineSandbox() {
  const sandbox = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Map,
    Set,
    Promise,
    Uint8Array,
    Uint8ClampedArray,
    Float32Array,
    Int32Array,
    ArrayBuffer,
    setTimeout,
    clearTimeout,
    performance: { now: () => 10 },
    document: {
      createElement(tag) {
        if (String(tag).toLowerCase() === "canvas") return create2DCanvas(256, 256);
        return { tagName: String(tag).toUpperCase(), style: {} };
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.runInNewContext(THREE_SRC, sandbox);
  vm.runInNewContext(ENGINE_SRC, sandbox);
  return sandbox;
}

test("Frame 0 Pre-Flight & preview inject global studio object (ZERO studio is not defined)", async () => {
  const sandbox = loadEngineSandbox();
  const engine = sandbox.StudioEngine;

  // window.studio must already be defined even before any user script runs
  assert.equal(typeof sandbox.window.studio, "object");
  assert.equal(typeof sandbox.window.studio.setup, "function");
  assert.equal(typeof sandbox.window.studio.onFrame, "function");
  assert.equal(typeof sandbox.window.studio.lint, "function");

  const userScriptUsingStudioGlobal = `
    studio.meta({ title: "Studio Global Regression", duration: 6 });
    studio.setup(function({ state }) {
      state.accent = "#38bdf8";
    });
    studio.onFrame(function({ ctx, W, H, frame, state }) {
      ctx.fillStyle = "#0b1220";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = (state && state.accent) || "#38bdf8";
      ctx.fillRect(24, 24, W - 48, H - 48);
      ctx.fillText("Frame " + frame, 40, 80);
    });
  `;

  // 1) Pre-Flight Dry Run must succeed with zero E_DRY_RUN_EXCEPTION / studio is not defined
  const report = await engine.runPreFlight({
    sourceBody: userScriptUsingStudioGlobal,
    W: 320,
    H: 180,
    fps: 30,
    totalFrames: 180,
    D: 6,
    runtimeMode: "studio-v6"
  });
  assert.equal(
    (report.errors || []).length,
    0,
    "Pre-Flight must not throw studio is not defined; got: " + JSON.stringify(report.errors)
  );
  assert.equal(report.allowExport, true);

  // 2) Live Frame 0 render must invoke studio.setup + studio.onFrame and draw visibly
  const canvas = create2DCanvas(320, 180);
  const res = await engine.renderPreviewToCanvas(canvas, {
    sourceBody: userScriptUsingStudioGlobal,
    W: 320,
    H: 180,
    frame: 0,
    fps: 30,
    totalFrames: 180,
    D: 6,
    seed: 1,
    props: {},
    runtimeMode: "studio-v6"
  });
  assert.equal(res.error || null, null, "Frame 0 preview must not error");
  assert.equal(res.blankFrame, false, "Frame 0 preview must not be blank");
});

test("Safe canvas-only document shim allows offscreen canvas while blocking DOM/script/cookie access", async () => {
  const sandbox = loadEngineSandbox();
  const engine = sandbox.StudioEngine;

  const userScriptUsingOffscreenCanvas = `
    const off = document.createElement("canvas");
    off.width = 64;
    off.height = 64;
    const octx = off.getContext("2d");
    octx.fillStyle = "#ffaa00";
    octx.fillRect(0, 0, 64, 64);

    // Blocked tags must safely return null instead of exposing host DOM
    const blockedScript = document.createElement("script");
    if (blockedScript !== null) throw new Error("document.createElement('script') must be blocked!");
    if (document.cookie !== "") throw new Error("document.cookie must be empty!");

    ctx.fillStyle = "#101828";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(off, 10, 10);
  `;

  const canvas = create2DCanvas(320, 180);
  const res = await engine.renderPreviewToCanvas(canvas, {
    sourceBody: userScriptUsingOffscreenCanvas,
    W: 320,
    H: 180,
    frame: 0,
    fps: 30,
    totalFrames: 120,
    D: 4,
    seed: 1,
    props: {},
    runtimeMode: "studio-v6"
  });
  assert.equal(res.error || null, null, "Offscreen canvas via safe document shim must succeed");
  assert.equal(res.blankFrame, false, "Frame using safe offscreen canvas must render visibly");
});

test("sc.geo.latheProfile, extrudedShape, and tubeSpline sanitize malformed/NaN points and object options cleanly", () => {
  const sandbox = loadEngineSandbox();
  const engine = sandbox.StudioEngine;
  const geoFactory = engine.createV12GeoFactory(null);

  // 1) latheProfile with { segments: 24 } object (instead of number) + NaN + {x,y} mixed points
  const latheGeo = geoFactory.latheProfile(
    [
      [0.0, 0.0],
      [NaN, 0.2],
      { x: 0.35, y: 0.4 },
      [0.35, 0.4], // duplicate coincident point
      [0.2, 1.0]
    ],
    { segments: 24 }
  );
  assert.ok(latheGeo && latheGeo.attributes && latheGeo.attributes.position, "latheProfile must return valid BufferGeometry");
  assert.ok(latheGeo.attributes.position.count > 0);
  for (let i = 0; i < latheGeo.attributes.position.array.length; i++) {
    assert.ok(Number.isFinite(latheGeo.attributes.position.array[i]), "latheProfile vertex must be finite");
  }

  // 2) extrudedShape with NaN/null points and invalid negative depth
  const extGeo = geoFactory.extrudedShape(
    [
      { x: 0, y: 0 },
      [1, 0],
      [NaN, Infinity],
      null,
      [0.5, 1]
    ],
    { depth: -5 }
  );
  assert.ok(extGeo && extGeo.attributes && extGeo.attributes.position && extGeo.attributes.position.count > 0);
  for (let i = 0; i < extGeo.attributes.position.array.length; i++) {
    assert.ok(Number.isFinite(extGeo.attributes.position.array[i]), "extrudedShape vertex must be finite");
  }

  // 3) tubeSpline with Infinity & duplicate points
  const tubeGeo = geoFactory.tubeSpline(
    [
      [0, 0, 0],
      [0, 0, 0],
      [Infinity, 1, 0],
      { x: 0.5, y: 0.6, z: 0.2 },
      [1, 1, 1]
    ],
    { tubularSegments: 16, radius: 0.08 }
  );
  assert.ok(tubeGeo && tubeGeo.attributes && tubeGeo.attributes.position && tubeGeo.attributes.position.count > 0);
  for (let i = 0; i < tubeGeo.attributes.position.array.length; i++) {
    assert.ok(Number.isFinite(tubeGeo.attributes.position.array[i]), "tubeSpline vertex must be finite");
  }
});
