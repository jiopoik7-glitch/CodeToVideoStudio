import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";

const ROOT = process.cwd();
const THREE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const ENGINE_PATH = path.join(ROOT, "app/src/main/assets/web/studio-engine.js");
const SKILL_PATH = path.join(ROOT, "app/src/main/assets/docs/skill.md");
const ROOT_CONTRACT_PATH = path.join(ROOT, "runtime-api-contract.json");
const ASSETS_CONTRACT_PATH = path.join(ROOT, "app/src/main/assets/docs/runtime-api-contract.json");

function createSmartMockCanvas(width = 540, height = 960, pixelModeRef = null) {
  let lastFillColor = null;
  let drawOps = 0;
  const stateStack = [];
  const drawnTexts = [];

  const canvas = {
    width,
    height,
    style: {},
    clientWidth: width,
    clientHeight: height,
    _drawnTexts: drawnTexts,
    addEventListener() {},
    removeEventListener() {},
    getContext(kind) {
      if (kind === "webgl2" || kind === "webgl") {
        const deletedShaders = [];
        const deletedPrograms = [];
        let shaderSeq = 0;
        let programSeq = 0;
        return {
          _deletedShaders: deletedShaders,
          _deletedPrograms: deletedPrograms,
          VERTEX_SHADER: 35633,
          FRAGMENT_SHADER: 35632,
          COMPILE_STATUS: 35713,
          LINK_STATUS: 35714,
          ARRAY_BUFFER: 34962,
          STATIC_DRAW: 35044,
          FLOAT: 5126,
          TEXTURE_2D: 3553,
          TEXTURE_WRAP_S: 10242,
          TEXTURE_WRAP_T: 10243,
          TEXTURE_MIN_FILTER: 10241,
          TEXTURE_MAG_FILTER: 10240,
          CLAMP_TO_EDGE: 33071,
          LINEAR: 9729,
          RGBA: 6408,
          UNSIGNED_BYTE: 5121,
          TRIANGLE_STRIP: 5,
          TEXTURE0: 33984,
          FRAMEBUFFER: 36160,
          COLOR_ATTACHMENT0: 36064,
          FRAMEBUFFER_COMPLETE: 36053,
          COLOR_BUFFER_BIT: 16384,
          DEPTH_BUFFER_BIT: 256,
          SCISSOR_TEST: 3089,
          BLEND: 3042,
          DEPTH_TEST: 2929,
          CULL_FACE: 2884,
          VIEWPORT: 2978,
          SCISSOR_BOX: 3088,
          FRAMEBUFFER_BINDING: 36006,
          CURRENT_PROGRAM: 35725,
          ACTIVE_TEXTURE: 34016,
          NO_ERROR: 0,
          isContextLost: () => false,
          getError: () => 0,
          getParameter(p) {
            if (p === 7937) return "Mock WebGL2 GPU";
            if (p === 2978 || p === 3088) return new Int32Array([0, 0, width, height]);
            if (p === 36006 || p === 35725) return null;
            if (p === 34016) return 33984;
            return 4096;
          },
          isEnabled: () => false,
          getExtension: () => null,
          getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
          getContextAttributes: () => ({ alpha: true, antialias: true, depth: true }),
          createShader: (type) => ({ id: ++shaderSeq, type }),
          shaderSource(sh, src) { sh.src = src; },
          compileShader() {},
          deleteShader(sh) { deletedShaders.push(sh); },
          getShaderParameter: () => true,
          getShaderInfoLog: () => "",
          createProgram: () => ({ id: ++programSeq }),
          attachShader() {},
          linkProgram() {},
          deleteProgram(pr) { deletedPrograms.push(pr); },
          getProgramParameter: () => true,
          getProgramInfoLog: () => "",
          createBuffer: () => ({}),
          bindBuffer() {},
          bufferData() {},
          deleteBuffer() {},
          createFramebuffer: () => ({}),
          bindFramebuffer() {},
          framebufferTexture2D() {},
          framebufferRenderbuffer() {},
          checkFramebufferStatus: () => 36053,
          deleteFramebuffer() {},
          createRenderbuffer: () => ({}),
          bindRenderbuffer() {},
          renderbufferStorage() {},
          deleteRenderbuffer() {},
          createTexture: () => ({}),
          bindTexture() {},
          deleteTexture() {},
          texParameteri() {},
          texImage2D() {},
          pixelStorei() {},
          viewport() {},
          scissor() {},
          enable() {},
          disable() {},
          depthFunc() {},
          depthMask() {},
          colorMask() {},
          cullFace() {},
          frontFace() {},
          blendFunc() {},
          blendFuncSeparate() {},
          clearColor() {},
          clearDepth() {},
          clear() {},
          useProgram() {},
          getAttribLocation: () => 0,
          enableVertexAttribArray() {},
          vertexAttribPointer() {},
          activeTexture() {},
          getUniformLocation: () => ({}),
          uniform1i() {},
          uniform1f() {},
          uniform2f() {},
          uniform2fv() {},
          uniform3f() {},
          uniform3fv() {},
          uniform4f() {},
          uniform4fv() {},
          uniformMatrix3fv() {},
          uniformMatrix4fv() {},
          drawArrays() { drawOps++; },
          drawElements() { drawOps++; },
          flush() {},
          finish() {},
          readPixels(x, y, w, h, fmt, type, buf) {
            if (buf && buf.fill) buf.fill(160);
          }
        };
      }
      if (kind !== "2d") return null;
      const ctx = {
        canvas,
        fillStyle: "#000000",
        strokeStyle: "#000000",
        lineWidth: 1,
        lineCap: "butt",
        lineJoin: "miter",
        miterLimit: 10,
        globalAlpha: 1,
        globalCompositeOperation: "source-over",
        shadowColor: "transparent",
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        font: "16px sans-serif",
        textAlign: "left",
        textBaseline: "alphabetic",
        imageSmoothingEnabled: true,
        imageSmoothingQuality: "high",
        save() {
          stateStack.push({
            globalAlpha: this.globalAlpha,
            globalCompositeOperation: this.globalCompositeOperation,
            fillStyle: this.fillStyle,
            strokeStyle: this.strokeStyle,
            lineWidth: this.lineWidth,
            shadowColor: this.shadowColor,
            shadowBlur: this.shadowBlur,
            shadowOffsetX: this.shadowOffsetX,
            shadowOffsetY: this.shadowOffsetY,
            font: this.font,
            textAlign: this.textAlign,
            textBaseline: this.textBaseline
          });
        },
        restore() {
          const prev = stateStack.pop();
          if (prev) Object.assign(this, prev);
        },
        setTransform() {},
        transform() {},
        resetTransform() {},
        translate() {},
        scale() {},
        rotate() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        bezierCurveTo() {},
        arc() {},
        arcTo() {},
        ellipse() {},
        rect() {},
        roundRect() {},
        clip() {},
        setLineDash() {},
        getLineDash: () => [],
        clearRect() {
          drawOps = 0;
          lastFillColor = null;
        },
        fillRect() {
          drawOps++;
          lastFillColor = String(this.fillStyle || "").toLowerCase();
        },
        strokeRect() { drawOps++; },
        fill() { drawOps++; },
        stroke() { drawOps++; },
        fillText(text, x, y) {
          drawOps++;
          drawnTexts.push({ text: String(text), x, y, font: this.font, fillStyle: this.fillStyle });
        },
        strokeText(text, x, y) {
          drawOps++;
          drawnTexts.push({ text: String(text), x, y, font: this.font, strokeStyle: this.strokeStyle });
        },
        drawImage() {
          drawOps++;
          if (lastFillColor === null) lastFillColor = "#335577";
        },
        measureText(t) { return { width: String(t || "").length * 10 }; },
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; },
        createConicGradient() { return { addColorStop() {} }; },
        createPattern() { return {}; },
        createImageData(w, h) {
          return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) };
        },
        putImageData() { drawOps++; },
        getImageData(x, y, w, h) {
          const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
          const mode = pixelModeRef ? pixelModeRef.mode : null;
          if (mode === "black") {
            for (let i = 0; i < data.length; i += 4) {
              data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 255;
            }
            return { width: w, height: h, data };
          }
          if (mode === "white") {
            for (let i = 0; i < data.length; i += 4) {
              data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = 255;
            }
            return { width: w, height: h, data };
          }
          if (mode === "transparent" || drawOps === 0) {
            return { width: w, height: h, data };
          }
          if (lastFillColor === "#000000" || lastFillColor === "#000" || lastFillColor === "rgb(0,0,0)") {
            for (let i = 0; i < data.length; i += 4) {
              data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 255;
            }
            return { width: w, height: h, data };
          }
          if (lastFillColor === "#ffffff" || lastFillColor === "#fff" || lastFillColor === "rgb(255,255,255)") {
            for (let i = 0; i < data.length; i += 4) {
              data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = 255;
            }
            return { width: w, height: h, data };
          }
          for (let i = 0; i < data.length; i += 4) {
            const px = (i >> 2);
            data[i] = 40 + ((px * 13) % 160);
            data[i + 1] = 70 + ((px * 29) % 150);
            data[i + 2] = 100 + ((px * 43) % 140);
            data[i + 3] = 255;
          }
          return { width: w, height: h, data };
        }
      };
      return ctx;
    }
  };
  return canvas;
}

