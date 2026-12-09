import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const LIBS_DIR = path.join(REPO_ROOT, "app", "src", "main", "assets", "libs");
const CONTRACT_PATH = path.join(REPO_ROOT, "runtime-api-contract.json");
const ENGINE_PATH = path.join(REPO_ROOT, "app", "src", "main", "assets", "web", "studio-engine.js");

function createOfflineRemotionSandbox() {
  const ctx = {
    console,
    Math,
    Date,
    Object,
    Array,
    Number,
    String,
    Boolean,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Map,
    Set,
    WeakMap,
    Promise,
    Symbol,
    Proxy,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout,
    clearTimeout,
    performance: { now: () => Date.now() },
    THREE: { REVISION: "149", Vector3: class Vector3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } } }
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;

  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(LIBS_DIR, "sucrase.min.js"), "utf8"), ctx, { filename: "sucrase.min.js" });
  vm.runInContext(fs.readFileSync(path.join(LIBS_DIR, "react.production.min.js"), "utf8"), ctx, { filename: "react.production.min.js" });
  vm.runInContext(fs.readFileSync(path.join(LIBS_DIR, "remotion_shim.js"), "utf8"), ctx, { filename: "remotion_shim.js" });
  return ctx;
}

function renderReactElementToDeterministicTree(React, el, contextStack = new Map()) {
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
  const prevDispatcher = internals.ReactCurrentDispatcher.current;
  internals.ReactCurrentDispatcher.current = {
    useContext(ctxObj) {
      return contextStack.has(ctxObj) ? contextStack.get(ctxObj) : ctxObj._currentValue;
    },
    useMemo(fn) { return fn(); },
    useCallback(fn) { return fn; },
    useRef(init) { return { current: init }; },
    useState(init) { return [typeof init === "function" ? init() : init, () => {}]; },
    useEffect() {},
    useLayoutEffect() {}
  };
  try {
    if (el === null || el === undefined || typeof el === "boolean") return null;
    if (typeof el === "string" || typeof el === "number") return String(el);
    if (Array.isArray(el)) return el.map((child) => renderReactElementToDeterministicTree(React, child, contextStack));
    if (typeof el === "object" && el.type) {
      // Handle React Context.Provider
      if (typeof el.type === "object" && el.type._context) {
        const nextStack = new Map(contextStack);
        nextStack.set(el.type._context, el.props.value);
        return renderReactElementToDeterministicTree(React, el.props.children, nextStack);
      }
      if (typeof el.type === "function") {
        return renderReactElementToDeterministicTree(React, el.type(el.props || {}), contextStack);
      }
      if (typeof el.type === "object" && el.type.$$typeof && el.props && "children" in el.props) {
        return renderReactElementToDeterministicTree(React, el.props.children, contextStack);
      }
      const cleanProps = {};
      if (el.props) {
        for (const [k, v] of Object.entries(el.props)) {
          if (k === "children") continue;
          cleanProps[k] = typeof v === "function" ? "[fn]" : v;
        }
      }
      return {
        tag: String(el.type),
        props: cleanProps,
        children: el.props && el.props.children !== undefined
          ? renderReactElementToDeterministicTree(React, el.props.children, contextStack)
          : null
      };
    }
    return String(el);
  } finally {
    internals.ReactCurrentDispatcher.current = prevDispatcher;
  }
}

test("Phase 6 Remotion TSX Audit: offline bundle inventory & Sucrase + React + Shim bootstrap", () => {
  const stackFiles = [
    "sucrase.min.js",
    "react.production.min.js",
    "react-dom.production.min.js",
    "remotion_shim.js",
    "tailwind-offline.js"
  ];
  let totalBytes = 0;
  for (const file of stackFiles) {
    const full = path.join(LIBS_DIR, file);
    assert.equal(fs.existsSync(full), true, `Missing offline TSX runtime file: ${file}`);
    totalBytes += fs.statSync(full).size;
  }
  assert.ok(totalBytes > 300_000 && totalBytes < 1_000_000, `Unexpected TSX stack size: ${totalBytes} bytes`);

  const ctx = createOfflineRemotionSandbox();
  assert.equal(typeof ctx.Sucrase?.transform, "function", "window.Sucrase.transform must exist");
  assert.equal(typeof ctx.React?.createElement, "function", "window.React.createElement must exist");
  assert.equal(typeof ctx.__remotionRequire, "function", "window.__remotionRequire must exist");
  assert.equal(typeof ctx.__setRemotionFrameContext, "function", "__setRemotionFrameContext must exist");
});

