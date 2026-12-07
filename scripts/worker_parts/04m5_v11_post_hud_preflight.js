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
  }),
  dof: Object.freeze({
    enabled: false,
    focusDistance: 5.0,
    aperture: 0.025,
    maxBlur: 0.012
  }),
  grain: Object.freeze({
    enabled: false,
    intensity: 0.035,
    size: 1.0
  }),
  vignette: Object.freeze({
    enabled: false,
    offset: 0.95,
    darkness: 0.42
  }),
  chromaticAberration: Object.freeze({
    enabled: false,
    strength: 0.0018
  }),
  motionBlur: Object.freeze({
    enabled: false,
    samples: 3,
    shutterAngle: 180
  })
});

let __v115LastMotionBlurConfig = null;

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
    },
    dof: {
      enabled: false,
      focusDistance: 5.0,
      aperture: 0.025,
      maxBlur: 0.012
    },
    grain: {
      enabled: false,
      intensity: 0.035,
      size: 1.0
    },
    vignette: {
      enabled: false,
      offset: 0.95,
      darkness: 0.42
    },
    chromaticAberration: {
      enabled: false,
      strength: 0.0018
    },
    motionBlur: {
      enabled: false,
      samples: 3,
      shutterAngle: 180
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
    }),
    dof: Object.freeze({
      enabled: !!st.dof.enabled,
      focusDistance: st.dof.focusDistance,
      aperture: st.dof.aperture,
      maxBlur: st.dof.maxBlur
    }),
    grain: Object.freeze({
      enabled: !!st.grain.enabled,
      intensity: st.grain.intensity,
      size: st.grain.size
    }),
    vignette: Object.freeze({
      enabled: !!st.vignette.enabled,
      offset: st.vignette.offset,
      darkness: st.vignette.darkness
    }),
    chromaticAberration: Object.freeze({
      enabled: !!st.chromaticAberration.enabled,
      strength: st.chromaticAberration.strength
    }),
    motionBlur: Object.freeze({
      enabled: !!st.motionBlur.enabled,
      samples: st.motionBlur.samples,
      shutterAngle: st.motionBlur.shutterAngle
    })
  });
}

function v115ThrowPostErr(msg) {
  const err = new Error(`[E_POST_INVALID_CONFIG] ${msg}`);
  err.code = "E_POST_INVALID_CONFIG";
  throw err;
}

function v115ReadPostNum(val, min, max, label) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) {
    v115ThrowPostErr(`'${label}' must be finite in [${min}, ${max}].`);
  }
  return n;
}