function createV11Sandbox({ blockNetwork = true } = {}) {
  let networkCalls = 0;
  const engineSrc = fs.readFileSync(ENGINE_PATH, "utf8");
  const sandbox = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Float32Array,
    Uint8Array,
    Uint8ClampedArray,
    Uint16Array,
    Uint32Array,
    Int32Array,
    ArrayBuffer,
    DataView,
    Promise,
    Error,
    TypeError,
    RangeError,
    SyntaxError,
    RegExp,
    JSON,
    Infinity,
    NaN,
    isFinite,
    isNaN,
    parseInt,
    parseFloat,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (cb) => cb(),
    Path2D: class Path2D { constructor() {} },
    fetch: () => {
      networkCalls++;
      if (blockNetwork) throw new Error("OFFLINE_TEST_NETWORK_BLOCKED: fetch() must not be called");
      return Promise.reject(new Error("No network in test"));
    },
    XMLHttpRequest: class BlockedXHR {
      open() {
        networkCalls++;
        throw new Error("OFFLINE_TEST_NETWORK_BLOCKED: XMLHttpRequest must not be called");
      }
    },
    WebSocket: class BlockedWS {
      constructor() {
        networkCalls++;
        throw new Error("OFFLINE_TEST_NETWORK_BLOCKED: WebSocket must not be called");
      }
    },
    Image: class MockImage {
      constructor() {
        this.width = 256;
        this.height = 256;
        this.naturalWidth = 256;
        this.naturalHeight = 256;
      }
      set src(v) {
        this._src = v;
        if (/^https?:\/\//i.test(String(v || ""))) {
          networkCalls++;
          if (blockNetwork) throw new Error("OFFLINE_TEST_NETWORK_BLOCKED: Image.src external URL");
        }
        if (this.onload) Promise.resolve().then(() => this.onload());
      }
      get src() { return this._src || ""; }
      decode() { return Promise.resolve(); }
    },
    document: {
      head: { appendChild() {} },
      createElement(tag) {
        if (tag === "canvas") return createSmartMockCanvas(540, 960);
        return { id: "", style: {}, textContent: "" };
      },
      getElementById() { return null; }
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(THREE_JS, sandbox, { filename: "three.min.js" });

  sandbox.THREE.WebGLRenderer = class MockWebGLRenderer {
    constructor(opts) {
      this.domElement = (opts && opts.canvas) || createSmartMockCanvas(540, 960);
      this.shadowMap = { enabled: false, type: 0 };
      this.toneMapping = 0;
      this.toneMappingExposure = 1.0;
      this.outputEncoding = 3001;
      this.autoClear = true;
      this._renderTarget = null;
      this.capabilities = { isWebGL2: true, maxTextures: 16 };
      this._renderCount = 0;
    }
    setPixelRatio() {}
    setSize(w, h) { this.domElement.width = w; this.domElement.height = h; }
    setClearColor() {}
    clear() {}
    clearDepth() {}
    setRenderTarget(rt) { this._renderTarget = rt || null; }
    getRenderTarget() { return this._renderTarget; }
    getContext() { return this.domElement.getContext("webgl2"); }
    render(scene, camera) {
      assert.ok(scene && scene.isScene, "WebGLRenderer.render requires a valid THREE.Scene");
      assert.ok(camera && camera.isCamera, "WebGLRenderer.render requires a valid THREE.Camera");
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      this._renderCount++;
    }
    dispose() {}
  };

  sandbox.THREE.PMREMGenerator = class MockPMREMGenerator {
    constructor() {}
    compileEquirectangularShader() {}
    fromScene() { return { texture: new sandbox.THREE.Texture(), dispose() {} }; }
    fromEquirectangular() { return { texture: new sandbox.THREE.Texture(), dispose() {} }; }
    dispose() {}
  };

  vm.runInContext(engineSrc, sandbox, { filename: "studio-engine.js" });
  return { sandbox, getNetworkCalls: () => networkCalls };
}

function dist3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// ============================================================================
// 1. ANALYTICAL 2-BONE IK SUITE (sc.ik)
// ============================================================================
test("v11 sc.ik: reachable, unreachable clamped, too-close clamped, equal/unequal lengths, coincident, degenerate pole, repeatability, immutability", () => {
  const { sandbox } = createV11Sandbox();
  const THREE = sandbox.THREE;
  const sc = sandbox.window.StudioEngine.getTopLevelSc();

  // 1a. Reachable unequal bone lengths + no input mutation
  const root = new THREE.Vector3(0, 1.5, 0);
  const target = new THREE.Vector3(0.32, 0.92, 0.22);
  const pole = new THREE.Vector3(0, 1.1, 1.0);
  const rootSnap = root.clone();
  const targetSnap = target.clone();
  const poleSnap = pole.clone();

  const res = sc.ik.solve2Bone(root, target, 0.42, 0.38, pole);
  assert.equal(res.reach.clamped, false);
  assert.ok(Math.abs(dist3(root, res.midPos) - 0.42) < 1e-4, "upper bone length mismatch");
  assert.ok(Math.abs(dist3(res.midPos, res.clampedEndPos) - 0.38) < 1e-4, "lower bone length mismatch");
  assert.ok(dist3(res.clampedEndPos, target) < 1e-3, "clampedEndPos must reach reachable target");
  assert.ok(Math.abs(res.upperRot.length() - 1) < 1e-5, "upperRot must be unit length");
  assert.ok(Math.abs(res.lowerRot.length() - 1) < 1e-5, "lowerRot must be unit length");
  assert.equal(root.equals(rootSnap), true, "root input must not be mutated");
  assert.equal(target.equals(targetSnap), true, "target input must not be mutated");
  assert.equal(pole.equals(poleSnap), true, "pole input must not be mutated");

  // Repeatability
  const res2 = sc.ik.solve2Bone(root, target, 0.42, 0.38, pole);
  assert.ok(dist3(res.midPos, res2.midPos) < 1e-7);
  assert.ok(dist3(res.clampedEndPos, res2.clampedEndPos) < 1e-7);

  // 1b. Unreachable (too far) -> clamped cleanly with exact bone lengths
  const farTarget = new THREE.Vector3(0, 1.5, 5.0);
  const resFar = sc.ik.solve2Bone(root, farTarget, 0.5, 0.5, pole);
  assert.equal(resFar.reach.clamped, true);
  assert.ok(Math.abs(dist3(root, resFar.midPos) - 0.5) < 1e-3);
  assert.ok(Math.abs(dist3(resFar.midPos, resFar.clampedEndPos) - 0.5) < 1e-3);
  assert.ok(Number.isFinite(resFar.midPos.x) && Number.isFinite(resFar.clampedEndPos.z));

  // 1c. Too close (inside |L1 - L2|) -> clamped cleanly
  const closeTarget = new THREE.Vector3(0, 1.51, 0);
  const resClose = sc.ik.solve2Bone(root, closeTarget, 0.7, 0.3, pole);
  assert.equal(resClose.reach.clamped, true);
  assert.ok(Math.abs(dist3(root, resClose.midPos) - 0.7) < 1e-3);
  assert.ok(Math.abs(dist3(resClose.midPos, resClose.clampedEndPos) - 0.3) < 1e-3);

  // 1d. Coincident root & target + collinear/degenerate pole
  const resCoincident = sc.ik.solve2Bone(root, root.clone(), 0.4, 0.4, root.clone());
  assert.ok(Number.isFinite(resCoincident.midPos.y));
  assert.ok(Math.abs(resCoincident.upperRot.length() - 1) < 1e-5);

  const collinearPole = new THREE.Vector3(0, 1.5, 0.2);
  const resDegenerate = sc.ik.solve2Bone(new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 1.5, 0.5), 0.4, 0.4, collinearPole);
  assert.ok(Number.isFinite(resDegenerate.midPos.x) && Number.isFinite(resDegenerate.midPos.y));

  // 1e. worldToLocalQuaternion(parentWorldQuat, worldQuat, outQuat)
  const parentWorldQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.7, -0.2));
  const worldQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, -0.4, 0.5));
  const localQ = sc.ik.worldToLocalQuaternion(parentWorldQ, worldQ);
  assert.ok(Math.abs(localQ.length() - 1) < 1e-5);
  const reconstructed = parentWorldQ.clone().multiply(localQ);
  assert.ok(Math.abs(reconstructed.dot(worldQ)) > 0.9999);

  // 1f. Invalid input rejection
  assert.throws(() => sc.ik.solve2Bone(root, target, 0, 0.4, pole));
  assert.throws(() => sc.ik.solve2Bone(root, target, NaN, 0.4, pole));
});

