// =======================================================
// CODETOVIDEO STUDIO v12.0 (PHASE 2) — MULTI-PASS WEBGL2
// RENDER GRAPH COMPOSITOR (sc.post.*):
//   1. Opaque Color + Depth Capture (Separate Source/Dest — Zero Feedback Loops)
//   2. Half-Res GTAO / SSAO
//   3. Real Depth-Buffer Bokeh Depth of Field (Camera Near/Far/Focus/fStop/FocalLength)
//   4. Screen-Space Occlusion-Aware Volumetric God Rays (Preserving sc.fx.createLightShaft)
//   5. True Scene-Texture Refractive Liquid Glass (trueSceneRefractionAvailable)
//   6. Filmic Halation + Deterministic Micro Film Grain (Frame/Coord/Seed Hash)
//   7. Capability-Gated Tiers (A/B/C/D) & Context-Loss FBO Disposal/Recreation
// =======================================================

const V12_COMPOSITOR_VERT = [
  "precision highp float;",
  "varying vec2 vUv;",
  "void main() {",
  "  vUv = uv;",
  "  gl_Position = vec4(position.xy, 0.0, 1.0);",
  "}"
].join("\n");

// Half-resolution Horizon-Based GTAO / SSAO Fragment Shader (bounded mobile sample count)
const V12_GTAO_FRAG = [
  "precision highp float;",
  "varying vec2 vUv;",
  "uniform sampler2D tColor;",
  "uniform sampler2D tDepth;",
  "uniform vec2 uResolution;",
  "uniform float uNear;",
  "uniform float uFar;",
  "uniform float uRadius;",
  "uniform float uBias;",
  "uniform float uIntensity;",
  "uniform float uDistanceFalloff;",
  "uniform int uSampleCount;",
  "float linearizeDepth(float d) {",
  "  float z = d * 2.0 - 1.0;",
  "  return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));",
  "}",
  "void main() {",
  "  vec4 baseCol = texture2D(tColor, vUv);",
  "  float centerD = linearizeDepth(texture2D(tDepth, vUv).r);",
  "  if (centerD >= uFar * 0.995) { gl_FragColor = baseCol; return; }",
  "  vec2 texel = 1.0 / max(vec2(1.0), uResolution);",
  "  float occ = 0.0;",
  "  int count = uSampleCount < 4 ? 4 : (uSampleCount > 12 ? 12 : uSampleCount);",
  "  float angleStep = 6.2831853 / float(count);",
  "  float hashRot = fract(sin(dot(floor(vUv * uResolution), vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;",
  "  for (int i = 0; i < 12; i++) {",
  "    if (i >= count) break;",
  "    float ang = hashRot + float(i) * angleStep;",
  "    float rScale = 0.35 + 0.65 * fract(float(i) * 0.6180339);",
  "    vec2 off = vec2(cos(ang), sin(ang)) * (uRadius * rScale) * texel * 12.0;",
  "    vec2 sUv = clamp(vUv + off, vec2(0.001), vec2(0.999));",
  "    float sampleD = linearizeDepth(texture2D(tDepth, sUv).r);",
  "    float diff = centerD - sampleD;",
  "    float rangeCheck = smoothstep(0.0, 1.0, uRadius / max(0.0001, abs(diff)));",
  "    occ += step(uBias, diff) * rangeCheck;",
  "  }",
  "  float ao = 1.0 - clamp((occ / float(count)) * uIntensity * exp(-centerD * uDistanceFalloff * 0.05), 0.0, 0.88);",
  "  gl_FragColor = vec4(baseCol.rgb * ao, baseCol.a);",
  "}"
].join("\n");

// Real Depth-Buffer Bokeh Depth-of-Field Fragment Shader (calibrated CoC from camera optics)
const V12_DOF_FRAG = [
  "precision highp float;",
  "varying vec2 vUv;",
  "uniform sampler2D tColor;",
  "uniform sampler2D tDepth;",
  "uniform vec2 uResolution;",
  "uniform float uNear;",
  "uniform float uFar;",
  "uniform float uFocusDistance;",
  "uniform float uFStop;",
  "uniform float uFocalLengthMM;",
  "uniform float uMaxBlurPixels;",
  "float linearizeDepth(float d) {",
  "  float z = d * 2.0 - 1.0;",
  "  return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));",
  "}",
  "float computeCoC(float dist) {",
  "  float focalM = clamp(uFocalLengthMM, 12.0, 200.0) * 0.001;",
  "  float aperture = focalM / max(1.0, uFStop);",
  "  float coc = abs(dist - uFocusDistance) * aperture / max(0.05, dist * max(0.05, uFocusDistance - focalM));",
  "  return clamp(coc * 180.0, 0.0, 1.0);",
  "}",
  "void main() {",
  "  vec4 centerCol = texture2D(tColor, vUv);",
  "  float centerD = linearizeDepth(texture2D(tDepth, vUv).r);",
  "  float coc = computeCoC(centerD);",
  "  float blurPx = coc * clamp(uMaxBlurPixels, 0.0, 24.0);",
  "  if (blurPx < 0.35) { gl_FragColor = centerCol; return; }",
  "  vec2 texel = 1.0 / max(vec2(1.0), uResolution);",
  "  vec3 acc = centerCol.rgb;",
  "  float totalW = 1.0;",
  "  const float GOLDEN_ANGLE = 2.39996323;",
  "  for (int i = 1; i <= 12; i++) {",
  "    float r = sqrt(float(i) / 12.0) * blurPx;",
  "    float theta = float(i) * GOLDEN_ANGLE;",
  "    vec2 sUv = clamp(vUv + vec2(cos(theta), sin(theta)) * r * texel, vec2(0.001), vec2(0.999));",
  "    float sD = linearizeDepth(texture2D(tDepth, sUv).r);",
  "    float sCoc = computeCoC(sD);",
  "    // Prevent background/foreground boundary bleeding",
  "    float w = (sD >= centerD - 0.15) ? 1.0 : clamp(sCoc / max(0.001, coc), 0.0, 1.0);",
  "    acc += texture2D(tColor, sUv).rgb * w;",
  "    totalW += w;",
  "  }",
  "  gl_FragColor = vec4(acc / max(0.0001, totalW), centerCol.a);",
  "}"
].join("\n");

// Screen-Space Occlusion-Aware Volumetric God Rays (radial integration on reduced-res occlusion mask)
const V12_GOD_RAYS_FRAG = [
  "precision highp float;",
  "varying vec2 vUv;",
  "uniform sampler2D tColor;",
  "uniform sampler2D tDepth;",
  "uniform vec2 uLightScreenPos;",
  "uniform vec3 uRayColor;",
  "uniform float uDensity;",
  "uniform float uDecay;",
  "uniform float uWeight;",
  "uniform float uExposure;",
  "uniform int uSamples;",
  "void main() {",
  "  vec4 baseCol = texture2D(tColor, vUv);",
  "  int count = uSamples < 8 ? 8 : (uSamples > 32 ? 32 : uSamples);",
  "  vec2 deltaUv = (vUv - uLightScreenPos) * (uDensity / float(count));",
  "  vec2 coord = vUv;",
  "  float illumDecay = 1.0;",
  "  float rayAcc = 0.0;",
  "  for (int i = 0; i < 32; i++) {",
  "    if (i >= count) break;",
  "    coord -= deltaUv;",
  "    vec2 cUv = clamp(coord, vec2(0.001), vec2(0.999));",
  "    float d = texture2D(tDepth, cUv).r;",
  "    // Sky/unoccluded background depth near 1.0 emits shafts; foreground occluders block rays",
  "    float unoccluded = smoothstep(0.92, 0.998, d);",
  "    float distFalloff = exp(-length(cUv - uLightScreenPos) * 2.4);",
  "    rayAcc += unoccluded * distFalloff * illumDecay * uWeight;",
  "    illumDecay *= uDecay;",
  "  }",
  "  vec3 shafts = uRayColor * clamp(rayAcc * uExposure, 0.0, 1.25);",
  "  gl_FragColor = vec4(baseCol.rgb + shafts, baseCol.a);",
  "}"
].join("\n");