function validateAndMergeV11PostConfig(currentState, options) {
  if (options === undefined || options === null) {
    return cloneFrozenPostConfig(currentState);
  }
  if (typeof options !== "object" || Array.isArray(options)) {
    v115ThrowPostErr("sc.post.configure(options) requires an options object.");
  }

  let nextTone = currentState.toneMapping;
  if (options.toneMapping !== undefined) {
    const tm = String(options.toneMapping).toLowerCase().trim();
    if (tm !== "none" && tm !== "aces") {
      v115ThrowPostErr(`Unsupported toneMapping '${options.toneMapping}'. Expected 'none' or 'aces'.`);
    }
    nextTone = tm;
  }

  let nextExposure = currentState.exposure;
  if (options.exposure !== undefined) {
    const ex = Number(options.exposure);
    if (!Number.isFinite(ex) || ex <= 0 || ex > 8.0) {
      v115ThrowPostErr(`Invalid exposure '${options.exposure}'. Expected finite number in (0, 8].`);
    }
    nextExposure = ex;
  }

  let nextDither = currentState.dither;
  if (options.dither !== undefined) {
    if (typeof options.dither !== "boolean") {
      v115ThrowPostErr("'dither' must be a boolean.");
    }
    nextDither = options.dither;
  }

  const nextBloom = Object.assign({}, currentState.bloom);
  if (options.bloom !== undefined) {
    if (typeof options.bloom === "boolean") {
      nextBloom.enabled = options.bloom;
    } else if (options.bloom && typeof options.bloom === "object" && !Array.isArray(options.bloom)) {
      if (options.bloom.enabled !== undefined) {
        if (typeof options.bloom.enabled !== "boolean") v115ThrowPostErr("'bloom.enabled' must be a boolean.");
        nextBloom.enabled = options.bloom.enabled;
      }
      if (options.bloom.threshold !== undefined) nextBloom.threshold = v115ReadPostNum(options.bloom.threshold, 0, 10, "bloom.threshold");
      if (options.bloom.strength !== undefined) nextBloom.strength = v115ReadPostNum(options.bloom.strength, 0, 5, "bloom.strength");
      if (options.bloom.radius !== undefined) nextBloom.radius = v115ReadPostNum(options.bloom.radius, 0.1, 8, "bloom.radius");
    } else {
      v115ThrowPostErr("'bloom' must be a boolean or config object.");
    }
  }

  const nextDof = Object.assign({}, currentState.dof);
  if (options.dof !== undefined) {
    if (typeof options.dof === "boolean") {
      nextDof.enabled = options.dof;
    } else if (options.dof && typeof options.dof === "object" && !Array.isArray(options.dof)) {
      if (options.dof.enabled !== undefined) {
        if (typeof options.dof.enabled !== "boolean") v115ThrowPostErr("'dof.enabled' must be a boolean.");
        nextDof.enabled = options.dof.enabled;
      }
      if (options.dof.focusDistance !== undefined) nextDof.focusDistance = v115ReadPostNum(options.dof.focusDistance, 0.1, 200, "dof.focusDistance");
      if (options.dof.aperture !== undefined) nextDof.aperture = v115ReadPostNum(options.dof.aperture, 0.001, 0.25, "dof.aperture");
      if (options.dof.maxBlur !== undefined) nextDof.maxBlur = v115ReadPostNum(options.dof.maxBlur, 0, 0.08, "dof.maxBlur");
    } else {
      v115ThrowPostErr("'dof' must be a boolean or config object.");
    }
  }

  const nextGrain = Object.assign({}, currentState.grain);
  if (options.grain !== undefined) {
    if (typeof options.grain === "boolean") {
      nextGrain.enabled = options.grain;
    } else if (options.grain && typeof options.grain === "object" && !Array.isArray(options.grain)) {
      if (options.grain.enabled !== undefined) {
        if (typeof options.grain.enabled !== "boolean") v115ThrowPostErr("'grain.enabled' must be a boolean.");
        nextGrain.enabled = options.grain.enabled;
      }
      if (options.grain.intensity !== undefined) nextGrain.intensity = v115ReadPostNum(options.grain.intensity, 0, 0.25, "grain.intensity");
      if (options.grain.size !== undefined) nextGrain.size = v115ReadPostNum(options.grain.size, 0.5, 4.0, "grain.size");
    } else {
      v115ThrowPostErr("'grain' must be a boolean or config object.");
    }
  }

  const nextVignette = Object.assign({}, currentState.vignette);
  if (options.vignette !== undefined) {
    if (typeof options.vignette === "boolean") {
      nextVignette.enabled = options.vignette;
    } else if (options.vignette && typeof options.vignette === "object" && !Array.isArray(options.vignette)) {
      if (options.vignette.enabled !== undefined) {
        if (typeof options.vignette.enabled !== "boolean") v115ThrowPostErr("'vignette.enabled' must be a boolean.");
        nextVignette.enabled = options.vignette.enabled;
      }
      if (options.vignette.offset !== undefined) nextVignette.offset = v115ReadPostNum(options.vignette.offset, 0.2, 2.0, "vignette.offset");
      if (options.vignette.darkness !== undefined) nextVignette.darkness = v115ReadPostNum(options.vignette.darkness, 0, 1.0, "vignette.darkness");
    } else {
      v115ThrowPostErr("'vignette' must be a boolean or config object.");
    }
  }

  const nextChroma = Object.assign({}, currentState.chromaticAberration);
  if (options.chromaticAberration !== undefined) {
    if (typeof options.chromaticAberration === "boolean") {
      nextChroma.enabled = options.chromaticAberration;
    } else if (options.chromaticAberration && typeof options.chromaticAberration === "object" && !Array.isArray(options.chromaticAberration)) {
      if (options.chromaticAberration.enabled !== undefined) {
        if (typeof options.chromaticAberration.enabled !== "boolean") v115ThrowPostErr("'chromaticAberration.enabled' must be a boolean.");
        nextChroma.enabled = options.chromaticAberration.enabled;
      }
      if (options.chromaticAberration.strength !== undefined) {
        nextChroma.strength = v115ReadPostNum(options.chromaticAberration.strength, 0, 0.02, "chromaticAberration.strength");
      }
    } else {
      v115ThrowPostErr("'chromaticAberration' must be a boolean or config object.");
    }
  }

  const nextMotionBlur = Object.assign({}, currentState.motionBlur);
  if (options.motionBlur !== undefined) {
    if (typeof options.motionBlur === "boolean") {
      nextMotionBlur.enabled = options.motionBlur;
    } else if (options.motionBlur && typeof options.motionBlur === "object" && !Array.isArray(options.motionBlur)) {
      if (options.motionBlur.enabled !== undefined) {
        if (typeof options.motionBlur.enabled !== "boolean") v115ThrowPostErr("'motionBlur.enabled' must be a boolean.");
        nextMotionBlur.enabled = options.motionBlur.enabled;
      }
      if (options.motionBlur.samples !== undefined) {
        nextMotionBlur.samples = Math.round(v115ReadPostNum(options.motionBlur.samples, 1, 8, "motionBlur.samples"));
      }
      if (options.motionBlur.shutterAngle !== undefined) {
        nextMotionBlur.shutterAngle = v115ReadPostNum(options.motionBlur.shutterAngle, 15, 360, "motionBlur.shutterAngle");
      }
    } else {
      v115ThrowPostErr("'motionBlur' must be a boolean or config object.");
    }
    __v115LastMotionBlurConfig = Object.assign({}, nextMotionBlur);
  }

  currentState.toneMapping = nextTone;
  currentState.exposure = nextExposure;
  currentState.dither = nextDither;
  currentState.bloom = nextBloom;
  currentState.dof = nextDof;
  currentState.grain = nextGrain;
  currentState.vignette = nextVignette;
  currentState.chromaticAberration = nextChroma;
  currentState.motionBlur = nextMotionBlur;
  currentState.optedIn =
    nextTone !== "none" ||
    nextDither ||
    nextBloom.enabled ||
    nextDof.enabled ||
    nextGrain.enabled ||
    nextVignette.enabled ||
    nextChroma.enabled;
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
uniform sampler2D tDepth;
uniform int uToneMapping; // 0 = none, 1 = aces
uniform float uExposure;
uniform float uBloomEnabled;
uniform float uBloomStrength;
uniform float uDitherEnabled;
uniform float uDofEnabled;
uniform float uHasDepthTex;
uniform float uDofFocusDistance;
uniform float uDofAperture;
uniform float uDofMaxBlur;
uniform float uCameraNear;
uniform float uCameraFar;
uniform vec2 uTexelSize;
uniform float uChromaEnabled;
uniform float uChromaStrength;
uniform float uGrainEnabled;
uniform float uGrainIntensity;
uniform float uGrainSize;
uniform float uFrame;
uniform float uVignetteEnabled;
uniform float uVignetteOffset;
uniform float uVignetteDarkness;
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

float linearizeDepth(float z) {
  float ndc = z * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) / max(0.0001, (uCameraFar + uCameraNear - ndc * (uCameraFar - uCameraNear)));
}