// ============================================================================
// 2. ARTICULATED MANNEQUIN & GROUND CONTACT SUITE (sc.rig)
// ============================================================================
test("v11 sc.rig: createMannequin hierarchy, lockFootToGround (flat/ramp/stairs), reachHand, stepFoot, offline contact shadow, multi-rig & borrowed material disposal", () => {
  const { sandbox } = createV11Sandbox();
  const THREE = sandbox.THREE;
  const sc = sandbox.window.StudioEngine.getTopLevelSc();

  const borrowedMat = new THREE.MeshStandardMaterial({ color: "#E2E8F0" });
  let borrowedDisposed = false;
  const origDispose = borrowedMat.dispose.bind(borrowedMat);
  borrowedMat.dispose = () => { borrowedDisposed = true; origDispose(); };

  const rigA = sc.rig.createMannequin({ height: 1.72, material: borrowedMat });
  const rigB = sc.rig.createMannequin({ height: 1.55, color: "#94A3B8" });

  // Hierarchy verification (both .joints and .bones alias)
  for (const jointName of ["pelvis", "spine", "chest", "neck", "head", "leftUpperArm", "leftLowerArm", "leftHand", "rightUpperArm", "rightLowerArm", "rightHand", "leftUpperLeg", "leftLowerLeg", "leftFoot", "rightUpperLeg", "rightLowerLeg", "rightFoot"]) {
    assert.ok(rigA.joints[jointName], `Missing joint ${jointName}`);
    assert.strictEqual(rigA.bones[jointName], rigA.joints[jointName], `bones.${jointName} alias mismatch`);
  }
  assert.notEqual(rigA.root, rigB.root, "Multiple rigs must be independent");

  // Ground contact: flat, ramp, stairs
  const flatRes = rigA.lockFootToGround("left", () => 0, { x: -0.14, z: 0.05 });
  assert.ok(flatRes && Number.isFinite(flatRes.anklePos.y));
  rigA.root.updateMatrixWorld(true);
  const leftFootPos = new THREE.Vector3();
  rigA.joints.leftFoot.getWorldPosition(leftFootPos);
  assert.ok(Math.abs(leftFootPos.y - 0) < 0.25, `Flat ground foot Y too far: ${leftFootPos.y}`);

  const rampFn = (x, z) => z * 0.25;
  const rampRes = rigA.lockFootToGround("right", rampFn, { x: 0.14, z: 0.35 });
  assert.ok(rampRes && Number.isFinite(rampRes.groundY));

  const stairFn = (x, z) => (z > 0.2 ? 0.18 : 0);
  const stepRes = rigA.stepFoot("left", { x: -0.14, y: stairFn(-0.14, 0.35) + 0.16, z: 0.35 }, null, { keepFootLevel: true });
  assert.ok(stepRes && stepRes.anklePos.y > 0.15, "stepFoot must lift ankle above stair surface");

  // reachHand with clearance and targetMode
  const reachRes = rigA.reachHand("right", [0.22, 1.25, 0.35], null, { clearance: true, targetMode: "wrist" });
  assert.ok(reachRes && Number.isFinite(reachRes.wristPos.y));

  // Offline contact shadow
  const shadow = rigA.updateContactShadow(0);
  assert.ok(shadow && shadow.isMesh && shadow.position.y > 0 && shadow.position.y < 0.02);

  // Dispose must NOT dispose caller-borrowed material
  rigA.dispose();
  assert.equal(borrowedDisposed, false, "dispose() must preserve caller-supplied borrowed material");
  rigB.dispose();
});

