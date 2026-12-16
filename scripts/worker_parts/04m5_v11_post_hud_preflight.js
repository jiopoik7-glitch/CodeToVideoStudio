// =======================================================
// CODETOVIDEO STUDIO v11.0.0 — POST-PROCESSING, SAFE-ZONE HUD
// & 6-STAGE ISOLATED PRE-FLIGHT DIAGNOSTICS ENGINE
// - sc.post.configure(options): Single ACES Filmic, selective
//   downsampled bloom, ordered Bayer 4x4 RGB-only dithering.
// - sc.hud: getSafeZone, title, subtitle with avoidRects collision
//   avoidance and strict Canvas 2D state isolation.
// - runV11PreFlight(message): 6-stage side-effect-isolated check
//   with differentiated anti-blanking & anti-overexposure.
// =======================================================

const V11_POST_DEFAULT_CONFIG = Object.freeze({
  enabled: false,
  toneMapping: "none", // "none" | "aces"
  exposure: 1.0,
  dither: false,
  bloom: Object.freeze({
    enabled: false,
    threshold: 0.85,
    strength: 0.45,
    radius: 1.0
  })
});

function createV11PostState() {
  return {
    optedIn: false,
    toneMapping: "none",
    exposure: 1.0,
    dither: false,
    bloom: {
      enabled: false,
      threshold: 0.85,
      strength: 0.45,
      radius: 1.0
    }
  };
}

function cloneFrozenPostConfig(st) {
  return Object.freeze({
    enabled: !!st.optedIn,
    toneMapping: st.toneMapping,
    exposure: st.exposure,
    dither: !!st.dither,
    bloom: Object.freeze({
      enabled: !!st.bloom.enabled,
      threshold: st.bloom.threshold,
      strength: st.bloom.strength,
      radius: st.bloom.radius
    })
  });
}

function validateAndMergeV11PostConfig(currentState, options) {
  if (options === undefined || options === null) {
    return cloneFrozenPostConfig(currentState);
  }
  if (typeof options !== "object" || Array.isArray(options)) {
    const err = new Error("[E_POST_INVALID_CONFIG] sc.post.configure(options) requires an options object.");
    err.code = "E_POST_INVALID_CONFIG";
    throw err;
  }

  let nextTone = currentState.toneMapping;
  if (options.toneMapping !== undefined) {
    const tm = String(options.toneMapping).toLowerCase().trim();
    if (tm !== "none" && tm !== "aces") {
      const err = new Error(`[E_POST_INVALID_CONFIG] Unsupported toneMapping '${options.toneMapping}'. Expected 'none' or 'aces'.`);
      err.code = "E_POST_INVALID_CONFIG";
      throw err;
    }
    nextTone = tm;
  }

  let nextExposure = currentState.exposure;
  if (options.exposure !== undefined) {
    const ex = Number(options.exposure);
    if (!Number.isFinite(ex) || ex <= 0 || ex > 8.0) {
      const err = new Error(`[E_POST_INVALID_CONFIG] Invalid exposure '${options.exposure}'. Expected finite number in (0, 8].`);
      err.code = "E_POST_INVALID_CONFIG";
      throw err;
    }
    nextExposure = ex;
  }

  let nextDither = currentState.dither;
  if (options.dither !== undefined) {
    if (typeof options.dither !== "boolean") {
      const err = new Error("[E_POST_INVALID_CONFIG] 'dither' must be a boolean.");
      err.code = "E_POST_INVALID_CONFIG";
      throw err;
    }
    nextDither = options.dither;
  }

  const nextBloom = {
    enabled: currentState.bloom.enabled,
    threshold: currentState.bloom.threshold,
    strength: currentState.bloom.strength,
    radius: currentState.bloom.radius
  };

  if (options.bloom !== undefined) {
    if (typeof options.bloom === "boolean") {
      nextBloom.enabled = options.bloom;
    } else if (options.bloom && typeof options.bloom === "object" && !Array.isArray(options.bloom)) {
      if (options.bloom.enabled !== undefined) {
        if (typeof options.bloom.enabled !== "boolean") {
          const err = new Error("[E_POST_INVALID_CONFIG] 'bloom.enabled' must be a boolean.");
          err.code = "E_POST_INVALID_CONFIG";
          throw err;
        }
        nextBloom.enabled = options.bloom.enabled;
      }
      if (options.bloom.threshold !== undefined) {
        const th = Number(options.bloom.threshold);
        if (!Number.isFinite(th) || th < 0 || th > 10) {
          const err = new Error("[E_POST_INVALID_CONFIG] 'bloom.threshold' must be finite in [0, 10].");
          err.code = "E_POST_INVALID_CONFIG";
          throw err;
        }
        nextBloom.threshold = th;
      }
      if (options.bloom.strength !== undefined) {
        const str = Number(options.bloom.strength);
        if (!Number.isFinite(str) || str < 0 || str > 5) {
          const err = new Error("[E_POST_INVALID_CONFIG] 'bloom.strength' must be finite in [0, 5].");
          err.code = "E_POST_INVALID_CONFIG";
          throw err;
        }
        nextBloom.strength = str;
      }
      if (options.bloom.radius !== undefined) {
        const rad = Number(options.bloom.radius);
        if (!Number.isFinite(rad) || rad < 0.1 || rad > 8) {
          const err = new Error("[E_POST_INVALID_CONFIG] 'bloom.radius' must be finite in [0.1, 8].");
          err.code = "E_POST_INVALID_CONFIG";
          throw err;
        }
        nextBloom.radius = rad;
      }
    } else {
      const err = new Error("[E_POST_INVALID_CONFIG] 'bloom' must be a boolean or config object.");
      err.code = "E_POST_INVALID_CONFIG";
      throw err;
    }
  }

  currentState.toneMapping = nextTone;
  currentState.exposure = nextExposure;
  currentState.dither = nextDither;
  currentState.bloom = nextBloom;
  currentState.optedIn = nextTone !== "none" || nextDither || nextBloom.enabled;
  return cloneFrozenPostConfig(currentState);
}

// Reusable WebGL2/Three.js Post-Processing Pipeline (Strictly upstream of Canvas 2D compositor)
let __v11PostPipeline = null;

const V11_POST_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const V11_POST_BRIGHT_FRAG = `
precision highp float;
uniform sampler2D tDiffuse;
uniform float uThreshold;
varying vec2 vUv;

void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  float knee = max(0.05, uThreshold * 0.25);
  float soft = clamp((luma - uThreshold + knee) / (2.0 * knee), 0.0, 1.0);
  float contrib = max(luma - uThreshold, 0.0) + soft * soft * knee;
  float scale = contrib / max(luma, 0.0001);
  gl_FragColor = vec4(c.rgb * clamp(scale, 0.0, 4.0), c.a);
}
`;

const V11_POST_BLUR_FRAG = `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec2 uDirection;
uniform vec2 uTexelSize;
uniform float uRadius;
varying vec2 vUv;

void main() {
  vec2 stepUv = uDirection * uTexelSize * uRadius;
  vec4 sum = texture2D(tDiffuse, vUv) * 0.227027;
  sum += texture2D(tDiffuse, vUv + stepUv * 1.384615) * 0.316216;
  sum += texture2D(tDiffuse, vUv - stepUv * 1.384615) * 0.316216;
  sum += texture2D(tDiffuse, vUv + stepUv * 3.230769) * 0.070270;
  sum += texture2D(tDiffuse, vUv - stepUv * 3.230769) * 0.070270;
  gl_FragColor = sum;
}
`;