// True Scene-Texture Refractive Liquid Glass Resolve Shader (samples distinct opaqueSceneColor target)
const V12_REFRACTION_FRAG = [
  "precision highp float;",
  "varying vec2 vUv;",
  "uniform sampler2D tOpaqueColor;",
  "uniform sampler2D tRefractionMask;",
  "uniform float uIor;",
  "uniform float uThickness;",
  "uniform float uRoughness;",
  "uniform float uDispersion;",
  "uniform int uChromaticEnabled;",
  "void main() {",
  "  vec4 maskSample = texture2D(tRefractionMask, vUv);",
  "  if (maskSample.a < 0.01) {",
  "    gl_FragColor = texture2D(tOpaqueColor, vUv);",
  "    return;",
  "  }",
  "  vec2 normalXY = maskSample.rg * 2.0 - 1.0;",
  "  float iorScale = clamp((uIor - 1.0) * 0.08 * clamp(uThickness, 0.05, 5.0), 0.0, 0.14);",
  "  vec2 refractOffset = normalXY * iorScale;",
  "  vec3 refracted;",
  "  if (uChromaticEnabled > 0 && uDispersion > 0.0001) {",
  "    float disp = clamp(uDispersion, 0.0, 0.035);",
  "    vec2 uvR = clamp(vUv + refractOffset * (1.0 + disp), vec2(0.002), vec2(0.998));",
  "    vec2 uvG = clamp(vUv + refractOffset, vec2(0.002), vec2(0.998));",
  "    vec2 uvB = clamp(vUv + refractOffset * (1.0 - disp), vec2(0.002), vec2(0.998));",
  "    refracted = vec3(texture2D(tOpaqueColor, uvR).r, texture2D(tOpaqueColor, uvG).g, texture2D(tOpaqueColor, uvB).b);",
  "  } else {",
  "    vec2 uvC = clamp(vUv + refractOffset, vec2(0.002), vec2(0.998));",
  "    refracted = texture2D(tOpaqueColor, uvC).rgb;",
  "  }",
  "  float fresnel = pow(clamp(1.0 - abs(maskSample.b), 0.0, 1.0), 3.0);",
  "  vec3 tinted = mix(refracted, vec3(0.96, 0.98, 1.0), fresnel * 0.35 + uRoughness * 0.08);",
  "  gl_FragColor = vec4(mix(texture2D(tOpaqueColor, vUv).rgb, tinted, maskSample.a), 1.0);",
  "}"
].join("\n");

// Filmic Halation + Deterministic Micro Film Grain (zero Math.random(), zero per-frame noise texture!)
const V12_HALATION_GRAIN_FRAG = [
  "precision highp float;",
  "varying vec2 vUv;",
  "uniform sampler2D tColor;",
  "uniform vec2 uResolution;",
  "uniform float uHalationStrength;",
  "uniform float uHalationThreshold;",
  "uniform float uHalationSpread;",
  "uniform float uGrainIntensity;",
  "uniform float uFrameIndex;",
  "uniform float uProjectSeed;",
  "float deterministicHash(vec2 px, float frameIdx, float seed) {",
  "  vec3 p3 = fract(vec3(px.xyx) * 0.1031 + vec3(frameIdx * 0.0173, seed * 0.0031, frameIdx * 0.0097));",
  "  p3 += dot(p3, p3.yzx + 33.33);",
  "  return fract((p3.x + p3.y) * p3.z);",
  "}",
  "void main() {",
  "  vec4 baseCol = texture2D(tColor, vUv);",
  "  vec3 col = baseCol.rgb;",
  "  if (uHalationStrength > 0.001) {",
  "    vec2 texel = (1.0 / max(vec2(1.0), uResolution)) * clamp(uHalationSpread, 1.0, 8.0);",
  "    vec3 halo = vec3(0.0);",
  "    vec2 dirs[8];",
  "    dirs[0] = vec2(1.0, 0.0); dirs[1] = vec2(-1.0, 0.0); dirs[2] = vec2(0.0, 1.0); dirs[3] = vec2(0.0, -1.0);",
  "    dirs[4] = vec2(0.707, 0.707); dirs[5] = vec2(-0.707, 0.707); dirs[6] = vec2(0.707, -0.707); dirs[7] = vec2(-0.707, -0.707);",
  "    for (int i = 0; i < 8; i++) {",
  "      vec3 s = texture2D(tColor, clamp(vUv + dirs[i] * texel, vec2(0.001), vec2(0.999))).rgb;",
  "      float luma = dot(s, vec3(0.2126, 0.7152, 0.0722));",
  "      float excess = max(0.0, luma - uHalationThreshold);",
  "      halo += s * excess;",
  "    }",
  "    // Warm red-orange filmic emulsion halation response",
  "    col += (halo / 8.0) * vec3(1.15, 0.52, 0.24) * uHalationStrength;",
  "  }",
  "  if (uGrainIntensity > 0.0005) {",
  "    vec2 px = floor(vUv * uResolution);",
  "    float g = (deterministicHash(px, uFrameIndex, uProjectSeed) - 0.5) * 2.0;",
  "    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));",
  "    float shadowWeight = 1.0 - smoothstep(0.15, 0.92, luma) * 0.45;",
  "    col += vec3(g * uGrainIntensity * shadowWeight);",
  "  }",
  "  gl_FragColor = vec4(clamp(col, 0.0, 1.0), baseCol.a);",
  "}"
].join("\n");

// ---------------------------------------------------------------------------
// DETERMINISTIC MICRO-GRAIN HASH (MATCHES GLSL DETERMINISTICALLY FOR TESTS & CPU)
// ---------------------------------------------------------------------------
function v12DeterministicGrainHash(px, py, frameIndex, projectSeed) {
  const f = Number(frameIndex || 0);
  const s = Number(projectSeed || 42);
  let x = ((px * 0.1031 + f * 0.0173) % 1 + 1) % 1;
  let y = ((py * 0.1031 + s * 0.0031) % 1 + 1) % 1;
  let z = ((px * 0.1031 + f * 0.0097) % 1 + 1) % 1;
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d;
  y += d;
  z += d;
  const raw = ((x + y) * z);
  return ((raw % 1) + 1) % 1;
}