// ============================================================================
// 3. PROCEDURAL SCATTER SUITE (sc.scatter)
// ============================================================================
test("v11 sc.scatter: determinism, box/circle/predicate exclusions with padding, minSpacing, height callback, partial dense output", () => {
  const { sandbox } = createV11Sandbox();
  const sc = sandbox.window.StudioEngine.getTopLevelSc();

  const opts = {
    count: 25,
    seed: 2026,
    bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 },
    minSpacing: 0.8,
    maxAttemptsPerItem: 200,
    y: (x, z) => 0.1 * x + 0.05 * z,
    exclude: [
      { type: "circle", x: 0, z: 0, radius: 1.5, padding: 0.25 },
      { type: "box", minX: 2.0, maxX: 4.0, minZ: 2.0, maxZ: 4.0, padding: 0.2 },
      { type: "predicate", test: (x, z) => x < -3.5 && z < -3.5 }
    ]
  };

  const a = sc.scatter.distribute(opts);
  const b = sc.scatter.distribute(opts);
  const c = sc.scatter.distribute({ ...opts, seed: 9999 });

  assert.equal(a.placed, b.placed);
  assert.ok(a.items.length > 5, "Should place scatter points outside exclusion zones");
  assert.deepEqual(a.items, b.items, "Same seed must produce bit-identical scatter");
  assert.notDeepEqual(a.items, c.items, "Different seed must produce different scatter");

  for (let i = 0; i < a.items.length; i++) {
    const p = a.items[i];
    assert.ok(Math.hypot(p.x, p.z) > 1.75, "Circle exclusion with padding violated");
    const inBox = p.x >= 1.8 && p.x <= 4.2 && p.z >= 1.8 && p.z <= 4.2;
    assert.equal(inBox, false, "Box exclusion with padding violated");
    assert.equal(p.x < -3.5 && p.z < -3.5, false, "Predicate exclusion violated");
    assert.ok(Math.abs(p.y - (0.1 * p.x + 0.05 * p.z)) < 1e-6, "Height callback mismatch");
    for (let j = i + 1; j < a.items.length; j++) {
      assert.ok(Math.hypot(p.x - a.items[j].x, p.z - a.items[j].z) >= 0.8 - 1e-6, "minSpacing violated");
    }
  }

  // Dense area returns partial valid list and terminates cleanly
  const dense = sc.scatter.distribute({
    count: 200,
    seed: 1,
    bounds: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 },
    minSpacing: 0.9,
    maxAttemptsPerItem: 40
  });
  assert.ok(dense.items.length > 0 && dense.items.length < 200, "Dense scatter should terminate with partial valid list");
  assert.equal(dense.complete, false);

  assert.throws(() => sc.scatter.distribute({ bounds: { minX: 5, maxX: 1, minZ: 0, maxZ: 2 } }));
});

// ============================================================================
// 4. PROCEDURAL DRAPED SKIRT MESH SUITE (sc.mesh)
// ============================================================================
test("v11 sc.mesh: createDrapedSkirt geometry validity, finite attributes, seed determinism, material ownership metadata", () => {
  const { sandbox } = createV11Sandbox();
  const THREE = sandbox.THREE;
  const sc = sandbox.window.StudioEngine.getTopLevelSc();

  const skirt1 = sc.mesh.createDrapedSkirt({ radiusTop: 0.18, radiusBottom: 0.65, height: 0.92, radialSegments: 40, heightSegments: 12, seed: 55 });
  const skirt2 = sc.mesh.createDrapedSkirt({ radiusTop: 0.18, radiusBottom: 0.65, height: 0.92, radialSegments: 40, heightSegments: 12, seed: 55 });

  assert.ok(skirt1 && skirt1.isMesh, "createDrapedSkirt must return a THREE.Mesh");
  const pos1 = skirt1.geometry.getAttribute("position");
  const norm1 = skirt1.geometry.getAttribute("normal");
  const uv1 = skirt1.geometry.getAttribute("uv");
  const idx1 = skirt1.geometry.getIndex();
  assert.ok(pos1.count > 100 && norm1.count === pos1.count && uv1.count === pos1.count && idx1.count > 100);
  assert.ok(skirt1.geometry.boundingBox && Number.isFinite(skirt1.geometry.boundingBox.min.y));

  for (let i = 0; i < pos1.array.length; i++) {
    assert.ok(Number.isFinite(pos1.array[i]), "Non-finite vertex position");
    assert.ok(Number.isFinite(norm1.array[i]), "Non-finite vertex normal");
  }
  assert.deepEqual(Array.from(pos1.array), Array.from(skirt2.geometry.getAttribute("position").array), "Same seed must produce identical mesh");

  // Borrowed material ownership metadata
  const sharedMat = new THREE.MeshStandardMaterial({ color: "#7C3AED" });
  const skirtBorrowed = sc.mesh.createDrapedSkirt({ material: sharedMat });
  assert.strictEqual(skirtBorrowed.material, sharedMat);
  assert.equal(skirtBorrowed.userData.__ownedMaterial, false, "Caller-supplied material must be marked __ownedMaterial=false");
  assert.equal(skirt1.userData.__ownedMaterial, true);

  skirt1.geometry.dispose();
  skirt1.material.dispose();
  skirt2.geometry.dispose();
  skirt2.material.dispose();
  skirtBorrowed.geometry.dispose();
  sharedMat.dispose();
});

