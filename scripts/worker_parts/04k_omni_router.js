// =======================================================
// OMNI-ENGINE UNIVERSAL RUNTIME ROUTER v6.0 (100% OFFLINE)
// Routes any web animation code into 1 of 6 deterministic execution modes:
// 1. remotion-native : Real Remotion React / TSX / JSX (Sucrase + React 18 + Tailwind + Remotion Shim)
// 2. html-sandbox    : HTML / CSS / SVG / Tailwind + Deterministic Time Virtualizer
// 3. web-creative    : Vanilla Three.js / Canvas 2D / GSAP Core
// 4. p5-native       : p5.js Sketch (setup/draw or instance mode, deterministic frameCount & seeds)
// 5. glsl-shader     : GLSL Shadertoy (mainImage(out vec4, in vec2) + iResolution/iTime/iFrame/iChannel0)
// 6. studio-v6       : Studio Native Engine (schemaVersion 11..60, dkv.art, studio3D, rm, ui, fx)
// =======================================================

const OMNI_MODES = Object.freeze([
  "auto",
  "remotion-native",
  "html-sandbox",
  "web-creative",
  "p5-native",
  "glsl-shader",
  "studio-v6"
]);

let __omniGlslState = {
  canvas: null,
  gl: null,
  source: null,
  program: null,
  vao: null,
  tex0: null,
  tex0Key: null
};

let __omniHtmlCache = {
  source: null,
  mounted: false
};

let __omniP5Cache = {
  source: null,
  fn: null
};

let __omniWebCreativeCache = {
  source: null,
  fn: null,
  state: null
};