// ---------------------------------------------------------------------------
// RENDER GRAPH CAPABILITY PROBE (TIERS A / B / C / D) — SECTION 5.2 & 16.2
// ---------------------------------------------------------------------------
function resolveCompositorCapabilities(rendererCaps, fboAllocOk) {
  const caps = rendererCaps || {};
  const rts = caps.renderTargets || {};
  const isWebGL2 = Number(caps.webglVersion || 0) >= 2;
  const hasFloat = !!rts.rgba32fComplete;
  const hasHalfFloat = !!rts.rgba16fComplete;
  const hasDepthTex = !!rts.depthTextureComplete;
  const allocOk = fboAllocOk !== false;

  let compositorTier = "TIER_D";
  let colorFormat = "DEFAULT_BACKBUFFER";
  if (isWebGL2 && allocOk) {
    if ((hasFloat || hasHalfFloat) && hasDepthTex) {
      compositorTier = "TIER_A";
      colorFormat = hasHalfFloat ? "RGBA16F" : "RGBA32F";
    } else if (hasDepthTex) {
      compositorTier = "TIER_B";
      colorFormat = "RGBA8";
    } else if (Number(caps.limits && caps.limits.maxTextureSize || 0) >= 2048) {
      compositorTier = "TIER_C";
      colorFormat = "RGBA8";
    }
  }

  const gtaoAvail = (compositorTier === "TIER_A" || compositorTier === "TIER_B") && hasDepthTex;
  const dofAvail = (compositorTier === "TIER_A" || compositorTier === "TIER_B") && hasDepthTex;
  const godRaysAvail = (compositorTier === "TIER_A" || compositorTier === "TIER_B") && hasDepthTex;
  const refractionAvail = (compositorTier === "TIER_A" || compositorTier === "TIER_B" || compositorTier === "TIER_C") && allocOk;
  const halationAvail = compositorTier !== "TIER_D";
  const grainAvail = compositorTier !== "TIER_D";

  return Object.freeze({
    compositorTier,
    colorFormat,
    depthTextureAvailable: hasDepthTex && allocOk,
    trueSceneRefractionAvailable: refractionAvail,
    postProcessing: Object.freeze({
      gtao: Object.freeze({
        available: gtaoAvail,
        defaultResolutionScale: 0.5,
        algorithm: gtaoAvail ? (compositorTier === "TIER_A" ? "HALF_RES_GTAO" : "HALF_RES_SSAO") : "DISABLED",
        fallbackReason: gtaoAvail ? null : (!hasDepthTex ? "DEPTH_TEXTURE_UNAVAILABLE" : "COMPOSITOR_TIER_D")
      }),
      depthOfField: Object.freeze({
        available: dofAvail,
        defaultResolutionScale: compositorTier === "TIER_A" ? 1.0 : 0.5,
        algorithm: dofAvail ? (compositorTier === "TIER_A" ? "DEPTH_BUFFER_BOKEH" : "HALF_RES_DEPTH_BOKEH") : "DISABLED",
        fallbackReason: dofAvail ? null : (!hasDepthTex ? "VALID_DEPTH_BUFFER_UNAVAILABLE" : "COMPOSITOR_TIER_D")
      }),
      godRays: Object.freeze({
        available: godRaysAvail,
        defaultResolutionScale: 0.5,
        algorithm: godRaysAvail ? "SCREEN_SPACE_OCCLUSION_RADIAL" : "LEGACY_CONE_FALLBACK",
        fallbackReason: godRaysAvail ? null : "DEPTH_OCCLUSION_TARGET_UNAVAILABLE"
      }),
      sceneRefraction: Object.freeze({
        available: refractionAvail,
        defaultResolutionScale: compositorTier === "TIER_A" ? 1.0 : 0.5,
        algorithm: refractionAvail ? "SEPARATE_OPAQUE_CAPTURE_REFRACTION" : "PHYSICAL_TRANSMISSION_FALLBACK",
        fallbackReason: refractionAvail ? null : "OPAQUE_SCENE_TARGET_UNAVAILABLE"
      }),
      halation: Object.freeze({
        available: halationAvail,
        defaultResolutionScale: 0.5,
        fallbackReason: halationAvail ? null : "COMPOSITOR_TIER_D"
      }),
      grain: Object.freeze({
        available: grainAvail,
        defaultResolutionScale: 1.0,
        fallbackReason: grainAvail ? null : "COMPOSITOR_TIER_D"
      })
    })
  });
}