const V11_POST_COMPOSITE_FRAG = `
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform int uToneMapping; // 0 = none, 1 = aces
uniform float uExposure;
uniform float uBloomEnabled;
uniform float uBloomStrength;
uniform float uDitherEnabled;
varying vec2 vUv;

// Narkowicz 2015 ACES Filmic fitted curve (single authoritative pass)
vec3 acesFilmic(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Ordered Bayer 4x4 quantization dither in [-0.5/255, +0.5/255], RGB-only
float bayer4x4(vec2 fragCoord) {
  int x = int(mod(floor(fragCoord.x), 4.0));
  int y = int(mod(floor(fragCoord.y), 4.0));
  int idx = y * 4 + x;
  float m = 0.0;
  if (idx == 0) m = 0.0;
  else if (idx == 1) m = 8.0;
  else if (idx == 2) m = 2.0;
  else if (idx == 3) m = 10.0;
  else if (idx == 4) m = 12.0;
  else if (idx == 5) m = 4.0;
  else if (idx == 6) m = 14.0;
  else if (idx == 7) m = 6.0;
  else if (idx == 8) m = 3.0;
  else if (idx == 9) m = 11.0;
  else if (idx == 10) m = 1.0;
  else if (idx == 11) m = 9.0;
  else if (idx == 12) m = 15.0;
  else if (idx == 13) m = 7.0;
  else if (idx == 14) m = 13.0;
  else m = 5.0;
  return ((m + 0.5) / 16.0 - 0.5) / 255.0;
}

void main() {
  vec4 base = texture2D(tScene, vUv);
  vec3 col = base.rgb;
  if (uBloomEnabled > 0.5) {
    vec3 bloomCol = texture2D(tBloom, vUv).rgb;
    col += bloomCol * uBloomStrength;
  }
  col *= uExposure;
  if (uToneMapping == 1) {
    col = acesFilmic(max(col, vec3(0.0)));
  } else {
    col = clamp(col, 0.0, 1.0);
  }
  if (uDitherEnabled > 0.5) {
    float d = bayer4x4(gl_FragCoord.xy);
    col = clamp(col + vec3(d), 0.0, 1.0);
  }
  // Preserve alpha strictly unmodified by dither/tone-mapping
  gl_FragColor = vec4(col, base.a);
}
`;

function disposeV11PostResources() {
  if (!__v11PostPipeline) return;
  const p = __v11PostPipeline;
  __v11PostPipeline = null;
  try { if (p.sceneTarget) p.sceneTarget.dispose(); } catch (_) {}
  try { if (p.brightTarget) p.brightTarget.dispose(); } catch (_) {}
  try { if (p.blurTempTarget) p.blurTempTarget.dispose(); } catch (_) {}
  try { if (p.bloomTarget) p.bloomTarget.dispose(); } catch (_) {}
  try { if (p.quadGeo) p.quadGeo.dispose(); } catch (_) {}
  try { if (p.brightMat) p.brightMat.dispose(); } catch (_) {}
  try { if (p.blurMat) p.blurMat.dispose(); } catch (_) {}
  try { if (p.compositeMat) p.compositeMat.dispose(); } catch (_) {}
}

function ensureV11PostPipeline(renderer, W, H) {
  if (typeof THREE === "undefined" || !renderer) return null;
  const epoch = typeof getV11RendererContextEpoch === "function" ? getV11RendererContextEpoch() : 0;
  const bw = Math.max(2, Math.floor(W * 0.5));
  const bh = Math.max(2, Math.floor(H * 0.5));

  if (
    __v11PostPipeline &&
    __v11PostPipeline.epoch === epoch &&
    __v11PostPipeline.width === W &&
    __v11PostPipeline.height === H
  ) {
    return __v11PostPipeline;
  }

  disposeV11PostResources();

  // Detect half-float render target support cleanly; fall back to UnsignedByte LDR honestly
  let targetType = THREE.UnsignedByteType;
  let hdrTargetAvailable = false;
  try {
    const gl = renderer.getContext ? renderer.getContext() : null;
    if (gl && renderer.capabilities && renderer.capabilities.isWebGL2) {
      const hasColorBufFloat = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
      if (hasColorBufFloat && THREE.HalfFloatType !== undefined) {
        targetType = THREE.HalfFloatType;
        hdrTargetAvailable = true;
      }
    }
  } catch (_) {}

  const rtOpts = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: targetType,
    depthBuffer: true,
    stencilBuffer: false
  };
  const rtNoDepth = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: targetType,
    depthBuffer: false,
    stencilBuffer: false
  };

  const sceneTarget = new THREE.WebGLRenderTarget(W, H, rtOpts);
  const brightTarget = new THREE.WebGLRenderTarget(bw, bh, rtNoDepth);
  const blurTempTarget = new THREE.WebGLRenderTarget(bw, bh, rtNoDepth);
  const bloomTarget = new THREE.WebGLRenderTarget(bw, bh, rtNoDepth);

  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const brightMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uThreshold: { value: 0.85 }
    },
    vertexShader: V11_POST_VERT,
    fragmentShader: V11_POST_BRIGHT_FRAG,
    depthTest: false,
    depthWrite: false
  });
  const blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uDirection: { value: new THREE.Vector2(1, 0) },
      uTexelSize: { value: new THREE.Vector2(1 / bw, 1 / bh) },
      uRadius: { value: 1.0 }
    },
    vertexShader: V11_POST_VERT,
    fragmentShader: V11_POST_BLUR_FRAG,
    depthTest: false,
    depthWrite: false
  });
  const compositeMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tBloom: { value: null },
      uToneMapping: { value: 0 },
      uExposure: { value: 1.0 },
      uBloomEnabled: { value: 0.0 },
      uBloomStrength: { value: 0.45 },
      uDitherEnabled: { value: 0.0 }
    },
    vertexShader: V11_POST_VERT,
    fragmentShader: V11_POST_COMPOSITE_FRAG,
    depthTest: false,
    depthWrite: false
  });

  const quadMesh = new THREE.Mesh(quadGeo, compositeMat);
  const quadScene = new THREE.Scene();
  quadScene.add(quadMesh);

  __v11PostPipeline = {
    epoch,
    width: W,
    height: H,
    bloomWidth: bw,
    bloomHeight: bh,
    hdrTargetAvailable,
    ldrFallbackActive: !hdrTargetAvailable,
    sceneTarget,
    brightTarget,
    blurTempTarget,
    bloomTarget,
    quadGeo,
    quadCam,
    quadMesh,
    quadScene,
    brightMat,
    blurMat,
    compositeMat
  };
  return __v11PostPipeline;
}

/**
 * Executes single-pass ACES Filmic, selective bloom, and Bayer 4x4 RGB dithering
 * inside Three.js WebGLRenderTargets upstream of Canvas 2D readback.
 */
