import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const ENGINE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");
const THREE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const THREE_LOADERS_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three-loaders.min.js"), "utf8");
const CONTRACT_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, "runtime-api-contract.json"), "utf8"));
const TEMPLATES_V115_KT = fs.readFileSync(
  path.join(ROOT, "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV115.kt"),
  "utf8"
);

function createV12RuntimeSandbox() {
  const logs = [];
  const noopCanvas = () => ({
    width: 256,
    height: 256,
    style: {},
    addEventListener() {},
    removeEventListener() {},
    getContext(kind) {
      if (kind === "2d") {
        return {
          canvas: { width: 256, height: 256 },
          save() {},
          restore() {},
          setTransform() {},
          clearRect() {},
          fillRect() {},
          strokeRect() {},
          beginPath() {},
          closePath() {},
          moveTo() {},
          lineTo() {},
          arc() {},
          quadraticCurveTo() {},
          bezierCurveTo() {},
          fill() {},
          stroke() {},
          clip() {},
          translate() {},
          rotate() {},
          scale() {},
          drawImage() {},
          fillText() {},
          strokeText() {},
          measureText(txt) { return { width: String(txt || "").length * 12 }; },
          createLinearGradient() { return { addColorStop() {} }; },
          createRadialGradient() { return { addColorStop() {} }; },
          createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
          getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
          putImageData() {},
          fillStyle: "#000000",
          strokeStyle: "#000000",
          font: "16px sans-serif",
          globalAlpha: 1,
          globalCompositeOperation: "source-over",
          lineWidth: 1,
          lineCap: "butt",
          lineJoin: "miter",
          textAlign: "left",
          textBaseline: "alphabetic",
          shadowBlur: 0,
          shadowColor: "transparent",
          shadowOffsetX: 0,
          shadowOffsetY: 0
        };
      }
      return null;
    }
  });

  const sandbox = {
    console: {
      log: (...a) => logs.push(a.join(" ")),
      warn: (...a) => logs.push("WARN:" + a.join(" ")),
      error: (...a) => logs.push("ERR:" + a.join(" "))
    },
    Math,
    Date,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Float32Array,
    Uint8Array,
    Uint8ClampedArray,
    Uint16Array,
    Uint32Array,
    Int32Array,
    ArrayBuffer,
    DataView,
    Map,
    Set,
    WeakMap,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    performance: { now: () => 0 },
    navigator: { userAgent: "CodeToVideo-Phase6-Verifier" },
    devicePixelRatio: 1,
    OffscreenCanvas: class OffscreenCanvas {
      constructor(w, h) {
        const c = noopCanvas();
        c.width = w || 256;
        c.height = h || 256;
        return c;
      }
    },
    document: {
      createElement(tag) {
        if (tag === "canvas") return noopCanvas();
        return { style: {} };
      }
    },
    fetch() {
      throw new Error("E_OFFLINE_NETWORK_FORBIDDEN: fetch() is prohibited in offline render tests");
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(THREE_SRC, ctx, { filename: "three.min.js" });
  vm.runInContext(THREE_LOADERS_SRC, ctx, { filename: "three-loaders.min.js" });
  vm.runInContext(ENGINE_SRC, ctx, { filename: "studio-engine.js" });

  return { sandbox, ctx, logs };
}

function loadGoldenProjectBundle(exampleDir) {
  const projectJsonPath = path.join(exampleDir, "project.json");
  const projectJson = JSON.parse(fs.readFileSync(projectJsonPath, "utf8"));
  const files = {};

  if (projectJson.lookdev) {
    const p = path.join(exampleDir, projectJson.lookdev);
    assert.ok(fs.existsSync(p), `Missing lookdev file ${projectJson.lookdev}`);
    files[projectJson.lookdev] = fs.readFileSync(p, "utf8");
  }

  for (const scDef of projectJson.scenes) {
    const p = path.join(exampleDir, scDef.source);
    assert.ok(fs.existsSync(p), `Missing scene file ${scDef.source}`);
    files[scDef.source] = fs.readFileSync(p, "utf8");
  }

  let overridesJson = null;
  if (projectJson.overrides) {
    const p = path.join(exampleDir, projectJson.overrides);
    assert.ok(fs.existsSync(p), `Missing overrides file ${projectJson.overrides}`);
    overridesJson = JSON.parse(fs.readFileSync(p, "utf8"));
  }

  let vaultManifest = null;
  let wordTimestamps = null;
  let duckingCurve = null;
  let assetsValid = true;
  const assetErrors = [];

  if (projectJson.assetsManifest) {
    const mPath = path.join(exampleDir, projectJson.assetsManifest);
    assert.ok(fs.existsSync(mPath), `Missing assets manifest ${projectJson.assetsManifest}`);
    vaultManifest = JSON.parse(fs.readFileSync(mPath, "utf8"));
    for (const asset of vaultManifest.assets || []) {
      const rel = asset.relativePath || asset.path;
      const aPath = path.join(exampleDir, rel);
      if (!fs.existsSync(aPath)) {
        assetsValid = false;
        assetErrors.push(`Missing local asset ${rel}`);
        continue;
      }
      const buf = fs.readFileSync(aPath);
      if (asset.sha256) {
        const digest = crypto.createHash("sha256").update(buf).digest("hex");
        if (digest !== asset.sha256) {
          assetsValid = false;
          assetErrors.push(`SHA-256 mismatch for ${rel}`);
        }
      }
      if (asset.mimeType === "image/png") {
        // Verify PNG magic signature & RGBA color type (6)
        const isPng = buf.length > 29 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
        const colorType = buf[25];
        if (!isPng || colorType !== 6) {
          assetsValid = false;
          assetErrors.push(`PNG ${rel} is not a valid RGBA transparent cutout PNG (colorType=${colorType})`);
        }
      }
    }
  }

  const wtPath = path.join(exampleDir, "assets/wordTimestamps.json");
  if (fs.existsSync(wtPath)) {
    wordTimestamps = JSON.parse(fs.readFileSync(wtPath, "utf8"));
  }
  const dcPath = path.join(exampleDir, "assets/duckingCurve.json");
  if (fs.existsSync(dcPath)) {
    duckingCurve = JSON.parse(fs.readFileSync(dcPath, "utf8"));
  }

  return {
    projectJson,
    files,
    overridesJson,
    vaultManifest,
    wordTimestamps,
    duckingCurve,
    assetsValid,
    assetErrors
  };
}

function snapshotEvalResult(evalRes) {
  const cam = evalRes.primary && evalRes.primary.camera;
  const sc = evalRes.primary && evalRes.primary.scene;
  const objTransforms = [];
  if (sc && typeof sc.traverse === "function") {
    sc.traverse((o) => {
      if (o && o.name) {
        objTransforms.push({
          name: o.name,
          p: [Number(o.position.x.toFixed(5)), Number(o.position.y.toFixed(5)), Number(o.position.z.toFixed(5))],
          r: [Number(o.rotation.x.toFixed(5)), Number(o.rotation.y.toFixed(5)), Number(o.rotation.z.toFixed(5))],
          s: [Number(o.scale.x.toFixed(5)), Number(o.scale.y.toFixed(5)), Number(o.scale.z.toFixed(5))]
        });
      }
    });
  }
  return JSON.stringify({
    sceneId: evalRes.primary && evalRes.primary.sceneId,
    localFrame: evalRes.primary && evalRes.primary.sceneLocalFrame,
    secondarySceneId: evalRes.secondary ? evalRes.secondary.sceneId : null,
    transitionType: evalRes.transition ? evalRes.transition.type : null,
    transitionProgress: evalRes.transition ? Number(evalRes.transition.transitionProgress.toFixed(5)) : null,
    camPos: cam ? [Number(cam.position.x.toFixed(5)), Number(cam.position.y.toFixed(5)), Number(cam.position.z.toFixed(5))] : null,
    camFov: cam ? Number(cam.fov.toFixed(4)) : null,
    objects: objTransforms
  });
}

// ===========================================================================
// 1. FIVE V12.0 GOLDEN EXAMPLES EXECUTABLE RUNNER + REPORT GENERATION
// ===========================================================================
test("Phase 6: All 5 v12.0 Golden Examples execute deterministically through real modular runner and emit report", () => {
  const { sandbox } = createV12RuntimeSandbox();
  assert.equal(sandbox.THREE.REVISION, "172", "Bundled Three.js must be r172");
  assert.equal(sandbox.StudioEngine.VERSION, "12.0.0", "StudioEngine.VERSION must be 12.0.0");
  assert.equal(sandbox.StudioEngine.CONTRACT_VERSION, "12.0.0", "StudioEngine.CONTRACT_VERSION must be 12.0.0");

  const exampleIds = [
    "01_macro_botanical",
    "02_illustrated_25d_history",
    "03_persistent_living_world",
    "04_swiss_archival_editorial",
    "05_modular_affiliate_video"
  ];

  const reportExamples = [];

  for (const id of exampleIds) {
    const relProjectPath = `examples/v12/${id}/project.json`;
    const exampleDir = path.join(ROOT, "examples/v12", id);
    const bundle = loadGoldenProjectBundle(exampleDir);

    const runner = sandbox.StudioEngine.createV12ModularProjectRunner();
    const loadRes = runner.loadProject({
      projectJson: bundle.projectJson,
      files: bundle.files,
      overridesJson: bundle.overridesJson,
      vaultManifest: bundle.vaultManifest,
      wordTimestamps: bundle.wordTimestamps,
      duckingCurve: bundle.duckingCurve,
      karaokeSubtitles: bundle.wordTimestamps ? { enabled: true, autoRender: true } : null
    });

    assert.equal(loadRes.ok, true, `${id} failed to load: ${JSON.stringify(loadRes.error || loadRes.failedScenes)}`);
    assert.equal(loadRes.failedScenes.length, 0, `${id} had failed scenes: ${JSON.stringify(loadRes.failedScenes)}`);

    const total = bundle.projectJson.settings.durationInFrames;
    const baseFrames = [
      0,
      Math.floor(total * 0.25),
      Math.floor(total * 0.5),
      Math.floor(total * 0.75),
      total - 1
    ];
    // Add critical event/transition overlap frames
    const extraFrames = [];
    if (id === "02_illustrated_25d_history") extraFrames.push(72, 102); // "sunlight" & "awakens" word cues
    if (id === "04_swiss_archival_editorial") extraFrames.push(96); // "GLASS" word cue
    if (id === "05_modular_affiliate_video") extraFrames.push(82, 157, 175); // crossfade, whip_pan, "Shop" CTA

    const testFrames = [...new Set([...baseFrames, ...extraFrames])].sort((a, b) => a - b);
    const errors = [...bundle.assetErrors];
    const warnings = [];
    const firstPassSnapshots = new Map();
    let sawTransition = false;

    // Pass 1: forward chronological evaluation
    for (const f of testFrames) {
      const evalRes = runner.evaluateGlobalFrame(f);
      if (!evalRes.ok) {
        errors.push(`Frame ${f} failed: ${JSON.stringify(evalRes.primary && evalRes.primary.error)}`);
      }
      if (evalRes.transition && evalRes.transitionExecution) {
        sawTransition = true;
      }
      firstPassSnapshots.set(f, snapshotEvalResult(evalRes));
    }

    // Pass 2: out-of-order reverse/random seek determinism check
    let determinismPassed = true;
    const reverseOrder = [...testFrames].reverse();
    for (const f of reverseOrder) {
      const evalRes = runner.evaluateGlobalFrame(f);
      const snap = snapshotEvalResult(evalRes);
      if (snap !== firstPassSnapshots.get(f)) {
        determinismPassed = false;
        errors.push(`Non-deterministic output detected on ${id} frame ${f}`);
      }
    }

    // Example-specific runtime assertions
    if (id === "01_macro_botanical") {
      const inst = runner.getSceneInstance("scene_01");
      assert.ok(inst.userState.refractionReport, "Example 01 must record honest refraction capability report");
      assert.equal(inst.userState.refractionReport.trueSceneRefractionAvailable, false, "Headless run must honestly report trueSceneRefractionAvailable=false");
      warnings.push("Headless runner: true scene-texture refraction fallback active (PHYSICAL_TRANSMISSION)");
    }
    if (id === "02_illustrated_25d_history") {
      const inst = runner.getSceneInstance("scene_01");
      assert.ok(inst.userState.rig && inst.userState.rig.bones.size >= 4, "Example 02 rig2d must have >= 4 bones");
      const rigStats = inst.rig2d.getDeformStats(inst.userState.rig);
      assert.equal(rigStats.vertexBufferAllocations, 1, "Deformable sprite must allocate exactly 1 vertex buffer in setup()");
      assert.ok(rigStats.meshes.torso_cloak && rigStats.meshes.torso_cloak.sameBufferReused, "Deformable cloak must update vertices in-place");
    }
    if (id === "03_persistent_living_world") {
      const inst = runner.getSceneInstance("scene_01");
      assert.equal(inst.userState.setupInvocationCount, 1, "Example 03 setup() must execute exactly once across all frames");
    }
    if (id === "04_swiss_archival_editorial") {
      const inst = runner.getSceneInstance("scene_01");
      assert.ok(inst.userState.wordGlass && inst.userState.wordGlass.index >= 0, "Example 04 must resolve word 'GLASS'");
      assert.equal(inst.userState.refractionReport.trueSceneRefractionAvailable, false);
      warnings.push("Headless runner: Liquid Glass HUD using documented transmission fallback");
    }
    if (id === "05_modular_affiliate_video") {
      assert.equal(loadRes.loadedSceneIds.length, 3, "Example 05 must load all 3 separate scene modules");
      assert.equal(sawTransition, true, "Example 05 must execute crossfade/whip_pan transitions during overlap frames");
      const s1 = runner.getSceneInstance("scene_01");
      assert.ok(s1.userState.cutoutAsset && s1.userState.cutoutAsset.ok, "Example 05 must load local vault.img('serum_cutout')");
      assert.equal(s1.userState.cutoutAsset.sourceType, "LOCAL_CUTOUT");
      assert.equal(s1.userState.cutoutAsset.type, "cutout");
      assert.equal(s1.userState.cutoutAsset.relativePath, "assets/product_serum_cutout.png");
      const s3 = runner.getSceneInstance("scene_03");
      assert.ok(s3.userState.lintReport && s3.userState.lintReport.ok, "Example 05 scene_03 must invoke studio.lint()");
    }

    // Run project-wide studio.lint()
    const lintRes = runner.lintProject({ checkPlacements: true });
    const linterPassed = !!(lintRes && lintRes.ok && lintRes.passed);
    if (!linterPassed) {
      errors.push(`studio.lint() reported ${lintRes ? lintRes.totalErrors : "?"} error(s)`);
    }
    if (lintRes && lintRes.totalWarnings > 0) {
      warnings.push(`studio.lint() reported ${lintRes.totalWarnings} warning(s)`);
    }

    // Verify clean unload & resource disposal
    const unloadRes = runner.unloadProject("phase6_test_complete");
    assert.equal(unloadRes.unloaded, true);

    assert.equal(errors.length, 0, `${id} encountered errors: ${errors.join(" | ")}`);
    assert.equal(determinismPassed, true, `${id} failed determinism check`);

    reportExamples.push({
      id,
      projectPath: relProjectPath,
      projectValid: true,
      assetsValid: bundle.assetsValid,
      scenesLoaded: loadRes.loadedSceneIds.length === bundle.projectJson.scenes.length,
      sceneCount: loadRes.loadedSceneIds.length,
      runtimeSetupPassed: loadRes.ok && loadRes.failedScenes.length === 0,
      framesTested: testFrames.length,
      testedFrameIndices: testFrames,
      determinismPassed,
      transitionsVerified: id === "05_modular_affiliate_video" ? sawTransition : null,
      linterPassed,
      errors,
      warnings
    });
  }

  // Write real machine-readable Golden Example test report (Section 6.2)
  const reportObj = {
    format: "codetovideo-golden-test-report",
    schemaVersion: 120,
    contractVersion: CONTRACT_JSON.contractVersion,
    threeRevision: sandbox.THREE.REVISION,
    executionEnvironment: "Node.js headless runtime (deterministic scene-graph & contract runner; GPU pixel shader visual verification requires physical Android device)",
    examples: reportExamples
  };
  const reportDir = path.join(ROOT, "docs/verification");
  fs.mkdirSync(reportDir, { recursive: true });
  const reportPath = path.join(reportDir, "v12_golden_test_report.json");
  fs.writeFileSync(reportPath, JSON.stringify(reportObj, null, 2) + "\n", "utf8");
  assert.ok(fs.existsSync(reportPath));
});

// ===========================================================================
// 2. LIVE CONTRACT SIGNATURE AUDIT (ZERO UNVERIFIED / MISSING APIs)
// ===========================================================================
test("Phase 6: Every v12 and preserved v11.5 public API in runtime-api-contract.json exists on live runtime", () => {
  const { sandbox } = createV12RuntimeSandbox();

  // Verify v12 single-file & modular namespaces on a real loaded project
  const runner = sandbox.StudioEngine.createV12ModularProjectRunner();
  const res = runner.loadProject({
    projectJson: {
      format: "codetovideo-project",
      schemaVersion: 120,
      projectId: "contract_audit_probe",
      settings: { width: 1080, height: 1920, fps: 30, durationInFrames: 30 },
      scenes: [{ id: "probe", source: "scenes/probe.js", startFrame: 0, durationInFrames: 30 }]
    },
    files: {
      "scenes/probe.js": "export function setup(studio) { studio.state.ok = true; } export function onFrame(state) {}"
    },
    wordTimestamps: {
      schemaVersion: 120,
      words: [{ word: "probe", startSec: 0.1, endSec: 0.5, confidence: 0.99 }]
    },
    duckingCurve: {
      schemaVersion: 120,
      points: [{ timeSec: 0, gainDb: 0, gainLinear: 1, isDucked: false }]
    }
  });
  assert.equal(res.ok, true);
  const inst = runner.getSceneInstance("probe");
  const ctx = inst.sceneContext;

  const missing = [];
  for (const [ns, def] of Object.entries(CONTRACT_JSON.v12Namespaces)) {
    const targetObj =
      ns === "studio" ? ctx
      : ns === "stage25d" ? ctx.stage25d
      : ns === "rig2d" ? ctx.rig2d
      : ns === "vault" ? ctx.vault
      : ns === "audio" ? ctx.audio
      : ns === "timeline" ? ctx.timeline
      : ctx.sc[ns];

    if (!targetObj) {
      missing.push(`namespace:${ns}`);
      continue;
    }
    for (const methodName of Object.keys(def.methods || {})) {
      if (ns === "place" && ["onTopOf", "standingOn", "clingingTo", "nextTo"].includes(methodName)) {
        const probeMesh = new sandbox.THREE.Mesh(new sandbox.THREE.BoxGeometry(1, 1, 1));
        const builder = targetObj(probeMesh);
        if (typeof builder[methodName] !== "function") {
          missing.push(`sc.place().${methodName}`);
        }
        continue;
      }
      if (ns === "audio" && (methodName === "words" || methodName === "ducking" || methodName === "subtitles")) {
        if (!targetObj[methodName] || typeof targetObj[methodName] !== "object") {
          missing.push(`audio.${methodName}`);
        } else if (methodName === "words" && typeof targetObj.words.atTime !== "function") {
          missing.push("audio.words.atTime");
        } else if (methodName === "ducking" && typeof targetObj.ducking.evaluateGainDbAt !== "function") {
          missing.push("audio.ducking.evaluateGainDbAt");
        } else if (methodName === "subtitles" && typeof targetObj.subtitles.evaluateAt !== "function") {
          missing.push("audio.subtitles.evaluateAt");
        }
        continue;
      }
      if (typeof targetObj[methodName] !== "function") {
        missing.push(`${ns}.${methodName}`);
      }
    }
  }

  // Verify preserved v11.5 namespaces and Editorial 2D namespaces exist on live StudioEngine API surface
  const v11Surface = sandbox.StudioEngine.getV11ApiSurface();
  assert.ok(v11Surface && v11Surface.sc, "StudioEngine.getV11ApiSurface() must expose sc");
  const topSc = v11Surface.sc;
  for (const [ns, def] of Object.entries(CONTRACT_JSON.v11Namespaces)) {
    if (!topSc[ns]) {
      missing.push(`v11:sc.${ns}`);
      continue;
    }
    for (const methodName of Object.keys(def.methods || {})) {
      if (typeof topSc[ns][methodName] !== "function") {
        missing.push(`v11:sc.${ns}.${methodName}`);
      }
    }
  }

  // Verify preserved Editorial 2D namespaces exist
  for (const [ns, def] of Object.entries(CONTRACT_JSON.editorial2dNamespaces)) {
    const globalNs = v11Surface[ns];
    if (!globalNs) {
      missing.push(`editorial2d:${ns}`);
      continue;
    }
    for (const methodName of Object.keys(def.methods || {})) {
      if (typeof globalNs[methodName] !== "function") {
        missing.push(`editorial2d:${ns}.${methodName}`);
      }
    }
  }

  runner.unloadProject("probe_done");
  assert.deepEqual(missing, [], `Contract APIs missing from live runtime: ${missing.join(", ")}`);
});

// ===========================================================================
// 3. V11.5 PRESERVATION & ZERO-BREAKING-CHANGE AUDIT
// ===========================================================================
test("Phase 6: All 5 preserved v11.5 Golden Examples remain intact in StudioTemplatesV115.kt with schemaVersion 115", () => {
  const expectedIds = CONTRACT_JSON.compatibility.preservedV115GoldenExamples;
  assert.equal(expectedIds.length, 5, "Contract must list all 5 preserved v11.5 Golden Examples");
  for (const tplId of expectedIds) {
    assert.ok(TEMPLATES_V115_KT.includes(`val ${tplId}`), `StudioTemplatesV115.kt missing preserved template constant ${tplId}`);
  }
  const schemaMatches = TEMPLATES_V115_KT.match(/"schemaVersion"\s*:\s*115/g) || [];
  assert.ok(schemaMatches.length >= 5, `Expected >= 5 preserved schemaVersion 115 blocks, found ${schemaMatches.length}`);
});

// ===========================================================================
// 4. ASSET PACKAGING & THREE.JS AUDIT (NO DUPLICATES, NO CDN)
// ===========================================================================
test("Phase 6: Offline asset packaging has single Three.js r172 core and zero external CDN URLs", () => {
  const libsDir = path.join(ROOT, "app/src/main/assets/libs");
  const libFiles = fs.readdirSync(libsDir);
  const threeCoreCandidates = libFiles.filter((f) => /^three(\.min)?\.js$/i.test(f));
  assert.deepEqual(threeCoreCandidates, ["three.min.js"], "Must ship exactly one Three.js core bundle");
  assert.ok(libFiles.includes("three-loaders.min.js"), "Must ship local three-loaders.min.js");

  // Verify no CDN script links in web runtime HTML/JS
  const webIndex = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/index.html"), "utf8");
  assert.ok(!/https?:\/\/(cdn\.|unpkg\.|cdnjs\.|esm\.sh)/i.test(webIndex), "index.html must contain zero CDN references");
});
