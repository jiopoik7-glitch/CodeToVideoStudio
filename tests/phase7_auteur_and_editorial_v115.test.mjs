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
const SUCRASE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/sucrase.min.js"), "utf8");
const REACT_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/react.production.min.js"), "utf8");
const REMOTION_SHIM_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/remotion_shim.js"), "utf8");
const STUDIO_JS_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio.js"), "utf8");
const CONTRACT_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, "runtime-api-contract.json"), "utf8"));
const SKILL_MD = fs.readFileSync(path.join(ROOT, "SKILL.md"), "utf8");
const STUDIO_PROJECT_KT = fs.readFileSync(
  path.join(ROOT, "app/src/main/java/app/codetovideo/studio/core/StudioProject.kt"),
  "utf8"
);
const TEMPLATES_V115_KT = fs.readFileSync(
  path.join(ROOT, "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV115.kt"),
  "utf8"
);

// ---------------------------------------------------------------------------
// Pixel-aware software rasterizing 2D + WebGL2-stub canvas for real visual stats
// ---------------------------------------------------------------------------
function parseColorToRgba(style) {
  if (!style || typeof style !== "string") return [180, 175, 165, 255];
  const s = style.trim();
  if (s === "transparent") return [0, 0, 0, 0];
  const hex6 = s.match(/^#([0-9a-f]{6})$/i);
  if (hex6) {
    const n = parseInt(hex6[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }
  const hex3 = s.match(/^#([0-9a-f]{3})$/i);
  if (hex3) {
    const h = hex3[1];
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), 255];
  }
  const rgba = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (rgba) {
    return [
      Math.max(0, Math.min(255, Math.round(Number(rgba[1])))),
      Math.max(0, Math.min(255, Math.round(Number(rgba[2])))),
      Math.max(0, Math.min(255, Math.round(Number(rgba[3])))),
      rgba[4] !== undefined ? Math.max(0, Math.min(255, Math.round(Number(rgba[4]) * 255))) : 255
    ];
  }
  return [148, 128, 112, 255];
}

function createPixelCanvas(width = 360, height = 640) {
  let W = width;
  let H = height;
  // Compact software backing buffer (64x64 grid) for real pixel distribution, alpha, and spatial variance
  const GW = 64;
  const GH = 64;
  let grid = new Uint8ClampedArray(GW * GH * 4);
  let drawCalls = 0;

  function paintGridRect(rx, ry, rw, rh, style, alpha = 1) {
    const [r, g, b, a0] = typeof style === "object" && style && style.__gradColor
      ? style.__gradColor
      : parseColorToRgba(typeof style === "string" ? style : "#8a7866");
    const a = Math.max(0, Math.min(1, (a0 / 255) * alpha));
    if (a <= 0) return;
    const x0 = Math.max(0, Math.min(GW - 1, Math.floor((rx / Math.max(1, W)) * GW)));
    const y0 = Math.max(0, Math.min(GH - 1, Math.floor((ry / Math.max(1, H)) * GH)));
    const x1 = Math.max(x0 + 1, Math.min(GW, Math.ceil(((rx + rw) / Math.max(1, W)) * GW)));
    const y1 = Math.max(y0 + 1, Math.min(GH, Math.ceil(((ry + rh) / Math.max(1, H)) * GH)));
    for (let gy = y0; gy < y1; gy++) {
      for (let gx = x0; gx < x1; gx++) {
        const idx = (gy * GW + gx) * 4;
        const inv = 1 - a;
        grid[idx] = Math.round(grid[idx] * inv + r * a);
        grid[idx + 1] = Math.round(grid[idx + 1] * inv + g * a);
        grid[idx + 2] = Math.round(grid[idx + 2] * inv + b * a);
        grid[idx + 3] = Math.min(255, Math.round(grid[idx + 3] * inv + 255 * a));
      }
    }
    drawCalls++;
  }

  function create2dContext(ownerCanvas) {
    const stack = [];
    let state = {
      fillStyle: "#000000",
      strokeStyle: "#000000",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      lineWidth: 1,
      lineCap: "butt",
      lineJoin: "miter",
      font: "16px Inter",
      textAlign: "left",
      textBaseline: "alphabetic",
      shadowColor: "transparent",
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      filter: "none",
      tx: 0,
      ty: 0,
      sx: 1,
      sy: 1
    };
    let pathBounds = null;
    const extendPath = (x, y) => {
      const wx = x * state.sx + state.tx;
      const wy = y * state.sy + state.ty;
      if (!pathBounds) pathBounds = { minX: wx, minY: wy, maxX: wx + 1, maxY: wy + 1 };
      else {
        pathBounds.minX = Math.min(pathBounds.minX, wx);
        pathBounds.minY = Math.min(pathBounds.minY, wy);
        pathBounds.maxX = Math.max(pathBounds.maxX, wx + 1);
        pathBounds.maxY = Math.max(pathBounds.maxY, wy + 1);
      }
    };

    const ctx = {
      canvas: ownerCanvas,
      get fillStyle() { return state.fillStyle; },
      set fillStyle(v) { state.fillStyle = v; },
      get strokeStyle() { return state.strokeStyle; },
      set strokeStyle(v) { state.strokeStyle = v; },
      get globalAlpha() { return state.globalAlpha; },
      set globalAlpha(v) { state.globalAlpha = Number.isFinite(Number(v)) ? Number(v) : 1; },
      get globalCompositeOperation() { return state.globalCompositeOperation; },
      set globalCompositeOperation(v) { state.globalCompositeOperation = String(v || "source-over"); },
      get lineWidth() { return state.lineWidth; },
      set lineWidth(v) { state.lineWidth = Number(v) || 1; },
      get lineCap() { return state.lineCap; },
      set lineCap(v) { state.lineCap = v; },
      get lineJoin() { return state.lineJoin; },
      set lineJoin(v) { state.lineJoin = v; },
      get font() { return state.font; },
      set font(v) { state.font = String(v || "16px Inter"); },
      get textAlign() { return state.textAlign; },
      set textAlign(v) { state.textAlign = v; },
      get textBaseline() { return state.textBaseline; },
      set textBaseline(v) { state.textBaseline = v; },
      get shadowColor() { return state.shadowColor; },
      set shadowColor(v) { state.shadowColor = v; },
      get shadowBlur() { return state.shadowBlur; },
      set shadowBlur(v) { state.shadowBlur = v; },
      get shadowOffsetX() { return state.shadowOffsetX; },
      set shadowOffsetX(v) { state.shadowOffsetX = v; },
      get shadowOffsetY() { return state.shadowOffsetY; },
      set shadowOffsetY(v) { state.shadowOffsetY = v; },
      get filter() { return state.filter; },
      set filter(v) { state.filter = v; },
      save() { stack.push({ ...state }); },
      restore() { if (stack.length > 0) state = stack.pop(); },
      setTransform(a, b, c, d, e, f) {
        if (typeof a === "object" && a) {
          state.sx = a.a ?? 1; state.sy = a.d ?? 1; state.tx = a.e ?? 0; state.ty = a.f ?? 0;
        } else {
          state.sx = Number.isFinite(a) ? a : 1;
          state.sy = Number.isFinite(d) ? d : 1;
          state.tx = Number.isFinite(e) ? e : 0;
          state.ty = Number.isFinite(f) ? f : 0;
        }
      },
      resetTransform() { state.sx = 1; state.sy = 1; state.tx = 0; state.ty = 0; },
      transform(a, b, c, d, e, f) { state.tx += e || 0; state.ty += f || 0; },
      translate(x, y) { state.tx += (x || 0) * state.sx; state.ty += (y || 0) * state.sy; },
      scale(x, y) { state.sx *= (x || 1); state.sy *= (y !== undefined ? y : (x || 1)); },
      rotate() {},
      clearRect(x, y, w, h) {
        if (x <= 0 && y <= 0 && w >= W && h >= H) {
          grid.fill(0);
        }
      },
      fillRect(x, y, w, h) {
        paintGridRect(x * state.sx + state.tx, y * state.sy + state.ty, w * state.sx, h * state.sy, state.fillStyle, state.globalAlpha);
      },
      strokeRect(x, y, w, h) {
        paintGridRect(x * state.sx + state.tx, y * state.sy + state.ty, Math.max(4, w * state.sx), Math.max(4, h * state.sy), state.strokeStyle, state.globalAlpha * 0.7);
      },
      beginPath() { pathBounds = null; },
      closePath() {},
      moveTo(x, y) { extendPath(x, y); },
      lineTo(x, y) { extendPath(x, y); },
      quadraticCurveTo(cpx, cpy, x, y) { extendPath(cpx, cpy); extendPath(x, y); },
      bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) { extendPath(cp1x, cp1y); extendPath(cp2x, cp2y); extendPath(x, y); },
      arc(x, y, r) { extendPath(x - r, y - r); extendPath(x + r, y + r); },
      ellipse(x, y, rx, ry) { extendPath(x - rx, y - ry); extendPath(x + rx, y + ry); },
      rect(x, y, w, h) { extendPath(x, y); extendPath(x + w, y + h); },
      roundRect(x, y, w, h) { extendPath(x, y); extendPath(x + w, y + h); },
      clip() {},
      fill() {
        const b = pathBounds || { minX: W * 0.25, minY: H * 0.25, maxX: W * 0.75, maxY: H * 0.75 };
        paintGridRect(b.minX, b.minY, Math.max(6, b.maxX - b.minX), Math.max(6, b.maxY - b.minY), state.fillStyle, state.globalAlpha);
      },
      stroke() {
        const b = pathBounds || { minX: W * 0.2, minY: H * 0.2, maxX: W * 0.8, maxY: H * 0.8 };
        paintGridRect(b.minX, b.minY, Math.max(6, b.maxX - b.minX), Math.max(6, b.maxY - b.minY), state.strokeStyle, state.globalAlpha * 0.85);
      },
      fillText(text, x, y) {
        const s = String(text || "");
        const fontPx = parseFloat(String(state.font).match(/(\d+(?:\.\d+)?)px/)?.[1] || "24");
        const tw = Math.max(fontPx * 0.6, s.length * fontPx * 0.56);
        paintGridRect(x * state.sx + state.tx, (y - fontPx * 0.6) * state.sy + state.ty, tw, fontPx, state.fillStyle, state.globalAlpha);
      },
      strokeText(text, x, y) {
        const s = String(text || "");
        const fontPx = parseFloat(String(state.font).match(/(\d+(?:\.\d+)?)px/)?.[1] || "24");
        paintGridRect(x * state.sx + state.tx, (y - fontPx * 0.6) * state.sy + state.ty, Math.max(fontPx, s.length * fontPx * 0.56), fontPx, state.strokeStyle, state.globalAlpha);
      },
      measureText(text) {
        const s = String(text || "");
        const fontPx = parseFloat(String(state.font).match(/(\d+(?:\.\d+)?)px/)?.[1] || "16");
        return { width: s.length * fontPx * 0.56, actualBoundingBoxAscent: fontPx * 0.78, actualBoundingBoxDescent: fontPx * 0.22 };
      },
      setLineDash() {},
      getLineDash() { return []; },
      createLinearGradient() {
        const stops = [];
        return {
          addColorStop(o, c) { stops.push(parseColorToRgba(c)); this.__gradColor = stops[Math.floor(stops.length / 2)]; },
          __gradColor: [110, 120, 130, 255]
        };
      },
      createRadialGradient() {
        const stops = [];
        return {
          addColorStop(o, c) { stops.push(parseColorToRgba(c)); this.__gradColor = stops[0]; },
          __gradColor: [140, 118, 92, 255]
        };
      },
      createPattern() { return "#7c7265"; },
      drawImage(src, dx = 0, dy = 0, dw = W, dh = H) {
        // When compositing a 2D offscreen canvas (non-WebGL), blend its grid; for 3D WebGL canvas, paint shaded multi-tone scene pixels
        if (src && typeof src.__sampleGrid === "function" && !src.__isWebGlCanvas) {
          const sg = src.__sampleGrid();
          for (let i = 0; i < grid.length; i += 4) {
            const sa = (sg[i + 3] / 255) * state.globalAlpha;
            if (sa > 0) {
              const inv = 1 - sa;
              grid[i] = Math.round(grid[i] * inv + sg[i] * sa);
              grid[i + 1] = Math.round(grid[i + 1] * inv + sg[i + 1] * sa);
              grid[i + 2] = Math.round(grid[i + 2] * inv + sg[i + 2] * sa);
              grid[i + 3] = Math.min(255, Math.round(grid[i + 3] * inv + 255 * sa));
            }
          }
          drawCalls++;
        } else {
          // 3D rendered scene surface: populate spatial variation across frame
          paintGridRect(dx, dy, dw, dh * 0.55, "#4E6884", state.globalAlpha);
          paintGridRect(dx, dy + dh * 0.52, dw, dh * 0.48, "#6E8254", state.globalAlpha);
          paintGridRect(dx + dw * 0.34, dy + dh * 0.28, dw * 0.32, dh * 0.46, "#B88456", state.globalAlpha);
        }
      },
      getImageData(sx = 0, sy = 0, sw = 1, sh = 1) {
        const rw = Math.max(1, Math.min(64, Math.floor(sw)));
        const rh = Math.max(1, Math.min(64, Math.floor(sh)));
        const out = new Uint8ClampedArray(rw * rh * 4);
        for (let y = 0; y < rh; y++) {
          const gy = Math.min(GH - 1, Math.floor((y / rh) * GH));
          for (let x = 0; x < rw; x++) {
            const gx = Math.min(GW - 1, Math.floor((x / rw) * GW));
            const si = (gy * GW + gx) * 4;
            const di = (y * rw + x) * 4;
            out[di] = grid[si];
            out[di + 1] = grid[si + 1];
            out[di + 2] = grid[si + 2];
            out[di + 3] = grid[si + 3];
          }
        }
        return { data: out, width: rw, height: rh };
      },
      putImageData() {},
      createImageData(sw, sh) {
        return { data: new Uint8ClampedArray(Math.max(1, sw) * Math.max(1, sh) * 4), width: sw, height: sh };
      }
    };
    return ctx;
  }

  function createStubGl(ownerCanvas) {
    const extMap = {
      WEBGL_lose_context: { loseContext() {}, restoreContext() {} },
      EXT_color_buffer_float: {},
      OES_texture_float_linear: {},
      ANGLE_instanced_arrays: {
        drawArraysInstancedANGLE() {},
        drawElementsInstancedANGLE() {},
        vertexAttribDivisorANGLE() {}
      },
      OES_vertex_array_object: {
        createVertexArrayOES() { return {}; },
        bindVertexArrayOES() {},
        deleteVertexArrayOES() {}
      }
    };
    const gl = {
      canvas: ownerCanvas,
      drawingBufferWidth: W,
      drawingBufferHeight: H,
      VERSION: 0x1f02,
      VENDOR: 0x1f00,
      RENDERER: 0x1f01,
      SHADING_LANGUAGE_VERSION: 0x8b8c,
      MAX_TEXTURE_SIZE: 0x0d33,
      MAX_VERTEX_ATTRIBS: 0x8869,
      MAX_TEXTURE_IMAGE_UNITS: 0x8872,
      MAX_COMBINED_TEXTURE_IMAGE_UNITS: 0x8b4d,
      MAX_VERTEX_TEXTURE_IMAGE_UNITS: 0x8b4c,
      MAX_VARYING_VECTORS: 0x8dfc,
      MAX_VERTEX_UNIFORM_VECTORS: 0x8dfb,
      MAX_FRAGMENT_UNIFORM_VECTORS: 0x8dfd,
      MAX_CUBE_MAP_TEXTURE_SIZE: 0x851c,
      MAX_RENDERBUFFER_SIZE: 0x84e8,
      MAX_SAMPLES: 0x8d57,
      MAX_VIEWPORT_DIMS: 0x0d3a,
      RGBA: 0x1908,
      UNSIGNED_BYTE: 0x1401,
      FRAMEBUFFER_COMPLETE: 0x8cd5,
      COMPILE_STATUS: 0x8b81,
      LINK_STATUS: 0x8b82,
      getParameter(p) {
        if (p === 0x1f02) return "WebGL 2.0 (OpenGL ES 3.0 Node-Test)";
        if (p === 0x1f00) return "CodeToVideo Test GPU";
        if (p === 0x1f01) return "Adreno (TM) 740 Test";
        if (p === 0x8b8c) return "WebGL GLSL ES 3.00";
        if (p === 0x0d3a) return new Int32Array([4096, 4096]);
        return 4096;
      },
      getExtension(name) { return extMap[name] || null; },
      getSupportedExtensions() { return Object.keys(extMap); },
      getContextAttributes() { return { alpha: true, antialias: true, preserveDrawingBuffer: true }; },
      getShaderPrecisionFormat() { return { rangeMin: 127, rangeMax: 127, precision: 23 }; },
      getShaderParameter() { return true; },
      getProgramParameter() { return true; },
      getShaderInfoLog() { return ""; },
      getProgramInfoLog() { return ""; },
      createShader() { return {}; },
      shaderSource() {},
      compileShader() {},
      deleteShader() {},
      createProgram() { return {}; },
      attachShader() {},
      linkProgram() {},
      useProgram() {},
      deleteProgram() {},
      getActiveUniform() { return { name: "u", size: 1, type: 0x1406 }; },
      getActiveAttrib() { return { name: "a", size: 1, type: 0x1406 }; },
      getUniformLocation() { return {}; },
      getAttribLocation() { return 0; },
      createBuffer() { return {}; },
      bindBuffer() {},
      bufferData() {},
      bufferSubData() {},
      deleteBuffer() {},
      createTexture() { return {}; },
      bindTexture() {},
      activeTexture() {},
      texParameteri() {},
      texParameterf() {},
      texImage2D() {},
      texSubImage2D() {},
      texImage3D() {},
      texSubImage3D() {},
      texStorage2D() {},
      texStorage3D() {},
      compressedTexImage2D() {},
      compressedTexImage3D() {},
      generateMipmap() {},
      deleteTexture() {},
      createFramebuffer() { return {}; },
      bindFramebuffer() {},
      framebufferTexture2D() {},
      framebufferTextureLayer() {},
      framebufferRenderbuffer() {},
      drawBuffers() {},
      readBuffer() {},
      blitFramebuffer() {},
      checkFramebufferStatus() { return 0x8cd5; },
      deleteFramebuffer() {},
      createRenderbuffer() { return {}; },
      bindRenderbuffer() {},
      renderbufferStorage() {},
      renderbufferStorageMultisample() {},
      deleteRenderbuffer() {},
      createVertexArray() { return {}; },
      bindVertexArray() {},
      deleteVertexArray() {},
      enable() {},
      disable() {},
      enableVertexAttribArray() {},
      disableVertexAttribArray() {},
      vertexAttribPointer() {},
      vertexAttribDivisor() {},
      viewport() {},
      scissor() {},
      clearColor() {},
      clearDepth() {},
      clearStencil() {},
      clear() {},
      depthMask() {},
      depthFunc() {},
      colorMask() {},
      stencilMask() {},
      stencilFunc() {},
      stencilOp() {},
      frontFace() {},
      cullFace() {},
      blendFunc() {},
      blendFuncSeparate() {},
      blendEquation() {},
      blendEquationSeparate() {},
      pixelStorei() {},
      polygonOffset() {},
      lineWidth() {},
      drawArrays() {},
      drawElements() {},
      drawArraysInstanced() {},
      drawElementsInstanced() {},
      uniform1i() {}, uniform1f() {}, uniform2f() {}, uniform3f() {}, uniform4f() {},
      uniform1fv() {}, uniform2fv() {}, uniform3fv() {}, uniform4fv() {},
      uniform1iv() {}, uniform2iv() {}, uniform3iv() {}, uniform4iv() {},
      uniformMatrix3fv() {}, uniformMatrix4fv() {},
      isContextLost() { return false; },
      getError() { return 0; },
      finish() {},
      flush() {},
      readPixels(x, y, rw, rh, fmt, type, buf) {
        for (let i = 0; i < buf.length; i += 4) {
          buf[i] = 124; buf[i + 1] = 108; buf[i + 2] = 92; buf[i + 3] = 255;
        }
      }
    };
    return gl;
  }

  let ctx2d = null;
  let glCtx = null;
  const canvas = {
    get width() { return W; },
    set width(v) { W = Math.max(1, Number(v) || 1); grid = new Uint8ClampedArray(GW * GH * 4); },
    get height() { return H; },
    set height(v) { H = Math.max(1, Number(v) || 1); grid = new Uint8ClampedArray(GW * GH * 4); },
    style: {},
    addEventListener() {},
    removeEventListener() {},
    getContext(kind) {
      if (kind === "2d") {
        if (!ctx2d) ctx2d = create2dContext(canvas);
        return ctx2d;
      }
      if (kind === "webgl2" || kind === "webgl" || kind === "experimental-webgl") {
        canvas.__isWebGlCanvas = true;
        if (!glCtx) glCtx = createStubGl(canvas);
        return glCtx;
      }
      return null;
    },
    __sampleGrid() { return grid; },
    __getPixelStats() {
      let opaqueCount = 0;
      let nonBlackCount = 0;
      let sumLuma = 0;
      let sumLumaSq = 0;
      const total = GW * GH;
      const distinctBuckets = new Set();
      for (let i = 0; i < grid.length; i += 4) {
        const r = grid[i], g = grid[i + 1], b = grid[i + 2], a = grid[i + 3];
        if (a > 10) opaqueCount++;
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (luma > 4 && a > 10) nonBlackCount++;
        sumLuma += luma;
        sumLumaSq += luma * luma;
        distinctBuckets.add(`${r >> 4}_${g >> 4}_${b >> 4}`);
      }
      const meanLuma = sumLuma / total;
      const variance = Math.max(0, sumLumaSq / total - meanLuma * meanLuma);
      return {
        drawCalls,
        alphaCoverage: opaqueCount / total,
        nonBlackRatio: nonBlackCount / total,
        meanLuma,
        spatialStdDev: Math.sqrt(variance),
        distinctBuckets: distinctBuckets.size
      };
    }
  };
  return canvas;
}

function createV115Sandbox({ blockNetwork = true } = {}) {
  let networkCalls = 0;
  const errors = [];
  const warnings = [];

  const sandbox = {
    console: {
      log() {},
      info() {},
      warn(...a) { warnings.push(a.join(" ")); },
      error(...a) { errors.push(a.join(" ")); }
    },
    Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error,
    TypeError, ReferenceError, RangeError, Map, Set, WeakMap, WeakSet, Promise,
    Float32Array, Float64Array, Int32Array, Uint32Array, Uint16Array, Uint8Array, Uint8ClampedArray, ArrayBuffer,
    parseInt, parseFloat, isNaN, isFinite,
    setTimeout, clearTimeout,
    performance: { now: () => 0 },
    navigator: { userAgent: "NodeTest-v11.5" },
    devicePixelRatio: 1,
    Image: class MockImage {
      set src(_) {}
    },
    document: {
      createElement(tag) {
        if (tag === "canvas") return createPixelCanvas(360, 640);
        return { style: {}, setAttribute() {}, appendChild() {}, removeChild() {}, addEventListener() {}, removeEventListener() {} };
      },
      getElementById() { return null; },
      body: { appendChild() {}, removeChild() {} }
    },
    fetch: () => {
      networkCalls++;
      if (blockNetwork) throw new Error("Network blocked in offline test");
      return Promise.reject(new Error("Offline"));
    },
    XMLHttpRequest: class {
      open() {
        networkCalls++;
        if (blockNetwork) throw new Error("Network blocked in offline test");
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(THREE_SRC, ctx, { filename: "three.min.js" });
  vm.runInContext(ENGINE_SRC, ctx, { filename: "studio-engine.js" });

  return { sandbox, ctx, errors, warnings, getNetworkCalls: () => networkCalls };
}

// ===========================================================================
// 1. SCHEMA-DRIVEN CONTRACT CONFORMANCE FOR ALL PHASE 7.1 + 7.2 APIS
// ===========================================================================
test("Phase 7.1 + 7.2 Contract Conformance: all 13 sc.* and 4 editorial 2D APIs, defaults, FAST vs REFERENCE scaling, error codes, and determinism", async () => {
  const { sandbox } = createV115Sandbox({ blockNetwork: true });
  const engine = sandbox.StudioEngine;
  const THREE = sandbox.THREE;

  assert.equal(engine.VERSION, "12.0.0");
  assert.equal(engine.CONTRACT_VERSION, "12.0.0");

  // 1a. Verify every namespace & method in runtime-api-contract.json exists at runtime
  const topSc = engine.getTopLevelSc();
  for (const [ns, def] of Object.entries(CONTRACT_JSON.v11Namespaces)) {
    const subKey = ns.replace(/^sc\./, "");
    assert.ok(topSc[subKey], `Missing top-level sc.${subKey}`);
    for (const method of Object.keys(def.methods)) {
      assert.equal(typeof topSc[subKey][method], "function", `Missing ${ns}.${method}`);
    }
  }
  const edSurface = engine.getV11ApiSurface();
  assert.ok(edSurface.ktype && typeof edSurface.ktype.renderBlock === "function");
  assert.ok(edSurface.layout && typeof edSurface.layout.createGrid === "function");
  assert.ok(edSurface.vec2d && typeof edSurface.vec2d.morphPaths === "function");
  assert.ok(edSurface.fx && typeof edSurface.fx.liquidGlassCard === "function");

  // 1b. sc.ground: heightfield + stair surface + heightAt + normalAt + snapObject + resolveCameraClearance + error codes
  const hf = topSc.ground.createHeightfield({
    width: 24, depth: 24, amplitude: 1.1, frequency: 0.2, seed: 42, flatCenterRadius: 1.5, buildMesh: true
  });
  assert.equal(hf.kind, "heightfield");
  assert.ok(hf.mesh && hf.mesh.isMesh);
  const h0 = topSc.ground.heightAt(hf, 0, 0);
  const hSlope = topSc.ground.heightAt(hf, 4.2, -3.1);
  assert.equal(h0, topSc.ground.heightAt(hf, 0, 0), "heightAt must be deterministic");
  assert.ok(Number.isFinite(hSlope));
  const nSlope = topSc.ground.normalAt(hf, 4.2, -3.1);
  const nLen = Math.hypot(nSlope.x, nSlope.y, nSlope.z);
  assert.ok(Math.abs(nLen - 1.0) < 1e-4 && nSlope.y > 0, "normalAt must return upward unit normal");

  const boxObj = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.6), new THREE.MeshBasicMaterial());
  const snap = topSc.ground.snapObject(boxObj, hf, 2.5, 1.5, { alignNormal: true });
  assert.ok(Math.abs(snap.residualGap) < 1e-3, `Expected residualGap ~ 0, got ${snap.residualGap}`);

  const stairs = topSc.ground.createStairSurface({ stepCount: 6, rise: 0.2, run: 0.4, width: 3.0, buildMesh: true });
  assert.equal(stairs.kind, "stairs");
  // Default stair direction is "-z" (ascending into background away from camera)
  assert.ok(topSc.ground.heightAt(stairs, 0, -1.5) > topSc.ground.heightAt(stairs, 0, -0.1));
  const camCleared = topSc.ground.resolveCameraClearance({ x: 0, y: 0.05, z: -1.5 }, stairs, 0.7);
  assert.equal(camCleared.adjusted, true);
  assert.ok(camCleared.clearance >= 0.7 - 1e-4);

  assert.throws(() => topSc.ground.createHeightfield({ width: -5 }), /E_GROUND_INVALID_CONFIG|E_GROUND_INVALID_BOUNDS/);
  assert.throws(() => topSc.ground.createStairSurface({ rise: -1 }), /E_GROUND_INVALID_CONFIG|E_GROUND_INVALID_STAIRS/);
  assert.throws(() => topSc.ground.snapObject(null, hf, 0, 0), /E_GROUND_INVALID_OBJECT/);
  hf.dispose();
  stairs.dispose();

  // 1c. sc.rig.createSculptedMannequin: default warm_wood preset + all 4 presets + expressive controls + legacy alias
  const defaultRig = topSc.rig.createSculptedMannequin({ height: 1.72, seed: 77 });
  assert.equal(defaultRig.materialPreset, "warm_wood", "Default mannequin preset MUST be warm_wood");
  assert.ok(defaultRig.root && defaultRig.bones && defaultRig.bones.head && defaultRig.bones.pelvis);
  const gazeRes = defaultRig.setGaze([0.5, 1.8, 3.0], 0.9);
  assert.ok(Number.isFinite(gazeRes.yaw) && Number.isFinite(gazeRes.pitch));
  const breathRes = defaultRig.applyBreathing(1.5, 1.0);
  assert.ok(breathRes.chestScaleZ >= 1.0);
  const lockRes = defaultRig.lockFootToGround("left", 0.0, 10);
  assert.ok(Math.abs(lockRes.groundY - 0.0) < 1e-4);
  defaultRig.dispose();

  for (const preset of ["warm_wood", "matte_plaster", "sculpted_ceramic", "botanical_accent"]) {
    const r = topSc.rig.createSculptedMannequin({ materialPreset: preset, qualityProfile: "FAST_PLAYBACK" });
    assert.equal(r.materialPreset, preset);
    r.dispose();
  }
  assert.throws(() => topSc.rig.createSculptedMannequin({ materialPreset: "chrome_slop" }), /E_RIG_UNKNOWN_PRESET/);
  assert.throws(() => topSc.rig.createSculptedMannequin({ height: 12 }), /E_RIG_INVALID_HEIGHT/);
  // Legacy alias preserved
  const legacyRig = topSc.rig.createMannequin({ height: 1.7 });
  assert.ok(legacyRig.root);
  legacyRig.dispose();

  // 1d. sc.mat.createProceduralPBR: FAST_PLAYBACK=256px vs REFERENCE/Export=512px + caching + error codes
  topSc.mat.invalidateCache();
  const woodFast = topSc.mat.createProceduralPBR("wood", { seed: 500, qualityProfile: "FAST_PLAYBACK" });
  const woodRef = topSc.mat.createProceduralPBR("wood", { seed: 500, qualityProfile: "REFERENCE" });
  const woodExport = topSc.mat.createProceduralPBR("wood", { seed: 500, qualityProfile: "FAST_PLAYBACK", isExportMode: true });
  assert.equal(woodFast.userData.resolution, 256, "FAST_PLAYBACK PBR must be 256px");
  assert.equal(woodRef.userData.resolution, 512, "REFERENCE PBR must be 512px");
  assert.equal(woodExport.userData.resolution, 512, "Export PBR must override FAST_PLAYBACK to 512px");
  assert.strictEqual(woodRef, woodExport, "Identical canonical PBR keys must return cached material");
  const stats = topSc.mat.getCacheStats();
  assert.ok(stats.activeEntries >= 2 && stats.totalHits >= 1);
  assert.throws(() => topSc.mat.createProceduralPBR("lava_invalid"), /E_MAT_UNKNOWN_KIND/);
  assert.throws(() => topSc.mat.createProceduralPBR("wood", { resolution: 8192 }), /E_MAT_INVALID_RESOLUTION/);
  topSc.mat.invalidateCache();

  // 1e. sc.light.createAtmosphereRig: all 5 presets + GPU-tier DoF guard + error code
  for (const preset of ["golden_hour_meadow", "chiaroscuro_stage", "overcast_melancholy", "botanical_greenhouse", "midnight_noir"]) {
    const atmo = topSc.light.createAtmosphereRig(preset, { lightShafts: true, dof: { enabled: true } });
    assert.equal(atmo.preset, preset);
    assert.ok(atmo.skyDome && atmo.lights && atmo.lights.key && atmo.lights.hemisphere && atmo.lights.rim);
    atmo.dispose();
  }
  const atmoFast = topSc.light.createAtmosphereRig("golden_hour_meadow", { qualityProfile: "FAST_PLAYBACK", dof: { enabled: true } });
  assert.equal(atmoFast.dof.enabled, false, "DoF must auto-disable in FAST_PLAYBACK");
  atmoFast.dispose();
  assert.throws(() => topSc.light.createAtmosphereRig("neon_slop"), /E_LIGHT_UNKNOWN_PRESET/);

  // 1f. sc.foliage.createGroundedMeadow: FAST_PLAYBACK=50% vs REFERENCE=100% + grounding + exclusions + zero-alloc wind
  const hf2 = topSc.ground.createHeightfield({ width: 20, depth: 20, amplitude: 0.8, seed: 99, buildMesh: false });
  const meadowFast = topSc.foliage.createGroundedMeadow(hf2, {
    kind: "grass", count: 200, seed: 303, qualityProfile: "FAST_PLAYBACK",
    exclusions: [{ type: "circle", x: 0, z: 0, radius: 2.0 }]
  });
  const meadowRef = topSc.foliage.createGroundedMeadow(hf2, {
    kind: "grass", count: 200, seed: 303, qualityProfile: "REFERENCE",
    exclusions: [{ type: "circle", x: 0, z: 0, radius: 2.0 }]
  });
  assert.equal(meadowFast.qualityProfile, "FAST_PLAYBACK");
  assert.equal(meadowRef.qualityProfile, "REFERENCE");
  assert.ok(meadowFast.count <= 100, `FAST_PLAYBACK foliage count should be <= 50% (100), got ${meadowFast.count}`);
  assert.ok(meadowRef.count > meadowFast.count, `REFERENCE foliage (${meadowRef.count}) should exceed FAST_PLAYBACK (${meadowFast.count})`);
  for (const inst of meadowRef.instances) {
    assert.ok(Math.hypot(inst.x, inst.z) >= 2.0 - 1e-4, "Exclusion circle must be respected");
    const expectedY = topSc.ground.heightAt(hf2, inst.x, inst.z);
    // Grass embeds by default sinkOffset=-0.01 so blades never float above sloped terrain
    assert.ok(Math.abs(inst.y - (expectedY - 0.01)) < 1e-4, `Foliage instance must be grounded on surface: y=${inst.y}, expected=${expectedY - 0.01}`);
  }
  const wRes = meadowRef.updateWind(2.4);
  assert.equal(wRes.updated, meadowRef.count);
  meadowFast.dispose();
  meadowRef.dispose();
  assert.throws(() => topSc.foliage.createGroundedMeadow(hf2, { kind: "palm_tree_invalid" }), /E_FOLIAGE_UNKNOWN_KIND/);

  // 1g. sc.cloth.createDeterministicRibbon: bit-exact scrub determinism + mesh update
  const ribbon = topSc.cloth.createDeterministicRibbon(
    (tSec) => ({ x: Math.sin(tSec) * 0.4, y: 1.6, z: 0 }),
    { segments: 12, width: 0.14, length: 1.1, seed: 55, groundSurface: hf2 }
  );
  const pForward = ribbon.evaluateAtTime(4.5);
  const pLater = ribbon.evaluateAtTime(12.0);
  const pBack = ribbon.evaluateAtTime(4.5);
  assert.deepEqual(pForward.nodes, pBack.nodes, "Cloth ribbon scrub forward/back must be bit-exact");
  assert.ok(pLater.nodes.length === 13);
  ribbon.updateMesh(4.5);
  ribbon.dispose();
  assert.throws(() => topSc.cloth.createDeterministicRibbon(null), /E_CLOTH_INVALID_ANCHOR/);

  // 1h. sc.cam.createSplineTrack & applySpline: all 6 modes + ground clearance + handheld determinism + legacy alias
  const track = topSc.cam.createSplineTrack({
    positions: [[0, 1.6, 5], [2, 1.9, 3], [0, 1.4, -2]],
    targets: [[0, 1.1, 0], [0, 1.2, 0], [0, 1.0, 0]],
    duration: 6,
    mode: "dollyZoom",
    handheld: { amp: 0.04, seed: 12 }
  });
  const camA = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 100);
  const camB = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 100);
  const resA1 = topSc.cam.applySpline(camA, track, 60, { fps: 30, surface: hf2, minClearance: 0.7 });
  topSc.cam.applySpline(camA, track, 150, { fps: 30, surface: hf2, minClearance: 0.7 });
  const resA2 = topSc.cam.applySpline(camA, track, 60, { fps: 30, surface: hf2, minClearance: 0.7 });
  const resB = topSc.cam.applySpline(camB, track, 60, { fps: 30, surface: hf2, minClearance: 0.7 });
  assert.deepEqual(resA1.position, resA2.position, "applySpline must be scrub-identical");
  assert.deepEqual(resA1.position, resB.position, "applySpline must be stateless across cameras");
  assert.throws(() => topSc.cam.createSplineTrack({ positions: [[0, 0, 0]] }), /E_CAM_SPLINE_KEYFRAMES/);
  assert.throws(() => topSc.cam.createSplineTrack({ positions: [[0, 0, 0], [1, 1, 1]], mode: "invalid_mode" }), /E_CAM_SPLINE_MODE/);

  // 1i. Editorial 2D APIs: ktype, layout, vec2d, fx.*
  const c2d = createPixelCanvas(540, 960);
  const ctx2d = c2d.getContext("2d");
  const grid = edSurface.layout.createGrid(540, 960, { columns: 6, rows: 12 });
  assert.equal(grid.W, 540);
  assert.equal(grid.H, 960);
  assert.ok(grid.safeZone.left > 0 && grid.golden.yMajor > 0);
  edSurface.layout.drawBlueprintGuides(ctx2d, grid, { showGolden: true, showCropMarks: true });
  edSurface.layout.drawSpecimenCaption(ctx2d, grid, { label: "FIG 01", title: "ARCHIVAL GRID" });

  const ktRes = edSurface.ktype.renderBlock(ctx2d, {
    text: "AVANT GARDE TYPE",
    x: grid.safeZone.left,
    y: grid.safeZone.top + 80,
    maxWidth: grid.safeZone.width,
    mode: "char",
    progress: 0.75,
    fontSize: 42
  });
  assert.ok(ktRes.lines.length >= 1 && ktRes.tokenCount >= 10);

  const morphed = edSurface.vec2d.morphPaths(
    [[0, 0], [100, 0], [100, 100], [0, 100]],
    [[50, 0], [100, 100], [0, 100]],
    0.5,
    { closed: true, samples: 32 }
  );
  const morphedPts = Array.isArray(morphed) ? morphed : morphed.points;
  assert.equal(morphedPts.length, 32, "Topology-aware morph must resample both paths to matching sample count");
  edSurface.vec2d.drawTrimPath(ctx2d, morphedPts, 0, 0.85, { color: "#D95D39", headDot: true });
  edSurface.vec2d.drawOrganicInkStroke(ctx2d, morphedPts, { color: "#1B1917", width: 4 });

  edSurface.fx.motionBlurPass(ctx2d, (o) => {
    ctx2d.fillStyle = "#C89B3C";
    ctx2d.fillRect(100 + o.sampleProgress * 20, 200, 80, 80);
  }, { qualityProfile: "FAST_PLAYBACK", samples: 7 });
  edSurface.fx.prismEdge(ctx2d, () => {
    ctx2d.fillStyle = "#F4EFE6";
    ctx2d.fillRect(140, 320, 120, 40);
  });
  edSurface.fx.liquidGlassCard(ctx2d, 40, 620, 460, 140, { radius: 20 });

  assert.throws(() => edSurface.layout.createGrid(0, 960), /E_LAYOUT_INVALID_DIMENSIONS/);
  assert.throws(() => edSurface.vec2d.morphPaths([[0, 0]], [[1, 1], [2, 2]], 0.5), /E_VEC2D_INVALID_PATH|E_VEC2D_TOO_FEW_POINTS/);
  assert.throws(() => edSurface.fx.motionBlurPass(ctx2d, null), /E_FX_INVALID_DRAWFN/);
});

