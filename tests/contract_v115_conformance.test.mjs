import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";

const ROOT = process.cwd();
const THREE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const ENGINE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");

function createMockCanvas(width = 540, height = 960) {
  const ctx2d = {
    canvas: null,
    fillStyle: "#000",
    strokeStyle: "#fff",
    font: "20px sans-serif",
    textAlign: "left",
    textBaseline: "alphabetic",
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    shadowColor: "transparent",
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
    save() {},
    restore() {},
    setTransform() {},
    resetTransform() {},
    translate() {},
    rotate() {},
    scale() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    roundRect() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    fill() {},
    stroke() {},
    clip() {},
    fillText() {},
    strokeText() {},
    drawImage() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: (t) => ({ width: String(t || "").length * 10 }),
    getImageData: (_x, _y, w, h) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4).fill(180)
    }),
    putImageData() {}
  };
  const canvas = {
    width,
    height,
    style: {},
    clientWidth: width,
    clientHeight: height,
    addEventListener() {},
    removeEventListener() {},
    getContext(kind) {
      if (kind === "2d") {
        ctx2d.canvas = canvas;
        return ctx2d;
      }
      return null;
    }
  };
  return canvas;
}

function createConformanceSandbox() {
  const warnings = [];
  const errors = [];
  const sandbox = {
    console: {
      log() {},
      info() {},
      warn(...args) { warnings.push(args.join(" ")); },
      error(...args) { errors.push(args.join(" ")); }
    },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Float32Array,
    Uint8ClampedArray,
    Uint16Array,
    Uint32Array,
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
      createElement: () => createMockCanvas(256, 256)
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(THREE_JS, sandbox, { filename: "three.min.js" });
  vm.runInContext(ENGINE_JS, sandbox, { filename: "studio-engine.js" });
  return { sandbox, warnings, errors };
}

test("v11.5 Canonical Contract & Docs Parity: SHA-256 identical root vs Android assets", () => {
  const pairs = [
    ["runtime-api-contract.json", "app/src/main/assets/docs/runtime-api-contract.json"],
    ["SKILL.md", "app/src/main/assets/docs/skill.md"]
  ];
  for (const [rootRel, assetRel] of pairs) {
    const h1 = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, rootRel))).digest("hex");
    const h2 = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, assetRel))).digest("hex");
    assert.equal(h1, h2, `${rootRel} and ${assetRel} must be byte-identical`);
  }
  const contract = JSON.parse(fs.readFileSync(path.join(ROOT, "runtime-api-contract.json"), "utf8"));
  assert.equal(contract.contractVersion, "11.5.0");
  assert.equal(contract.runtimeCompatibility.targetRuntimeVersion, "11.5.0");
  assert.ok(contract.v11Namespaces.rig.methods.lockFootToGround, "Contract must declare sc.rig.lockFootToGround");
  assert.equal(contract.audioEnvelopeSoaV2.version, 2);
  assert.equal(contract.audioEnvelopeSoaV2.format, "soa");
});