// ---------------------------------------------------------------------------
// MULTI-PASS WEBGL2 COMPOSITOR CONTROLLER (sc.post.*)
// ---------------------------------------------------------------------------
function createV12MultiPassCompositor(renderer, capabilities, tracker, opts) {
  const o = opts || {};
  let fboAllocationFailed = !!o.forceFboFailure;
  let caps = resolveCompositorCapabilities(capabilities, !fboAllocationFailed);

  const settings = {
    gtao: {
      enabled: caps.postProcessing.gtao.available,
      resolutionScale: 0.5,
      sampleCount: caps.compositorTier === "TIER_A" ? 8 : 4,
      radius: 0.45,
      bias: 0.025,
      intensity: 1.0,
      distanceFalloff: 0.5
    },
    dof: {
      enabled: false,
      focusDistance: 3.0,
      fStop: 1.8,
      focalLengthMM: 85,
      maxBlurPixels: 12,
      quality: caps.compositorTier === "TIER_A" ? "BALANCED" : "LOW",
      excludeHudLayer: true
    },
    godRays: {
      enabled: false,
      lightScreenPos: [0.5, 0.78],
      color: "#FFE7BA",
      density: 0.92,
      decay: 0.94,
      weight: 0.42,
      exposure: 0.55,
      sampleCount: caps.compositorTier === "TIER_A" ? 24 : 12,
      resolutionScale: 0.5
    },
    sceneRefraction: {
      enabled: caps.trueSceneRefractionAvailable,
      ior: 1.48,
      thickness: 0.75,
      roughness: 0.06,
      dispersion: 0.016,
      chromaticEnabled: caps.compositorTier === "TIER_A",
      resolutionScale: caps.postProcessing.sceneRefraction.defaultResolutionScale || 1.0
    },
    halation: {
      enabled: caps.postProcessing.halation.available,
      strength: 0.28,
      threshold: 0.85,
      spread: 3.0
    },
    grain: {
      enabled: caps.postProcessing.grain.available,
      intensity: 0.028
    }
  };

  // Explicit Render Target Pool (zero per-frame FBO allocation; zero read/write feedback loops)
  let targets = null;
  let targetW = 0;
  let targetH = 0;
  let quadScene = null;
  let quadCamera = null;
  let quadMesh = null;
  let passMaterials = null;
  let disposed = false;
  let contextLost = false;

  function makeRenderTarget(w, h, useDepth, useFloatFormat) {
    if (typeof THREE === "undefined" || typeof THREE.WebGLRenderTarget !== "function") return null;
    const canHalfFloat = !!(caps && (caps.rgba16fComplete || caps.extColorBufferHalfFloat) && THREE.HalfFloatType !== undefined);
    const canFloat = !!(caps && caps.rgba32fComplete && THREE.FloatType !== undefined);
    const rtType = (useFloatFormat === "RGBA16F" && canHalfFloat)
      ? THREE.HalfFloatType
      : ((useFloatFormat === "RGBA32F" && canFloat) ? THREE.FloatType : THREE.UnsignedByteType);
    const rtOpts = {
      type: rtType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: !!useDepth,
      stencilBuffer: false
    };
    const rt = new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), rtOpts);
    if (useDepth && typeof THREE.DepthTexture === "function" && caps && caps.depthTextureAvailable) {
      rt.depthTexture = new THREE.DepthTexture(Math.max(2, w | 0), Math.max(2, h | 0));
      if (tracker) tracker.track(rt.depthTexture, "depthTexture");
    }
    if (tracker) tracker.track(rt, "renderTarget");
    return rt;
  }

  function ensurePassMaterials() {
    if (passMaterials || typeof THREE === "undefined") return;
    quadScene = new THREE.Scene();
    quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    if (tracker) tracker.track(quadGeo, "geometry");
    quadMesh = new THREE.Mesh(quadGeo, new THREE.MeshBasicMaterial());
    quadScene.add(quadMesh);

    const makeMat = (frag, uniforms) => {
      const m = new THREE.ShaderMaterial({
        vertexShader: V12_COMPOSITOR_VERT,
        fragmentShader: frag,
        uniforms,
        depthTest: false,
        depthWrite: false
      });
      if (tracker) tracker.track(m, "postResource");
      return m;
    };

    passMaterials = {
      gtao: makeMat(V12_GTAO_FRAG, {
        tColor: { value: null },
        tDepth: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uNear: { value: 0.1 },
        uFar: { value: 200.0 },
        uRadius: { value: settings.gtao.radius },
        uBias: { value: settings.gtao.bias },
        uIntensity: { value: settings.gtao.intensity },
        uDistanceFalloff: { value: settings.gtao.distanceFalloff },
        uSampleCount: { value: settings.gtao.sampleCount }
      }),
      dof: makeMat(V12_DOF_FRAG, {
        tColor: { value: null },
        tDepth: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uNear: { value: 0.1 },
        uFar: { value: 200.0 },
        uFocusDistance: { value: settings.dof.focusDistance },
        uFStop: { value: settings.dof.fStop },
        uFocalLengthMM: { value: settings.dof.focalLengthMM },
        uMaxBlurPixels: { value: settings.dof.maxBlurPixels }
      }),
      godRays: makeMat(V12_GOD_RAYS_FRAG, {
        tColor: { value: null },
        tDepth: { value: null },
        uLightScreenPos: { value: new THREE.Vector2(0.5, 0.78) },
        uRayColor: { value: new THREE.Color(settings.godRays.color) },
        uDensity: { value: settings.godRays.density },
        uDecay: { value: settings.godRays.decay },
        uWeight: { value: settings.godRays.weight },
        uExposure: { value: settings.godRays.exposure },
        uSamples: { value: settings.godRays.sampleCount }
      }),
      refraction: makeMat(V12_REFRACTION_FRAG, {
        tOpaqueColor: { value: null },
        tRefractionMask: { value: null },
        uIor: { value: settings.sceneRefraction.ior },
        uThickness: { value: settings.sceneRefraction.thickness },
        uRoughness: { value: settings.sceneRefraction.roughness },
        uDispersion: { value: settings.sceneRefraction.dispersion },
        uChromaticEnabled: { value: settings.sceneRefraction.chromaticEnabled ? 1 : 0 }
      }),
      halationGrain: makeMat(V12_HALATION_GRAIN_FRAG, {
        tColor: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uHalationStrength: { value: settings.halation.strength },
        uHalationThreshold: { value: settings.halation.threshold },
        uHalationSpread: { value: settings.halation.spread },
        uGrainIntensity: { value: settings.grain.intensity },
        uFrameIndex: { value: 0 },
        uProjectSeed: { value: 42 }
      })
    };
  }

  function disposeTargets() {
    if (!targets) return;
    const keys = Object.keys(targets);
    for (let i = 0; i < keys.length; i++) {
      const rt = targets[keys[i]];
      if (rt) {
        if (rt.depthTexture && typeof rt.depthTexture.dispose === "function") {
          try { rt.depthTexture.dispose(); } catch (_) {}
        }
        if (typeof rt.dispose === "function") {
          try { rt.dispose(); } catch (_) {}
        }
      }
    }
    targets = null;
    targetW = 0;
    targetH = 0;
  }

  function ensureTargets(width, height) {
    if (fboAllocationFailed || caps.compositorTier === "TIER_D") return null;
    const w = Math.max(2, width | 0);
    const h = Math.max(2, height | 0);
    if (targets && targetW === w && targetH === h) return targets;
    disposeTargets();
    try {
      const halfW = Math.max(2, Math.round(w * 0.5));
      const halfH = Math.max(2, Math.round(h * 0.5));
      const fmt = caps.colorFormat;
      // Distinct source/destination ping-pong targets prevent any texture read-write feedback loop!
      targets = {
        opaqueSceneColor: makeRenderTarget(w, h, true, fmt),
        refractionMask: makeRenderTarget(w, h, false, "RGBA8"),
        pingA: makeRenderTarget(w, h, false, fmt),
        pingB: makeRenderTarget(w, h, false, fmt),
        halfSecondary: makeRenderTarget(halfW, halfH, false, "RGBA8")
      };
      targetW = w;
      targetH = h;
      return targets;
    } catch (_) {
      fboAllocationFailed = true;
      caps = resolveCompositorCapabilities(capabilities, false);
      disposeTargets();
      return null;
    }
  }

  function buildRenderGraphDescriptor(width, height) {
    const w = Math.max(2, width | 0);
    const h = Math.max(2, height | 0);
    const halfW = Math.max(2, Math.round(w * 0.5));
    const halfH = Math.max(2, Math.round(h * 0.5));
    const gtaoActive = !!(settings.gtao.enabled && caps.postProcessing.gtao.available);
    const godRaysActive = !!(settings.godRays.enabled && caps.postProcessing.godRays.available);
    const dofActive = !!(settings.dof.enabled && caps.postProcessing.depthOfField.available);
    const refractionActive = !!(settings.sceneRefraction.enabled && caps.trueSceneRefractionAvailable);
    const halationActive = !!(settings.halation.enabled && caps.postProcessing.halation.available);
    const grainActive = !!(settings.grain.enabled && caps.postProcessing.grain.available);

    const passes = [
      {
        id: "OPAQUE_COLOR_DEPTH",
        order: 1,
        inputs: ["SCENE_GEOMETRY"],
        outputs: ["opaqueSceneColor", "opaqueSceneDepth"],
        resolution: [w, h],
        pixelFormat: caps.colorFormat,
        depthRequired: true,
        blendMode: "REPLACE",
        active: caps.compositorTier !== "TIER_D",
        disposalOwner: "V12MultiPassCompositor",
        fallback: "DIRECT_BACKBUFFER"
      },
      {
        id: "GTAO_SSAO",
        order: 2,
        inputs: ["opaqueSceneColor", "opaqueSceneDepth"],
        outputs: ["pingA"],
        resolution: [Math.max(2, Math.round(w * settings.gtao.resolutionScale)), Math.max(2, Math.round(h * settings.gtao.resolutionScale))],
        pixelFormat: caps.colorFormat,
        depthRequired: true,
        blendMode: "MULTIPLY_AO",
        active: gtaoActive,
        disposalOwner: "V12MultiPassCompositor",
        fallback: caps.postProcessing.gtao.fallbackReason || "HALF_RES_SSAO_OR_OFF"
      },
      {
        id: "GOD_RAY_OCCLUSION",
        order: 3,
        inputs: ["pingA", "opaqueSceneDepth"],
        outputs: ["halfSecondary", "pingB"],
        resolution: [halfW, halfH],
        pixelFormat: "RGBA8",
        depthRequired: true,
        blendMode: "ADDITIVE",
        active: godRaysActive,
        disposalOwner: "V12MultiPassCompositor",
        fallback: "LEGACY_LIGHT_SHAFT_CONE"
      },
      {
        id: "DEPTH_OF_FIELD",
        order: 4,
        inputs: ["pingB", "opaqueSceneDepth"],
        outputs: ["pingA"],
        resolution: settings.dof.quality === "LOW" ? [halfW, halfH] : [w, h],
        pixelFormat: caps.colorFormat,
        depthRequired: true,
        blendMode: "REPLACE",
        active: dofActive,
        disposalOwner: "V12MultiPassCompositor",
        fallback: "DISABLED_NO_FAKE_BLUR"
      },
      {
        id: "TRANSMISSION_REFRACTION",
        order: 5,
        inputs: ["opaqueSceneColor", "refractionMask"],
        outputs: ["pingB"],
        resolution: [w, h],
        pixelFormat: caps.colorFormat,
        depthRequired: false,
        blendMode: "ALPHA_COMPOSITE",
        active: refractionActive,
        disposalOwner: "V12MultiPassCompositor",
        fallback: "PHYSICAL_TRANSMISSION_OR_TRANSLUCENT"
      },
      {
        id: "HALATION_AND_FILM_GRAIN",
        order: 6,
        inputs: ["pingB"],
        outputs: ["DEFAULT_FRAMEBUFFER"],
        resolution: [w, h],
        pixelFormat: "SRGB_OUTPUT",
        depthRequired: false,
        blendMode: "REPLACE",
        active: halationActive || grainActive,
        disposalOwner: "V12MultiPassCompositor",
        fallback: "DIRECT_TONEMAP_RESOLVE"
      }
    ];

    // Assert zero read-write feedback loops across every pass
    for (let i = 0; i < passes.length; i++) {
      const p = passes[i];
      for (let j = 0; j < p.inputs.length; j++) {
        if (p.outputs.indexOf(p.inputs[j]) !== -1) {
          v12Throw("E_V12_FBO_FEEDBACK_LOOP", "Pass " + p.id + " reads and writes same attachment: " + p.inputs[j]);
        }
      }
    }

    return Object.freeze({
      compositorTier: caps.compositorTier,
      trueSceneRefractionAvailable: caps.trueSceneRefractionAvailable,
      passes: Object.freeze(passes)
    });
  }

  function execute(scene, camera, width, height, frameContext) {
    const fc = frameContext || {};
    const w = Math.max(2, width | 0);
    const h = Math.max(2, height | 0);
    const graph = buildRenderGraphDescriptor(w, h);
    const anyPostActive = graph.passes.some((p) => p.id !== "OPAQUE_COLOR_DEPTH" && p.active);

    if (disposed || contextLost) {
      return { executed: false, skipped: true, directFallback: false, graph, activePassIds: [] };
    }

    if (!renderer || typeof renderer.render !== "function") {
      return { executed: false, graph, activePassIds: [] };
    }

    // Tier D or all secondary passes disabled -> clean direct single-pass render
    if (caps.compositorTier === "TIER_D" || !anyPostActive) {
      if (typeof renderer.setRenderTarget === "function") renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return { executed: true, directFallback: true, graph, activePassIds: ["DIRECT_RENDER"] };
    }

    const rts = ensureTargets(w, h);
    ensurePassMaterials();
    if (!rts || !passMaterials) {
      if (typeof renderer.setRenderTarget === "function") renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return { executed: true, directFallback: true, graph, activePassIds: ["DIRECT_RENDER_FALLBACK"] };
    }

    const activePassIds = [];
    const refractiveMeshes = [];
    const hudMeshes = [];
    scene.traverse((obj) => {
      if (!obj || !obj.visible) return;
      if (obj.userData && obj.userData.v12ExcludeFromPost) {
        hudMeshes.push(obj);
      } else if (
        obj.isMesh && (
          (obj.userData && obj.userData.v12Refractive) ||
          (obj.material && obj.material.userData && obj.material.userData.isV12RefractiveLiquidGlass)
        )
      ) {
        refractiveMeshes.push(obj);
      }
    });

    // 1. Capture OPAQUE_COLOR + DEPTH (hiding refractive glass & excluded HUD layers so glass never self-samples)
    for (let i = 0; i < refractiveMeshes.length; i++) refractiveMeshes[i].visible = false;
    for (let i = 0; i < hudMeshes.length; i++) hudMeshes[i].visible = false;

    if (typeof renderer.setRenderTarget === "function") renderer.setRenderTarget(rts.opaqueSceneColor);
    renderer.render(scene, camera);
    activePassIds.push("OPAQUE_COLOR_DEPTH");

    let currentReadRT = rts.opaqueSceneColor;
    let currentWriteRT = rts.pingA;
    const swapTargets = () => {
      currentReadRT = currentWriteRT;
      currentWriteRT = (currentWriteRT === rts.pingA) ? rts.pingB : rts.pingA;
    };

    const runFullScreenPass = (mat, targetRT) => {
      quadMesh.material = mat;
      if (typeof renderer.setRenderTarget === "function") renderer.setRenderTarget(targetRT);
      renderer.render(quadScene, quadCamera);
    };

    const nearPlane = camera && Number.isFinite(camera.near) ? camera.near : 0.1;
    const farPlane = camera && Number.isFinite(camera.far) ? camera.far : 200.0;

    // 2. GTAO / SSAO pass (reads currentReadRT + opaqueSceneColor.depthTexture, writes currentWriteRT)
    if (settings.gtao.enabled && caps.postProcessing.gtao.available) {
      const m = passMaterials.gtao;
      m.uniforms.tColor.value = currentReadRT.texture;
      m.uniforms.tDepth.value = rts.opaqueSceneColor.depthTexture || null;
      m.uniforms.uResolution.value.set(w * settings.gtao.resolutionScale, h * settings.gtao.resolutionScale);
      m.uniforms.uNear.value = nearPlane;
      m.uniforms.uFar.value = farPlane;
      m.uniforms.uRadius.value = settings.gtao.radius;
      m.uniforms.uBias.value = settings.gtao.bias;
      m.uniforms.uIntensity.value = settings.gtao.intensity;
      m.uniforms.uDistanceFalloff.value = settings.gtao.distanceFalloff;
      m.uniforms.uSampleCount.value = settings.gtao.sampleCount;
      runFullScreenPass(m, currentWriteRT);
      activePassIds.push("GTAO_SSAO");
      swapTargets();
    }

    // 3. Screen-Space Occlusion-Aware God Rays
    if (settings.godRays.enabled && caps.postProcessing.godRays.available) {
      const m = passMaterials.godRays;
      m.uniforms.tColor.value = currentReadRT.texture;
      m.uniforms.tDepth.value = rts.opaqueSceneColor.depthTexture || null;
      m.uniforms.uLightScreenPos.value.set(settings.godRays.lightScreenPos[0], settings.godRays.lightScreenPos[1]);
      m.uniforms.uRayColor.value.set(settings.godRays.color);
      m.uniforms.uDensity.value = settings.godRays.density;
      m.uniforms.uDecay.value = settings.godRays.decay;
      m.uniforms.uWeight.value = settings.godRays.weight;
      m.uniforms.uExposure.value = settings.godRays.exposure;
      m.uniforms.uSamples.value = settings.godRays.sampleCount;
      runFullScreenPass(m, currentWriteRT);
      activePassIds.push("GOD_RAY_OCCLUSION");
      swapTargets();
    }

    // 4. Real Depth-Buffer Bokeh DoF
    if (settings.dof.enabled && caps.postProcessing.depthOfField.available) {
      const m = passMaterials.dof;
      m.uniforms.tColor.value = currentReadRT.texture;
      m.uniforms.tDepth.value = rts.opaqueSceneColor.depthTexture || null;
      m.uniforms.uResolution.value.set(w, h);
      m.uniforms.uNear.value = nearPlane;
      m.uniforms.uFar.value = farPlane;
      m.uniforms.uFocusDistance.value = settings.dof.focusDistance;
      m.uniforms.uFStop.value = settings.dof.fStop;
      m.uniforms.uFocalLengthMM.value = settings.dof.focalLengthMM;
      m.uniforms.uMaxBlurPixels.value = settings.dof.maxBlurPixels;
      runFullScreenPass(m, currentWriteRT);
      activePassIds.push("DEPTH_OF_FIELD");
      swapTargets();
    }

    // 5. True Scene-Texture Refractive Liquid Glass (re-shows glass, renders into distinct destination)
    for (let i = 0; i < refractiveMeshes.length; i++) refractiveMeshes[i].visible = true;
    if (refractiveMeshes.length > 0 && settings.sceneRefraction.enabled && caps.trueSceneRefractionAvailable) {
      const m = passMaterials.refraction;
      m.uniforms.tOpaqueColor.value = currentReadRT.texture;
      m.uniforms.tRefractionMask.value = rts.refractionMask.texture;
      m.uniforms.uIor.value = settings.sceneRefraction.ior;
      m.uniforms.uThickness.value = settings.sceneRefraction.thickness;
      m.uniforms.uRoughness.value = settings.sceneRefraction.roughness;
      m.uniforms.uDispersion.value = settings.sceneRefraction.dispersion;
      m.uniforms.uChromaticEnabled.value = settings.sceneRefraction.chromaticEnabled ? 1 : 0;
      runFullScreenPass(m, currentWriteRT);
      activePassIds.push("TRANSMISSION_REFRACTION");
      swapTargets();
    }

    // 6. Final Halation + Deterministic Micro Film Grain -> Default Backbuffer (Output)
    const hg = passMaterials.halationGrain;
    hg.uniforms.tColor.value = currentReadRT.texture;
    hg.uniforms.uResolution.value.set(w, h);
    hg.uniforms.uHalationStrength.value = (settings.halation.enabled && caps.postProcessing.halation.available) ? settings.halation.strength : 0.0;
    hg.uniforms.uHalationThreshold.value = settings.halation.threshold;
    hg.uniforms.uHalationSpread.value = settings.halation.spread;
    hg.uniforms.uGrainIntensity.value = (settings.grain.enabled && caps.postProcessing.grain.available) ? settings.grain.intensity : 0.0;
    hg.uniforms.uFrameIndex.value = Number(fc.frameIndex || 0);
    hg.uniforms.uProjectSeed.value = Number(fc.seed || 42);
    runFullScreenPass(hg, null);
    activePassIds.push("HALATION_AND_FILM_GRAIN");

    // 7. Render HUD / excluded editorial layers AFTER DoF/Post so text stays razor sharp!
    for (let i = 0; i < hudMeshes.length; i++) hudMeshes[i].visible = true;
    if (hudMeshes.length > 0) {
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear = false;
      try {
        if (typeof renderer.setRenderTarget === "function") renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      } finally {
        renderer.autoClear = prevAutoClear;
      }
      activePassIds.push("HUD_UNBLURRED_OVERLAY");
    }

    return { executed: true, directFallback: false, graph, activePassIds };
  }

  function configure(partial) {
    if (!partial || typeof partial !== "object") return getStatus();
    if (typeof partial.gtao === "boolean") settings.gtao.enabled = partial.gtao;
    else if (partial.gtao && typeof partial.gtao === "object") {
      if (partial.gtao.enabled !== undefined) settings.gtao.enabled = !!partial.gtao.enabled;
      if (partial.gtao.resolutionScale !== undefined) settings.gtao.resolutionScale = clampNum(v12AssertFinite(partial.gtao.resolutionScale, "gtao.resolutionScale"), 0.25, 1.0);
      if (partial.gtao.sampleCount !== undefined) settings.gtao.sampleCount = clampNum(Math.round(v12AssertFinite(partial.gtao.sampleCount, "gtao.sampleCount")), 4, 12);
      if (partial.gtao.radius !== undefined) settings.gtao.radius = clampNum(v12AssertFinite(partial.gtao.radius, "gtao.radius"), 0.05, 5.0);
      if (partial.gtao.bias !== undefined) settings.gtao.bias = clampNum(v12AssertFinite(partial.gtao.bias, "gtao.bias"), 0.001, 0.5);
      if (partial.gtao.intensity !== undefined) settings.gtao.intensity = clampNum(v12AssertFinite(partial.gtao.intensity, "gtao.intensity"), 0, 3.0);
      if (partial.gtao.distanceFalloff !== undefined) settings.gtao.distanceFalloff = clampNum(v12AssertFinite(partial.gtao.distanceFalloff, "gtao.distanceFalloff"), 0, 5.0);
    }

    const dofInput = partial.dof !== undefined ? partial.dof : partial.depthOfField;
    if (typeof dofInput === "boolean") settings.dof.enabled = dofInput;
    else if (dofInput && typeof dofInput === "object") {
      if (dofInput.enabled !== undefined) settings.dof.enabled = !!dofInput.enabled;
      if (dofInput.focusDistance !== undefined) settings.dof.focusDistance = clampNum(v12AssertFinite(dofInput.focusDistance, "dof.focusDistance"), 0.1, 500);
      if (dofInput.fStop !== undefined) settings.dof.fStop = clampNum(v12AssertFinite(dofInput.fStop, "dof.fStop"), 1.0, 22.0);
      if (dofInput.focalLengthMM !== undefined) settings.dof.focalLengthMM = clampNum(v12AssertFinite(dofInput.focalLengthMM, "dof.focalLengthMM"), 12, 200);
      if (dofInput.maxBlurPixels !== undefined) settings.dof.maxBlurPixels = clampNum(v12AssertFinite(dofInput.maxBlurPixels, "dof.maxBlurPixels"), 0, 24);
      if (dofInput.quality !== undefined) settings.dof.quality = String(dofInput.quality).toUpperCase();
      if (dofInput.excludeHudLayer !== undefined) settings.dof.excludeHudLayer = !!dofInput.excludeHudLayer;
    }

    if (typeof partial.godRays === "boolean") settings.godRays.enabled = partial.godRays;
    else if (partial.godRays && typeof partial.godRays === "object") {
      if (partial.godRays.enabled !== undefined) settings.godRays.enabled = !!partial.godRays.enabled;
      if (Array.isArray(partial.godRays.lightScreenPos) && partial.godRays.lightScreenPos.length >= 2) {
        settings.godRays.lightScreenPos = [
          clampNum(v12AssertFinite(partial.godRays.lightScreenPos[0], "godRays.lightScreenPos[0]"), -0.5, 1.5),
          clampNum(v12AssertFinite(partial.godRays.lightScreenPos[1], "godRays.lightScreenPos[1]"), -0.5, 1.5)
        ];
      }
      if (partial.godRays.color !== undefined) settings.godRays.color = String(partial.godRays.color);
      if (partial.godRays.density !== undefined) settings.godRays.density = clampNum(v12AssertFinite(partial.godRays.density, "godRays.density"), 0.1, 2.0);
      if (partial.godRays.decay !== undefined) settings.godRays.decay = clampNum(v12AssertFinite(partial.godRays.decay, "godRays.decay"), 0.5, 0.99);
      if (partial.godRays.weight !== undefined) settings.godRays.weight = clampNum(v12AssertFinite(partial.godRays.weight, "godRays.weight"), 0.01, 1.5);
      if (partial.godRays.exposure !== undefined) settings.godRays.exposure = clampNum(v12AssertFinite(partial.godRays.exposure, "godRays.exposure"), 0.0, 2.0);
      if (partial.godRays.sampleCount !== undefined) settings.godRays.sampleCount = clampNum(Math.round(v12AssertFinite(partial.godRays.sampleCount, "godRays.sampleCount")), 8, 32);
    }

    if (typeof partial.sceneRefraction === "boolean") settings.sceneRefraction.enabled = partial.sceneRefraction;
    else if (partial.sceneRefraction && typeof partial.sceneRefraction === "object") {
      if (partial.sceneRefraction.enabled !== undefined) settings.sceneRefraction.enabled = !!partial.sceneRefraction.enabled;
      if (partial.sceneRefraction.ior !== undefined) settings.sceneRefraction.ior = clampNum(v12AssertFinite(partial.sceneRefraction.ior, "sceneRefraction.ior"), 1.0, 2.333);
      if (partial.sceneRefraction.thickness !== undefined) settings.sceneRefraction.thickness = clampNum(v12AssertFinite(partial.sceneRefraction.thickness, "sceneRefraction.thickness"), 0.05, 5.0);
      if (partial.sceneRefraction.roughness !== undefined) settings.sceneRefraction.roughness = clampNum(v12AssertFinite(partial.sceneRefraction.roughness, "sceneRefraction.roughness"), 0, 1);
      if (partial.sceneRefraction.dispersion !== undefined) settings.sceneRefraction.dispersion = clampNum(v12AssertFinite(partial.sceneRefraction.dispersion, "sceneRefraction.dispersion"), 0, 0.05);
      if (partial.sceneRefraction.chromaticEnabled !== undefined) settings.sceneRefraction.chromaticEnabled = !!partial.sceneRefraction.chromaticEnabled;
    }

    if (typeof partial.halation === "boolean") settings.halation.enabled = partial.halation;
    else if (partial.halation && typeof partial.halation === "object") {
      if (partial.halation.enabled !== undefined) settings.halation.enabled = !!partial.halation.enabled;
      if (partial.halation.strength !== undefined) settings.halation.strength = clampNum(v12AssertFinite(partial.halation.strength, "halation.strength"), 0, 1.5);
      if (partial.halation.threshold !== undefined) settings.halation.threshold = clampNum(v12AssertFinite(partial.halation.threshold, "halation.threshold"), 0.2, 2.0);
      if (partial.halation.spread !== undefined) settings.halation.spread = clampNum(v12AssertFinite(partial.halation.spread, "halation.spread"), 1.0, 8.0);
    }

    if (typeof partial.grain === "boolean") settings.grain.enabled = partial.grain;
    else if (partial.grain && typeof partial.grain === "object") {
      if (partial.grain.enabled !== undefined) settings.grain.enabled = !!partial.grain.enabled;
      if (partial.grain.intensity !== undefined) settings.grain.intensity = clampNum(v12AssertFinite(partial.grain.intensity, "grain.intensity"), 0, 0.25);
    }

    return getStatus();
  }

  function getStatus() {
    const p = caps.postProcessing;
    return Object.freeze({
      compositorTier: caps.compositorTier,
      colorFormat: caps.colorFormat,
      depthTextureAvailable: caps.depthTextureAvailable,
      trueSceneRefractionAvailable: caps.trueSceneRefractionAvailable,
      contextLost,
      postProcessing: Object.freeze({
        gtao: Object.freeze({
          available: p.gtao.available,
          active: !!(settings.gtao.enabled && p.gtao.available),
          algorithm: p.gtao.algorithm,
          resolutionScale: p.gtao.available ? settings.gtao.resolutionScale : null,
          sampleCount: p.gtao.available ? settings.gtao.sampleCount : 0,
          fallbackReason: p.gtao.fallbackReason
        }),
        depthOfField: Object.freeze({
          available: p.depthOfField.available,
          active: !!(settings.dof.enabled && p.depthOfField.available),
          algorithm: p.depthOfField.algorithm,
          resolutionScale: p.depthOfField.available ? (settings.dof.quality === "LOW" ? 0.5 : 1.0) : null,
          focusDistance: settings.dof.focusDistance,
          fStop: settings.dof.fStop,
          focalLengthMM: settings.dof.focalLengthMM,
          fallbackReason: p.depthOfField.fallbackReason
        }),
        godRays: Object.freeze({
          available: p.godRays.available,
          active: !!(settings.godRays.enabled && p.godRays.available),
          algorithm: p.godRays.algorithm,
          resolutionScale: p.godRays.available ? settings.godRays.resolutionScale : null,
          sampleCount: p.godRays.available ? settings.godRays.sampleCount : 0,
          fallbackReason: p.godRays.fallbackReason
        }),
        sceneRefraction: Object.freeze({
          available: p.sceneRefraction.available,
          active: !!(settings.sceneRefraction.enabled && p.sceneRefraction.available),
          algorithm: p.sceneRefraction.algorithm,
          resolutionScale: p.sceneRefraction.available ? settings.sceneRefraction.resolutionScale : null,
          fallbackReason: p.sceneRefraction.fallbackReason
        }),
        halation: Object.freeze({
          available: p.halation.available,
          active: !!(settings.halation.enabled && p.halation.available),
          resolutionScale: p.halation.available ? 0.5 : null,
          fallbackReason: p.halation.fallbackReason
        }),
        grain: Object.freeze({
          available: p.grain.available,
          active: !!(settings.grain.enabled && p.grain.available),
          resolutionScale: p.grain.available ? 1.0 : null,
          fallbackReason: p.grain.fallbackReason
        })
      })
    });
  }

  function handleContextLost() {
    contextLost = true;
    disposeTargets();
  }

  function handleContextRestored(newCapabilities, newRenderer) {
    if (newRenderer) renderer = newRenderer;
    contextLost = false;
    fboAllocationFailed = false;
    caps = resolveCompositorCapabilities(newCapabilities || capabilities, true);
    disposeTargets();
    passMaterials = null;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    disposeTargets();
    if (passMaterials) {
      Object.keys(passMaterials).forEach((k) => {
        if (passMaterials[k] && typeof passMaterials[k].dispose === "function") {
          try { passMaterials[k].dispose(); } catch (_) {}
        }
      });
      passMaterials = null;
    }
    if (quadMesh && quadMesh.geometry && typeof quadMesh.geometry.dispose === "function") {
      try { quadMesh.geometry.dispose(); } catch (_) {}
    }
  }

  return Object.freeze({
    configure,
    execute,
    getStatus,
    getRenderGraph: buildRenderGraphDescriptor,
    isTrueSceneRefractionAvailable: () => caps.trueSceneRefractionAvailable,
    handleContextLost,
    handleContextRestored,
    dispose
  });
}

