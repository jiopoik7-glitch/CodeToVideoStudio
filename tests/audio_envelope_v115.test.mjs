import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const ENGINE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");

function loadEngine() {
  const sandbox = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Float32Array,
    Uint8ClampedArray,
    Int32Array,
    JSON,
    Promise,
    Error,
    TypeError,
    RangeError,
    RegExp,
    Map,
    Set,
    WeakMap,
    performance: { now: () => 0 },
    requestAnimationFrame: (cb) => { cb(0); return 1; },
    cancelAnimationFrame() {},
    window: {},
    self: {},
    document: {
      fonts: { ready: Promise.resolve(), load: async () => [] },
      getElementById: () => null,
      createElement: () => ({ width: 2, height: 2, style: {}, getContext: () => null })
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ENGINE_JS, sandbox, { filename: "studio-engine.js" });
  return sandbox.window.StudioEngine;
}

function makeSoaTable(frames, overrides = {}) {
  const zeros = () => new Array(frames).fill(0);
  return {
    version: 2,
    format: "soa",
    fps: 30,
    totalFrames: frames,
    offsetSec: 0,
    vo: {
      rms: zeros(),
      peak: zeros(),
      active: zeros(),
      mouthOpen: zeros(),
      syllablePulse: zeros(),
      ...(overrides.vo || {})
    },
    bgm: {
      rms: zeros(),
      bass: zeros(),
      mid: zeros(),
      treble: zeros(),
      beat: zeros(),
      beatIntensity: zeros(),
      onset: zeros(),
      ...(overrides.bgm || {})
    },
    energy: overrides.energy || zeros(),
    ...(overrides.top || {})
  };
}

test("Audio Envelope SoA v2: valid table ingests accurately and produces exact O(1) readings", () => {
  const engine = loadEngine();
  const table = makeSoaTable(4, {
    vo: {
      rms: [0.0, 0.4, 0.8, 0.2],
      peak: [0.0, 0.5, 0.95, 0.3],
      active: [0, 1, 1, 0],
      mouthOpen: [0.0, 0.45, 0.9, 0.22],
      syllablePulse: [0.0, 0.3, 0.7, 0.1]
    },
    bgm: {
      rms: [0.1, 0.5, 0.9, 0.3],
      bass: [0.2, 0.6, 1.0, 0.4],
      mid: [0.1, 0.4, 0.7, 0.2],
      treble: [0.05, 0.2, 0.5, 0.1],
      beat: [0, 1, 0, 1],
      beatIntensity: [0.0, 0.9, 0.3, 0.8],
      onset: [0.0, 0.85, 0.1, 0.75]
    },
    energy: [0.05, 0.45, 0.85, 0.25]
  });

  const val = engine.validateAudioEnvelope(table);
  assert.equal(val.valid, true, `Expected valid SoA table, got: ${val.errors.join("; ")}`);
  assert.equal(val.format, "soa");
  assert.equal(val.frameCount, 4);

  const rt = engine.createAudioReactRuntime({ audioReact: table, seed: 7 }, 2, 30, 4);
  assert.equal(rt.valid, true);
  assert.equal(rt.format, "soa");
  assert.ok(Math.abs(rt.vo(2).rms - 0.8) < 1e-5);
  assert.equal(rt.vo(2).active, true);
  assert.equal(rt.vo(0).active, false);
  assert.ok(Math.abs(rt.bgm(1).bass - 0.6) < 1e-5);
  assert.equal(rt.bgm(1).beat, true);
  assert.equal(rt.bgm(2).beat, false);
  assert.ok(Math.abs(rt.energy(2) - 0.85) < 1e-5);
  assert.ok(rt.beatPump(1) > 0.7);
});

test("Audio Envelope SoA v2: silence and empty audio produce exact 0.0 (never synthetic sine waves)", () => {
  const engine = loadEngine();
  const silent = makeSoaTable(15);
  const rtSilent = engine.createAudioReactRuntime({ audioReact: silent, seed: 99 }, 0, 30, 15);
  assert.equal(rtSilent.valid, true);
  for (let f = 0; f < 15; f++) {
    assert.equal(rtSilent.vo(f).rms, 0, `Silent VO frame ${f} must be exact 0`);
    assert.equal(rtSilent.vo(f).active, false);
    assert.equal(rtSilent.bgm(f).rms, 0, `Silent BGM frame ${f} must be exact 0`);
    assert.equal(rtSilent.bgm(f).beat, false);
    assert.equal(rtSilent.energy(f), 0, `Silent energy frame ${f} must be exact 0`);
    assert.equal(rtSilent.beatPump(f), 0);
  }

  const empty = makeSoaTable(0);
  const rtEmpty = engine.createAudioReactRuntime({ audioReact: empty, seed: 99 }, 0, 30, 0);
  assert.equal(rtEmpty.valid, true);
  assert.equal(rtEmpty.vo(0).rms, 0);
  assert.equal(rtEmpty.bgm(0).rms, 0);
  assert.equal(rtEmpty.energy(0), 0);
});