test("Phase 6 Remotion TSX Audit: real TSX transpilation, allowlisted modules, and deterministic multi-frame evaluation", () => {
  const ctx = createOfflineRemotionSandbox();
  const sampleTsx = `
    import React from 'react';
    import { AbsoluteFill, useCurrentFrame, useVideoConfig, spring, interpolate, interpolateColors, Easing } from 'remotion';
    import { makeCircle, makeStar } from '@remotion/shapes';
    import { evolvePath, getLength } from '@remotion/paths';
    import { noise2D } from '@remotion/noise';
    import { linearTiming } from '@remotion/transitions';
    import { slide } from '@remotion/transitions/slide';
    import { loadFont } from '@remotion/google-fonts/PlayfairDisplay';
    import { Sparkles, ShieldCheck } from 'lucide-react';
    import * as THREE from 'three';

    interface DemoProps {
      headline?: string;
    }

    export const MainVideo: React.FC<DemoProps> = ({ headline = 'AUTEUR V11.5' }) => {
      const frame = useCurrentFrame();
      const { fps, width, height } = useVideoConfig();
      const { fontFamily } = loadFont();
      const progress = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
      const opacity = interpolate(frame, [0, 15], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
      const bg = interpolateColors(frame, [0, 60], ['#0B0D12', '#1B2A4A']);
      const star = makeStar({ points: 5, innerRadius: 20, outerRadius: 48 });
      const circ = makeCircle({ radius: 32 });
      const pathLen = getLength(circ.path);
      const evolved = evolvePath(Math.min(1, frame / 30), circ.path);
      const n = noise2D('seed-v115', frame * 0.05, 0.25);
      const timing = linearTiming({ durationInFrames: 15 });
      const pres = slide({ direction: 'from-left' });
      const vec = new THREE.Vector3(1, 2, 3);

      return (
        <AbsoluteFill style={{ backgroundColor: bg, fontFamily, opacity, width, height }}>
          <div data-progress={progress.toFixed(4)} data-noise={n.toFixed(4)} data-len={Math.round(pathLen)} data-dash={evolved.strokeDasharray} data-timing={timing.getDurationInFrames({ fps })} data-pres={typeof pres} data-vec={vec.x + vec.y + vec.z}>
            <h1>{headline}</h1>
            <svg width="100" height="100"><path d={star.path} /></svg>
            <Sparkles size={24} />
            <ShieldCheck size={24} />
          </div>
        </AbsoluteFill>
      );
    };
  `;

  const t0 = performance.now();
  const transformed = ctx.Sucrase.transform(sampleTsx, { transforms: ["typescript", "jsx", "imports"] });
  const transpileMs = performance.now() - t0;
  assert.ok(transformed.code && transformed.code.length > 100, "Transpiled JS should be non-empty");
  assert.ok(transpileMs < 500, `TSX transpile too slow: ${transpileMs.toFixed(2)}ms`);

  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const fn = vm.runInContext(
    `(function(require, exports, module, React) { ${transformed.code} })`,
    ctx,
    { filename: "sample_remotion.tsx" }
  );
  fn(ctx.__remotionRequire, exportsObj, moduleObj, ctx.React);
  const Comp = moduleObj.exports.MainVideo || exportsObj.MainVideo;
  assert.equal(typeof Comp, "function", "Exported MainVideo component must be callable");

  const evalFrame = (frameNum) => {
    const cfg = { width: 1080, height: 1920, fps: 30, durationInFrames: 180 };
    ctx.__setRemotionFrameContext(frameNum, cfg);
    const wrapped = ctx.__wrapRemotionElement(
      ctx.React.createElement(Comp, { headline: "DETERMINISTIC CHECK" }),
      frameNum,
      cfg
    );
    const tree = renderReactElementToDeterministicTree(ctx.React, wrapped);
    return JSON.stringify(tree);
  };

  const f0A = evalFrame(0);
  const f30A = evalFrame(30);
  const f15A = evalFrame(15);
  // Scrub backward and verify identical output
  const f0B = evalFrame(0);
  const f30B = evalFrame(30);
  const f15B = evalFrame(15);

  assert.equal(f0A, f0B, "Frame 0 must be byte-identical after scrubbing");
  assert.equal(f15A, f15B, "Frame 15 must be byte-identical after scrubbing");
  assert.equal(f30A, f30B, "Frame 30 must be byte-identical after scrubbing");
  assert.notEqual(f0A, f30A, "Frame 0 and Frame 30 must produce distinct animated states");
  assert.ok(f30A.includes("DETERMINISTIC CHECK"), "Rendered tree must contain headline");
  assert.ok(f30A.includes("Playfair Display"), "Offline @remotion/google-fonts must bind local font");
  assert.ok(f30A.includes('"data-vec":6'), "Offline three module must execute cleanly");
});

test("Phase 6 Remotion TSX Audit: blocked packages, external URLs, relative imports, and syntax errors fail cleanly", () => {
  const ctx = createOfflineRemotionSandbox();
  const forbidden = [
    "zod",
    "@remotion/media",
    "@remotion/effects",
    "@remotion/fonts",
    "@remotion/lottie",
    "@remotion/gif",
    "https://esm.sh/react",
    "./localHelper",
    "../shared/utils"
  ];
  for (const mod of forbidden) {
    assert.throws(
      () => ctx.__remotionRequire(mod),
      /Mode Offline|tidak diizinkan|dilarang/i,
      `Expected module "${mod}" to be blocked in offline Remotion runtime`
    );
  }

  // Verify Sucrase throws a structured error on broken TSX syntax
  assert.throws(
    () => ctx.Sucrase.transform("export const Broken = () => <div><span></div>;", { transforms: ["typescript", "jsx", "imports"] }),
    /Unexpected|Closing tag|Expected/i
  );
});

test("Phase 6 Contract Parity: runtime-api-contract.json v11.5.0 matches built studio-engine.js symbols", () => {
  const contract = JSON.parse(fs.readFileSync(CONTRACT_PATH, "utf8"));
  const engineCode = fs.readFileSync(ENGINE_PATH, "utf8");

  assert.equal(contract.contractVersion, "11.5.0");
  assert.equal(contract.runtimeCompatibility.targetRuntimeVersion, "11.5.0");
  assert.equal(contract.exposureModel.proxyUsage, "forbidden");

  for (const [nsName, nsDef] of Object.entries(contract.v11Namespaces)) {
    for (const methodName of Object.keys(nsDef.methods || {})) {
      assert.ok(
        engineCode.includes(methodName),
        `Built studio-engine.js is missing contract method sc.${nsName}.${methodName}`
      );
    }
  }
});