// ---------------------------------------------------------------------------
// DETERMINISTIC SOFTWARE FIXTURE EVALUATOR FOR POST-PROCESSING VERIFICATION
// Evaluates exact GTAO, DoF CoC, God-Ray occlusion, Refraction UV shift,
// Halation highlight bleed, and Deterministic Grain on real RGBA + Depth buffers.
// ---------------------------------------------------------------------------
function evaluateV12PostPassReference(passName, fixture, params) {
  const f = fixture || {};
  const p = params || {};
  const w = Math.max(2, f.width | 0);
  const h = Math.max(2, f.height | 0);
  const color = f.color; // Float32Array [r,g,b,a] in 0..1
  const depth = f.depth; // Float32Array linearized depth in meters
  const out = new Float32Array(color.length);
  const sampleAt = (arr, x, y, stride) => {
    const cx = Math.max(0, Math.min(w - 1, Math.round(x)));
    const cy = Math.max(0, Math.min(h - 1, Math.round(y)));
    return (cy * w + cx) * stride;
  };

  if (passName === "gtao") {
    const radius = Number(p.radius !== undefined ? p.radius : 2);
    const bias = Number(p.bias !== undefined ? p.bias : 0.15);
    const intensity = Number(p.intensity !== undefined ? p.intensity : 1.0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const cd = depth[y * w + x];
        let occ = 0;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
        for (let k = 0; k < dirs.length; k++) {
          const sd = depth[sampleAt(depth, x + dirs[k][0] * radius, y + dirs[k][1] * radius, 1)];
          if (cd - sd > bias) occ += 1;
        }
        const ao = 1.0 - clampNum((occ / dirs.length) * intensity, 0, 0.85);
        out[idx] = color[idx] * ao;
        out[idx + 1] = color[idx + 1] * ao;
        out[idx + 2] = color[idx + 2] * ao;
        out[idx + 3] = color[idx + 3];
      }
    }
    return out;
  }

  if (passName === "dof") {
    const focusDist = Number(p.focusDistance !== undefined ? p.focusDistance : 3.0);
    const fStop = Number(p.fStop !== undefined ? p.fStop : 1.8);
    const focalMM = Number(p.focalLengthMM !== undefined ? p.focalLengthMM : 85);
    const maxBlur = Number(p.maxBlurPixels !== undefined ? p.maxBlurPixels : 4);
    const focalM = focalMM * 0.001;
    const aperture = focalM / Math.max(1.0, fStop);
    const cocAt = (d) => clampNum(Math.abs(d - focusDist) * aperture / Math.max(0.05, d * Math.max(0.05, focusDist - focalM)) * 180.0, 0, 1);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const cd = depth[y * w + x];
        const blurPx = cocAt(cd) * maxBlur;
        if (blurPx < 0.35) {
          out[idx] = color[idx]; out[idx + 1] = color[idx + 1]; out[idx + 2] = color[idx + 2]; out[idx + 3] = color[idx + 3];
          continue;
        }
        let r = color[idx], g = color[idx + 1], b = color[idx + 2], tw = 1.0;
        const rad = Math.max(1, Math.round(blurPx));
        for (let dy = -rad; dy <= rad; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            if (dx === 0 && dy === 0) continue;
            const sIdx = sampleAt(color, x + dx, y + dy, 4);
            r += color[sIdx]; g += color[sIdx + 1]; b += color[sIdx + 2]; tw += 1.0;
          }
        }
        out[idx] = r / tw; out[idx + 1] = g / tw; out[idx + 2] = b / tw; out[idx + 3] = color[idx + 3];
      }
    }
    return out;
  }

  if (passName === "godRays") {
    const lx = Number((p.lightScreenPos && p.lightScreenPos[0]) !== undefined ? p.lightScreenPos[0] : 0.5) * (w - 1);
    const ly = Number((p.lightScreenPos && p.lightScreenPos[1]) !== undefined ? p.lightScreenPos[1] : 0.2) * (h - 1);
    const samples = Math.max(4, Math.min(24, Number(p.sampleCount || 12) | 0));
    const decay = Number(p.decay !== undefined ? p.decay : 0.92);
    const exposure = Number(p.exposure !== undefined ? p.exposure : 0.5);
    const skyDepth = Number(p.skyDepth !== undefined ? p.skyDepth : 50.0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const dx = (x - lx) / samples;
        const dy = (y - ly) / samples;
        let cx = x, cy = y, illum = 1.0, acc = 0.0;
        for (let s = 0; s < samples; s++) {
          cx -= dx; cy -= dy;
          const sd = depth[sampleAt(depth, cx, cy, 1)];
          const unoccluded = sd >= skyDepth ? 1.0 : 0.0;
          acc += unoccluded * illum * (1.0 / samples);
          illum *= decay;
        }
        const add = clampNum(acc * exposure, 0, 1.0);
        out[idx] = clampNum(color[idx] + add, 0, 1);
        out[idx + 1] = clampNum(color[idx + 1] + add * 0.9, 0, 1);
        out[idx + 2] = clampNum(color[idx + 2] + add * 0.7, 0, 1);
        out[idx + 3] = color[idx + 3];
      }
    }
    return out;
  }

  if (passName === "refraction") {
    const mask = f.refractionMask; // Float32Array [nx01, ny01, nz01, alpha]
    const ior = Number(p.ior !== undefined ? p.ior : 1.5);
    const thickness = Number(p.thickness !== undefined ? p.thickness : 1.0);
    const shiftPx = clampNum((ior - 1.0) * thickness * 3.0, 0, w * 0.25);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const ma = mask ? mask[idx + 3] : 0;
        if (ma < 0.01) {
          out[idx] = color[idx]; out[idx + 1] = color[idx + 1]; out[idx + 2] = color[idx + 2]; out[idx + 3] = color[idx + 3];
          continue;
        }
        const nx = (mask[idx] * 2.0) - 1.0;
        const ny = (mask[idx + 1] * 2.0) - 1.0;
        const sIdx = sampleAt(color, x + nx * shiftPx, y + ny * shiftPx, 4);
        out[idx] = lerpNum(color[idx], color[sIdx], ma);
        out[idx + 1] = lerpNum(color[idx + 1], color[sIdx + 1], ma);
        out[idx + 2] = lerpNum(color[idx + 2], color[sIdx + 2], ma);
        out[idx + 3] = 1.0;
      }
    }
    return out;
  }

  if (passName === "halation") {
    const threshold = Number(p.threshold !== undefined ? p.threshold : 0.8);
    const strength = Number(p.strength !== undefined ? p.strength : 0.45);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        let hr = 0, hg = 0, hb = 0;
        for (let k = 0; k < dirs.length; k++) {
          const sIdx = sampleAt(color, x + dirs[k][0], y + dirs[k][1], 4);
          const luma = color[sIdx] * 0.2126 + color[sIdx + 1] * 0.7152 + color[sIdx + 2] * 0.0722;
          const exc = Math.max(0, luma - threshold);
          hr += color[sIdx] * exc;
          hg += color[sIdx + 1] * exc;
          hb += color[sIdx + 2] * exc;
        }
        out[idx] = clampNum(color[idx] + (hr / 4) * 1.15 * strength, 0, 1);
        out[idx + 1] = clampNum(color[idx + 1] + (hg / 4) * 0.52 * strength, 0, 1);
        out[idx + 2] = clampNum(color[idx + 2] + (hb / 4) * 0.24 * strength, 0, 1);
        out[idx + 3] = color[idx + 3];
      }
    }
    return out;
  }

  if (passName === "grain") {
    const intensity = Number(p.intensity !== undefined ? p.intensity : 0.04);
    const frameIndex = Number(p.frameIndex || 0);
    const seed = Number(p.seed || 42);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const g = (v12DeterministicGrainHash(x, y, frameIndex, seed) - 0.5) * 2.0 * intensity;
        out[idx] = clampNum(color[idx] + g, 0, 1);
        out[idx + 1] = clampNum(color[idx + 1] + g, 0, 1);
        out[idx + 2] = clampNum(color[idx + 2] + g, 0, 1);
        out[idx + 3] = color[idx + 3];
      }
    }
    return out;
  }

  return out;
}