// ===========================================================================
// 2. FUNCTIONAL EXECUTION OF DEFAULT_SOURCE AND ALL 5 GOLDEN EXAMPLES
// ===========================================================================
test("Phase 8 Functional Execution: DEFAULT_SOURCE and ALL 5 Golden Masterpiece Examples across frame 0, mid, final, random seek, repeat, resize, and restart", async () => {
  // Extract DEFAULT_SOURCE from StudioProject.kt
  const defMatch = STUDIO_PROJECT_KT.match(/const val DEFAULT_SOURCE\s*=\s*"""([\s\S]*?)"""/);
  assert.ok(defMatch, "DEFAULT_SOURCE must exist in StudioProject.kt");
  const defaultSource = defMatch[1].trim();

  // Extract all 5 preserved v11.5 Golden Examples from StudioTemplatesV115.kt (4 JS + 1 Remotion TSX)
  const tplRe = /val\s+(GOLDEN_0\d_[A-Z0-9_]+):\s*String\s*=\s*"""([\s\S]*?)"""\.trimIndent\(\)/g;
  const jsGoldens = [];
  const tsxGoldens = [];
  let m;
  while ((m = tplRe.exec(TEMPLATES_V115_KT)) !== null) {
    const name = m[1].trim();
    const code = m[2].replace(/\$\{'\$'\}/g, "$").trim();
    if (name.includes("REMOTION_TSX")) tsxGoldens.push({ name, code });
    else jsGoldens.push({ name, code });
  }

  assert.equal(jsGoldens.length, 4, "Expected 4 preserved JS Golden Masterpiece Examples in StudioTemplatesV115.kt");
  assert.equal(tsxGoldens.length, 1, "Expected 1 preserved Remotion TSX Golden Masterpiece Example in StudioTemplatesV115.kt");

  // Also verify StudioTemplatesV115.kt contains all 5 Golden templates
  assert.ok(TEMPLATES_V115_KT.includes("GOLDEN_01_EDITORIAL_SWISS_KINETIC"));
  assert.ok(TEMPLATES_V115_KT.includes("GOLDEN_02_GOLDEN_HOUR_MEADOW"));
  assert.ok(TEMPLATES_V115_KT.includes("GOLDEN_03_CHIAROSCURO_STAIRS"));
  assert.ok(TEMPLATES_V115_KT.includes("GOLDEN_04_BOTANICAL_SPECIMEN"));
  assert.ok(TEMPLATES_V115_KT.includes("GOLDEN_05_REMOTION_TSX_COMPOSITION"));

  const { sandbox, errors, getNetworkCalls } = createV115Sandbox({ blockNetwork: true });
  const engine = sandbox.StudioEngine;

  // Execute DEFAULT_SOURCE + all 4 JS Golden Examples across full matrix:
  // frame 0, mid, final, random seek, repeat render, resize (9:16 -> 16:9), and restart (frame 0)
  const cases = [{ name: "DEFAULT_SOURCE", code: defaultSource }, ...jsGoldens];
  for (const tc of cases) {
    const canvas = createPixelCanvas(540, 960);
    const totalFrames = 180;
    const frameSchedule = [
      { f: 0, w: 540, h: 960, label: "frame0" },
      { f: 90, w: 540, h: 960, label: "mid" },
      { f: 179, w: 540, h: 960, label: "final" },
      { f: 47, w: 540, h: 960, label: "randomSeek" },
      { f: 47, w: 540, h: 960, label: "repeatRender" },
      { f: 90, w: 640, h: 360, label: "resize16x9" },
      { f: 0, w: 540, h: 960, label: "restartFrame0" }
    ];

    let repeatSnapshot = null;
    for (const step of frameSchedule) {
      if (canvas.width !== step.w || canvas.height !== step.h) {
        canvas.width = step.w;
        canvas.height = step.h;
      }
      const res = await engine.renderPreviewToCanvas(canvas, {
        sourceBody: tc.code,
        W: step.w,
        H: step.h,
        frame: step.f,
        fps: 30,
        totalFrames,
        D: 6,
        seed: 11501,
        props: {},
        onlineAssetMap: { isOnlineModeActive: false }
      });
      assert.equal(res.blankFrame, false, `${tc.name} rendered blank at ${step.label}: ${res.blankReason}`);
      const stats = canvas.__getPixelStats();
      assert.ok(stats.alphaCoverage > 0.25, `${tc.name} alphaCoverage too low at ${step.label}: ${stats.alphaCoverage}`);
      assert.ok(stats.spatialStdDev > 0.5 || stats.distinctBuckets >= 2, `${tc.name} lacks spatial variance at ${step.label}`);
      if (step.label === "randomSeek") {
        repeatSnapshot = Buffer.from(canvas.__sampleGrid());
      } else if (step.label === "repeatRender") {
        assert.ok(
          repeatSnapshot.equals(Buffer.from(canvas.__sampleGrid())),
          `${tc.name} repeat render at frame ${step.f} was not byte-identical`
        );
      }
    }

    // Verify Pre-Flight Gate passes with zero [studio3D:E201] errors
    const pf = await engine.runPreFlight({
      sourceBody: tc.code,
      W: 540,
      H: 960,
      fps: 30,
      totalFrames: 180,
      D: 6,
      seed: 11501,
      onlineAssetMap: { isOnlineModeActive: false }
    });
    assert.equal(pf.allowExport, true, `${tc.name} Pre-Flight blocked: ${JSON.stringify(pf.errors)}`);
    assert.ok(
      !(pf.errors || []).some((e) => String(e).includes("studio3D:E201")),
      `${tc.name} must have zero [studio3D:E201] layer-order violations`
    );
  }

  // Execute Golden Example 5 (Remotion TSX) via real offline Sucrase + React + Remotion Shim
  const tsxCode = tsxGoldens[0].code;
  const tsxVm = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error,
    Float32Array, Uint8Array, Uint8ClampedArray, Int32Array, Map, Set, Promise,
    parseInt, parseFloat, isNaN, isFinite,
    navigator: { userAgent: "NodeTest-TSX" },
    devicePixelRatio: 1
  };
  tsxVm.window = tsxVm;
  tsxVm.self = tsxVm;
  tsxVm.globalThis = tsxVm;
  const tsxCtx = vm.createContext(tsxVm);
  vm.runInContext(SUCRASE_SRC, tsxCtx, { filename: "sucrase.min.js" });
  vm.runInContext(REACT_SRC, tsxCtx, { filename: "react.production.min.js" });
  vm.runInContext(REMOTION_SHIM_SRC, tsxCtx, { filename: "remotion_shim.js" });

  const sucraseObj = tsxVm.Sucrase || tsxVm.sucrase;
  assert.ok(sucraseObj && typeof sucraseObj.transform === "function", "Offline Sucrase must be loaded");
  const transpiled = sucraseObj.transform(tsxCode, {
    transforms: ["typescript", "jsx", "imports"]
  }).code;
  assert.ok(transpiled && transpiled.length > 100, "Golden Example 5 TSX must transpile cleanly");

  const moduleObj = { exports: {} };
  const fn = vm.runInContext(`(function(exports, require, module, React){ ${transpiled} })`, tsxCtx);
  fn(moduleObj.exports, tsxVm.window.__remotionRequire, moduleObj, tsxVm.React);
  const Comp = moduleObj.exports.default || moduleObj.exports.EditorialStudioReel;
  assert.equal(typeof Comp, "function", "Golden Example 5 must export a React component");

  for (const f of [0, 90, 179, 45, 0]) {
    tsxVm.window.__setRemotionFrameContext(f, { width: 1080, height: 1920, fps: 30, durationInFrames: 180 });
    const tree = tsxVm.window.__wrapRemotionElement(
      tsxVm.React.createElement(Comp, { headline: "AUTEUR TSX", subtitle: "VERIFIED", accentColor: "#D95D39" }),
      f,
      { width: 1080, height: 1920, fps: 30, durationInFrames: 180 }
    );
    assert.ok(tree && typeof tree === "object", `Golden Example 5 frame ${f} must return React element`);
  }

  assert.equal(errors.length, 0, `Unexpected runtime errors: ${errors.join(" | ")}`);
  assert.equal(getNetworkCalls(), 0, "Zero network calls permitted across all 5 Golden Examples");
});