function renderV11PostProcess(renderer, scene, camera, povScene, povCamera, W, H, transparentBg, postCfg) {
  if (!renderer || typeof renderer.setRenderTarget !== "function") return false;
  const pipe = ensureV11PostPipeline(renderer, W, H);
  if (!pipe) return false;

  const prevToneMapping = renderer.toneMapping;
  const prevRenderTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null;
  const prevAutoClear = renderer.autoClear;

  try {
    // CRITICAL: Prevent double ACES tone mapping — disable renderer toneMapping during offscreen capture
    renderer.toneMapping = THREE.NoToneMapping;

    // 1. Render 3D scene (+ optional POV pass) into sceneTarget
    renderer.setRenderTarget(pipe.sceneTarget);
    renderer.setClearColor(0x000000, transparentBg ? 0 : 1);
    renderer.autoClear = true;
    renderer.render(scene, camera);

    if (povScene && povCamera) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(povScene, povCamera);
      renderer.autoClear = true;
    }

    // 2. Selective Bloom (bright-pass -> horizontal blur -> vertical blur)
    const bloomOn = !!(postCfg.bloom && postCfg.bloom.enabled && postCfg.bloom.strength > 0.0001);
    if (bloomOn) {
      pipe.brightMat.uniforms.tDiffuse.value = pipe.sceneTarget.texture;
      pipe.brightMat.uniforms.uThreshold.value = postCfg.bloom.threshold;
      pipe.quadMesh.material = pipe.brightMat;
      renderer.setRenderTarget(pipe.brightTarget);
      renderer.render(pipe.quadScene, pipe.quadCam);

      pipe.blurMat.uniforms.tDiffuse.value = pipe.brightTarget.texture;
      pipe.blurMat.uniforms.uDirection.value.set(1, 0);
      pipe.blurMat.uniforms.uTexelSize.value.set(1 / pipe.bloomWidth, 1 / pipe.bloomHeight);
      pipe.blurMat.uniforms.uRadius.value = postCfg.bloom.radius;
      pipe.quadMesh.material = pipe.blurMat;
      renderer.setRenderTarget(pipe.blurTempTarget);
      renderer.render(pipe.quadScene, pipe.quadCam);

      pipe.blurMat.uniforms.tDiffuse.value = pipe.blurTempTarget.texture;
      pipe.blurMat.uniforms.uDirection.value.set(0, 1);
      pipe.quadMesh.material = pipe.blurMat;
      renderer.setRenderTarget(pipe.bloomTarget);
      renderer.render(pipe.quadScene, pipe.quadCam);
    }

    // 3. Final composite pass onto renderer default framebuffer (single ACES + bloom + Bayer dither)
    pipe.compositeMat.uniforms.tScene.value = pipe.sceneTarget.texture;
    pipe.compositeMat.uniforms.tBloom.value = pipe.bloomTarget.texture;
    pipe.compositeMat.uniforms.uToneMapping.value = postCfg.toneMapping === "aces" ? 1 : 0;
    pipe.compositeMat.uniforms.uExposure.value = postCfg.exposure;
    pipe.compositeMat.uniforms.uBloomEnabled.value = bloomOn ? 1.0 : 0.0;
    pipe.compositeMat.uniforms.uBloomStrength.value = bloomOn ? postCfg.bloom.strength : 0.0;
    pipe.compositeMat.uniforms.uDitherEnabled.value = postCfg.dither ? 1.0 : 0.0;

    pipe.quadMesh.material = pipe.compositeMat;
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, transparentBg ? 0 : 1);
    renderer.autoClear = true;
    renderer.render(pipe.quadScene, pipe.quadCam);
    return true;
  } finally {
    try { renderer.setRenderTarget(prevRenderTarget); } catch (_) {}
    renderer.toneMapping = prevToneMapping;
    renderer.autoClear = prevAutoClear;
  }
}

// =======================================================
// sc.hud — Safe-Zone Typography, Subtitles & Collision Avoidance
// =======================================================

const V11_HUD_SAFE_ZONES = Object.freeze({
  "9:16": Object.freeze({ left: 0.08, top: 0.14, right: 0.86, bottom: 0.78 }),
  "16:9": Object.freeze({ left: 0.06, top: 0.08, right: 0.94, bottom: 0.88 }),
  "1:1": Object.freeze({ left: 0.08, top: 0.09, right: 0.92, bottom: 0.86 }),
  "4:5": Object.freeze({ left: 0.08, top: 0.11, right: 0.90, bottom: 0.82 })
});

function resolveAspectSafeZoneSpec(aspectRatio, width, height) {
  let key = null;
  let numericRatio = null;

  if (typeof aspectRatio === "string") {
    const trimmed = aspectRatio.trim();
    if (V11_HUD_SAFE_ZONES[trimmed]) {
      key = trimmed;
    } else if (trimmed.includes(":")) {
      const parts = trimmed.split(":");
      const a = Number(parts[0]);
      const b = Number(parts[1]);
      if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0) {
        numericRatio = a / b;
      }
    } else if (Number.isFinite(Number(trimmed)) && Number(trimmed) > 0) {
      numericRatio = Number(trimmed);
    }
  } else if (typeof aspectRatio === "number" && Number.isFinite(aspectRatio) && aspectRatio > 0) {
    numericRatio = aspectRatio;
  } else if (Number.isFinite(Number(width)) && Number.isFinite(Number(height)) && Number(width) > 0 && Number(height) > 0) {
    numericRatio = Number(width) / Number(height);
  }

  if (!key) {
    if (numericRatio === null) {
      key = "9:16";
    } else if (numericRatio < 0.68) {
      key = "9:16";
    } else if (numericRatio < 0.90) {
      key = "4:5";
    } else if (numericRatio < 1.18) {
      key = "1:1";
    } else {
      key = "16:9";
    }
  }

  const base = V11_HUD_SAFE_ZONES[key];
  const safeWidth = Number((base.right - base.left).toFixed(6));
  const safeHeight = Number((base.bottom - base.top).toFixed(6));
  const cx = Number(((base.left + base.right) * 0.5).toFixed(6));
  const cy = Number(((base.top + base.bottom) * 0.5).toFixed(6));

  const wPx = Number(width);
  const hPx = Number(height);
  const hasPx = Number.isFinite(wPx) && Number.isFinite(hPx) && wPx > 0 && hPx > 0;
  const px = hasPx
    ? Object.freeze({
        x: Math.round(base.left * wPx),
        y: Math.round(base.top * hPx),
        left: Math.round(base.left * wPx),
        top: Math.round(base.top * hPx),
        right: Math.round(base.right * wPx),
        bottom: Math.round(base.bottom * hPx),
        width: Math.round(safeWidth * wPx),
        height: Math.round(safeHeight * hPx),
        cx: Math.round(cx * wPx),
        cy: Math.round(cy * hPx)
      })
    : null;

  return Object.freeze({
    aspectRatio: key,
    left: base.left,
    top: base.top,
    right: base.right,
    bottom: base.bottom,
    width: safeWidth,
    height: safeHeight,
    safeWidth,
    safeHeight,
    cx,
    cy,
    px
  });
}

function normalizeAvoidRects(avoidRects) {
  if (!Array.isArray(avoidRects)) return [];
  const out = [];
  for (let i = 0; i < avoidRects.length; i++) {
    const r = avoidRects[i];
    if (!r || typeof r !== "object") continue;
    let x = Number(r.x ?? r.left);
    let y = Number(r.y ?? r.top);
    let w = r.width !== undefined ? Number(r.width) : (r.w !== undefined ? Number(r.w) : (Number(r.right) - x));
    let h = r.height !== undefined ? Number(r.height) : (r.h !== undefined ? Number(r.h) : (Number(r.bottom) - y));
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      out.push({ x, y, width: w, height: h });
    }
  }
  return out;
}

function rectsOverlapArea(a, b) {
  const ox = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return ox * oy;
}

function wrapHudLines(ctx, text, maxWidth, maxLines) {
  const raw = String(text ?? "").trim();
  if (!raw) return [];
  const paragraphs = raw.split(/\r?\n/);
  const lines = [];
  const measure = (s) => {
    if (ctx && typeof ctx.measureText === "function") {
      const m = ctx.measureText(s);
      if (m && Number.isFinite(m.width)) return m.width;
    }
    return s.length * 14;
  };

  for (let p = 0; p < paragraphs.length; p++) {
    const words = paragraphs[p].trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = current + " " + words[i];
      if (measure(candidate) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (maxLines && lines.length >= maxLines) break;
      }
    }
    if (!maxLines || lines.length < maxLines) {
      lines.push(current);
    }
    if (maxLines && lines.length >= maxLines) break;
  }
  return maxLines ? lines.slice(0, maxLines) : lines;
}

function computeAnchoredHudBox(anchor, safePx, blockW, blockH, padX, padY) {
  const boxW = Math.min(safePx.width, blockW + padX * 2);
  const boxH = blockH + padY * 2;
  let x = safePx.cx - boxW * 0.5;
  let y = safePx.top;
  let textAlign = "center";

  switch (anchor) {
    case "top-left":
      x = safePx.left;
      y = safePx.top;
      textAlign = "left";
      break;
    case "bottom-left":
      x = safePx.left;
      y = safePx.bottom - boxH;
      textAlign = "left";
      break;
    case "center":
      x = safePx.cx - boxW * 0.5;
      y = safePx.cy - boxH * 0.5;
      textAlign = "center";
      break;
    case "bottom-center":
      x = safePx.cx - boxW * 0.5;
      y = safePx.bottom - boxH;
      textAlign = "center";
      break;
    case "top-center":
    default:
      x = safePx.cx - boxW * 0.5;
      y = safePx.top;
      textAlign = "center";
      break;
  }

  x = clampNum(x, safePx.left, Math.max(safePx.left, safePx.right - boxW));
  y = clampNum(y, safePx.top, Math.max(safePx.top, safePx.bottom - boxH));
  return { x, y, width: boxW, height: boxH, textAlign };
}