// ============================================================================
// 5. CRYSTALLINE GLASS & ATMOSPHERIC FX SUITE (sc.fx)
// ============================================================================
test("v11 sc.fx: createGlassFractureMaterial honest capabilities, fallback mode, createLightShaft & disposal", () => {
  const { sandbox } = createV11Sandbox();
  const sc = sandbox.window.StudioEngine.getTopLevelSc();

  const glass = sc.fx.createGlassFractureMaterial({ cellScale: 7.5, crackIntensity: 0.9, color: "#E0F2FE" });
  assert.ok(glass.isMaterial);
  assert.equal(glass.userData.trueSceneRefractionAvailable, false, "Must honestly declare false for trueSceneRefractionAvailable");
  assert.equal(glass.userData.proceduralGlassActive, true);
  assert.equal(glass.userData.fallbackModeActive, false);
  assert.equal(glass.userData.capabilities.trueSceneRefraction, false);
  glass.dispose();

  const fallbackGlass = sc.fx.createGlassFractureMaterial({ forceFallback: true, color: "#BAE6FD" });
  assert.equal(fallbackGlass.userData.fallbackModeActive, true);
  assert.equal(fallbackGlass.userData.trueSceneRefractionAvailable, false);
  fallbackGlass.dispose();

  const shaft = sc.fx.createLightShaft({ topRadius: 0.3, bottomRadius: 1.8, length: 5.5, opacity: 0.18 });
  assert.ok(shaft && shaft.isMesh, "createLightShaft must return a THREE.Mesh");
  assert.equal(shaft.userData.isVolumetricRayMarch, false, "Must honestly declare translucent cone, not ray-march");
  assert.equal(typeof shaft.userData.dispose, "function");
  shaft.userData.dispose();
});

// ============================================================================
// 6. DETERMINISTIC CAMERA CHOREOGRAPHY SUITE (sc.cam)
// ============================================================================
test("v11 sc.cam: orbit/pushIn/crane/pan/static, scrub determinism, parallel-up fallback, handheld seed, invalid inputs", () => {
  const { sandbox } = createV11Sandbox();
  const THREE = sandbox.THREE;
  const sc = sandbox.window.StudioEngine.getTopLevelSc();
  const cam = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 100);

  for (const mode of ["orbit", "pushIn", "crane", "pan", "static"]) {
    const shot = {
      mode,
      from: [0, 1.6, 5.2],
      to: [1.2, 2.0, 3.8],
      targetFrom: [0, 0.9, 0],
      targetTo: [0.1, 1.0, 0],
      fovFrom: 46,
      fovTo: 36,
      radius: 4.5,
      angleFrom: -0.4,
      angleTo: 0.6,
      handheldAmplitude: 0.015,
      seed: 77
    };

    const s1 = sc.cam.applyShot(cam, shot, 0.5);
    const posMid = cam.position.clone();
    const quatMid = cam.quaternion.clone();
    const fovMid = cam.fov;

    sc.cam.applyShot(cam, shot, 0.95);
    sc.cam.applyShot(cam, shot, 0.05);
    const s2 = sc.cam.applyShot(cam, shot, 0.5);

    assert.ok(dist3(posMid, cam.position) < 1e-7, `${mode} scrub position mismatch`);
    assert.ok(Math.abs(quatMid.dot(cam.quaternion)) > 0.999999, `${mode} scrub quaternion mismatch`);
    assert.equal(fovMid, cam.fov, `${mode} scrub FOV mismatch`);
    assert.ok(s1.fov > 36 && s1.fov < 46);
    assert.ok(Number.isFinite(s2.position.x));
  }

  // Parallel up fallback
  const topDown = sc.cam.applyShot(cam, {
    mode: "static",
    from: [0, 6, 0],
    targetFrom: [0, 0, 0],
    up: [0, 1, 0]
  }, 0.5);
  assert.ok(Number.isFinite(cam.quaternion.x) && Math.abs(cam.quaternion.length() - 1) < 1e-5);
  assert.equal(topDown.position.y, 6);

  assert.throws(() => sc.cam.applyShot(null, { mode: "orbit" }, 0.5));
  assert.throws(() => sc.cam.applyShot(cam, { mode: "orbit" }, NaN));
});