function detectIntrinsicOmniRuntimeMode(rawSource) {
  const src = sanitizeUserSourceJS(rawSource || "").trim();
  if (!src) return "studio-v6";

  const withoutComments = src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .trim();

  // 1. HTML / CSS / SVG Sandbox
  if (
    /^<!DOCTYPE/i.test(src) ||
    /^<html/i.test(src) ||
    /^<svg/i.test(src) ||
    /^<!DOCTYPE/i.test(withoutComments) ||
    /^<html/i.test(withoutComments) ||
    /^<svg/i.test(withoutComments) ||
    (/^<style/i.test(withoutComments) && /<\/style>/i.test(withoutComments)) ||
    (/^<div/i.test(withoutComments) && !/\bimport\s+/.test(withoutComments) && !/\bexport\s+/.test(withoutComments))
  ) {
    return "html-sandbox";
  }

  // 2. GLSL Shadertoy
  if (
    /\bvoid\s+mainImage\s*\(\s*out\s+vec4\b/.test(src) ||
    (/\bvoid\s+main\s*\(\s*\)/.test(src) && (src.includes("gl_FragColor") || src.includes("fragColor")) && !src.includes("function "))
  ) {
    return "glsl-shader";
  }

  // 3. Real Remotion React / TSX / JSX
  const hasRemotionImport =
    /from\s+['"](?:remotion|@remotion\/|react|lucide-react)['"]/.test(src) ||
    /require\s*\(\s*['"](?:remotion|@remotion\/|react)['"]\s*\)/.test(src);
  const hasJsxTags =
    /<(?:AbsoluteFill|Sequence|Series|TransitionSeries|Composition|Loop|Freeze|Img)\b/.test(src) ||
    (/\bexport\s+(?:default\s+|const\s+|function\s+)/.test(src) && /<[A-Za-z][A-Za-z0-9.]*[\s/>]/.test(src)) ||
    /\buseCurrentFrame\s*\(/.test(src);
  if (hasRemotionImport || hasJsxTags) {
    return "remotion-native";
  }

  // 4. p5.js Sketch
  const hasP5Setup =
    /\bfunction\s+setup\s*\(\s*\)/.test(src) &&
    /\b(?:createCanvas|background|fill|stroke|noStroke|circle|rect|ellipse|noiseSeed)\s*\(/.test(src) &&
    !src.includes("ctx.");
  if (hasP5Setup || /\bnew\s+p5\s*\(/.test(src)) {
    return "p5-native";
  }

  // 5. Vanilla Three.js / GSAP Web Creative
  const hasRawThree =
    /\bnew\s+THREE\.(?:Scene|WebGLRenderer|PerspectiveCamera|Mesh)\b/.test(src) &&
    !src.includes("studio3D.") &&
    !src.includes("g3d.");
  const hasGsap = /\bgsap\.(?:to|from|fromTo|timeline)\s*\(/.test(src);
  if (hasRawThree || hasGsap) {
    return "web-creative";
  }

  return "studio-v6";
}

function detectOmniRuntimeMode(rawSource, explicitMode) {
  const intrinsic = detectIntrinsicOmniRuntimeMode(rawSource);
  if (explicitMode && explicitMode !== "auto" && OMNI_MODES.includes(explicitMode)) {
    if (explicitMode === intrinsic) return explicitMode;
    // Allow web-creative <-> studio-v6 cross-execution, but auto-fallback when manual mode is incompatible with syntax
    if (
      (explicitMode === "web-creative" && intrinsic === "studio-v6") ||
      (explicitMode === "studio-v6" && intrinsic === "web-creative")
    ) {
      return explicitMode;
    }
    return intrinsic;
  }
  return intrinsic;
}

function isDomBasedOmniMode(mode) {
  return mode === "remotion-native" || mode === "html-sandbox";
}

/**
 * Mode 5: GLSL Shadertoy WebGL2 / WebGL1 Fragment Shader Runner
 */
function executeGlslShaderOnCanvas(targetCanvas, targetCtx, message, W, H, frameFloat, fps, D, totalFrames) {
  const rawCode = sanitizeUserSourceJS(message.sourceBody || "");
  // Strip /*<studio-meta>...*/ header before GLSL compile
  const shaderBody = rawCode.replace(/\/\*\s*<studio-meta>[\s\S]*?<\/studio-meta>\s*\*\//gi, "").trim();

  if (!__omniGlslState.canvas) {
    __omniGlslState.canvas = makeCanvas(W, H);
    __omniGlslState.gl =
      __omniGlslState.canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: true }) ||
      __omniGlslState.canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: true });
  }
  const glCanvas = __omniGlslState.canvas;
  const gl = __omniGlslState.gl;
  if (!gl) {
    throw new Error("WebGL context tidak tersedia untuk mode GLSL Shader.");
  }
  if (glCanvas.width !== W || glCanvas.height !== H) {
    glCanvas.width = W;
    glCanvas.height = H;
  }

  const isWebGL2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;

  if (__omniGlslState.source !== shaderBody || !__omniGlslState.program) {
    // v11 Stage 5: Scope-aware GLSL static check before touching WebGL handles
    let lineMap = null;
    if (typeof validateGlslSource === "function" && typeof buildGlslFragmentWithLineMap === "function") {
      const staticCheck = validateGlslSource(shaderBody, { isWebGL2, wrapperMode: true });
      if (!staticCheck.valid) {
        const firstErr = staticCheck.errors[0];
        const err = new Error(
          `[${firstErr.code}] Line ${firstErr.line}: ${firstErr.message}` +
          (firstErr.snippet ? ` | Source: ${firstErr.snippet}` : "")
        );
        err.code = firstErr.code;
        err.userLine = firstErr.line;
        err.diagnostics = staticCheck.errors;
        throw err;
      }
      lineMap = buildGlslFragmentWithLineMap(shaderBody, { isWebGL2, validation: staticCheck });
    }

    const vsSource = isWebGL2
      ? `#version 300 es
in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`
      : `attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;

    const hasMainImage = /\bvoid\s+mainImage\s*\(/.test(shaderBody);
    const fsSource = lineMap
      ? lineMap.fragmentSource
      : (isWebGL2
          ? `#version 300 es
precision highp float;
uniform vec3 iResolution;
uniform float iTime;
uniform float iTimeDelta;
uniform int iFrame;
uniform vec4 iMouse;
uniform sampler2D iChannel0;
out vec4 __studioFragColor;
${shaderBody}
${hasMainImage ? "void main() { vec4 col = vec4(0.0, 0.0, 0.0, 1.0); mainImage(col, gl_FragCoord.xy); __studioFragColor = col; }" : ""}`
          : `precision highp float;
uniform vec3 iResolution;
uniform float iTime;
uniform float iTimeDelta;
uniform int iFrame;
uniform vec4 iMouse;
uniform sampler2D iChannel0;
${shaderBody}
${hasMainImage ? "void main() { vec4 col = vec4(0.0, 0.0, 0.0, 1.0); mainImage(col, gl_FragCoord.xy); gl_FragColor = col; }" : ""}`);

    // Compile & link into a new handle FIRST so a compile error never destroys an unrelated previously valid program
    const newProg = typeof compileAndLinkGlslProgram === "function"
      ? compileAndLinkGlslProgram(gl, vsSource, fsSource, lineMap, shaderBody)
      : (() => {
          let vs = null;
          let fs = null;
          let p = null;
          try {
            vs = gl.createShader(gl.VERTEX_SHADER);
            gl.shaderSource(vs, vsSource);
            gl.compileShader(vs);
            if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) throw new Error("GLSL Vertex Error: " + gl.getShaderInfoLog(vs));
            fs = gl.createShader(gl.FRAGMENT_SHADER);
            gl.shaderSource(fs, fsSource);
            gl.compileShader(fs);
            if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) throw new Error("GLSL Fragment Error: " + gl.getShaderInfoLog(fs));
            p = gl.createProgram();
            gl.attachShader(p, vs);
            gl.attachShader(p, fs);
            gl.linkProgram(p);
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("GLSL Link Error: " + gl.getProgramInfoLog(p));
            const out = p;
            p = null;
            return out;
          } finally {
            if (vs) try { gl.deleteShader(vs); } catch (_) {}
            if (fs) try { gl.deleteShader(fs); } catch (_) {}
            if (p) try { gl.deleteProgram(p); } catch (_) {}
          }
        })();

    // Dispose previous program only AFTER replacement succeeded
    if (__omniGlslState.program) {
      try { gl.deleteProgram(__omniGlslState.program); } catch (_) {}
    }

    if (!__omniGlslState.quadBuf) {
      __omniGlslState.quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, __omniGlslState.quadBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, __omniGlslState.quadBuf);
    }
    const posLoc = gl.getAttribLocation(newProg, "a_pos");
    if (posLoc >= 0) {
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    }

    __omniGlslState.program = newProg;
    __omniGlslState.source = shaderBody;
  }

  const prog = __omniGlslState.program;
  gl.viewport(0, 0, W, H);
  gl.useProgram(prog);

  const tSec = frameFloat / Math.max(1, fps);
  const uRes = gl.getUniformLocation(prog, "iResolution");
  const uTime = gl.getUniformLocation(prog, "iTime");
  const uDelta = gl.getUniformLocation(prog, "iTimeDelta");
  const uFrame = gl.getUniformLocation(prog, "iFrame");
  const uMouse = gl.getUniformLocation(prog, "iMouse");

  if (uRes) gl.uniform3f(uRes, W, H, 1.0);
  if (uTime) gl.uniform1f(uTime, tSec);
  if (uDelta) gl.uniform1f(uDelta, 1.0 / Math.max(1, fps));
  if (uFrame) gl.uniform1i(uFrame, Math.round(frameFloat));
  if (uMouse) gl.uniform4f(uMouse, W * 0.5, H * 0.5, 0, 0);

  // Bind iChannel0 from first available local media asset
  if (typeof __mediaAssetImages !== "undefined" && __mediaAssetImages.size > 0) {
    const firstEntry = __mediaAssetImages.entries().next().value;
    if (firstEntry) {
      const [k, img] = firstEntry;
      if (__omniGlslState.tex0Key !== k && img && img.width > 0) {
        if (!__omniGlslState.tex0) __omniGlslState.tex0 = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, __omniGlslState.tex0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        __omniGlslState.tex0Key = k;
      }
      if (__omniGlslState.tex0) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, __omniGlslState.tex0);
        const uCh0 = gl.getUniformLocation(prog, "iChannel0");
        if (uCh0) gl.uniform1i(uCh0, 0);
      }
    }
  }

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  if (targetCanvas.width !== W || targetCanvas.height !== H) {
    targetCanvas.width = W;
    targetCanvas.height = H;
  }
  targetCtx.clearRect(0, 0, W, H);
  targetCtx.drawImage(glCanvas, 0, 0, W, H);
}

/**
 * Mode 4: Deterministic p5.js Sketch Runner (2D Canvas Emulation + Global/Instance p5 Support)
 */
function executeP5SketchOnCanvas(targetCanvas, targetCtx, message, W, H, frameFloat, fps, D, totalFrames) {
  const code = sanitizeUserSourceJS(message.sourceBody || "");
  if (targetCanvas.width !== W || targetCanvas.height !== H) {
    targetCanvas.width = W;
    targetCanvas.height = H;
  }
  const c = targetCtx;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);

  let fillActive = true;
  let strokeActive = true;
  let rectModeVal = "CORNER";
  let angleModeVal = "RADIANS";
  let p5Seed = message.seed | 0 || 42;
  let p5RandIdx = (Math.round(frameFloat) * 997) | 0;

  const toCssColor = (args) => {
    if (!args || args.length === 0) return "#ffffff";
    if (typeof args[0] === "string") return args[0];
    if (args.length === 1) {
      const v = clampNum(Math.round(Number(args[0]) || 0), 0, 255);
      return `rgb(${v},${v},${v})`;
    }
    if (args.length === 2) {
      const v = clampNum(Math.round(Number(args[0]) || 0), 0, 255);
      const a = clampNum((Number(args[1]) ?? 255) / 255, 0, 1);
      return `rgba(${v},${v},${v},${a.toFixed(3)})`;
    }
    const r = clampNum(Math.round(Number(args[0]) || 0), 0, 255);
    const g = clampNum(Math.round(Number(args[1]) || 0), 0, 255);
    const b = clampNum(Math.round(Number(args[2]) || 0), 0, 255);
    const a = args.length >= 4 ? clampNum((Number(args[3]) ?? 255) / 255, 0, 1) : 1;
    return a >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a.toFixed(3)})`;
  };

  const p5Api = {
    width: W,
    height: H,
    frameCount: Math.round(frameFloat) + 1,
    deltaTime: 1000 / Math.max(1, fps),
    PI: Math.PI,
    TWO_PI: Math.PI * 2,
    HALF_PI: Math.PI * 0.5,
    QUARTER_PI: Math.PI * 0.25,
    CENTER: "CENTER",
    CORNER: "CORNER",
    RADIANS: "RADIANS",
    DEGREES: "DEGREES",
    CLOSE: "CLOSE",
    createCanvas(w, h) {
      return targetCanvas;
    },
    noLoop() {},
    loop() {},
    redraw() {},
    frameRate() { return fps; },
    randomSeed(s) { p5Seed = Number(s) | 0; },
    noiseSeed(s) { p5Seed = Number(s) | 0; },
    random(a, b) {
      p5RandIdx = (p5RandIdx + 1) | 0;
      const u = seededRandom(p5Seed, p5RandIdx);
      if (Array.isArray(a)) return a[Math.floor(u * a.length)];
      if (a === undefined) return u;
      if (b === undefined) return u * Number(a);
      return Number(a) + u * (Number(b) - Number(a));
    },
    noise(x = 0, y = 0, z = 0) {
      const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + p5Seed) * 43758.5453;
      return n - Math.floor(n);
    },
    background(...args) {
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = toCssColor(args);
      c.fillRect(0, 0, W, H);
      c.restore();
    },
    clear() { c.clearRect(0, 0, W, H); },
    fill(...args) { fillActive = true; c.fillStyle = toCssColor(args); },
    noFill() { fillActive = false; },
    stroke(...args) { strokeActive = true; c.strokeStyle = toCssColor(args); },
    noStroke() { strokeActive = false; },
    strokeWeight(w) { c.lineWidth = Math.max(0.5, Number(w) || 1); },
    rectMode(m) { rectModeVal = m; },
    angleMode(m) { angleModeVal = m; },
    push() { c.save(); },
    pop() { c.restore(); },
    translate(x, y) { c.translate(Number(x) || 0, Number(y) || 0); },
    rotate(a) {
      const rad = angleModeVal === "DEGREES" ? ((Number(a) || 0) * Math.PI) / 180 : Number(a) || 0;
      c.rotate(rad);
    },
    scale(sx, sy) { c.scale(Number(sx) || 1, sy !== undefined ? Number(sy) : Number(sx) || 1); },
    circle(x, y, d) {
      c.beginPath();
      c.arc(x, y, (Number(d) || 0) * 0.5, 0, Math.PI * 2);
      if (fillActive) c.fill();
      if (strokeActive) c.stroke();
    },
    ellipse(x, y, w, h) {
      const rx = (Number(w) || 0) * 0.5;
      const ry = (h !== undefined ? Number(h) : Number(w) || 0) * 0.5;
      c.beginPath();
      c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
      if (fillActive) c.fill();
      if (strokeActive) c.stroke();
    },
    rect(x, y, w, h = w, r = 0) {
      const rx = rectModeVal === "CENTER" ? x - w * 0.5 : x;
      const ry = rectModeVal === "CENTER" ? y - h * 0.5 : y;
      c.beginPath();
      if (r > 0 && typeof c.roundRect === "function") c.roundRect(rx, ry, w, h, r);
      else c.rect(rx, ry, w, h);
      if (fillActive) c.fill();
      if (strokeActive) c.stroke();
    },
    line(x1, y1, x2, y2) {
      if (!strokeActive) return;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    },
    triangle(x1, y1, x2, y2, x3, y3) {
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.lineTo(x3, y3);
      c.closePath();
      if (fillActive) c.fill();
      if (strokeActive) c.stroke();
    },
    beginShape() { c.beginPath(); this.__firstVertex = true; },
    vertex(x, y) {
      if (this.__firstVertex) { c.moveTo(x, y); this.__firstVertex = false; }
      else c.lineTo(x, y);
    },
    endShape(mode) {
      if (mode === "CLOSE") c.closePath();
      if (fillActive) c.fill();
      if (strokeActive) c.stroke();
    },
    textSize(sz) {
      this.__fontSize = Number(sz) || 24;
      c.font = `600 ${Math.round(this.__fontSize)}px ${this.__fontFamily || "'Plus Jakarta Sans', sans-serif"}`;
    },
    textFont(f) {
      this.__fontFamily = String(f || "'Plus Jakarta Sans', sans-serif");
      c.font = `600 ${Math.round(this.__fontSize || 24)}px ${this.__fontFamily}`;
    },
    textAlign(h, v) {
      c.textAlign = h === "CENTER" ? "center" : h === "RIGHT" ? "right" : "left";
      if (v) c.textBaseline = v === "CENTER" ? "middle" : v === "TOP" ? "top" : "alphabetic";
    },
    text(str, x, y) {
      if (fillActive) c.fillText(String(str ?? ""), x, y);
    },
    map(v, a1, b1, a2, b2, withinBounds) {
      const u = (v - a1) / Math.max(1e-9, b1 - a1);
      const cl = withinBounds ? clampNum(u, 0, 1) : u;
      return a2 + (b2 - a2) * cl;
    },
    constrain: clampNum,
    lerp: lerpNum,
    dist: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1),
    radians: (d) => (d * Math.PI) / 180,
    degrees: (r) => (r * 180) / Math.PI,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    atan2: Math.atan2,
    sqrt: Math.sqrt,
    pow: Math.pow,
    abs: Math.abs,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
    min: Math.min,
    max: Math.max,
    color: (...args) => toCssColor(args)
  };

  try {
    const keys = Object.keys(p5Api);
    const vals = keys.map((k) => p5Api[k]);
    const runner = new Function(
      ...keys,
      "P",
      "t",
      "p",
      "frame",
      "fps",
      "W",
      "H",
      "ctx",
      `"use strict";
       ${code}
       if (typeof setup === "function") setup();
       if (typeof draw === "function") draw();`
    );
    runner(
      ...vals,
      Object.freeze(message.props || {}),
      frameFloat / Math.max(1, fps),
      frameFloat / Math.max(1, totalFrames - 1),
      frameFloat,
      fps,
      W,
      H,
      c
    );
  } finally {
    c.restore();
  }
}

/**
 * Mode 3: Vanilla Three.js / Canvas 2D / GSAP Web-Creative Runner
 */
function executeWebCreativeOnCanvas(targetCanvas, targetCtx, message, W, H, frameFloat, fps, D, totalFrames, isExportMode) {
  ensureThreeLoaded();
  const code = sanitizeUserSourceJS(message.sourceBody || "");
  if (typeof window !== "undefined" && window.TimeVirtualizer) {
    window.TimeVirtualizer.seekToFrame(frameFloat, fps);
  }
  const body = compileUserBody(code);
  executeSingleSampleOn(targetCanvas, targetCtx, body, message, W, H, frameFloat, fps, D, totalFrames, isExportMode);
  if (typeof window !== "undefined" && window.TimeVirtualizer) {
    window.TimeVirtualizer.seekToFrame(frameFloat, fps);
  }
}

/**
 * Mode 2: HTML / CSS / SVG / Tailwind Sandbox with Deterministic Time Virtualizer (v7.0)
 */
function normalizeHtmlSandboxDocument(cleanHtml, W, H) {
  let html = String(cleanHtml || "").trim();
  let bodyAttrs = "";
  let bodyStyleExtra = "";

  // Extract any <head> styles so they survive innerHTML injection
  let extractedStyles = "";
  const styleMatches = html.match(/<style\b[^>]*>[\s\S]*?<\/style>/gi);
  if (styleMatches && styleMatches.length) {
    extractedStyles = styleMatches
      .map((st) => st.replace(/\bbody\b/g, ".studio-html-body, #dom-stage"))
      .join("\n");
  }

  // Extract <body> attributes (class, style) if full HTML document was pasted
  const bodyOpenMatch = html.match(/<body([^>]*)>([\s\S]*?)<\/body>/i);
  if (bodyOpenMatch) {
    bodyAttrs = bodyOpenMatch[1] || "";
    const styleAttrMatch = bodyAttrs.match(/\bstyle\s*=\s*["']([^"']*)["']/i);
    if (styleAttrMatch) {
      bodyStyleExtra = styleAttrMatch[1];
    }
    html = extractedStyles + "\n" + bodyOpenMatch[2];
  } else {
    html = html
      .replace(/<!DOCTYPE[^>]*>/gi, "")
      .replace(/<\/?(?:html|head|body)\b[^>]*>/gi, "")
      .replace(/(<style\b[^>]*>[\s\S]*?<\/style>)/gi, (m) =>
        m.replace(/\bbody\b/g, ".studio-html-body, #dom-stage")
      );
  }

  // If standalone <svg> root without explicit width/height, ensure it fills W×H
  if (/^<svg\b/i.test(html.trim())) {
    html = html.replace(/^<svg\b([^>]*?)>/i, (full, attrs) => {
      let nextAttrs = attrs;
      if (!/\bwidth\s*=/i.test(nextAttrs)) nextAttrs += ` width="${W}"`;
      if (!/\bheight\s*=/i.test(nextAttrs)) nextAttrs += ` height="${H}"`;
      return `<svg${nextAttrs}>`;
    });
  }

  const classMatch = bodyAttrs.match(/\bclass\s*=\s*["']([^"']*)["']/i);
  const extraClass = classMatch ? " " + classMatch[1] : "";

  return `<div class="studio-html-body${extraClass}" style="width:${W}px;height:${H}px;overflow:hidden;margin:0;padding:0;position:relative;box-sizing:border-box;${bodyStyleExtra}">${html}</div>`;
}

function executeHtmlSandboxToDom(domStage, message, W, H, frameFloat, fps) {
  if (!domStage) throw new Error("DOM stage container (#dom-stage) tidak tersedia.");
  const raw = sanitizeUserSourceJS(message.sourceBody || "");
  const cleanHtml = raw.replace(/\/\*\s*<studio-meta>[\s\S]*?<\/studio-meta>\s*\*\//gi, "").trim();

  if (!/<[a-zA-Z!][\s\S]*>/.test(cleanHtml)) {
    throw new Error(
      "Mode HTML/CSS/SVG aktif namun kode tidak memiliki elemen HTML atau SVG (<div...>, <svg...>, <style...>). " +
      "Ubah Engine Mode ke Auto (Studio) untuk menjalankan skrip Studio JS."
    );
  }

  domStage.style.width = `${W}px`;
  domStage.style.height = `${H}px`;
  domStage.style.display = "block";
  domStage.style.overflow = "hidden";

  if (__omniHtmlCache.source !== cleanHtml || __omniHtmlCache.w !== W || __omniHtmlCache.h !== H || !__omniHtmlCache.mounted) {
    if (typeof window !== "undefined") {
      window.onStudioFrame = null;
      if (window.TimeVirtualizer) {
        window.TimeVirtualizer.resetQueues();
        window.TimeVirtualizer.installHooks();
      }
    }
    domStage.innerHTML = normalizeHtmlSandboxDocument(cleanHtml, W, H);

    // Execute any inline <script> tags inside domStage with virtual timers bound
    const scripts = domStage.querySelectorAll("script");
    const vTimers = typeof window !== "undefined" && window.TimeVirtualizer
      ? window.TimeVirtualizer.createVirtualTimerAPI()
      : null;

    for (let i = 0; i < scripts.length; i++) {
      const scText = scripts[i].textContent || "";
      if (!scText.trim()) continue;
      const fn = new Function(
        "stage",
        "P",
        "W",
        "H",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        scText
      );
      fn(
        domStage,
        Object.freeze(message.props || {}),
        W,
        H,
        vTimers ? vTimers.requestAnimationFrame : requestAnimationFrame,
        vTimers ? vTimers.cancelAnimationFrame : cancelAnimationFrame,
        vTimers ? vTimers.setTimeout : setTimeout,
        vTimers ? vTimers.clearTimeout : clearTimeout,
        vTimers ? vTimers.setInterval : setInterval,
        vTimers ? vTimers.clearInterval : clearInterval
      );
    }

    __omniHtmlCache.source = cleanHtml;
    __omniHtmlCache.w = W;
    __omniHtmlCache.h = H;
    __omniHtmlCache.mounted = true;
  }

  // Expose frame-level custom hook if user HTML defined window.onStudioFrame(frame, fps, t, P)
  if (typeof window !== "undefined" && typeof window.onStudioFrame === "function") {
    window.onStudioFrame(frameFloat, fps, frameFloat / Math.max(1, fps), message.props || {});
  }

  if (typeof window !== "undefined" && window.TailwindOffline) {
    window.TailwindOffline.refresh(domStage);
  }
  if (typeof window !== "undefined" && window.TimeVirtualizer) {
    window.TimeVirtualizer.seekToFrame(frameFloat, fps, domStage);
  }
}

function computeCanonicalLogicalDims(W, H) {
  const wNum = Math.max(2, Number(W || 1080));
  const hNum = Math.max(2, Number(H || 1920));
  const shortEdge = Math.min(wNum, hNum);
  // If already >= 1080 on short edge (e.g., 1080p or 4K), keep exact W x H
  if (shortEdge >= 1080) {
    return { logicalW: Math.round(wNum), logicalH: Math.round(hNum) };
  }
  const scale = 1080 / shortEdge;
  return {
    logicalW: Math.round(wNum * scale),
    logicalH: Math.round(hNum * scale)
  };
}

/**
 * Deterministic DOM-to-Canvas SVG ForeignObject / Direct SVG & Canvas Rasterizer (v8.0)
 * Supports canonical 1080p logical DOM dimensions (`logicalW` x `logicalH`) scaled onto (`W` x `H`),
 * awaits `<Img>` decode promises via `window.__REMOTION_AWAIT_DECODES__`, strips `<script>` tags before
 * XMLSerializer, and converts nested Three.js/2D `<canvas>` elements to data-URL `<img>` snapshots.
 */
async function rasterizeDomStageToCanvas(domStage, targetCanvas, targetCtx, W, H, optLogicalW, optLogicalH) {
  if (!domStage || !targetCanvas || !targetCtx) return false;
  if (targetCanvas.width !== W || targetCanvas.height !== H) {
    targetCanvas.width = W;
    targetCanvas.height = H;
  }
  const domW = Math.max(2, Number(optLogicalW || parseInt(domStage.style.width, 10) || W));
  const domH = Math.max(2, Number(optLogicalH || parseInt(domStage.style.height, 10) || H));

  // Wait for fonts & any decoded <img> / Remotion <Img> inside domStage
  try {
    if (typeof window !== "undefined" && typeof window.__REMOTION_AWAIT_DECODES__ === "function") {
      await window.__REMOTION_AWAIT_DECODES__(180);
    }
    if (typeof document !== "undefined" && document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const imgs = domStage.querySelectorAll("img");
    for (let i = 0; i < imgs.length; i++) {
      if (imgs[i].decode) {
        try { await imgs[i].decode(); } catch (_) {}
      }
    }
  } catch (_) {}

  // Collect inline styles (<style id="studio-tailwind-jit"> + any <style> inside domStage)
  let cssText = `
    * { box-sizing: border-box; -webkit-font-smoothing: antialiased; }
    body, html, .studio-html-body { margin: 0; padding: 0; font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
  `;
  if (typeof document !== "undefined") {
    const jitEl = document.getElementById("studio-tailwind-jit");
    if (jitEl) cssText += "\n" + (jitEl.textContent || "");
  }

  // Clone and sanitize DOM before XML serialization
  const clone = domStage.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  clone.style.transform = "none";
  clone.style.width = `${domW}px`;
  clone.style.height = `${domH}px`;

  // CRITICAL FIX: Remove all <script> tags from clone so XMLSerializer/Chromium SVG loader never fails
  const cloneScripts = clone.querySelectorAll("script");
  for (let i = 0; i < cloneScripts.length; i++) {
    if (cloneScripts[i].parentNode) {
      cloneScripts[i].parentNode.removeChild(cloneScripts[i]);
    }
  }

  // Convert any live <canvas> elements (e.g., Three.js WebGL or 2D Canvas inside React) into <img> snapshots in the clone
  const liveCanvases = domStage.querySelectorAll("canvas");
  const cloneCanvases = clone.querySelectorAll("canvas");
  for (let i = 0; i < liveCanvases.length && i < cloneCanvases.length; i++) {
    try {
      const snapImg = document.createElement("img");
      snapImg.src = liveCanvases[i].toDataURL("image/png");
      snapImg.style.cssText = cloneCanvases[i].style.cssText;
      if (!snapImg.style.width) snapImg.style.width = `${liveCanvases[i].width || domW}px`;
      if (!snapImg.style.height) snapImg.style.height = `${liveCanvases[i].height || domH}px`;
      snapImg.width = liveCanvases[i].width || domW;
      snapImg.height = liveCanvases[i].height || domH;
      if (cloneCanvases[i].parentNode) {
        cloneCanvases[i].parentNode.replaceChild(snapImg, cloneCanvases[i]);
      }
    } catch (_) {}
  }

  const serializer = typeof XMLSerializer !== "undefined" ? new XMLSerializer() : null;
  if (!serializer) return false;

  const xhtml = serializer.serializeToString(clone);
  const svgXml = `<svg xmlns="http://www.w3.org/2000/svg" width="${domW}" height="${domH}" viewBox="0 0 ${domW} ${domH}">
    <style>${cssText.replace(/<\/style>/gi, "")}</style>
    <foreignObject x="0" y="0" width="${domW}" height="${domH}">${xhtml}</foreignObject>
  </svg>`;

  const dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgXml);
  const loaded = await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      targetCtx.clearRect(0, 0, W, H);
      targetCtx.imageSmoothingEnabled = true;
      targetCtx.imageSmoothingQuality = "high";
      targetCtx.drawImage(img, 0, 0, W, H);
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = dataUrl;
  });

  if (loaded) return true;

  // Fallback: If foreignObject fails and domStage contains a standalone <svg> or <canvas>, draw it directly
  const directCanvas = domStage.querySelector("canvas");
  if (directCanvas && directCanvas.width > 0 && directCanvas.height > 0) {
    targetCtx.clearRect(0, 0, W, H);
    targetCtx.drawImage(directCanvas, 0, 0, W, H);
    return true;
  }
  const directSvg = domStage.querySelector("svg");
  if (directSvg) {
    const svgClone = directSvg.cloneNode(true);
    svgClone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    if (!svgClone.getAttribute("width")) svgClone.setAttribute("width", String(domW));
    if (!svgClone.getAttribute("height")) svgClone.setAttribute("height", String(domH));
    const rawSvg = serializer.serializeToString(svgClone);
    const fallbackUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(rawSvg);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        targetCtx.clearRect(0, 0, W, H);
        targetCtx.drawImage(img, 0, 0, W, H);
        resolve(true);
      };
      img.onerror = () => resolve(false);
      img.src = fallbackUrl;
    });
  }
  return false;
}