function renderV11HudText(ctx, text, opts, kind) {
  if (!ctx || typeof ctx.fillText !== "function") {
    throw new Error(`[E_HUD_INVALID_CTX] sc.hud.${kind} requires a valid CanvasRenderingContext2D.`);
  }
  const o = opts && typeof opts === "object" ? opts : {};
  const str = String(text ?? "").trim();
  const canvasW = Number(o.width ?? (ctx.canvas ? ctx.canvas.width : 1080)) || 1080;
  const canvasH = Number(o.height ?? (ctx.canvas ? ctx.canvas.height : 1920)) || 1920;
  const safeZone = resolveAspectSafeZoneSpec(o.aspectRatio, canvasW, canvasH);
  const safePx = safeZone.px;

  if (!str) {
    return {
      drawn: false,
      anchor: o.anchor || (kind === "title" ? "top-center" : "bottom-center"),
      bounds: { x: safePx.left, y: safePx.top, width: 0, height: 0 },
      collided: false,
      shifted: false,
      lines: [],
      safeZone
    };
  }

  const isTitle = kind === "title";
  const baseScale = Math.min(canvasW, canvasH) / 1080;
  const fontSize = Math.max(12, Math.round(Number(o.fontSize ?? (isTitle ? 58 : 34) * baseScale)));
  const fontWeight = String(o.fontWeight ?? (isTitle ? "800" : "600"));
  const fontFamily = String(o.fontFamily || "'Plus Jakarta Sans', 'Inter', sans-serif");
  const color = String(o.color || (isTitle ? "#FFFFFF" : "#F3F6FA"));
  const alpha = clampNum(Number(o.opacity ?? 1.0), 0, 1);
  const lineHeight = Math.round(fontSize * clampNum(Number(o.lineHeight ?? (isTitle ? 1.18 : 1.32)), 1.0, 2.2));
  const padX = Math.round(Number(o.paddingX ?? (isTitle ? 20 : 18) * baseScale));
  const padY = Math.round(Number(o.paddingY ?? (isTitle ? 14 : 12) * baseScale));
  const maxWidth = Math.max(40, Math.min(safePx.width - padX * 2, Number(o.maxWidth ?? (safePx.width - padX * 2))));
  const maxLines = Math.max(1, Math.min(6, Math.round(Number(o.maxLines ?? (isTitle ? 3 : 3)))));
  const legibility = String(o.legibility || "shadow").toLowerCase().trim();
  const requestedAnchor = String(o.anchor || (isTitle ? "top-center" : "bottom-center")).toLowerCase().trim();
  const avoidRects = normalizeAvoidRects(o.avoidRects);

  let result = null;
  withCanvasStateIsolated(ctx, () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.textBaseline = "top";

    const lines = wrapHudLines(ctx, str, maxWidth, maxLines);
    let maxLineW = 0;
    for (let i = 0; i < lines.length; i++) {
      const m = typeof ctx.measureText === "function" ? ctx.measureText(lines[i]) : { width: lines[i].length * fontSize * 0.55 };
      maxLineW = Math.max(maxLineW, Number(m && m.width) || 0);
    }
    const blockW = Math.min(maxWidth, maxLineW);
    const blockH = lines.length * lineHeight;

    // Candidate anchors ordered by priority for hero collision avoidance
    const fallbackOrder = isTitle
      ? ["top-center", "bottom-center", "top-left", "bottom-left", "center"]
      : ["bottom-center", "top-center", "bottom-left", "top-left", "center"];
    const candidateAnchors = [requestedAnchor].concat(fallbackOrder.filter((a) => a !== requestedAnchor));

    let chosenAnchor = requestedAnchor;
    let chosenBox = computeAnchoredHudBox(requestedAnchor, safePx, blockW, blockH, padX, padY);
    const scoreBox = (box) => {
      let overlap = 0;
      for (let i = 0; i < avoidRects.length; i++) {
        overlap += rectsOverlapArea(box, avoidRects[i]);
      }
      return overlap;
    };

    const initialOverlap = scoreBox(chosenBox);
    let bestOverlap = initialOverlap;
    let shifted = false;

    if (initialOverlap > 0) {
      for (let c = 1; c < candidateAnchors.length; c++) {
        const candAnchor = candidateAnchors[c];
        const candBox = computeAnchoredHudBox(candAnchor, safePx, blockW, blockH, padX, padY);
        const ov = scoreBox(candBox);
        if (ov < bestOverlap) {
          bestOverlap = ov;
          chosenAnchor = candAnchor;
          chosenBox = candBox;
          shifted = true;
          if (ov === 0) break;
        }
      }
    }

    // Optional manual pixel offset (clamped inside safe zone)
    if (Number.isFinite(Number(o.offsetX))) {
      chosenBox.x = clampNum(chosenBox.x + Number(o.offsetX), safePx.left, Math.max(safePx.left, safePx.right - chosenBox.width));
    }
    if (Number.isFinite(Number(o.offsetY))) {
      chosenBox.y = clampNum(chosenBox.y + Number(o.offsetY), safePx.top, Math.max(safePx.top, safePx.bottom - chosenBox.height));
    }

    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = "source-over";

    // Legibility backdrop: "scrim" (feathered gradient), "shadow" (default), or "none"
    if (legibility === "scrim") {
      const scrimPad = Math.round(14 * baseScale);
      const sx = Math.max(0, chosenBox.x - scrimPad);
      const sy = Math.max(0, chosenBox.y - scrimPad);
      const sw = Math.min(canvasW - sx, chosenBox.width + scrimPad * 2);
      const sh = Math.min(canvasH - sy, chosenBox.height + scrimPad * 2);
      const scrimAlpha = clampNum(Number(o.scrimOpacity ?? 0.56), 0.1, 0.92);
      if (typeof ctx.createLinearGradient === "function") {
        const grad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
        grad.addColorStop(0, `rgba(6, 10, 18, ${(scrimAlpha * 0.25).toFixed(3)})`);
        grad.addColorStop(0.25, `rgba(6, 10, 18, ${scrimAlpha.toFixed(3)})`);
        grad.addColorStop(0.75, `rgba(6, 10, 18, ${scrimAlpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(6, 10, 18, ${(scrimAlpha * 0.25).toFixed(3)})`);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = `rgba(6, 10, 18, ${scrimAlpha.toFixed(3)})`;
      }
      ctx.beginPath();
      const rad = Math.round(14 * baseScale);
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(sx, sy, sw, sh, rad);
      } else {
        ctx.rect(sx, sy, sw, sh);
      }
      ctx.fill();
    } else if (legibility === "shadow") {
      ctx.shadowColor = String(o.shadowColor || "rgba(0, 0, 0, 0.72)");
      ctx.shadowBlur = Math.max(2, Math.round(Number(o.shadowBlur ?? 12 * baseScale)));
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(Number(o.shadowOffsetY ?? 3 * baseScale));
    } else {
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
    }

    ctx.fillStyle = color;
    ctx.textAlign = chosenBox.textAlign;
    const textX = chosenBox.textAlign === "center"
      ? chosenBox.x + chosenBox.width * 0.5
      : chosenBox.x + padX;
    let curY = chosenBox.y + padY;

    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], textX, curY);
      curY += lineHeight;
    }

    if (typeof __studioLayerState !== "undefined") {
      if (isTitle) __studioLayerState.markHud();
      else __studioLayerState.markCaptions();
    }

    result = {
      drawn: true,
      anchor: chosenAnchor,
      bounds: {
        x: Math.round(chosenBox.x),
        y: Math.round(chosenBox.y),
        width: Math.round(chosenBox.width),
        height: Math.round(chosenBox.height)
      },
      collided: initialOverlap > 0,
      shifted,
      remainingOverlap: bestOverlap,
      lines,
      safeZone
    };
  });

  return result;
}

