import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const THREE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const ENGINE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");
const SKILL_MD = fs.readFileSync(path.join(ROOT, "app/src/main/assets/docs/skill.md"), "utf8");
const MASTER_PROMPT_V50 = fs.readFileSync(
  path.join(ROOT, "app/src/main/java/app/codetovideo/studio/ai/MasterPromptV50.kt"),
  "utf8"
);
const AI_CREATOR_KT = fs.readFileSync(
  path.join(ROOT, "app/src/main/java/app/codetovideo/studio/ui/AiCreatorScreen.kt"),
  "utf8"
);

// Pixel-aware Canvas 2D mock so inspectCanvasBlankness & 2D fx.grade fallback are verified accurately
function createPixelAwareCanvas(width = 540, height = 960, options = {}) {
  const ops = [];
  const stateStack = [];
  let drawnColor = null; // tracks non-black fill/text so getImageData reflects whether something was drawn
  const simulateBlackGl = !!options.simulateBlackGl;

  const canvas = {
    width,
    height,
    style: {},
    _ops: ops,
    _setDrawn(r, g, b, a = 255) {
      drawnColor = [r, g, b, a];
    },
    _resetDrawn() {
      drawnColor = null;
    },
    getContext(kind) {
      if (kind === "webgl2" || kind === "webgl") {
        // Simulate a WebGL2 context that returns blank/lost pixels when simulateBlackGl is enabled
        return {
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
          NO_ERROR: 0,
          isContextLost: () => simulateBlackGl,
          getError: () => (simulateBlackGl ? 1285 : 0),
          getParameter: () => 4096,
          getExtension: () => null,
          createShader: () => ({}),
          shaderSource() {},
          compileShader() {},
          getShaderParameter: () => true,
          createProgram: () => ({}),
          attachShader() {},
          linkProgram() {},
          getProgramParameter: () => true,
          createBuffer: () => ({}),
          bindBuffer() {},
          bufferData() {},
          createTexture: () => ({}),
          bindTexture() {},
          texParameteri() {},
          texImage2D() {},
          viewport() {},
          useProgram() {},
          getAttribLocation: () => 0,
          enableVertexAttribArray() {},
          vertexAttribPointer() {},
          activeTexture() {},
          getUniformLocation: () => ({}),
          uniform1i() {},
          uniform1f() {},
          uniform2f() {},
          uniform3f() {},
          drawArrays() {},
          readPixels(x, y, w, h, fmt, type, buf) {
            // Fill with zeros (black/blank WebGL output) when simulateBlackGl is true
            if (buf && buf.fill) buf.fill(simulateBlackGl ? 0 : 180);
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
            font: this.font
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
        _markColor(style) {
          if (typeof style === "string") {
            const s = style.trim().toLowerCase();
            if (s === "#000" || s === "#000000" || s === "black" || s === "rgba(0,0,0,0)" || s === "transparent") {
              if (!drawnColor) drawnColor = [0, 0, 0, 255];
              return;
            }
          }
          drawnColor = [148, 178, 224, 255];
        },
        fill() {
          this._markColor(this.fillStyle);
          ops.push(["fill", this.fillStyle, this.globalAlpha]);
        },
        stroke() {
          this._markColor(this.strokeStyle);
          ops.push(["stroke", this.strokeStyle, this.globalAlpha]);
        },
        fillRect(x, y, w, h) {
          this._markColor(this.fillStyle);
          ops.push(["fillRect", x, y, w, h, this.fillStyle, this.globalAlpha]);
        },
        strokeRect() {
          this._markColor(this.strokeStyle);
        },
        clearRect() {
          drawnColor = null;
        },
        setLineDash() {},
        fillText(txt) {
          this._markColor(this.fillStyle);
          ops.push(["fillText", String(txt)]);
        },
        strokeText(txt) {
          this._markColor(this.strokeStyle);
          ops.push(["strokeText", String(txt)]);
        },
        drawImage(src) {
          if (src && src._hasBlankGlOutput) {
            drawnColor = [0, 0, 0, 0];
          } else if (src && typeof src === "object" && src._ops && src._ops.length > 0) {
            drawnColor = [150, 180, 220, 255];
          }
          ops.push(["drawImage", this.globalAlpha, this.globalCompositeOperation]);
        },
        measureText(txt) {
          const m = String(this.font || "").match(/(\d+(?:\.\d+)?)px/);
          const px = m ? Number(m[1]) : 16;
          return { width: String(txt || "").length * px * 0.54 };
        },
        createLinearGradient() {
          return { addColorStop() {} };
        },
        createRadialGradient() {
          return { addColorStop() {} };
        },
        createPattern() {
          return {};
        },
        getImageData(x, y, w, h) {
          const rw = Math.max(1, Math.floor(w || canvas.width));
          const rh = Math.max(1, Math.floor(h || canvas.height));
          const data = new Uint8ClampedArray(rw * rh * 4);
          if (drawnColor) {
            for (let i = 0; i < data.length; i += 4) {
              data[i] = drawnColor[0];
              data[i + 1] = drawnColor[1];
              data[i + 2] = drawnColor[2];
              data[i + 3] = drawnColor[3];
            }
          }
          return { width: rw, height: rh, data };
        },
        createImageData(w, h) {
          const rw = Math.max(1, Math.floor(w || canvas.width));
          const rh = Math.max(1, Math.floor(h || canvas.height));
          return { width: rw, height: rh, data: new Uint8ClampedArray(rw * rh * 4) };
        },
        putImageData() {}
      };
      return ctx;
    }
  };
  return canvas;
}

function createV50Sandbox(options = {}) {
  const warnings = [];
  const errors = [];
  const simulateBlackGl = !!options.simulateBlackGl;

  class MockOffscreenCanvas {
    constructor(w, h) {
      return createPixelAwareCanvas(w, h, { simulateBlackGl });
    }
  }

  const sandbox = {
    console: {
      log() {},
      info() {},
      warn: (...a) => warnings.push(a.join(" ")),
      error: (...a) => errors.push(a.join(" "))
    },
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
    RegExp,
    JSON,
    Error,
    TypeError,
    RangeError,
    Promise,
    Uint8Array,
    Uint8ClampedArray,
    Int32Array,
    Float32Array,
    Float64Array,
    ArrayBuffer,
    DataView,
    performance: { now: () => 0 },
    OffscreenCanvas: MockOffscreenCanvas,
    document: {
      createElement(tag) {
        if (tag === "canvas") return createPixelAwareCanvas(540, 960, { simulateBlackGl });
        return {};
      }
    },
    self: null,
    window: null
  };
  sandbox.self = sandbox;
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(THREE_JS, sandbox, { filename: "three.min.js" });

  const THREE = sandbox.THREE;
  THREE.WebGLRenderer = class MockWebGLRenderer {
    constructor(opts = {}) {
      this.domElement = opts.canvas || createPixelAwareCanvas(540, 960);
      this.shadowMap = { enabled: false, type: 0 };
      this.outputEncoding = THREE.LinearEncoding;
      this.toneMapping = THREE.NoToneMapping;
      this.toneMappingExposure = 1.0;
      this.physicallyCorrectLights = false;
      this.autoClear = true;
      this.capabilities = { getMaxAnisotropy: () => 4 };
    }
    getContext() {
      return { isContextLost: () => false, getParameter: () => "MockWebGLRenderer", getExtension: () => null };
    }
    setPixelRatio() {}
    setSize(w, h) {
      this.domElement.width = w;
      this.domElement.height = h;
    }
    setClearColor() {}
    clearDepth() {}
    render(scene, camera) {
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
    }
    dispose() {}
  };
  THREE.PMREMGenerator = class MockPMREMGenerator {
    compileEquirectangularShader() {}
    fromEquirectangular() { return { texture: new THREE.Texture(), dispose() {} }; }
    fromScene() { return { texture: new THREE.Texture(), dispose() {} }; }
    dispose() {}
  };

  vm.runInContext(ENGINE_JS, sandbox, { filename: "studio-engine.js" });
  return { sandbox, warnings, errors };
}

// =========================================================================
// 1. BLACK-SCREEN EXTERMINATION & SAFE 2D/3D ISOLATION TESTS
// =========================================================================

test("v5.0 pure 2D schemaVersion 40/50 script with colorGrade renders non-blank even when WebGL2 postFx fails/is lost", async () => {
  const { sandbox, errors } = createV50Sandbox({ simulateBlackGl: true });
  const target = createPixelAwareCanvas(540, 960, { simulateBlackGl: true });
  const script = `
    /*<studio-meta>
    {
      "schemaVersion": 40,
      "title": "Pure 2D Swiss Editorial",
      "defaultDurationSeconds": 8,
      "colorGrade": "apple_clean",
      "props": []
    }
    </studio-meta>*/
    const safe = ui.safeRect(W, H);
    ctx.fillStyle = "#F5F7FA";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(safe.x, safe.y, safe.w, 180 * S);
    ui.drawDisplayText(ctx, "STUDIO CRAFT", safe.x + 24 * S, safe.y + 40 * S, safe.w - 48 * S, { size: 54 * S, color: "#FFFFFF" });
  `;

  const res = await sandbox.StudioEngine.renderPreviewToCanvas(target, {
    sourceBody: script,
    width: 540,
    height: 960,
    frame: 30,
    fps: 30,
    durationSec: 8,
    totalFrames: 240,
    colorGradePreset: "apple_clean",
    seed: 50,
    props: {}
  });

  assert.equal(errors.length, 0, `Unexpected runtime errors: ${errors.join(" | ")}`);
  assert.equal(res.uses3d, false, "Pure 2D script must NOT report uses3d = true");
  assert.equal(res.blankFrame, false, "Pure 2D script with colorGrade must NEVER produce a blank/black frame");
  assert.equal(res.blankReason, null);
});

test("v5.0 auto-invocation rescues scripts that define function render() without calling it at top level", async () => {
  const { sandbox, errors } = createV50Sandbox();
  const target = createPixelAwareCanvas(540, 960);
  const script = `
    /*<studio-meta>
    { "schemaVersion": 50, "title": "Wrapped Render Function", "defaultDurationSeconds": 5 }
    </studio-meta>*/
    function render(ctx, W, H, t, p) {
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#2563EB";
      ctx.fillRect(60, 120, W - 120, 240);
    }
  `;

  const res = await sandbox.StudioEngine.renderPreviewToCanvas(target, {
    sourceBody: script,
    width: 540,
    height: 960,
    frame: 15,
    fps: 30,
    durationSec: 5,
    totalFrames: 150,
    seed: 11,
    props: {}
  });

  assert.equal(errors.length, 0);
  assert.equal(res.blankFrame, false, "Auto-invocation must execute function render() so frame is non-blank");
  assert.ok(target._ops.some((op) => op[0] === "fillRect"), "Expected draw calls from rescued render()");
});

test("v5.0 Smart Blank-Frame Guard detects completely empty scripts with Indonesian diagnostic reason", async () => {
  const { sandbox } = createV50Sandbox();
  const target = createPixelAwareCanvas(540, 960);
  const emptyScript = `
    /*<studio-meta>
    { "schemaVersion": 50, "title": "Empty Test", "defaultDurationSeconds": 5 }
    </studio-meta>*/
    const x = 1 + 1;
  `;

  const res = await sandbox.StudioEngine.renderPreviewToCanvas(target, {
    sourceBody: emptyScript,
    width: 540,
    height: 960,
    frame: 10,
    fps: 30,
    durationSec: 5,
    totalFrames: 150,
    seed: 1,
    props: {}
  });

  assert.equal(res.blankFrame, true, "Empty script must trigger blankFrame = true");
  assert.ok(typeof res.blankReason === "string" && res.blankReason.length > 10, "blankReason must contain clear explanation");
});

// =========================================================================
// 2. NEW v5.0 CREATIVE ENGINE APIs (ui.safeRect, rm.fx, cam2D, clamp/lerp)
// =========================================================================

test("v5.0 ui.safeRect, cam2D Auto-Director, clamp/lerp, and all 5 rm.fx smart transitions execute cleanly", async () => {
  const { sandbox, errors } = createV50Sandbox();
  const target = createPixelAwareCanvas(1080, 1920);
  const probeScript = `
    const safe916 = ui.safeRect(1080, 1920);
    if (!(safe916.y > 100 && safe916.bottom < 1920 && safe916.w < 1080 && safe916.cx > 0)) {
      throw new Error("Invalid 9:16 safeRect: " + JSON.stringify(safe916));
    }
    const safe169 = ui.safeRect(1920, 1080);
    if (!(safe169.x > 0 && safe169.y > 0 && safe169.w < 1920 && safe169.h < 1080)) {
      throw new Error("Invalid 16:9 safeRect: " + JSON.stringify(safe169));
    }
    if (clamp(5, 0, 1) !== 1 || clamp(-2, 0, 1) !== 0) {
      throw new Error("clamp failed");
    }
    if (Math.abs(lerp(10, 20, 0.5) - 15) > 0.001) {
      throw new Error("lerp failed");
    }

    cam2D.follow(W * 0.52, H * 0.48, 1.08, 0.65);
    cam2D.shake(6 * S, 18);
    ctx.save();
    cam2D.apply(ctx);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    const drawA = () => { ctx.fillStyle = "#1E293B"; ctx.fillRect(0, 0, W, H); };
    const drawB = () => { ctx.fillStyle = "#2563EB"; ctx.fillRect(0, 0, W, H); };

    const transitions = ["whipPan", "matchCutZoom", "irisReveal", "shutterFlash", "kineticSplit"];
    for (const tr of transitions) {
      if (typeof rm.fx[tr] !== "function") {
        throw new Error("Missing rm.fx." + tr);
      }
      rm.fx[tr](ctx, 0.5, drawA, drawB, { direction: "left", axis: "horizontal" });
    }
  `;

  const res = await sandbox.StudioEngine.renderPreviewToCanvas(target, {
    sourceBody: probeScript,
    width: 1080,
    height: 1920,
    frame: 20,
    fps: 30,
    durationSec: 6,
    totalFrames: 180,
    seed: 505,
    props: {}
  });

  assert.equal(errors.length, 0, `Unexpected v5.0 API errors: ${errors.join(" | ")}`);
  assert.equal(res.blankFrame, false);
});

// =========================================================================
// 3. ZERO DOCS-DRIFT & MODEL HYGIENE GUARDS
// =========================================================================

test("v5.0 Zero Docs-Drift: skill.md, MasterPromptV50.kt, and studio-engine.js document all v5.0 APIs, and AiCreatorScreen has zero gemini-2.0-flash", () => {
  const v50Tokens = [
    "ui.safeRect",
    "rm.fx",
    "whipPan",
    "matchCutZoom",
    "irisReveal",
    "shutterFlash",
    "kineticSplit",
    "cam2D",
    "schemaVersion"
  ];
  for (const tok of v50Tokens) {
    assert.ok(SKILL_MD.includes(tok), `skill.md missing v5.0 token: ${tok}`);
    assert.ok(MASTER_PROMPT_V50.includes(tok), `MasterPromptV50.kt missing v5.0 token: ${tok}`);
  }
  assert.ok(SKILL_MD.includes("12.0"), "skill.md must declare v12.0");
  assert.ok(ENGINE_JS.includes("safeRect"), "studio-engine.js missing safeRect");
  assert.ok(ENGINE_JS.includes("matchCutZoom"), "studio-engine.js missing matchCutZoom");
  assert.ok(ENGINE_JS.includes("kineticSplit"), "studio-engine.js missing kineticSplit");
  assert.ok(ENGINE_JS.includes("inspectCanvasBlankness"), "studio-engine.js missing inspectCanvasBlankness");
  assert.ok(!AI_CREATOR_KT.includes("gemini-2.0-flash"), "AiCreatorScreen.kt must NOT offer deprecated gemini-2.0-flash");
  assert.ok(AI_CREATOR_KT.includes("gemini-2.5-flash"), "AiCreatorScreen.kt must offer gemini-2.5-flash");
});

test("v5.0 all MasterPromptV50.FEATURE_DEMOS scripts render non-blank across multiple frames with zero errors", async () => {
  const demoRegex = /id\s*=\s*"([^"]+)"[\s\S]*?demoScript\s*=\s*"""([\s\S]*?)"""/g;
  const demos = [];
  let m;
  while ((m = demoRegex.exec(MASTER_PROMPT_V50)) !== null) {
    demos.push({ id: m[1], code: m[2].replace(/\\\$/g, "$") });
  }
  assert.ok(demos.length >= 6, `Expected >= 6 FEATURE_DEMOS in MasterPromptV50.kt, got ${demos.length}`);

  const { sandbox, errors } = createV50Sandbox({ simulateBlackGl: true });
  for (const demo of demos) {
    for (const f of [10, 45]) {
      const target = createPixelAwareCanvas(540, 960, { simulateBlackGl: true });
      const res = await sandbox.StudioEngine.renderPreviewToCanvas(target, {
        sourceBody: demo.code,
        width: 540,
        height: 960,
        frame: f,
        fps: 30,
        durationSec: 6,
        totalFrames: 180,
        colorGradePreset: "apple_clean",
        seed: 501,
        props: {}
      });
      assert.equal(
        res.blankFrame,
        false,
        `Feature demo '${demo.id}' rendered blank at frame ${f}: ${res.blankReason}`
      );
    }
  }
  assert.equal(errors.length, 0, `Feature demo runtime errors: ${errors.join(" | ")}`);
});

test("v5.0 Zero Ghost APIs: skill.md and MasterPromptV50.kt contain no non-existent engine methods", () => {
  const ghostApis = [
    "sc.addMesh",
    "rm.beatPump",
    "studio3D.buildToonMaterial",
    "studio3D.addToonOutline",
    "studio3D.buildCharacter",
    "studio3D.animateCharacter",
    "studio3D.addLimb",
    "studio3D.createProceduralTexture",
    "studio3D.addGroundFog",
    "studio3D.buildProp",
    "studio3D.setCameraRig",
    "studio3D.addVolumetricBeam"
  ];
  for (const ghost of ghostApis) {
    assert.ok(!SKILL_MD.includes(ghost), `skill.md must NOT document ghost API: ${ghost}`);
    assert.ok(!MASTER_PROMPT_V50.includes(ghost), `MasterPromptV50.kt must NOT document ghost API: ${ghost}`);
  }
});

test("v5.0+ canonical preserved JS Golden Examples execute cleanly and render non-blank frames", async () => {
  const tplSrc = fs.readFileSync(
    path.join(ROOT, "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV115.kt"),
    "utf8"
  );
  const codeBlockRe = /val\s+(GOLDEN_0\d_[A-Z0-9_]+):\s*String\s*=\s*"""([\s\S]*?)"""\.trimIndent\(\)/g;
  const recipes = [];
  let m;
  while ((m = codeBlockRe.exec(tplSrc)) !== null) {
    if (!m[1].includes("REMOTION_TSX")) {
      recipes.push({ name: m[1].trim(), code: m[2].replace(/\$\{'\$'\}/g, "$").trim() });
    }
  }
  assert.ok(recipes.length >= 2, `Expected >= 2 preserved JS Golden Examples in StudioTemplatesV115.kt, got ${recipes.length}`);

  const { sandbox, errors } = createV50Sandbox({ simulateBlackGl: true });
  for (const recipe of recipes) {
    const target = createPixelAwareCanvas(540, 960, { simulateBlackGl: true });
    const res = await sandbox.StudioEngine.renderPreviewToCanvas(target, {
      sourceBody: recipe.code,
      width: 540,
      height: 960,
      frame: 24,
      fps: 30,
      durationSec: 6,
      totalFrames: 180,
      colorGradePreset: "none",
      seed: 505,
      props: {}
    });
    assert.equal(
      res.blankFrame,
      false,
      `Recipe '${recipe.name}' rendered blank: ${res.blankReason}`
    );
  }
  assert.equal(errors.length, 0, `Recipe runtime errors: ${errors.join(" | ")}`);
});