// ============================================================================
// 7. SAFE-ZONE HUD & COLLISION AVOIDANCE SUITE (sc.hud)
// ============================================================================
test("v11 sc.hud: getSafeZone aspect presets, multiline title/subtitle, avoidRects relocation, Canvas state restoration", () => {
  const { sandbox } = createV11Sandbox();
  const sc = sandbox.window.StudioEngine.getTopLevelSc();

  for (const aspect of ["9:16", "16:9", "1:1", "4:5", 9 / 16, 1.77]) {
    const z = sc.hud.getSafeZone(aspect, 1080, 1920);
    assert.ok(z.left >= 0 && z.right <= 1 && z.left < z.right);
    assert.ok(z.top >= 0 && z.bottom <= 1 && z.top < z.bottom);
    assert.ok(z.px.width > 0 && z.px.height > 0);
  }

  const canvas = createSmartMockCanvas(540, 960);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#123456";
  ctx.globalAlpha = 0.77;
  ctx.font = "18px monospace";

  const titleRes = sc.hud.title(ctx, "CINEMA PRECISION ENGINE V11 MULTILINE HEADLINE", {
    aspectRatio: "9:16",
    anchor: "top",
    legibility: "scrim",
    avoidRects: [{ x: 0, y: 0, width: 540, height: 280 }]
  });
  assert.equal(titleRes.drawn, true);
  assert.ok(titleRes.bounds.width > 0 && titleRes.bounds.height > 0);
  assert.ok(titleRes.lines.length >= 1);
  assert.equal(titleRes.collided, true, "Should detect initial collision with top hero rect");
  assert.equal(titleRes.shifted, true, "Should relocate title away from hero avoidRect");

  // Canvas 2D state strictly restored
  assert.equal(ctx.fillStyle, "#123456");
  assert.equal(ctx.globalAlpha, 0.77);
  assert.equal(ctx.font, "18px monospace");

  const subRes = sc.hud.subtitle(ctx, "Subtitle with shadow contrast and safe margin", {
    aspectRatio: "9:16",
    legibility: "shadow",
    avoidRects: [titleRes.bounds]
  });
  assert.equal(subRes.drawn, true);
  assert.ok(subRes.bounds.height > 0);
  assert.equal(ctx.fillStyle, "#123456");
});

// ============================================================================
// 8. CACHE FSM & MATERIAL POOL RECURSION HARDENING
// ============================================================================
test("v11 Cache FSM & Material Pool: state transitions, sync circular guard, concurrent async promise sharing, failed retry, context invalidation, zero recursion on unknown preset", async () => {
  const { sandbox } = createV11Sandbox();
  const engine = sandbox.window.StudioEngine;
  const cache = engine.createResourceCacheMachine({ name: "test-cache" });

  assert.equal(cache.getState("k1"), "UNREGISTERED");

  // Sync circular re-entry detection
  assert.throws(() => {
    cache.getOrCreateSync("loop", () => cache.getOrCreateSync("loop", () => 123));
  }, /E_CIRCULAR_REENTRY/);
  assert.equal(cache.getState("loop"), "FAILED");

  // Retry after FAILED clears cleanly and transitions to READY
  let factoryCalls = 0;
  const val = cache.getOrCreateSync("loop", () => { factoryCalls++; return { ok: true }; });
  assert.equal(val.ok, true);
  assert.equal(factoryCalls, 1);
  assert.equal(cache.getState("loop"), "READY");

  // Concurrent async calls share one inflight Promise
  let asyncCalls = 0;
  const p1 = cache.getOrCreateAsync("texA", async () => {
    asyncCalls++;
    await new Promise((r) => setTimeout(r, 5));
    return { id: "texA" };
  });
  const p2 = cache.getOrCreateAsync("texA", async () => {
    asyncCalls++;
    return { id: "duplicate" };
  });
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(asyncCalls, 1, "Concurrent async calls must share inflight Promise");
  assert.strictEqual(r1, r2);

  // Clear / context invalidation disposes pooled resources cleanly
  let disposedCount = 0;
  cache.getOrCreateSync("res1", () => ({ dispose() { disposedCount++; } }));
  cache.clear();
  assert.equal(disposedCount, 1);
  assert.equal(cache.getState("res1"), "UNREGISTERED");

  // Material pool recursion regression test (unknown material string preset MUST NOT overflow stack)
  const canvas = createSmartMockCanvas(360, 640);
  const res = await engine.renderPreviewToCanvas(canvas, {
    sourceBody: `
      const s = studio3D.createScene({ lightingPreset: "apple_keynote" });
      s.addBox([1, 1, 1], { material: "totally_unknown_preset_xyz_999", color: "#38BDF8" });
      s.renderTo(ctx);
      s.dispose();
    `,
    W: 360, H: 640, frame: 0, fps: 30, totalFrames: 30, D: 1, seed: 1, props: {}
  });
  assert.equal(res.blankFrame, false);
});

// ============================================================================
// 9. GLSL ES 3.00 VALIDATOR, EXACT LINE MAP & LEAK-FREE CLEANUP
// ============================================================================
test("v11 GLSL Diagnostics: scope-aware duplicate detection, struct/local immunity, reserved symbols, exact line mapping, leak-free handle disposal", () => {
  const { sandbox } = createV11Sandbox();
  const engine = sandbox.window.StudioEngine;

  // 9a. Valid shader with same identifier in struct field and function local must PASS
  const validGlsl = `
uniform float uSpeed;
struct Ray {
  vec3 pos;
  float dist;
};
float helper(vec2 p) {
  float dist = length(p);
  return dist * uSpeed;
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float dist = helper(uv);
  fragColor = vec4(vec3(dist), 1.0);
}`;
  const validRes = engine.validateGlsl(validGlsl);
  assert.equal(validRes.valid, true, `Expected valid GLSL, got: ${JSON.stringify(validRes.errors)}`);

  // 9b. Duplicate global uniform, reserved symbol, and legacy gl_FragColor caught with accurate line numbers
  const badGlsl = `uniform float uGlow;
uniform float uGlow;
float __studioFragColor = 1.0;
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  gl_FragColor = vec4(1.0);
}`;
  const badRes = engine.validateGlsl(badGlsl);
  assert.equal(badRes.valid, false);
  const codes = badRes.errors.map((d) => d.code);
  assert.ok(codes.includes("E_GLSL_DUPLICATE_DECL"), `Missing E_GLSL_DUPLICATE_DECL in ${codes}`);
  assert.ok(codes.includes("E_GLSL_RESERVED_SYMBOL"), `Missing E_GLSL_RESERVED_SYMBOL in ${codes}`);
  assert.ok(codes.includes("E_GLSL_LEGACY_WEBGL1"), `Missing E_GLSL_LEGACY_WEBGL1 in ${codes}`);

  // 9c. Exact generated-to-user line mapping
  const built = engine.buildGlslFragmentWithLineMap(validGlsl);
  const userLine7Gen = built.prefixLineCount + 7; // 1-based user line 7
  const mapped = engine.mapGlslInfoLog(`ERROR: 0:${userLine7Gen}: 'foo' : undeclared identifier`, built, validGlsl);
  assert.equal(mapped.diagnostics.length, 1);
  assert.equal(mapped.diagnostics[0].generatedLine, userLine7Gen);
  assert.equal(mapped.diagnostics[0].userLine, 7);
  assert.equal(mapped.diagnostics[0].region, "user");

  // 9d. Leak-free cleanup on shader compile failure
  const gl = createSmartMockCanvas(256, 256).getContext("webgl2");
  gl.getShaderParameter = (sh) => sh.type !== gl.FRAGMENT_SHADER; // force fragment compile fail
  gl.getShaderInfoLog = () => `ERROR: 0:${userLine7Gen}: syntax error`;
  let caughtGlsl = null;
  try {
    engine.compileAndLinkGlslProgram(
      gl,
      "#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0.0,1.0); }",
      built.fragmentSource,
      built,
      validGlsl
    );
  } catch (err) {
    caughtGlsl = err;
  }
  assert.ok(caughtGlsl, "Expected compileAndLinkGlslProgram to throw on fragment compile failure");
  assert.equal(caughtGlsl.userLine, 7);
  assert.equal(gl._deletedShaders.length, 2, "Both vertex and fragment shaders must be deleted on compile failure");
});