const V11_HUD_NAMESPACE = Object.freeze({
  getSafeZone: resolveAspectSafeZoneSpec,
  title: (ctx, text, opts) => renderV11HudText(ctx, text, opts, "title"),
  subtitle: (ctx, text, opts) => renderV11HudText(ctx, text, opts, "subtitle")
});

// =======================================================
// Top-Level v11 `sc` Controller (for 2D scripts & contract tests)
// =======================================================

function makeV11TopLevelScController() {
  const postState = createV11PostState();
  const postNamespace = Object.freeze({
    configure: (options) => validateAndMergeV11PostConfig(postState, options),
    getConfig: () => cloneFrozenPostConfig(postState)
  });

  return Object.freeze({
    version: STUDIO_RUNTIME_VERSION,
    ik: typeof V11_IK_NAMESPACE !== "undefined" ? V11_IK_NAMESPACE : null,
    rig: typeof V11_RIG_NAMESPACE !== "undefined" ? V11_RIG_NAMESPACE : null,
    scatter: typeof V11_SCATTER_NAMESPACE !== "undefined" ? V11_SCATTER_NAMESPACE : null,
    mesh: typeof V11_MESH_NAMESPACE !== "undefined" ? V11_MESH_NAMESPACE : null,
    fx: typeof V11_FX_NAMESPACE !== "undefined" ? V11_FX_NAMESPACE : null,
    cam: typeof V11_CAM_NAMESPACE !== "undefined" ? V11_CAM_NAMESPACE : null,
    post: postNamespace,
    hud: V11_HUD_NAMESPACE,
    ground: typeof V115_GROUND_NAMESPACE !== "undefined" ? V115_GROUND_NAMESPACE : null,
    mat: typeof V115_MAT_NAMESPACE !== "undefined" ? V115_MAT_NAMESPACE : null,
    light: typeof V115_LIGHT_NAMESPACE !== "undefined" ? V115_LIGHT_NAMESPACE : null,
    foliage: typeof V115_FOLIAGE_NAMESPACE !== "undefined" ? V115_FOLIAGE_NAMESPACE : null,
    cloth: typeof V115_CLOTH_NAMESPACE !== "undefined" ? V115_CLOTH_NAMESPACE : null
  });
}

// =======================================================
// 6-STAGE ISOLATED PRE-FLIGHT VALIDATION ENGINE
// Stage A: Source Integrity
// Stage B: Structural Validation
// Stage C: Shader Validation
// Stage D: Deterministic Dry-Run (Frame 0, Mid, End + Critical)
// Stage E: Graphics & Pixel Diagnostics (Differentiated Anti-Blanking & Overexposure)
// Stage F: Readiness Decision (READY / READY WITH WARNINGS / BLOCKED BY ERRORS)
// =======================================================

const V11_KNOWN_SC_NAMESPACES = Object.freeze({
  ik: new Set(["solve2Bone", "worldToLocalQuaternion"]),
  rig: new Set(["createMannequin", "createSculptedMannequin", "lockFootToGround"]),
  scatter: new Set(["distribute"]),
  mesh: new Set(["createDrapedSkirt"]),
  fx: new Set(["createGlassFractureMaterial", "createLightShaft"]),
  cam: new Set(["applyShot", "createSplineTrack", "applySpline"]),
  post: new Set(["configure", "getConfig", "preset", "getActive"]),
  hud: new Set(["getSafeZone", "title", "subtitle"]),
  ground: new Set(["createHeightfield", "createStairSurface", "heightAt", "normalAt", "snapObject", "resolveCameraClearance"]),
  mat: new Set(["createProceduralPBR", "getCacheStats", "invalidateCache"]),
  light: new Set(["createAtmosphereRig"]),
  foliage: new Set(["createGroundedMeadow"]),
  cloth: new Set(["createDeterministicRibbon"])
});

let __v11PreFlightCanvas = null;
let __v11PreFlightCtx = null;

function ensureV11PreFlightSurface(W, H) {
  if (!__v11PreFlightCanvas) {
    __v11PreFlightCanvas = makeCanvas(W, H);
    __v11PreFlightCtx = __v11PreFlightCanvas.getContext("2d", { alpha: true, willReadFrequently: true });
  }
  if (__v11PreFlightCanvas.width !== W || __v11PreFlightCanvas.height !== H) {
    __v11PreFlightCanvas.width = W;
    __v11PreFlightCanvas.height = H;
  }
  return { canvas: __v11PreFlightCanvas, ctx: __v11PreFlightCtx };
}