test("Audio Envelope SoA v2: rejects NaN/Infinity and unequal channel lengths strictly", () => {
  const engine = loadEngine();

  const withNaN = makeSoaTable(3, { vo: { rms: [0.1, Number.NaN, 0.2] } });
  const vNan = engine.validateAudioEnvelope(withNaN);
  assert.equal(vNan.valid, false);
  assert.ok(vNan.errors.some((e) => e.includes("vo.rms")));

  assert.throws(
    () => engine.createAudioReactRuntime({ audioReact: withNaN }, 0, 30, 3, { strict: true }),
    /Invalid audio envelope/
  );
  // Non-strict mode must fail-safe to exact 0.0 (never fabricate sine waves!)
  const rtBad = engine.createAudioReactRuntime({ audioReact: withNaN }, 1, 30, 3);
  assert.equal(rtBad.valid, false);
  assert.equal(rtBad.vo(1).rms, 0);
  assert.equal(rtBad.bgm(1).rms, 0);
  assert.equal(rtBad.energy(1), 0);

  const withInf = makeSoaTable(3, { bgm: { bass: [0.2, Infinity, 0.3] } });
  assert.equal(engine.validateAudioEnvelope(withInf).valid, false);

  const unequal = makeSoaTable(4, { bgm: { treble: [0.1, 0.2] } });
  const vUnequal = engine.validateAudioEnvelope(unequal);
  assert.equal(vUnequal.valid, false);
  assert.ok(vUnequal.errors.some((e) => e.includes("bgm.treble")));
});

test("Audio Envelope SoA v2: fractional boundary interpolation, offset alignment, and repeated-query determinism", () => {
  const engine = loadEngine();
  const table = makeSoaTable(5, {
    vo: {
      rms: [0.0, 0.2, 0.6, 1.0, 0.4],
      peak: [0.0, 0.2, 0.6, 1.0, 0.4],
      active: [0, 0, 1, 1, 0],
      mouthOpen: [0.0, 0.2, 0.6, 1.0, 0.4],
      syllablePulse: [0.0, 0.2, 0.6, 1.0, 0.4]
    },
    energy: [0.0, 0.2, 0.6, 1.0, 0.4]
  });

  const rt = engine.createAudioReactRuntime({ audioReact: table }, 0, 30, 5);
  // Fractional linear interpolation between frame 1 (0.2) and frame 2 (0.6) -> midpoint 0.4
  assert.ok(Math.abs(rt.vo(1.5).rms - 0.4) < 1e-5, `Expected 0.4, got ${rt.vo(1.5).rms}`);
  assert.ok(Math.abs(rt.energy(2.25) - 0.7) < 1e-5, `Expected 0.7, got ${rt.energy(2.25)}`);
  // Clamping at boundaries
  assert.equal(rt.vo(-5).rms, 0);
  assert.ok(Math.abs(rt.vo(99).rms - 0.4) < 1e-5);

  // Repeated queries across arbitrary scrub order are 100% identical
  const qA = JSON.stringify([rt.vo(2.5), rt.bgm(1.25), rt.energy(3.1)]);
  const qB = JSON.stringify([rt.vo(2.5), rt.bgm(1.25), rt.energy(3.1)]);
  assert.equal(qA, qB);

  // Offset alignment (+0.1s @ 30fps = +3 frames shift)
  const shifted = makeSoaTable(5, {
    top: { offsetSec: 0.1 },
    energy: [0.1, 0.2, 0.5, 0.8, 1.0]
  });
  const rtShifted = engine.createAudioReactRuntime({ audioReact: shifted }, 0, 30, 5);
  // Querying frame 4 with +3 frame offset reads index 1 -> 0.2
  assert.ok(Math.abs(rtShifted.energy(4) - 0.2) < 1e-5, `Expected 0.2, got ${rtShifted.energy(4)}`);
});

test("Audio Envelope AoS backward-compatible adapter works identically to SoA v2", () => {
  const engine = loadEngine();
  const aosTable = {
    fps: 30,
    totalFrames: 3,
    vo: [
      { rms: 0.0, peak: 0.0, active: false, mouthOpen: 0.0, syllablePulse: 0.0 },
      { rms: 0.5, peak: 0.7, active: true, mouthOpen: 0.6, syllablePulse: 0.4 },
      { rms: 1.0, peak: 1.0, active: true, mouthOpen: 0.9, syllablePulse: 0.8 }
    ],
    bgm: [
      { rms: 0.2, bass: 0.3, mid: 0.2, treble: 0.1, beat: false, beatIntensity: 0.1, onset: 0.0 },
      { rms: 0.6, bass: 0.8, mid: 0.5, treble: 0.4, beat: true, beatIntensity: 0.9, onset: 0.8 },
      { rms: 0.4, bass: 0.5, mid: 0.3, treble: 0.2, beat: false, beatIntensity: 0.3, onset: 0.1 }
    ],
    energy: [0.1, 0.55, 0.7]
  };

  const rt = engine.createAudioReactRuntime({ audioReact: aosTable }, 1, 30, 3);
  assert.equal(rt.valid, true);
  assert.equal(rt.format, "aos");
  assert.ok(Math.abs(rt.vo(1).rms - 0.5) < 1e-5);
  assert.ok(Math.abs(rt.vo(1.5).rms - 0.75) < 1e-5);
  assert.equal(rt.bgm(1).beat, true);
  assert.ok(Math.abs(rt.energy(1) - 0.55) < 1e-5);
});