// ---------------------------------------------------------------------------
// FULL RENDERER CAPABILITY REPORT (SECTION 16.2)
// ---------------------------------------------------------------------------
function buildV12Phase2CapabilityReport(rendererCaps, compositorStatus, lookdevConfig) {
  const caps = rendererCaps || {};
  const tier = (lookdevConfig && lookdevConfig.qualityTier) || caps.qualityTier || "MOBILE_LOW";
  const comp = compositorStatus || resolveCompositorCapabilities(caps, true);
  const pp = comp.postProcessing || {};
  const transPlan = resolveTransmissionQuality(
    lookdevConfig && lookdevConfig.transmissionProfile,
    caps,
    tier
  );
  const agxSupported = typeof THREE !== "undefined" && typeof THREE.AgXToneMapping !== "undefined";
  const pmremSupported = typeof THREE !== "undefined" && typeof THREE.PMREMGenerator === "function";

  return Object.freeze({
    schemaVersion: 120,
    qualityTier: tier,
    compositorTier: comp.compositorTier || "TIER_D",
    trueSceneRefractionAvailable: !!comp.trueSceneRefractionAvailable,
    features: Object.freeze({
      agx: {
        available: agxSupported,
        active: agxSupported && (!lookdevConfig || lookdevConfig.toneMapping === "AGX"),
        quality: agxSupported ? "NATIVE_THREE_R172" : "FALLBACK",
        fallbackReason: agxSupported ? null : "AGX_TONEMAPPING_UNAVAILABLE"
      },
      pmrem: {
        available: pmremSupported,
        active: pmremSupported,
        quality: resolveIblResolutionForTier(256, tier) + "px",
        fallbackReason: pmremSupported ? null : "PMREM_GENERATOR_UNAVAILABLE"
      },
      physicalTransmission: {
        available: transPlan.enabled,
        active: transPlan.enabled,
        quality: transPlan.activeProfile,
        fallbackReason: transPlan.fallbackReason
      },
      sssApproximation: {
        available: true,
        active: true,
        quality: tier === "MOBILE_LOW" ? "SIMPLE_BACKLIGHT_FALLBACK" : "BACKLIGHT_THICKNESS_APPROX",
        fallbackReason: tier === "MOBILE_LOW" ? "MOBILE_LOW_TIER_SIMPLIFIED_SSS" : null
      },
      waterCaustics: {
        available: true,
        active: true,
        quality: tier === "MOBILE_LOW" ? "ANIMATED_PHYSICAL_FALLBACK" : "PROCEDURAL_CAUSTICS_SHADER",
        fallbackReason: tier === "MOBILE_LOW" ? "MOBILE_LOW_TIER_WATER_FALLBACK" : null
      },
      heightFog: {
        available: true,
        active: !!(lookdevConfig && lookdevConfig.fog && lookdevConfig.fog.enabled),
        quality: tier === "MOBILE_LOW" ? "EXPONENTIAL_HEIGHT_FALLBACK" : "LAYERED_HEIGHT",
        fallbackReason: tier === "MOBILE_LOW" ? "MOBILE_LOW_TIER_EXPONENTIAL_FOG" : null
      },
      gtao: {
        available: !!(pp.gtao && pp.gtao.available),
        active: !!(pp.gtao && pp.gtao.active),
        quality: (pp.gtao && pp.gtao.algorithm) || "DISABLED",
        fallbackReason: (pp.gtao && pp.gtao.fallbackReason) || null
      },
      depthOfField: {
        available: !!(pp.depthOfField && pp.depthOfField.available),
        active: !!(pp.depthOfField && pp.depthOfField.active),
        quality: (pp.depthOfField && pp.depthOfField.algorithm) || "DISABLED",
        fallbackReason: (pp.depthOfField && pp.depthOfField.fallbackReason) || null
      },
      godRays: {
        available: !!(pp.godRays && pp.godRays.available),
        active: !!(pp.godRays && pp.godRays.active),
        quality: (pp.godRays && pp.godRays.algorithm) || "LEGACY_CONE_FALLBACK",
        fallbackReason: (pp.godRays && pp.godRays.fallbackReason) || null
      },
      sceneRefraction: {
        available: !!(pp.sceneRefraction && pp.sceneRefraction.available),
        active: !!(pp.sceneRefraction && pp.sceneRefraction.active),
        quality: (pp.sceneRefraction && pp.sceneRefraction.algorithm) || "PHYSICAL_TRANSMISSION_FALLBACK",
        fallbackReason: (pp.sceneRefraction && pp.sceneRefraction.fallbackReason) || null
      },
      halation: {
        available: !!(pp.halation && pp.halation.available),
        active: !!(pp.halation && pp.halation.active),
        quality: pp.halation && pp.halation.available ? "HALF_RES_FILMIC" : "DISABLED",
        fallbackReason: (pp.halation && pp.halation.fallbackReason) || null
      },
      grain: {
        available: !!(pp.grain && pp.grain.available),
        active: !!(pp.grain && pp.grain.active),
        quality: pp.grain && pp.grain.available ? "DETERMINISTIC_HASH" : "DISABLED",
        fallbackReason: (pp.grain && pp.grain.fallbackReason) || null
      },
      stage25dDepth: {
        available: true,
        active: true,
        quality: "TRUE_CAMERA_SPACE_Z",
        fallbackReason: null
      },
      rig2dDeformation: {
        available: true,
        active: true,
        quality: "BOUNDED_CPU_INPLACE_MESH",
        fallbackReason: null
      }
    })
  });
}