// ============================================================================
// 10. OPT-IN POST-PROCESSING & PIPELINE ISOLATION
// ============================================================================
test("v11 sc.post & Isolation: opt-in configure, validation, partial updates, frozen snapshot, v10 preset compatibility", async () => {
  const { sandbox } = createV11Sandbox();
  const engine = sandbox.window.StudioEngine;
  const sc = engine.getTopLevelSc();

  const initial = sc.post.getConfig();
  assert.equal(initial.enabled, false, "v11 post must be strictly opt-in (disabled by default)");
  assert.throws(() => { initial.exposure = 99; }, "getConfig snapshot must be frozen");

  const updated = sc.post.configure({
    toneMapping: "aces",
    exposure: 1.15,
    dither: true,
    bloom: { enabled: true, strength: 0.42, threshold: 0.88 }
  });
  assert.equal(updated.enabled, true);
  assert.equal(updated.exposure, 1.15);
  assert.equal(updated.bloom.strength, 0.42);
  assert.equal(updated.toneMapping, "aces");
  assert.equal(updated.dither, true);

  // Partial update preserves previous fields
  const partial = sc.post.configure({ bloom: { threshold: 0.92 } });
  assert.equal(partial.exposure, 1.15);
  assert.equal(partial.bloom.strength, 0.42);
  assert.equal(partial.bloom.threshold, 0.92);

  // Invalid config throws
  assert.throws(() => sc.post.configure({ toneMapping: "invalid_mode" }));
  assert.throws(() => sc.post.configure({ exposure: -1 }));

  // Scene instance preserves v10 post.preset alongside v11 post.configure
  const canvas = createSmartMockCanvas(360, 640);
  const res = await engine.renderPreviewToCanvas(canvas, {
    sourceBody: `
      const s = studio3D.createScene({ lightingPreset: "apple_keynote" });
      if (typeof s.post.preset !== "function" || typeof s.post.configure !== "function") {
        throw new Error("Scene post API missing preset or configure");
      }
      s.post.preset("cinema");
      if (!s.post.getActive()) throw new Error("v10 post.preset broken");
      const cfg = s.post.configure({ toneMapping: "aces", exposure: 1.05, dither: true, bloom: { enabled: true, strength: 0.35 } });
      if (!cfg.enabled || cfg.toneMapping !== "aces") throw new Error("v11 post.configure broken");
      s.renderTo(ctx);
      s.dispose();
    `,
    W: 360, H: 640, frame: 0, fps: 30, totalFrames: 30, D: 1, seed: 1, props: {}
  });
  assert.equal(res.blankFrame, false);
});

// ============================================================================
// 11. 6-STAGE PRE-FLIGHT GATE & DIFFERENTIATED DIAGNOSTICS
// ============================================================================
test("v11 6-Stage Pre-Flight Gate: READY, BLOCKED BY ERRORS, READY WITH WARNINGS (allowExport=true), anti-blanking, anti-overexposure, dry-run SFX isolation", async () => {
  const { sandbox } = createV11Sandbox();
  const engine = sandbox.window.StudioEngine;

  // 11a. Valid rich script -> READY, allowExport = true, dry-run suppresses sfx.play recording
  const goodScript = `
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(0, 0, W, H);
    sc.hud.title(ctx, "PRE-FLIGHT PASS", { aspectRatio: "9:16" });
    sfx.play("whoosh-cinematic", { gain: 0.8 });
    if (sfx.cues.length !== 0) throw new Error("Dry-run Pre-Flight must suppress sfx.cues recording");
  `;
  const rGood = await engine.runPreFlight({ sourceBody: goodScript, W: 360, H: 640, fps: 30, totalFrames: 90, D: 3 });
  assert.equal(rGood.status, "READY");
  assert.equal(rGood.allowExport, true);
  assert.equal(rGood.errors.length, 0);
  assert.equal(rGood.sampledFrames.length, 3);

  // 11b. Syntax error -> BLOCKED BY ERRORS, allowExport = false
  const rSyntax = await engine.runPreFlight({ sourceBody: "const x = (;", W: 360, H: 640, fps: 30, totalFrames: 60, D: 2 });
  assert.equal(rSyntax.status, "BLOCKED BY ERRORS");
  assert.equal(rSyntax.allowExport, false);
  assert.ok(rSyntax.errors.some((e) => e.code === "E_SYNTAX_ERROR"));

  // 11c. Intentional black fade-in (frame 0 black, mid/end rich) -> READY WITH WARNINGS, allowExport = true
  const fadeScript = `
    if (frame === 0) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = "#38BDF8";
      ctx.fillRect(0, 0, W, H);
    }
  `;
  const rFade = await engine.runPreFlight({ sourceBody: fadeScript, W: 360, H: 640, fps: 30, totalFrames: 60, D: 2 });
  assert.equal(rFade.status, "READY WITH WARNINGS");
  assert.equal(rFade.allowExport, true);
  assert.ok(rFade.warnings.some((w) => w.code === "WARN_INTENTIONAL_DARK_SCENE"));

  // 11d. High-key white studio (>98% near-white) -> WARN_OVEREXPOSURE, allowExport = true
  const whiteScript = `
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);
  `;
  const rWhite = await engine.runPreFlight({ sourceBody: whiteScript, W: 360, H: 640, fps: 30, totalFrames: 60, D: 2 });
  assert.equal(rWhite.status, "READY WITH WARNINGS");
  assert.equal(rWhite.allowExport, true);
  assert.ok(rWhite.warnings.some((w) => w.code === "WARN_OVEREXPOSURE"));

  // 11e. Unmodified transparent empty frame -> WARN_SUSPECTED_BLANK, allowExport = true
  const rEmpty = await engine.runPreFlight({ sourceBody: "const a = 1 + 1;", W: 360, H: 640, fps: 30, totalFrames: 60, D: 2 });
  assert.equal(rEmpty.status, "READY WITH WARNINGS");
  assert.equal(rEmpty.allowExport, true);
  assert.ok(rEmpty.warnings.some((w) => w.code === "WARN_SUSPECTED_BLANK"));
});