function parseStudioMetaBlockForPreFlight(source) {
  const m = String(source || "").match(/\/\*\s*<studio-meta>([\s\S]*?)<\/studio-meta>\s*\*\//i);
  if (!m) return { found: false, meta: null, error: null };
  try {
    const parsed = JSON.parse(m[1].trim());
    return { found: true, meta: parsed, error: null };
  } catch (err) {
    return {
      found: true,
      meta: null,
      error: `Metadata JSON dalam /*<studio-meta>*/ tidak valid: ${err.message}`
    };
  }
}

function collectPreFlightSampleFrames(totalFrames, fps, metaObj, rawSource) {
  const maxF = Math.max(0, (totalFrames | 0) - 1);
  const frameSet = new Set([0, Math.floor(maxF * 0.5), maxF]);

  // Include explicit criticalFrames from metadata
  if (metaObj && Array.isArray(metaObj.criticalFrames)) {
    for (let i = 0; i < metaObj.criticalFrames.length; i++) {
      const cf = Math.round(Number(metaObj.criticalFrames[i]));
      if (Number.isFinite(cf) && cf >= 0 && cf <= maxF) frameSet.add(cf);
    }
  }
  // Include scene boundary frames from metadata `scenes` if present
  if (metaObj && Array.isArray(metaObj.scenes)) {
    let cursorSec = 0;
    for (let i = 0; i < metaObj.scenes.length; i++) {
      const scDef = metaObj.scenes[i];
      if (!scDef || typeof scDef !== "object") continue;
      if (Number.isFinite(Number(scDef.startSec))) {
        const f = clampNum(Math.round(Number(scDef.startSec) * fps), 0, maxF);
        frameSet.add(f);
      } else if (Number.isFinite(Number(scDef.dur))) {
        const f = clampNum(Math.round(cursorSec * fps), 0, maxF);
        frameSet.add(f);
        cursorSec += Math.max(0, Number(scDef.dur));
      }
    }
  }
  // Keep dry-run bounded (max 6 frames) so mobile Pre-Flight stays fast
  return Array.from(frameSet).sort((a, b) => a - b).slice(0, 6);
}

let __studioAnalysisCanvas32 = null;
let __studioAnalysisCtx32 = null;

function ensureAnalysisSurface32() {
  if (!__studioAnalysisCanvas32) {
    __studioAnalysisCanvas32 = makeCanvas(32, 32);
    __studioAnalysisCtx32 = __studioAnalysisCanvas32.getContext("2d", { alpha: true, willReadFrequently: true });
  }
  if (__studioAnalysisCanvas32.width !== 32 || __studioAnalysisCanvas32.height !== 32) {
    __studioAnalysisCanvas32.width = 32;
    __studioAnalysisCanvas32.height = 32;
  }
  return { canvas: __studioAnalysisCanvas32, ctx: __studioAnalysisCtx32 };
}

/**
 * Phase 4.4: Single-pass controlled 32x32 downsampled readback analyzer.
 * Eliminates 100-256x getImageData(1,1) loops and computes alpha coverage,
 * spatial quadrant distribution, luma contrast/variance, and edge activity
 * for the Noir-Safe Black Frame Policy.
 */
function analyzeCanvasDownsampled32x32(ctx, W, H) {
  if (!ctx || typeof ctx.getImageData !== "function" || W < 2 || H < 2) {
    return { validBuffer: false, readbackCalls: 0 };
  }
  try {
    let imgData = null;
    const srcCanvas = ctx.canvas || null;
    const isNativeDrawableCanvas = !!(
      srcCanvas &&
      (
        (typeof HTMLCanvasElement !== "undefined" && srcCanvas instanceof HTMLCanvasElement) ||
        (typeof OffscreenCanvas !== "undefined" && srcCanvas instanceof OffscreenCanvas) ||
        srcCanvas.__supportsPixelDownsample === true
      )
    );

    if (isNativeDrawableCanvas) {
      const surf = ensureAnalysisSurface32();
      if (surf.ctx && typeof surf.ctx.drawImage === "function") {
        surf.ctx.save();
        surf.ctx.setTransform(1, 0, 0, 1, 0, 0);
        surf.ctx.clearRect(0, 0, 32, 32);
        surf.ctx.drawImage(srcCanvas, 0, 0, W, H, 0, 0, 32, 32);
        surf.ctx.restore();
        imgData = surf.ctx.getImageData(0, 0, 32, 32);
      }
    }

    if (!imgData) {
      const sw = Math.min(32, Math.max(1, W | 0));
      const sh = Math.min(32, Math.max(1, H | 0));
      imgData = ctx.getImageData(0, 0, sw, sh);
    }

    const d = imgData && imgData.data;
    const sw = Math.max(1, Number(imgData && imgData.width) || 32);
    const sh = Math.max(1, Number(imgData && imgData.height) || 32);
    if (!d || d.length < 4) return { validBuffer: false, readbackCalls: 1 };

    const total = Math.min(sw * sh, Math.floor(d.length / 4));
    let nonTransparent = 0;
    let nonBlack = 0;
    let nearWhite = 0;
    let sumLuma = 0;
    let sumLumaSq = 0;
    let minLuma = 255;
    let maxLuma = 0;
    let edgeCount = 0;
    const quadrantLit = [0, 0, 0, 0];
    const halfW = sw * 0.5;
    const halfH = sh * 0.5;

    for (let y = 0; y < sh; y++) {
      const rowOff = y * sw;
      for (let x = 0; x < sw; x++) {
        const idx = rowOff + x;
        if (idx >= total) break;
        const p = idx * 4;
        const r = d[p], g = d[p + 1], b = d[p + 2], a = d[p + 3];
        if (a >= 8) {
          nonTransparent++;
          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          sumLuma += luma;
          sumLumaSq += luma * luma;
          if (luma < minLuma) minLuma = luma;
          if (luma > maxLuma) maxLuma = luma;
          if (r > 3 || g > 3 || b > 3) {
            nonBlack++;
            const q = (y >= halfH ? 2 : 0) + (x >= halfW ? 1 : 0);
            quadrantLit[q]++;
          }
          if (r >= 250 && g >= 250 && b >= 250 && a >= 250) nearWhite++;
          if (x > 0) {
            const lp = (idx - 1) * 4;
            const prevLuma = 0.2126 * d[lp] + 0.7152 * d[lp + 1] + 0.0722 * d[lp + 2];
            if (Math.abs(luma - prevLuma) >= 2.0) edgeCount++;
          }
        }
      }
    }

    const avgLuma = total > 0 ? sumLuma / total : 0;
    const meanOpaqueLuma = nonTransparent > 0 ? sumLuma / nonTransparent : 0;
    const variance = nonTransparent > 0
      ? Math.max(0, (sumLumaSq / nonTransparent) - (meanOpaqueLuma * meanOpaqueLuma))
      : 0;
    const lumaStdDev = Math.sqrt(variance);
    const dynamicRange = nonTransparent > 0 ? Math.max(0, maxLuma - minLuma) : 0;
    const activeQuadrants = quadrantLit.filter((c) => c > 0).length;
    const spatialActivity = total > 0 ? edgeCount / total : 0;
    const nearWhiteRatio = total > 0 ? nearWhite / total : 0;
    const nonTransparentRatio = total > 0 ? nonTransparent / total : 0;
    const nonBlackRatio = total > 0 ? nonBlack / total : 0;

    return {
      validBuffer: true,
      readbackCalls: 1,
      analysisWidth: sw,
      analysisHeight: sh,
      totalSamples: total,
      nonTransparent,
      nonBlack,
      nearWhite,
      avgLuma,
      minLuma: nonTransparent > 0 ? minLuma : 0,
      maxLuma: nonTransparent > 0 ? maxLuma : 0,
      dynamicRange,
      lumaStdDev,
      activeQuadrants,
      spatialActivity,
      nearWhiteRatio,
      nonTransparentRatio,
      nonBlackRatio
    };
  } catch (_) {
    return { validBuffer: false, readbackCalls: 1 };
  }
}

/**
 * Noir-Safe Black Frame Policy:
 * Combines alpha coverage, spatial distribution, contrast/variance, scene mood,
 * and runtime diagnostics so noir/night/chiaroscuro/low-key cinema frames are
 * valid without false-positive black-frame rejection.
 */
function evaluateBlackFramePolicy(px, opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  const isDarkIntent = !!o.isDarkIntent;
  const hasRuntimeError = !!o.hasRuntimeError;
  const anyBrightFrame = !!o.anyBrightFrame;
  const frameIndex = Number(o.frame || 0);

  if (!px || !px.validBuffer || hasRuntimeError) {
    return { classification: "INVALID_BUFFER", isBlank: true, severity: "error", code: "BLOCKED_INVALID_FRAMEBUFFER" };
  }
  if (px.nonTransparentRatio === 0) {
    return { classification: "TRANSPARENT_EMPTY", isBlank: true, severity: "warning", code: "WARN_SUSPECTED_BLANK" };
  }

  // Genuine visual signal: even very low-key noir/chiaroscuro frames have contrast, edges, or lit regions
  const hasVisualSignal =
    px.nonBlackRatio >= 0.002 ||
    px.lumaStdDev >= 1.0 ||
    px.dynamicRange >= 5.0 ||
    px.spatialActivity >= 0.002 ||
    px.activeQuadrants >= 1;

  if (hasVisualSignal) {
    const isLowKey = px.avgLuma < 24 && (px.lumaStdDev >= 0.5 || px.dynamicRange >= 4 || px.nonBlackRatio > 0);
    return {
      classification: isLowKey ? "VALID_LOW_KEY_NOIR" : "VALID",
      isBlank: false,
      severity: "ok",
      code: null
    };
  }

  // Uniform solid black (0 lit pixels, 0 contrast, 0 spatial activity)
  if ((frameIndex === 0 && anyBrightFrame) || isDarkIntent) {
    return {
      classification: "INTENTIONAL_DARK_FRAME",
      isBlank: false,
      severity: "warning",
      code: "WARN_INTENTIONAL_DARK_SCENE"
    };
  }
  return {
    classification: "SOLID_BLACK_SUSPECTED",
    isBlank: true,
    severity: "warning",
    code: "WARN_SUSPECTED_BLANK"
  };
}

function analyzePreFlightFramePixels(ctx, W, H) {
  return analyzeCanvasDownsampled32x32(ctx, W, H);
}

async function runV11PreFlight(message) {
  const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  const msg = message && typeof message === "object" ? message : {};
  const rawSource = String(msg.sourceBody || "");
  const cleanSource = typeof sanitizeUserSourceJS === "function" ? sanitizeUserSourceJS(rawSource) : rawSource;

  const errors = [];
  const warnings = [];
  const stageStatus = {
    sourceIntegrity: "PASS",
    structuralValidation: "PASS",
    shaderValidation: "SKIPPED",
    deterministicDryRun: "SKIPPED",
    graphicsAndPixelDiagnostics: "SKIPPED",
    readinessDecision: "READY"
  };

  const pushError = (stage, code, messageEn, messageId, extra) => {
    errors.push(Object.assign({
      severity: "error",
      stage,
      code,
      message: messageEn,
      messageId: messageId || messageEn
    }, extra || {}));
  };
  const pushWarning = (stage, code, messageEn, messageId, extra) => {
    warnings.push(Object.assign({
      severity: "warning",
      stage,
      code,
      message: messageEn,
      messageId: messageId || messageEn
    }, extra || {}));
  };

  // --- STAGE A: Source Integrity ---
  const metaCheck = parseStudioMetaBlockForPreFlight(cleanSource);
  if (metaCheck.error) {
    stageStatus.sourceIntegrity = "FAIL";
    pushError("sourceIntegrity", "E_META_INVALID_JSON", metaCheck.error, metaCheck.error);
  }
  const mergedMeta = Object.assign({}, metaCheck.meta || {}, msg.meta || {});
  const runtimeMode = typeof detectOmniRuntimeMode === "function"
    ? detectOmniRuntimeMode(cleanSource, msg.runtimeMode)
    : "studio-v6";

  if (!cleanSource.trim()) {
    stageStatus.sourceIntegrity = "FAIL";
    pushError("sourceIntegrity", "E_EMPTY_SOURCE", "Source script is empty.", "Kode komposisi kosong.");
  }

  // Check remote CDN URLs if offline kill-switch is flagged
  const cleanNoComments = typeof stripJsCommentsForScan === "function" ? stripJsCommentsForScan(cleanSource) : cleanSource;
  if (/\b(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh)\b/i.test(cleanNoComments)) {
    pushWarning(
      "sourceIntegrity",
      "W_EXTERNAL_CDN_REFERENCE",
      "Script references an external CDN URL; offline mode cannot fetch external scripts.",
      "Skrip merujuk URL CDN eksternal; mode offline tidak dapat mengunduh pustaka eksternal."
    );
  }

  let compiledBody = null;
  if (errors.length === 0 && (runtimeMode === "studio-v6" || runtimeMode === "web-creative")) {
    try {
      compiledBody = compileUserBody(cleanSource);
    } catch (err) {
      stageStatus.sourceIntegrity = "FAIL";
      const loc = typeof extractLineColumn === "function" ? extractLineColumn(err) : { line: null, column: null };
      pushError(
        "sourceIntegrity",
        "E_SYNTAX_ERROR",
        `JavaScript syntax error: ${err.message}`,
        `Kesalahan sintaks JavaScript: ${err.message}`,
        { line: loc.line, column: loc.column }
      );
    }
  } else if (errors.length === 0 && runtimeMode === "remotion-native") {
    if (typeof window !== "undefined" && window.Sucrase && typeof window.Sucrase.transform === "function") {
      try {
        window.Sucrase.transform(cleanSource, { transforms: ["typescript", "jsx", "imports"] });
      } catch (err) {
        stageStatus.sourceIntegrity = "FAIL";
        pushError(
          "sourceIntegrity",
          "E_TSX_TRANSPILE_ERROR",
          `TSX transpile error: ${err.message}`,
          `Kesalahan transpilasi TSX: ${err.message}`
        );
      }
    }
  }

  // --- STAGE B: Structural Validation ---
  if (errors.length === 0 && (runtimeMode === "studio-v6" || runtimeMode === "web-creative")) {
    // Token-aware nondeterministic API scan (warnings only)
    const nondetMatches = cleanNoComments.match(/\b(?:Date\.now\s*\(|new\s+Date\s*\(|performance\.now\s*\()/g);
    if (nondetMatches && nondetMatches.length > 0) {
      stageStatus.structuralValidation = "WARN";
      pushWarning(
        "structuralValidation",
        "W_NONDETERMINISTIC_CLOCK",
        `Detected wall-clock API (${nondetMatches[0]}) in render script; use 't' or 'frame' for deterministic export.`,
        `Terdeteksi panggilan jam sistem (${nondetMatches[0]}); gunakan variabel 't' atau 'frame' agar ekspor tetap deterministik.`
      );
    }

    // Check unknown v11/v11.5 sc.<namespace>.<method> calls
    const scCallRe = /\bsc\.(ik|rig|scatter|mesh|fx|cam|post|hud|ground|mat|light|foliage|cloth)\.([A-Za-z_$][A-Za-z0-9_$]*)/g;
    let m;
    while ((m = scCallRe.exec(cleanNoComments)) !== null) {
      const ns = m[1];
      const method = m[2];
      const allowed = V11_KNOWN_SC_NAMESPACES[ns];
      if (allowed && !allowed.has(method)) {
        stageStatus.structuralValidation = "WARN";
        pushWarning(
          "structuralValidation",
          "W_UNKNOWN_SC_METHOD",
          `Unknown v11 API call 'sc.${ns}.${method}' is not in runtime-api-contract.json.`,
          `Pemanggilan API 'sc.${ns}.${method}' tidak terdaftar di kontrak runtime v11.`
        );
      }
    }
  }

  // --- STAGE C: Shader Validation ---
  if (errors.length === 0 && runtimeMode === "glsl-shader") {
    const shaderBody = cleanSource.replace(/\/\*\s*<studio-meta>[\s\S]*?<\/studio-meta>\s*\*\//gi, "").trim();
    const staticCheck = typeof validateGlslSource === "function"
      ? validateGlslSource(shaderBody, { isWebGL2: true, wrapperMode: true })
      : { valid: true, errors: [], warnings: [] };

    if (!staticCheck.valid) {
      stageStatus.shaderValidation = "FAIL";
      for (let i = 0; i < staticCheck.errors.length; i++) {
        const e = staticCheck.errors[i];
        pushError(
          "shaderValidation",
          e.code || "E_GLSL_STATIC",
          `Line ${e.line}: ${e.message}`,
          `Shader GLSL baris ${e.line}: ${e.message}`,
          { line: e.line, snippet: e.snippet }
        );
      }
    } else {
      stageStatus.shaderValidation = "PASS";
      for (let i = 0; i < staticCheck.warnings.length; i++) {
        const w = staticCheck.warnings[i];
        pushWarning("shaderValidation", w.code, w.message, w.message, { line: w.line });
      }
    }
  }

  // --- STAGE D & E: Isolated Deterministic Dry-Run + Graphics/Pixel Diagnostics ---
  const W = clampNum(Math.round(Number(msg.W ?? msg.width ?? 360)), 64, 720);
  const H = clampNum(Math.round(Number(msg.H ?? msg.height ?? 640)), 64, 1280);
  const fps = [24, 30, 60].includes(Number(msg.fps)) ? Number(msg.fps) : 30;
  const totalFrames = clampNum(Math.round(Number(msg.totalFrames ?? Math.round((Number(msg.durationSec ?? msg.D ?? 5) || 5) * fps))), 1, 10800);
  const D = Number(msg.D ?? msg.durationSec ?? (totalFrames / fps));
  const sampledFrames = collectPreFlightSampleFrames(totalFrames, fps, mergedMeta, cleanSource);
  const frameDiagnostics = [];

  if (errors.length === 0 && (runtimeMode === "studio-v6" || runtimeMode === "web-creative" || runtimeMode === "p5-native" || runtimeMode === "glsl-shader")) {
    stageStatus.deterministicDryRun = "PASS";
    stageStatus.graphicsAndPixelDiagnostics = "PASS";

    const { canvas: pfCanvas, ctx: pfCtx } = ensureV11PreFlightSurface(W, H);
    const isDarkIntent = /\b(noir|dark|fade|night|midnight|shadow|cinematic_dark)\b/i.test(
      String(mergedMeta.title || "") + " " + String(mergedMeta.style || "") + " " + String(mergedMeta.lightingPreset || "")
    );
    const overlayMode = msg.overlayExportMode ? String(msg.overlayExportMode).toLowerCase() : "normal";

    setV11DryRunActive(true);
    if (typeof createBaselineStudioGlobal === "function") {
      const baselineStudio = createBaselineStudioGlobal();
      if (typeof window !== "undefined" && !window.studio) window.studio = baselineStudio;
      if (typeof globalThis !== "undefined" && !globalThis.studio) globalThis.studio = baselineStudio;
    }
    try {
      const pfMsg = Object.assign({}, msg, {
        W,
        H,
        fps,
        D,
        totalFrames,
        sourceBody: cleanSource
      });

      for (let i = 0; i < sampledFrames.length; i++) {
        const f = sampledFrames[i];
        try {
          if (runtimeMode === "glsl-shader") {
            executeGlslShaderOnCanvas(pfCanvas, pfCtx, pfMsg, W, H, f, fps, D, totalFrames);
          } else if (runtimeMode === "p5-native") {
            executeP5SketchOnCanvas(pfCanvas, pfCtx, pfMsg, W, H, f, fps, D, totalFrames);
          } else if (runtimeMode === "web-creative") {
            executeWebCreativeOnCanvas(pfCanvas, pfCtx, pfMsg, W, H, f, fps, D, totalFrames, false);
          } else if (compiledBody) {
            executeSingleSampleOn(pfCanvas, pfCtx, compiledBody, pfMsg, W, H, f, fps, D, totalFrames, false);
          }
        } catch (err) {
          stageStatus.deterministicDryRun = "FAIL";
          const loc = typeof extractLineColumn === "function" ? extractLineColumn(err) : { line: null, column: null };
          pushError(
            "deterministicDryRun",
            err && err.code ? err.code : "E_DRY_RUN_EXCEPTION",
            `Runtime error at frame ${f}: ${err && err.message ? err.message : String(err)}`,
            `Kesalahan runtime pada frame ${f}: ${err && err.message ? err.message : String(err)}`,
            { frame: f, line: err.userLine || loc.line || null }
          );
          break;
        }

        // Stage E: Pixel & graphics state check on this sampled frame
        const px = analyzePreFlightFramePixels(pfCtx, W, H);
        if (!px.validBuffer) {
          stageStatus.graphicsAndPixelDiagnostics = "FAIL";
          pushError(
            "graphicsAndPixelDiagnostics",
            "BLOCKED_INVALID_FRAMEBUFFER",
            `Invalid or unreadable framebuffer at frame ${f}.`,
            `Framebuffer tidak valid atau gagal dibaca pada frame ${f}.`,
            { frame: f }
          );
          break;
        }

        // Verify Three.js camera matrix finiteness if a 3D scene was rendered
        if (typeof __threeScene !== "undefined" && __threeScene && typeof __threeRenderer !== "undefined" && __threeRenderer) {
          const gl = __threeRenderer.getContext ? __threeRenderer.getContext() : null;
          if (gl && typeof gl.checkFramebufferStatus === "function") {
            const fbStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
            if (fbStatus !== gl.FRAMEBUFFER_COMPLETE) {
              stageStatus.graphicsAndPixelDiagnostics = "FAIL";
              pushError(
                "graphicsAndPixelDiagnostics",
                "BLOCKED_INVALID_FRAMEBUFFER",
                `WebGL framebuffer incomplete (0x${fbStatus.toString(16)}) at frame ${f}.`,
                `Framebuffer WebGL tidak lengkap (0x${fbStatus.toString(16)}) pada frame ${f}.`,
                { frame: f }
              );
              break;
            }
          }
        }

        frameDiagnostics.push({
          frame: f,
          avgLuma: Number(px.avgLuma.toFixed(2)),
          lumaStdDev: Number((px.lumaStdDev || 0).toFixed(2)),
          dynamicRange: Number((px.dynamicRange || 0).toFixed(2)),
          activeQuadrants: px.activeQuadrants || 0,
          spatialActivity: Number((px.spatialActivity || 0).toFixed(4)),
          readbackCalls: px.readbackCalls || 1,
          nonTransparentRatio: Number(px.nonTransparentRatio.toFixed(4)),
          nonBlackRatio: Number(px.nonBlackRatio.toFixed(4)),
          nearWhiteRatio: Number(px.nearWhiteRatio.toFixed(4))
        });
      }
    } finally {
      setV11DryRunActive(false);
    }

    // Differentiated Anti-Blanking (Noir-Safe Black Frame Policy) & Anti-Overexposure evaluation
    if (errors.length === 0 && frameDiagnostics.length > 0 && overlayMode === "normal") {
      const anyBrightFrame = frameDiagnostics.some((fd) => fd.nonBlackRatio > 0.01);

      for (let i = 0; i < frameDiagnostics.length; i++) {
        const fd = frameDiagnostics[i];
        const verdict = evaluateBlackFramePolicy(
          Object.assign({ validBuffer: true }, fd),
          { isDarkIntent, anyBrightFrame, frame: fd.frame }
        );
        fd.blackFramePolicy = verdict.classification;

        if (verdict.code === "WARN_SUSPECTED_BLANK") {
          stageStatus.graphicsAndPixelDiagnostics = "WARN";
          const isTrans = verdict.classification === "TRANSPARENT_EMPTY";
          pushWarning(
            "graphicsAndPixelDiagnostics",
            "WARN_SUSPECTED_BLANK",
            isTrans
              ? `Frame ${fd.frame} is fully transparent (0% painted pixels).`
              : `Frame ${fd.frame} rendered solid black (0% lit pixels, 0 contrast). Check lighting, camera target, or ctx draw calls.`,
            isTrans
              ? `Frame ${fd.frame} transparan kosong (0% piksel tergambar).`
              : `Frame ${fd.frame} merender hitam polos (0% piksel terang, 0 kontras). Periksa pencahayaan, target kamera, atau gambar ke ctx.`,
            { frame: fd.frame, classification: verdict.classification }
          );
        } else if (verdict.code === "WARN_INTENTIONAL_DARK_SCENE") {
          stageStatus.graphicsAndPixelDiagnostics = "WARN";
          pushWarning(
            "graphicsAndPixelDiagnostics",
            "WARN_INTENTIONAL_DARK_SCENE",
            `Frame ${fd.frame} is uniformly dark (possible fade-in or intentional dark/noir opening).`,
            `Frame ${fd.frame} gelap penuh (kemungkinan fade-in atau adegan gelap/noir yang disengaja).`,
            { frame: fd.frame, classification: verdict.classification }
          );
        }

        // Differentiated Anti-Overexposure (>98% near-white coverage -> warning ONLY, never mutates pixels/lighting)
        if (fd.nearWhiteRatio > 0.98) {
          stageStatus.graphicsAndPixelDiagnostics = "WARN";
          pushWarning(
            "graphicsAndPixelDiagnostics",
            "WARN_OVEREXPOSURE",
            `Frame ${fd.frame} has ${(fd.nearWhiteRatio * 100).toFixed(1)}% near-white coverage (possible overexposure or intentional high-key white studio).`,
            `Frame ${fd.frame} memiliki ${(fd.nearWhiteRatio * 100).toFixed(1)}% area mendekati putih pekat (potensi overexposure atau studio high-key putih).`,
            { frame: fd.frame, nearWhiteRatio: fd.nearWhiteRatio }
          );
        }
      }
    }
  }

  // --- STAGE F: Readiness Decision ---
  const status = errors.length > 0
    ? "BLOCKED BY ERRORS"
    : warnings.length > 0
      ? "READY WITH WARNINGS"
      : "READY";
  stageStatus.readinessDecision = status;

  const allowExport = errors.length === 0;
  const summaryLabel = status === "READY"
    ? "Pre-Flight Passed • Sampled Frames Verified (0, Mid, End + Critical)"
    : status === "READY WITH WARNINGS"
      ? "Pre-Flight Passed with Warnings • Sampled Frames Verified (0, Mid, End + Critical)"
      : "Pre-Flight Blocked • Critical Errors Detected";

  const summaryLabelId = status === "READY"
    ? "Pre-Flight Lolos • Frame Sampel Terverifikasi (0, Tengah, Akhir + Kritis)"
    : status === "READY WITH WARNINGS"
      ? "Pre-Flight Lolos dengan Peringatan • Frame Sampel Terverifikasi (Ekspor Diizinkan)"
      : "Pre-Flight Diblokir • Ditemukan Kesalahan Kritis";

  const durationMs = Number(((typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt).toFixed(2));

  return {
    version: STUDIO_RUNTIME_VERSION,
    contractVersion: STUDIO_CONTRACT_VERSION,
    status,
    allowExport,
    summaryLabel,
    summaryLabelId,
    runtimeMode,
    sampledFrames,
    frameDiagnostics,
    stages: stageStatus,
    errors,
    warnings,
    durationMs
  };
}