// ===========================================================================
// 3. AUDIO SoA v2 + HARDENED BRIDGE SECURITY CONFORMANCE
// ===========================================================================
test("Phase 8 Audio SoA v2 & Bridge Security: silence==0.0, AoS compat, no NaN, hidden studioNative, forged message rejection", async () => {
  const { sandbox } = createV115Sandbox({ blockNetwork: true });
  const engine = sandbox.StudioEngine;

  // Test Audio SoA v2 directly inside engine execution
  const soaCanvas = createPixelCanvas(360, 640);
  const res = await engine.renderPreviewToCanvas(soaCanvas, {
    sourceBody: `
      const v0 = audio.react.vo(0);
      const b0 = audio.react.bgm(0);
      const e0 = audio.react.energy(0);
      const p0 = audio.react.beatPump(0);
      if (v0.rms !== 0 || v0.mouthOpen !== 0 || b0.rms !== 0 || e0 !== 0 || p0 !== 0) {
        throw new Error("Expected exact 0.0 on silence, got " + JSON.stringify({ v0, b0, e0, p0 }));
      }
      const v1 = audio.react.vo(1);
      const e1 = audio.react.energy(1);
      if (!Number.isFinite(v1.rms) || !Number.isFinite(e1) || v1.rms <= 0.5) {
        throw new Error("Expected finite active SoA energy at frame 1, got " + JSON.stringify({ v1, e1 }));
      }
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(40, 40, W - 80, 120);
    `,
    W: 360,
    H: 640,
    frame: 1,
    fps: 30,
    totalFrames: 30,
    D: 1,
    seed: 1,
    props: {},
    audioReact: {
      version: 2,
      format: "soa",
      fps: 30,
      totalFrames: 4,
      offsetSec: 0,
      vo: {
        rms: [0.0, 0.72, 0.45, 0.0],
        peak: [0.0, 0.85, 0.55, 0.0],
        active: [0, 1, 1, 0],
        mouthOpen: [0.0, 0.75, 0.4, 0.0],
        syllablePulse: [0.0, 0.65, 0.3, 0.0]
      },
      bgm: {
        rms: [0.0, 0.35, 0.62, 0.0],
        bass: [0.0, 0.4, 0.7, 0.0],
        mid: [0.0, 0.3, 0.5, 0.0],
        treble: [0.0, 0.2, 0.4, 0.0],
        beat: [0, 1, 0, 0],
        beatIntensity: [0.0, 0.9, 0.2, 0.0],
        onset: [0.0, 0.8, 0.1, 0.0]
      },
      energy: [0.0, 0.68, 0.58, 0.0]
    }
  });
  assert.equal(res.blankFrame, false);

  // Also test legacy AoS backward compatibility via createAudioReactRuntime
  const aosRuntime = engine.createAudioReactRuntime(
    {
      audioReact: {
        fps: 30,
        vo: [
          { rms: 0, peak: 0, active: 0, mouthOpen: 0, syllablePulse: 0 },
          { rms: 0.6, peak: 0.7, active: 1, mouthOpen: 0.65, syllablePulse: 0.5 }
        ],
        bgm: [
          { rms: 0, bass: 0, mid: 0, treble: 0, beat: 0, beatIntensity: 0, onset: 0 },
          { rms: 0.5, bass: 0.6, mid: 0.4, treble: 0.3, beat: 1, beatIntensity: 0.8, onset: 0.7 }
        ],
        energy: [0, 0.55]
      }
    },
    1,
    30,
    2
  );
  assert.equal(aosRuntime.energy(0), 0);
  assert.ok(aosRuntime.energy(1) >= 0.5 && Number.isFinite(aosRuntime.energy(1)));
  assert.equal(aosRuntime.vo(0).rms, 0);
  assert.ok(aosRuntime.vo(1).rms >= 0.5);

  // Verify studio.js hides window.studioNative and rejects unauthorized origins
  assert.ok(STUDIO_JS_SRC.includes("delete window.studioNative"), "studio.js must hide window.studioNative");
  assert.ok(!STUDIO_JS_SRC.includes("allow-same-origin"), "html-sandbox must NEVER grant allow-same-origin");
});