// ============================================================================
// 12. OFFLINE NETWORK-BLOCKED, CONTRACT SYNC & 3 GOLDEN EXAMPLES
// ============================================================================
test("v11 Contract Sync + Offline Network-Blocked: runtime-api-contract.json parity, both sc surfaces, and all 3 JS Golden Examples", async () => {
  // Byte-identical contract check
  const rootBuf = fs.readFileSync(ROOT_CONTRACT_PATH);
  const assetsBuf = fs.readFileSync(ASSETS_CONTRACT_PATH);
  const h1 = crypto.createHash("sha256").update(rootBuf).digest("hex");
  const h2 = crypto.createHash("sha256").update(assetsBuf).digest("hex");
  assert.equal(h1, h2, "Root and assets runtime-api-contract.json must be SHA-256 identical");

  const contract = JSON.parse(rootBuf.toString("utf8"));
  assert.equal(contract.contractVersion, "12.0.0");

  const rootSkillBuf = fs.readFileSync(path.join(ROOT, "SKILL.md"));
  const assetsSkillBuf = fs.readFileSync(SKILL_PATH);
  assert.equal(
    crypto.createHash("sha256").update(rootSkillBuf).digest("hex"),
    crypto.createHash("sha256").update(assetsSkillBuf).digest("hex"),
    "Root SKILL.md and assets/docs/skill.md must be SHA-256 identical"
  );

  const { sandbox, getNetworkCalls } = createV11Sandbox({ blockNetwork: true });
  const engine = sandbox.window.StudioEngine;
  assert.equal(engine.VERSION, "12.0.0");
  assert.equal(engine.CONTRACT_VERSION, "12.0.0");

  // Verify every v11 namespace & method exists on top-level sc AND inside studio3D.createScene()
  const topSc = engine.getTopLevelSc();
  const skillMd = fs.readFileSync(SKILL_PATH, "utf8");

  for (const [ns, def] of Object.entries(contract.v11Namespaces)) {
    const subKey = ns.replace(/^sc\./, "");
    assert.ok(topSc[subKey], `Top-level sc missing namespace ${ns}`);
    assert.ok(skillMd.includes(ns), `SKILL.md missing namespace ${ns}`);
    for (const method of Object.keys(def.methods)) {
      assert.equal(typeof topSc[subKey][method], "function", `Top-level ${ns}.${method} missing`);
      assert.ok(skillMd.includes(`${ns}.${method}`), `SKILL.md missing ${ns}.${method}`);
    }
  }

  // Verify scene instance exposes ALL v11 namespaces & methods
  const contractSpecJson = JSON.stringify(
    Object.entries(contract.v11Namespaces).map(([ns, def]) => [ns.replace(/^sc\./, ""), Object.keys(def.methods)])
  );
  const verifyCanvas = createSmartMockCanvas(360, 640);
  await engine.renderPreviewToCanvas(verifyCanvas, {
    sourceBody: `
      const sceneSc = studio3D.createScene({ lightingPreset: "apple_keynote" });
      const spec = ${contractSpecJson};
      for (const [subKey, methods] of spec) {
        if (!sceneSc[subKey]) throw new Error("Scene missing sc." + subKey);
        for (const m of methods) {
          if (typeof sceneSc[subKey][m] !== "function") throw new Error("Scene missing sc." + subKey + "." + m);
        }
      }
      // Also verify outer top-level 'sc' parameter is injected directly into user script
      if (!sc || !sc.hud || typeof sc.hud.getSafeZone !== "function") {
        throw new Error("Top-level sc parameter not injected into user script");
      }
      sceneSc.renderTo(ctx);
      sceneSc.dispose();
    `,
    W: 360, H: 640, frame: 0, fps: 30, totalFrames: 30, D: 1, seed: 1, props: {}
  });

  // Execute all 4 preserved v11.5 JS Golden Examples from StudioTemplatesV115.kt with network completely blocked
  const tplSrc = fs.readFileSync(
    path.join(ROOT, "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV115.kt"),
    "utf8"
  );
  const tplRe = /val\s+(GOLDEN_0\d_[A-Z0-9_]+):\s*String\s*=\s*"""([\s\S]*?)"""\.trimIndent\(\)/g;
  const jsExamples = [];
  let m;
  while ((m = tplRe.exec(tplSrc)) !== null) {
    if (!m[1].includes("REMOTION_TSX")) {
      jsExamples.push({ name: m[1].trim(), code: m[2].replace(/\$\{'\$'\}/g, "$").trim() });
    }
  }
  assert.equal(jsExamples.length, 4, `Expected 4 preserved v11.5 JS Golden Examples in StudioTemplatesV115.kt, found ${jsExamples.length}`);

  for (const ex of jsExamples) {
    const canvas = createSmartMockCanvas(540, 960);
    for (const f of [0, 90, 179, 0]) {
      const res = await engine.renderPreviewToCanvas(canvas, {
        sourceBody: ex.code,
        W: 540,
        H: 960,
        frame: f,
        fps: 30,
        totalFrames: 180,
        D: 6,
        seed: 2026,
        props: {},
        onlineAssetMap: { isOnlineModeActive: false }
      });
      assert.equal(res.blankFrame, false, `${ex.name} failed blank check at frame ${f}`);
    }
    const pf = await engine.runPreFlight({
      sourceBody: ex.code,
      W: 540,
      H: 960,
      fps: 30,
      totalFrames: 180,
      D: 6,
      seed: 2026,
      onlineAssetMap: { isOnlineModeActive: false }
    });
    assert.equal(pf.allowExport, true, `${ex.name} Pre-Flight blocked: ${JSON.stringify(pf.errors)}`);
  }

  assert.equal(getNetworkCalls(), 0, "Zero network calls permitted during 100% offline v11 execution");
});