float deterministicGrainHash(vec2 coord, float frameIdx) {
  vec2 cell = floor(coord / max(0.5, uGrainSize));
  float h = sin(dot(cell, vec2(12.9898, 78.233)) + frameIdx * 19.1731) * 43758.5453;
  return fract(h) - 0.5;
}

vec4 sampleOpticalDof(vec2 uv) {
  vec4 center = texture2D(tScene, uv);
  if (uDofEnabled < 0.5) return center;
  float coc = 0.0;
  if (uHasDepthTex > 0.5) {
    float rawZ = texture2D(tDepth, uv).r;
    float viewDist = linearizeDepth(rawZ);
    coc = clamp(abs(viewDist - uDofFocusDistance) * uDofAperture * 0.25, 0.0, uDofMaxBlur);
  } else {
    float radial = length(uv - vec2(0.5));
    coc = clamp(smoothstep(0.18, 0.72, radial) * uDofAperture * 0.65, 0.0, uDofMaxBlur);
  }
  if (coc <= 0.0002) return center;

  vec2 aspectStep = vec2(coc, coc * (uTexelSize.y / max(0.00001, uTexelSize.x)));
  vec4 acc = center;
  acc += texture2D(tScene, clamp(uv + aspectStep * vec2( 0.9239,  0.3827), 0.001, 0.999));
  acc += texture2D(tScene, clamp(uv + aspectStep * vec2( 0.3827,  0.9239), 0.001, 0.999));
  acc += texture2D(tScene, clamp(uv + aspectStep * vec2(-0.3827,  0.9239), 0.001, 0.999));
  acc += texture2D(tScene, clamp(uv + aspectStep * vec2(-0.9239,  0.3827), 0.001, 0.999));
  acc += texture2D(tScene, clamp(uv + aspectStep * vec2(-0.9239, -0.3827), 0.001, 0.999));
  acc += texture2D(tScene, clamp(uv + aspectStep * vec2(-0.3827, -0.9239), 0.001, 0.999));
  acc += texture2D(tScene, clamp(uv + aspectStep * vec2( 0.3827, -0.9239), 0.001, 0.999));
  acc += texture2D(tScene, clamp(uv + aspectStep * vec2( 0.9239, -0.3827), 0.001, 0.999));
  return acc / 9.0;
}