test("v11.5 Canonical API Conformance: all 6 core sc.* APIs honor both canonical and legacy options/returns", () => {
  const { sandbox } = createConformanceSandbox();
  const THREE = sandbox.THREE;
  const sc = sandbox.window.StudioEngine.getTopLevelSc();

  // 1. sc.ik.solve2Bone canonical + out reuse + poleDegenerate
  const rootPos = new THREE.Vector3(0, 1, 0);
  const targetPos = new THREE.Vector3(0.4, 0.2, 0.3);
  const outBuf = {
    upperQuat: new THREE.Quaternion(),
    lowerQuat: new THREE.Quaternion(),
    midPos: new THREE.Vector3(),
    endPos: new THREE.Vector3()
  };
  const ikRes = sc.ik.solve2Bone(rootPos, targetPos, 0.6, 0.6, [0, 0.6, 1], outBuf);
  assert.equal(typeof ikRes.poleDegenerate, "boolean");
  assert.equal(ikRes.upperQuat, outBuf.upperQuat);
  assert.equal(ikRes.lowerQuat, outBuf.lowerQuat);
  assert.equal(ikRes.endPos, outBuf.endPos);
  assert.equal(ikRes.reachable, true);
  assert.equal(ikRes.clamped, false);

  // Collinear pole triggers poleDegenerate === true safely without NaN
  const ikDeg = sc.ik.solve2Bone([0, 0, 0], [0, 1, 0], 0.6, 0.6, [0, 0.5, 0]);
  assert.equal(ikDeg.poleDegenerate, true);
  assert.ok(Number.isFinite(ikDeg.midPos.x) && Number.isFinite(ikDeg.endPos.y));

  // 2 & 3. sc.rig.createMannequin + sc.rig.lockFootToGround (instance + namespace)
  const borrowedMat = new THREE.MeshStandardMaterial({ color: "#AABBCC" });
  let borrowedDisposed = false;
  borrowedMat.dispose = () => { borrowedDisposed = true; };
  const rig = sc.rig.createMannequin({
    height: 1.8,
    color: "#E2E8F0",
    accentColor: "#38BDF8",
    material: borrowedMat,
    castShadow: true,
    receiveShadow: true,
    contactShadow: true
  });
  assert.ok(rig.root && rig.bones && rig.limbs && rig.measurements);
  assert.ok(rig.contactShadow);
  const lockInst = rig.lockFootToGround("left", (x, z) => 0.15 + x * 0.05, 12);
  assert.ok(Number.isFinite(lockInst.groundY));
  assert.ok(Math.abs(lockInst.footBottomY - lockInst.groundY) < 1e-3);

  const lockNs = sc.rig.lockFootToGround(rig, "right", 0.25, 12);
  assert.equal(lockNs.side, "right");
  assert.ok(Math.abs(lockNs.footBottomY - 0.25) < 1e-3);
  rig.dispose();
  assert.equal(borrowedDisposed, false, "rig.dispose() must never dispose borrowed caller material");

  // 4. sc.scatter.distribute canonical options (minSpacing, scaleRange, rotationYRange, exclusions)
  const scatterRes = sc.scatter.distribute({
    count: 10,
    seed: 1101,
    bounds: { minX: -4, maxX: 4, minZ: -4, maxZ: 4 },
    minSpacing: 0.75,
    scaleRange: [0.9, 1.1],
    rotationYRange: [0, Math.PI],
    exclusions: [{ type: "circle", x: 0, z: 0, radius: 1.0, padding: 0.1 }]
  });
  assert.ok(scatterRes.placed > 0);
  for (const item of scatterRes.items) {
    assert.ok(item.scale >= 0.9 - 1e-6 && item.scale <= 1.1 + 1e-6);
    assert.ok(item.rotationY >= 0 && item.rotationY <= Math.PI + 1e-6);
    assert.ok(Math.hypot(item.x, item.z) >= 1.1 - 1e-6);
  }

  // 5. sc.mesh.createDrapedSkirt canonical options (waistRadius, hemRadius, pleatDepth, waveAmp)
  const skirt = sc.mesh.createDrapedSkirt({
    waistRadius: 0.24,
    hemRadius: 0.68,
    height: 0.92,
    pleatCount: 10,
    pleatDepth: 0.065,
    waveAmp: 0.025,
    seed: 1103,
    color: "#D8C9B8"
  });
  assert.ok(skirt && skirt.geometry && skirt.userData && typeof skirt.userData.dispose === "function");
  skirt.userData.dispose();

  // 6. sc.cam.applyShot canonical options (type, targetStart/End, radiusStart/End, fovStart/End, parallelUpFallback)
  const cam = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 100);
  const shotStart = sc.cam.applyShot(cam, {
    type: "orbit",
    startTime: 0,
    duration: 4,
    targetStart: [0, 0.8, 0],
    targetEnd: [0, 1.2, 0],
    radiusStart: 4.0,
    radiusEnd: 2.8,
    heightStart: 1.4,
    heightEnd: 1.8,
    startAngle: -0.4,
    endAngle: 0.4,
    fovStart: 46,
    fovEnd: 34,
    handheld: { amplitude: 0.01, frequency: 1.5, seed: 7 }
  }, 0);
  assert.equal(shotStart.u, 0);
  assert.ok(Math.abs(shotStart.fov - 46) < 1e-4, `Expected fov 46 at t=0, got ${shotStart.fov}`);
  assert.equal(typeof shotStart.parallelUpFallback, "boolean");

  const shotEnd = sc.cam.applyShot(cam, {
    type: "orbit",
    startTime: 0,
    duration: 4,
    targetStart: [0, 0.8, 0],
    targetEnd: [0, 1.2, 0],
    radiusStart: 4.0,
    radiusEnd: 2.8,
    heightStart: 1.4,
    heightEnd: 1.8,
    startAngle: -0.4,
    endAngle: 0.4,
    fovStart: 46,
    fovEnd: 34,
    handheld: { amplitude: 0.01, frequency: 1.5, seed: 7 }
  }, 4);
  assert.equal(shotEnd.u, 1);
  assert.ok(Math.abs(shotEnd.fov - 34) < 1e-4, `Expected fov 34 at t=4, got ${shotEnd.fov}`);
  assert.ok(Math.abs(cam.fov - 34) < 1e-4, "camera.fov must be mutated to interpolated fov");
});

test("DEFAULT_SOURCE in StudioProject.kt renders Frame 0, mid, and end with ZERO [studio3D:E201] errors", async () => {
  const studioProjectKt = fs.readFileSync(
    path.join(ROOT, "app/src/main/java/app/codetovideo/studio/core/StudioProject.kt"),
    "utf8"
  );
  const match = studioProjectKt.match(/const val DEFAULT_SOURCE = """([\s\S]*?)"""/);
  assert.ok(match && match[1], "Could not extract DEFAULT_SOURCE from StudioProject.kt");
  const defaultSource = match[1];
  assert.ok(defaultSource.includes('"schemaVersion": 115'), "DEFAULT_SOURCE must declare schemaVersion 115");

  const { sandbox, warnings, errors } = createConformanceSandbox();
  const canvas = createMockCanvas(540, 960);
  const engine = sandbox.window.StudioEngine;

  for (const frame of [0, 120, 239]) {
    await engine.renderPreviewToCanvas(canvas, {
      W: 540,
      H: 960,
      frame,
      fps: 30,
      D: 8,
      totalFrames: 240,
      seed: 30,
      sourceBody: defaultSource,
      props: {},
      colorGradePreset: "apple_clean",
      overlayExportMode: "normal"
    });
  }

  const allLogs = [...warnings, ...errors].join("\n");
  assert.ok(
    !allLogs.includes("E201"),
    `DEFAULT_SOURCE must emit ZERO [studio3D:E201] errors, saw: ${allLogs}`
  );
});