void main() {
  vec4 base = sampleOpticalDof(vUv);
  vec3 col = base.rgb;

  if (uChromaEnabled > 0.5 && uChromaStrength > 0.00001) {
    vec2 radial = vUv - vec2(0.5);
    float distSq = dot(radial, radial);
    vec2 shift = radial * uChromaStrength * (0.35 + distSq * 2.2);
    float rCh = texture2D(tScene, clamp(vUv + shift, 0.001, 0.999)).r;
    float bCh = texture2D(tScene, clamp(vUv - shift, 0.001, 0.999)).b;
    col.r = mix(col.r, rCh, 0.85);
    col.b = mix(col.b, bCh, 0.85);
  }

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
  if (uVignetteEnabled > 0.5) {
    float dist = length((vUv - vec2(0.5)) * 1.4142135);
    float vig = smoothstep(uVignetteOffset, max(0.05, uVignetteOffset - 0.65), dist);
    col *= mix(1.0 - clamp(uVignetteDarkness, 0.0, 1.0), 1.0, vig);
  }
  if (uGrainEnabled > 0.5 && uGrainIntensity > 0.0) {
    float g = deterministicGrainHash(gl_FragCoord.xy, uFrame) * uGrainIntensity;
    col = clamp(col + vec3(g), 0.0, 1.0);
  }
  if (uDitherEnabled > 0.5) {
    float d = bayer4x4(gl_FragCoord.xy);
    col = clamp(col + vec3(d), 0.0, 1.0);
  }
  // Preserve alpha strictly unmodified by optics/grain/dither/tone-mapping
  gl_FragColor = vec4(col, base.a);
}
`;

function disposeV11PostResources() {
  if (!__v11PostPipeline) return;
  const p = __v11PostPipeline;
  __v11PostPipeline = null;
  try { if (p.sceneTarget && p.sceneTarget.depthTexture) p.sceneTarget.depthTexture.dispose(); } catch (_) {}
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
  let hasDepthTexture = false;
  let depthTex = null;
  try {
    const gl = renderer.getContext ? renderer.getContext() : null;
    if (gl && renderer.capabilities && renderer.capabilities.isWebGL2) {
      const hasColorBufFloat = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
      if (hasColorBufFloat && THREE.HalfFloatType !== undefined) {
        targetType = THREE.HalfFloatType;
        hdrTargetAvailable = true;
      }
      if (typeof THREE.DepthTexture === "function" && (gl.DEPTH_COMPONENT24 !== undefined || gl.getExtension("WEBGL_depth_texture"))) {
        depthTex = new THREE.DepthTexture(W, H);
        if (THREE.UnsignedIntType !== undefined) depthTex.type = THREE.UnsignedIntType;
        hasDepthTexture = true;
      }
    }
  } catch (_) {
    depthTex = null;
    hasDepthTexture = false;
  }

  const rtOpts = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: targetType,
    depthBuffer: true,
    stencilBuffer: false
  };
  if (depthTex) {
    rtOpts.depthTexture = depthTex;
  }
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
      tDepth: { value: null },
      uToneMapping: { value: 0 },
      uExposure: { value: 1.0 },
      uBloomEnabled: { value: 0.0 },
      uBloomStrength: { value: 0.45 },
      uDitherEnabled: { value: 0.0 },
      uDofEnabled: { value: 0.0 },
      uHasDepthTex: { value: hasDepthTexture ? 1.0 : 0.0 },
      uDofFocusDistance: { value: 5.0 },
      uDofAperture: { value: 0.025 },
      uDofMaxBlur: { value: 0.012 },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 100.0 },
      uTexelSize: { value: new THREE.Vector2(1 / W, 1 / H) },
      uChromaEnabled: { value: 0.0 },
      uChromaStrength: { value: 0.0018 },
      uGrainEnabled: { value: 0.0 },
      uGrainIntensity: { value: 0.035 },
      uGrainSize: { value: 1.0 },
      uFrame: { value: 0.0 },
      uVignetteEnabled: { value: 0.0 },
      uVignetteOffset: { value: 0.95 },
      uVignetteDarkness: { value: 0.42 }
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
    hasDepthTexture,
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
 * Executes single-pass ACES Filmic, selective bloom, optical DoF, chromatic aberration,
 * deterministic film grain, lens vignette, and Bayer 4x4 RGB dithering upstream of Canvas 2D readback.
 */
function renderV11PostProcess(renderer, scene, camera, povScene, povCamera, W, H, transparentBg, postCfg, frameNum) {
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

    // 3. Final composite pass onto renderer default framebuffer (single ACES + bloom + v11.5 optics + Bayer dither)
    const u = pipe.compositeMat.uniforms;
    u.tScene.value = pipe.sceneTarget.texture;
    u.tBloom.value = pipe.bloomTarget.texture;
    u.tDepth.value = pipe.hasDepthTexture && pipe.sceneTarget.depthTexture ? pipe.sceneTarget.depthTexture : null;
    u.uToneMapping.value = postCfg.toneMapping === "aces" ? 1 : 0;
    u.uExposure.value = postCfg.exposure;
    u.uBloomEnabled.value = bloomOn ? 1.0 : 0.0;
    u.uBloomStrength.value = bloomOn ? postCfg.bloom.strength : 0.0;
    u.uDitherEnabled.value = postCfg.dither ? 1.0 : 0.0;

    const dof = postCfg.dof || {};
    u.uDofEnabled.value = dof.enabled ? 1.0 : 0.0;
    u.uHasDepthTex.value = pipe.hasDepthTexture && pipe.sceneTarget.depthTexture ? 1.0 : 0.0;
    u.uDofFocusDistance.value = Number(dof.focusDistance || 5.0);
    u.uDofAperture.value = Number(dof.aperture || 0.025);
    u.uDofMaxBlur.value = Number(dof.maxBlur || 0.012);
    u.uCameraNear.value = camera && Number.isFinite(camera.near) ? camera.near : 0.1;
    u.uCameraFar.value = camera && Number.isFinite(camera.far) ? camera.far : 100.0;
    u.uTexelSize.value.set(1 / W, 1 / H);

    const chroma = postCfg.chromaticAberration || {};
    u.uChromaEnabled.value = chroma.enabled ? 1.0 : 0.0;
    u.uChromaStrength.value = Number(chroma.strength || 0.0018);

    const grain = postCfg.grain || {};
    u.uGrainEnabled.value = grain.enabled ? 1.0 : 0.0;
    u.uGrainIntensity.value = Number(grain.intensity || 0.035);
    u.uGrainSize.value = Number(grain.size || 1.0);
    u.uFrame.value = Number.isFinite(Number(frameNum)) ? Number(frameNum) : 0.0;

    const vig = postCfg.vignette || {};
    u.uVignetteEnabled.value = vig.enabled ? 1.0 : 0.0;
    u.uVignetteOffset.value = Number(vig.offset || 0.95);
    u.uVignetteDarkness.value = Number(vig.darkness || 0.42);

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

function buildSquirclePath(ctx, cx, cy, rx, ry, n) {
  if (!ctx || typeof ctx.beginPath !== "function") {
    throw new Error("[E_HUD_INVALID_CTX] sc.hud.squircle requires a valid CanvasRenderingContext2D.");
  }
  const cX = Number(cx) || 0;
  const cY = Number(cy) || 0;
  const rX = Math.max(1, Number(rx) || 1);
  const rY = Math.max(1, Number(ry) || 1);
  const exp = clampNum(Number(n !== undefined ? n : 4.2), 2.0, 12.0);
  const power = 2.0 / exp;
  const steps = 72;

  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const x = cX + Math.sign(cosT) * Math.pow(Math.abs(cosT), power) * rX;
    const y = cY + Math.sign(sinT) * Math.pow(Math.abs(sinT), power) * rY;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  return { cx: cX, cy: cY, rx: rX, ry: rY, n: exp, points: steps };
}

function drawV115GlassCard(ctx, rect, opts) {
  if (!ctx || typeof ctx.fill !== "function") {
    throw new Error("[E_HUD_INVALID_CTX] sc.hud.glassCard requires a valid CanvasRenderingContext2D.");
  }
  let rObj = rect;
  let o = opts && typeof opts === "object" ? opts : {};
  if (typeof rect === "number") {
    rObj = { x: rect, y: Number(opts) || 0, w: Number(arguments[3]) || 200, h: Number(arguments[4]) || 120 };
    o = arguments[5] && typeof arguments[5] === "object" ? arguments[5] : {};
  }
  const x = Number(rObj && (rObj.x ?? rObj.left) || 0);
  const y = Number(rObj && (rObj.y ?? rObj.top) || 0);
  const w = Math.max(8, Number(rObj && (rObj.w ?? rObj.width) || 200));
  const h = Math.max(8, Number(rObj && (rObj.h ?? rObj.height) || 120));
  const isLight = !!o.light;
  const alpha = clampNum(Number(o.alpha ?? 1.0), 0, 1);
  const squircleN = o.squircleN !== undefined ? Number(o.squircleN) : 4.4;
  const radius = Number(o.radius ?? Math.min(w, h) * 0.16);
  const sheenProgress = o.sheenProgress !== undefined ? Number(o.sheenProgress) : 0.35;
  const pad = Math.round(Math.min(w, h) * 0.10);

  const traceCardPath = () => {
    if (squircleN > 0) {
      buildSquirclePath(ctx, x + w * 0.5, y + h * 0.5, w * 0.5, h * 0.5, squircleN);
    } else {
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, radius);
      else ctx.rect(x, y, w, h);
    }
  };

  withCanvasStateIsolated(ctx, () => {
    ctx.globalAlpha *= alpha;
    ctx.globalCompositeOperation = "source-over";

    // Layer 1: Elevation shadow + frosted translucent glass body
    ctx.save();
    ctx.shadowColor = isLight ? "rgba(15, 23, 42, 0.14)" : "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = Number(o.shadowBlur ?? 32);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Number(o.shadowOffsetY ?? 12);
    if (typeof ctx.createLinearGradient === "function") {
      const fillGrad = ctx.createLinearGradient(x, y, x + w * 0.2, y + h);
      if (o.tint) {
        fillGrad.addColorStop(0, String(o.tint));
        fillGrad.addColorStop(1, isLight ? "rgba(255,255,255,0.68)" : "rgba(255,255,255,0.06)");
      } else if (isLight) {
        fillGrad.addColorStop(0, "rgba(255, 255, 255, 0.86)");
        fillGrad.addColorStop(0.5, "rgba(246, 250, 255, 0.72)");
        fillGrad.addColorStop(1, "rgba(255, 255, 255, 0.78)");
      } else {
        fillGrad.addColorStop(0, "rgba(255, 255, 255, 0.16)");
        fillGrad.addColorStop(0.48, "rgba(255, 255, 255, 0.06)");
        fillGrad.addColorStop(1, "rgba(255, 255, 255, 0.11)");
      }
      ctx.fillStyle = fillGrad;
    } else {
      ctx.fillStyle = o.tint || (isLight ? "rgba(255,255,255,0.82)" : "rgba(255,255,255,0.12)");
    }
    traceCardPath();
    ctx.fill();
    ctx.restore();

    // Layer 2: Clipped caustic highlight & moving diagonal specular sheen
    ctx.save();
    traceCardPath();
    ctx.clip();

    if (o.caustic !== false && typeof ctx.createRadialGradient === "function") {
      const specR = Math.max(w, h) * 0.8;
      const caustic = ctx.createRadialGradient(x + w * 0.2, y - h * 0.08, 0, x + w * 0.2, y - h * 0.08, specR);
      caustic.addColorStop(0, isLight ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.22)");
      caustic.addColorStop(0.45, isLight ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.04)");
      caustic.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = caustic;
      ctx.fillRect(x, y, w, h);
    }

    if (sheenProgress >= 0 && typeof ctx.createLinearGradient === "function") {
      const u = ((sheenProgress % 1) + 1) % 1;
      const sx = lerpNum(x - w * 0.5, x + w * 1.5, u);
      const beam = ctx.createLinearGradient(sx - w * 0.22, y, sx + w * 0.22, y + h);
      beam.addColorStop(0, "rgba(255,255,255,0)");
      beam.addColorStop(0.5, isLight ? "rgba(255,255,255,0.52)" : "rgba(210,236,255,0.18)");
      beam.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = beam;
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();

    // Layer 3: Dual-edge chromatic specular rim
    if (typeof ctx.createLinearGradient === "function") {
      const rim = ctx.createLinearGradient(x, y, x + w, y + h);
      if (o.chromatic !== false) {
        rim.addColorStop(0, isLight ? "rgba(255,255,255,0.96)" : "rgba(255,255,255,0.58)");
        rim.addColorStop(0.36, isLight ? "rgba(148,205,255,0.52)" : "rgba(155,214,255,0.26)");
        rim.addColorStop(0.72, isLight ? "rgba(255,196,226,0.34)" : "rgba(255,255,255,0.12)");
        rim.addColorStop(1, isLight ? "rgba(255,255,255,0.86)" : "rgba(255,255,255,0.38)");
      } else {
        rim.addColorStop(0, isLight ? "rgba(255,255,255,0.94)" : "rgba(255,255,255,0.45)");
        rim.addColorStop(1, isLight ? "rgba(255,255,255,0.70)" : "rgba(255,255,255,0.22)");
      }
      ctx.strokeStyle = rim;
    } else {
      ctx.strokeStyle = isLight ? "rgba(255,255,255,0.90)" : "rgba(255,255,255,0.42)";
    }
    ctx.lineWidth = Math.max(1.2, Number(o.borderWidth ?? 1.8));
    traceCardPath();
    ctx.stroke();

    if (typeof __studioLayerState !== "undefined") {
      __studioLayerState.markHud();
    }
  });

  return {
    x,
    y,
    width: w,
    height: h,
    innerRect: {
      x: x + pad,
      y: y + pad,
      width: Math.max(4, w - pad * 2),
      height: Math.max(4, h - pad * 2)
    }
  };
}

function drawV115MaskedText(ctx, text, x, y, progress, opts) {
  if (!ctx || typeof ctx.fillText !== "function") {
    throw new Error("[E_HUD_INVALID_CTX] sc.hud.maskedText requires a valid CanvasRenderingContext2D.");
  }
  const o = opts && typeof opts === "object" ? opts : {};
  const str = String(text ?? "");
  const rawP = clampNum(progress !== undefined ? Number(progress) : 1, 0, 1);
  const easedP = typeof animEase === "function"
    ? animEase(o.ease || "expoOut", rawP)
    : rawP;

  const canvasW = Number(o.width ?? (ctx.canvas ? ctx.canvas.width : 1080)) || 1080;
  const canvasH = Number(o.height ?? (ctx.canvas ? ctx.canvas.height : 1920)) || 1920;
  const fontSize = Math.max(10, Math.round(Number(o.fontSize ?? 48)));
  const fontWeight = String(o.fontWeight ?? "700");
  const fontFamily = String(o.fontFamily || "'Plus Jakarta Sans', 'Inter', sans-serif");
  const color = String(o.color || "#FFFFFF");
  const align = String(o.align || "left").toLowerCase();
  const tabularNums = !!o.tabularNums;
  const lineH = Math.round(fontSize * 1.25);

  let drawX = Number(x) || 0;
  let drawY = Number(y) || 0;
  if (o.safeZone !== false && o.clampToSafeZone) {
    const sz = resolveAspectSafeZoneSpec(o.aspectRatio, canvasW, canvasH).px;
    drawX = clampNum(drawX, sz.left, sz.right);
    drawY = clampNum(drawY, sz.top, Math.max(sz.top, sz.bottom - lineH));
  }

  let measuredW = str.length * fontSize * 0.58;
  withCanvasStateIsolated(ctx, () => {
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    if (typeof ctx.measureText === "function") {
      measuredW = Number(ctx.measureText(str).width) || measuredW;
    }
    const padX = Math.max(12, Math.round(fontSize * 0.25));
    const maskX = align === "center"
      ? drawX - measuredW * 0.5 - padX
      : align === "right"
        ? drawX - measuredW - padX
        : drawX - padX;
    const maskW = measuredW + padX * 2;
    const maskH = Math.round(lineH * 1.15);

    ctx.beginPath();
    ctx.rect(maskX, drawY - fontSize * 0.14, maskW, maskH);
    ctx.clip();

    ctx.globalAlpha *= clampNum(easedP * 1.15, 0, 1) * clampNum(Number(o.opacity ?? 1), 0, 1);
    ctx.fillStyle = color;
    ctx.textBaseline = "top";
    if (o.shadow) {
      ctx.shadowColor = String(o.shadow);
      ctx.shadowBlur = Math.round(fontSize * 0.22);
    }

    const slideY = drawY + (1 - easedP) * fontSize * 1.05;
    if (easedP > 0.004 && str.length > 0) {
      if (tabularNums) {
        const adv = typeof ctx.measureText === "function"
          ? Math.max(fontSize * 0.58, Number(ctx.measureText("0").width) || fontSize * 0.58)
          : fontSize * 0.58;
        let totalW = 0;
        const widths = [];
        for (let i = 0; i < str.length; i++) {
          const ch = str[i];
          const cw = (ch >= "0" && ch <= "9")
            ? adv
            : (typeof ctx.measureText === "function" ? Number(ctx.measureText(ch).width) || adv * 0.6 : adv * 0.6);
          widths.push(cw);
          totalW += cw;
        }
        let cx = align === "center" ? drawX - totalW * 0.5 : align === "right" ? drawX - totalW : drawX;
        ctx.textAlign = "center";
        for (let i = 0; i < str.length; i++) {
          ctx.fillText(str[i], cx + widths[i] * 0.5, slideY);
          cx += widths[i];
        }
      } else {
        ctx.textAlign = align === "center" ? "center" : align === "right" ? "right" : "left";
        ctx.fillText(str, drawX, slideY);
      }
    }

    if (typeof __studioLayerState !== "undefined") {
      __studioLayerState.markHud();
    }
  });

  return {
    drawn: easedP > 0.004 && str.length > 0,
    x: drawX,
    y: drawY,
    width: measuredW,
    height: lineH,
    progress: easedP,
    text: str
  };
}

const V11_HUD_NAMESPACE = Object.freeze({
  getSafeZone: resolveAspectSafeZoneSpec,
  title: (ctx, text, opts) => renderV11HudText(ctx, text, opts, "title"),
  subtitle: (ctx, text, opts) => renderV11HudText(ctx, text, opts, "subtitle"),
  squircle: buildSquirclePath,
  glassCard: drawV115GlassCard,
  maskedText: drawV115MaskedText
});

// =======================================================
// Top-Level v11.5 `sc` Controller (for 2D scripts & contract tests)
// =======================================================

function makeV11TopLevelScController() {
  const postState = createV11PostState();
  const postNamespace = Object.freeze({
    configure: (options) => validateAndMergeV11PostConfig(postState, options),
    getConfig: () => cloneFrozenPostConfig(postState)
  });

  return Object.freeze({
    version: STUDIO_RUNTIME_VERSION,
    light: typeof V115_LIGHT_NAMESPACE !== "undefined" ? V115_LIGHT_NAMESPACE : null,
    anim: typeof V115_ANIM_NAMESPACE !== "undefined" ? V115_ANIM_NAMESPACE : null,
    ik: typeof V11_IK_NAMESPACE !== "undefined" ? V11_IK_NAMESPACE : null,
    rig: typeof V11_RIG_NAMESPACE !== "undefined" ? V11_RIG_NAMESPACE : null,
    scatter: typeof V11_SCATTER_NAMESPACE !== "undefined" ? V11_SCATTER_NAMESPACE : null,
    mesh: typeof V11_MESH_NAMESPACE !== "undefined" ? V11_MESH_NAMESPACE : null,
    fx: typeof V11_FX_NAMESPACE !== "undefined" ? V11_FX_NAMESPACE : null,
    cam: typeof V11_CAM_NAMESPACE !== "undefined" ? V11_CAM_NAMESPACE : null,
    post: postNamespace,
    hud: V11_HUD_NAMESPACE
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
  light: new Set(["applyPreset", "listPresets"]),
  anim: new Set(["spring", "ease", "waveChain", "easeOutBack", "springDamped", "squashStretch"]),
  ik: new Set(["solve2Bone", "worldToLocalQuaternion"]),
  rig: new Set(["createMannequin"]),
  scatter: new Set(["distribute"]),
  mesh: new Set(["createDrapedSkirt"]),
  fx: new Set(["createGlassFractureMaterial", "createLightShaft"]),
  cam: new Set(["applyShot"]),
  post: new Set(["configure", "getConfig", "preset", "getActive"]),
  hud: new Set(["getSafeZone", "title", "subtitle", "squircle", "glassCard", "maskedText"])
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

function analyzePreFlightFramePixels(ctx, W, H) {
  if (!ctx || typeof ctx.getImageData !== "function" || W < 2 || H < 2) {
    return { validBuffer: false };
  }
  try {
    const stepsX = Math.min(16, W);
    const stepsY = Math.min(16, H);
    let total = 0;
    let nonTransparent = 0;
    let nonBlack = 0;
    let nearWhite = 0;
    let sumLuma = 0;

    for (let gy = 0; gy < stepsY; gy++) {
      const py = Math.min(H - 1, Math.floor(((gy + 0.5) / stepsY) * H));
      for (let gx = 0; gx < stepsX; gx++) {
        const px = Math.min(W - 1, Math.floor(((gx + 0.5) / stepsX) * W));
        const d = ctx.getImageData(px, py, 1, 1).data;
        if (!d || d.length < 4) return { validBuffer: false };
        total++;
        const r = d[0], g = d[1], b = d[2], a = d[3];
        if (a >= 8) {
          nonTransparent++;
          const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          sumLuma += luma;
          if (r > 4 || g > 4 || b > 4) nonBlack++;
          if (r >= 250 && g >= 250 && b >= 250 && a >= 250) nearWhite++;
        }
      }
    }

    const avgLuma = total > 0 ? sumLuma / total : 0;
    const nearWhiteRatio = total > 0 ? nearWhite / total : 0;
    const nonTransparentRatio = total > 0 ? nonTransparent / total : 0;
    const nonBlackRatio = total > 0 ? nonBlack / total : 0;

    return {
      validBuffer: true,
      totalSamples: total,
      nonTransparent,
      nonBlack,
      nearWhite,
      avgLuma,
      nearWhiteRatio,
      nonTransparentRatio,
      nonBlackRatio
    };
  } catch (_) {
    return { validBuffer: false };
  }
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
    const scCallRe = /\bsc\.(light|anim|ik|rig|scatter|mesh|fx|cam|post|hud)\.([A-Za-z_$][A-Za-z0-9_$]*)/g;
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
          nonTransparentRatio: Number(px.nonTransparentRatio.toFixed(4)),
          nonBlackRatio: Number(px.nonBlackRatio.toFixed(4)),
          nearWhiteRatio: Number(px.nearWhiteRatio.toFixed(4))
        });
      }
    } finally {
      setV11DryRunActive(false);
    }

    // Differentiated Anti-Blanking & Anti-Overexposure evaluation across ALL sampled frames
    if (errors.length === 0 && frameDiagnostics.length > 0 && overlayMode === "normal") {
      const anyBrightFrame = frameDiagnostics.some((fd) => fd.nonBlackRatio > 0.01);

      for (let i = 0; i < frameDiagnostics.length; i++) {
        const fd = frameDiagnostics[i];
        if (fd.nonTransparentRatio === 0) {
          stageStatus.graphicsAndPixelDiagnostics = "WARN";
          pushWarning(
            "graphicsAndPixelDiagnostics",
            "WARN_SUSPECTED_BLANK",
            `Frame ${fd.frame} is fully transparent (0% painted pixels).`,
            `Frame ${fd.frame} transparan kosong (0% piksel tergambar).`,
            { frame: fd.frame }
          );
        } else if (fd.nonBlackRatio === 0) {
          stageStatus.graphicsAndPixelDiagnostics = "WARN";
          if ((fd.frame === 0 && anyBrightFrame) || isDarkIntent) {
            pushWarning(
              "graphicsAndPixelDiagnostics",
              "WARN_INTENTIONAL_DARK_SCENE",
              `Frame ${fd.frame} is completely dark (possible fade-in or intentional dark/noir opening).`,
              `Frame ${fd.frame} gelap penuh (kemungkinan fade-in atau adegan gelap/noir yang disengaja).`,
              { frame: fd.frame }
            );
          } else {
            pushWarning(
              "graphicsAndPixelDiagnostics",
              "WARN_SUSPECTED_BLANK",
              `Frame ${fd.frame} rendered solid black (0% lit pixels). Check lighting, camera target, or ctx draw calls.`,
              `Frame ${fd.frame} merender hitam polos (0% piksel terang). Periksa pencahayaan, target kamera, atau gambar ke ctx.`,
              { frame: fd.frame }
            );
          }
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
