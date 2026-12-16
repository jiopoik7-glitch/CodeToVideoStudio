// =======================================================
// CODETOVIDEO STUDIO v12.0 (PHASE 1) — DUAL-SPEED RENDER PIPE,
// DETERMINISTIC TEMPORAL ACCUMULATION, FBO FALLBACK & TELEMETRY
// =======================================================

function v12Halton(index, base) {
  let f = 1;
  let r = 0;
  let i = Math.max(1, index | 0);
  while (i > 0) {
    f = f / base;
    r = r + f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

function v12RoundEven(n) {
  const v = Math.max(2, Math.round(Number(n) || 2));
  return (v % 2 === 0) ? v : (v + 1);
}

// Compute deterministic temporal accumulation schedule strictly from (frameIndex, fps, sampleCount, shutterAngle).
// Zero Math.random(), zero cross-frame history. Weights always normalize to 1.0.
function computeV12TemporalSampleSchedule(frameIndex, fps, activeSampleCount, shutterAngleDeg) {
  const safeFps = Math.max(1, Number(fps) || 30);
  const fIdx = Math.max(0, frameIndex | 0);
  const count = Math.max(1, Math.min(16, activeSampleCount | 0));
  const shutterDeg = clampNum(Number(shutterAngleDeg !== undefined ? shutterAngleDeg : 180), 0, 360);
  const shutterSpanSec = (shutterDeg / 360) / safeFps;
  const baseTimeSec = fIdx / safeFps;
  const weight = 1 / count;
  const samples = [];

  for (let s = 0; s < count; s++) {
    let timeOffsetSec = 0;
    let jitterX = 0;
    let jitterY = 0;
    if (count > 1) {
      // Stratified deterministic shutter sampling within [baseTimeSec, baseTimeSec + shutterSpanSec]
      const strata = (s + 0.5) / count;
      timeOffsetSec = strata * shutterSpanSec;
      // Deterministic Halton(2, 3) sub-pixel jitter in [-0.5, +0.5] px keyed solely by (frameIndex, sampleIndex)
      const hIndex = ((fIdx * 17 + s) % 1024) + 1;
      jitterX = v12Halton(hIndex, 2) - 0.5;
      jitterY = v12Halton(hIndex, 3) - 0.5;
    }
    samples.push(Object.freeze({
      sampleIndex: s,
      sampleCount: count,
      sampleTimeSec: Number((baseTimeSec + timeOffsetSec).toFixed(9)),
      timeOffsetSec,
      jitterX,
      jitterY,
      weight
    }));
  }
  return Object.freeze(samples);
}

// Validate Runtime Mode Configuration API (Section 7.3)
function validateV12RuntimeModeConfig(rawConfig, capabilities) {
  const cfg = rawConfig && typeof rawConfig === "object" ? rawConfig : {};
  const renderMode = cfg.renderMode === V12_RENDER_MODES.CINEMA_EXPORT
    ? V12_RENDER_MODES.CINEMA_EXPORT
    : V12_RENDER_MODES.VIEWPORT_PREVIEW;

  const outputWidth = Math.max(2, (cfg.outputWidth !== undefined ? cfg.outputWidth : 1080) | 0);
  const outputHeight = Math.max(2, (cfg.outputHeight !== undefined ? cfg.outputHeight : 1920) | 0);
  if (outputWidth > 3840 || outputHeight > 3840 || outputWidth * outputHeight * 4 > 40_000_000) {
    v12Throw("E_V12_INVALID_CONFIG", "Output dimensions exceed safe runtime bounds: " + outputWidth + "x" + outputHeight);
  }

  const rawTemporal = cfg.temporal && typeof cfg.temporal === "object" ? cfg.temporal : {};
  const temporalEnabled = rawTemporal.enabled !== undefined
    ? !!rawTemporal.enabled
    : (renderMode === V12_RENDER_MODES.CINEMA_EXPORT && Number(rawTemporal.sampleCount || 1) > 1);
  let requestedSampleCount = temporalEnabled ? (Number(rawTemporal.sampleCount || 1) | 0) : 1;
  if (![1, 4, 8].includes(requestedSampleCount)) {
    if (requestedSampleCount <= 1) requestedSampleCount = 1;
    else if (requestedSampleCount <= 4) requestedSampleCount = 4;
    else requestedSampleCount = 8;
  }
  const shutterAngle = clampNum(
    rawTemporal.shutterAngle !== undefined ? Number(rawTemporal.shutterAngle) : 180,
    0,
    360
  );
  const samplingPattern = "DETERMINISTIC_HALTON";

  const degradation = computeV12DegradationPlan(
    capabilities,
    cfg.qualityTierOverride || null,
    renderMode === V12_RENDER_MODES.CINEMA_EXPORT ? requestedSampleCount : 1
  );

  // Preview uses dynamic resolution scale (default 0.5-0.75 per tier); Cinema Export ALWAYS uses fixed output dimensions!
  const requestedPreviewScale = cfg.previewResolutionScale !== undefined
    ? clampNum(Number(cfg.previewResolutionScale), 0.25, 1.0)
    : degradation.previewResolutionScale;

  const resolutionScale = renderMode === V12_RENDER_MODES.CINEMA_EXPORT ? 1.0 : requestedPreviewScale;
  const renderWidth = renderMode === V12_RENDER_MODES.CINEMA_EXPORT
    ? outputWidth
    : Math.min(outputWidth, v12RoundEven(outputWidth * resolutionScale));
  const renderHeight = renderMode === V12_RENDER_MODES.CINEMA_EXPORT
    ? outputHeight
    : Math.min(outputHeight, v12RoundEven(outputHeight * resolutionScale));

  return Object.freeze({
    renderMode,
    outputWidth,
    outputHeight,
    renderWidth,
    renderHeight,
    resolutionScale,
    previewResolutionScale: requestedPreviewScale,
    qualityTier: degradation.tierId,
    degradation,
    temporal: Object.freeze({
      enabled: temporalEnabled && renderMode === V12_RENDER_MODES.CINEMA_EXPORT,
      requestedSampleCount: renderMode === V12_RENDER_MODES.CINEMA_EXPORT ? requestedSampleCount : 1,
      shutterAngle,
      samplingPattern
    })
  });
}

// Capability-gated temporal accumulation format resolution (Section 4.4)
// Hierarchy: RGBA32F -> RGBA16F -> RGBA8_BOUNDED -> SINGLE_SAMPLE_1X
// Never claims 4x/8x when downgraded to 1x; exposes exact fallbackReason.
function resolveV12AccumulationPlan(capabilities, modeConfig, opts) {
  const o = opts || {};
  const requested = modeConfig.temporal.requestedSampleCount;

  if (modeConfig.renderMode !== V12_RENDER_MODES.CINEMA_EXPORT || requested <= 1) {
    return Object.freeze({
      requestedSampleCount: requested,
      activeSampleCount: 1,
      accumulationFormat: "SINGLE_SAMPLE_1X",
      usesGpuFloatFbo: false,
      fallbackReason: null
    });
  }

  // Respect device quality-tier sample cap
  const tierCap = modeConfig.degradation ? modeConfig.degradation.maxTemporalSamples : 1;
  let active = Math.min(requested, tierCap);
  const reasons = [];
  if (active < requested) {
    reasons.push("clamped_by_quality_tier_" + modeConfig.qualityTier);
  }
  if (active <= 1) {
    return Object.freeze({
      requestedSampleCount: requested,
      activeSampleCount: 1,
      accumulationFormat: "SINGLE_SAMPLE_1X",
      usesGpuFloatFbo: false,
      fallbackReason: reasons.join(";") || "tier_single_sample_only"
    });
  }

  const rts = (capabilities && capabilities.renderTargets) || {};
  if (!o.forceAllocationFailure && rts.rgba32fComplete) {
    return Object.freeze({
      requestedSampleCount: requested,
      activeSampleCount: active,
      accumulationFormat: "RGBA32F",
      usesGpuFloatFbo: true,
      fallbackReason: reasons.length ? reasons.join(";") : null
    });
  }
  if (!o.forceAllocationFailure && rts.rgba16fComplete) {
    reasons.push("rgba32f_unavailable_using_rgba16f");
    return Object.freeze({
      requestedSampleCount: requested,
      activeSampleCount: active,
      accumulationFormat: "RGBA16F",
      usesGpuFloatFbo: true,
      fallbackReason: reasons.join(";")
    });
  }
  if (!o.forceAllocationFailure && capabilities && capabilities.webglVersion >= 2) {
    // Fallback to bounded float32 accumulation over RGBA8 frames (exact normalized weights, zero overflow)
    reasons.push("float_fbo_unavailable_using_rgba8_bounded");
    return Object.freeze({
      requestedSampleCount: requested,
      activeSampleCount: active,
      accumulationFormat: "RGBA8_BOUNDED",
      usesGpuFloatFbo: false,
      fallbackReason: reasons.join(";")
    });
  }

  // Hard fallback to single sample 1x (e.g., OOM / allocation failure / no WebGL2)
  reasons.push(o.forceAllocationFailure ? "fbo_allocation_failed_downgraded_to_1x" : "webgl2_unavailable_downgraded_to_1x");
  return Object.freeze({
    requestedSampleCount: requested,
    activeSampleCount: 1,
    accumulationFormat: "SINGLE_SAMPLE_1X",
    usesGpuFloatFbo: false,
    fallbackReason: reasons.join(";")
  });
}

// Reusable FBO / CPU Accumulation Manager (cleared per output frame, zero cross-frame carry-over)
function createV12AccumulationBuffer(tracker) {
  let floatAccum = null;
  let accumByteLen = 0;
  let gpuRenderTarget = null;
  let rtWidth = 0;
  let rtHeight = 0;
  let rtFormat = null;

  function ensureGpuTarget(width, height, accumFormat) {
    if (typeof THREE === "undefined" || typeof THREE.WebGLRenderTarget !== "function") return null;
    if (accumFormat !== "RGBA32F" && accumFormat !== "RGBA16F") return null;
    if (gpuRenderTarget && rtWidth === width && rtHeight === height && rtFormat === accumFormat) {
      return gpuRenderTarget;
    }
    if (gpuRenderTarget && typeof gpuRenderTarget.dispose === "function") {
      try { gpuRenderTarget.dispose(); } catch (_) {}
    }
    const texType = (accumFormat === "RGBA32F" && THREE.FloatType !== undefined)
      ? THREE.FloatType
      : ((accumFormat === "RGBA16F" && THREE.HalfFloatType !== undefined) ? THREE.HalfFloatType : THREE.UnsignedByteType);
    gpuRenderTarget = new THREE.WebGLRenderTarget(Math.max(2, width | 0), Math.max(2, height | 0), {
      type: texType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false
    });
    rtWidth = width;
    rtHeight = height;
    rtFormat = accumFormat;
    if (tracker) tracker.track(gpuRenderTarget, "renderTarget");
    return gpuRenderTarget;
  }

  function clearForFrame(width, height) {
    const byteLen = width * height * 4;
    if (!floatAccum || accumByteLen !== byteLen) {
      floatAccum = new Float32Array(byteLen);
      accumByteLen = byteLen;
    } else {
      floatAccum.fill(0);
    }
    return floatAccum;
  }

  function accumulateRgba(pixels, weight) {
    if (!floatAccum || !pixels) return;
    const len = Math.min(floatAccum.length, pixels.length);
    for (let i = 0; i < len; i++) {
      floatAccum[i] += pixels[i] * weight;
    }
  }

  function resolveToUint8() {
    if (!floatAccum) return new Uint8ClampedArray(0);
    const out = new Uint8ClampedArray(floatAccum.length);
    for (let i = 0; i < floatAccum.length; i++) {
      out[i] = Math.max(0, Math.min(255, Math.round(floatAccum[i])));
    }
    return out;
  }

  function dispose() {
    if (gpuRenderTarget && typeof gpuRenderTarget.dispose === "function") {
      try { gpuRenderTarget.dispose(); } catch (_) {}
    }
    gpuRenderTarget = null;
    rtWidth = 0;
    rtHeight = 0;
    rtFormat = null;
    floatAccum = null;
    accumByteLen = 0;
  }

  return Object.freeze({
    ensureGpuTarget,
    clearForFrame,
    accumulateRgba,
    resolveToUint8,
    dispose
  });
}

// Persistent SchemaVersion 120 Session Controller
function createV12SessionController() {
  let state = V12_LIFECYCLE_STATES.UNINITIALIZED;
  let contextGeneration = 0;
  let session = null;
  let bridgeListener = null;
  let activeRuntimeConfig = null;
  let forceAccumAllocFail = false;

  function setBridgeEventListener(fn) {
    bridgeListener = typeof fn === "function" ? fn : null;
  }

  function emitBridgeEvent(type, payload) {
    if (!bridgeListener) return;
    try {
      bridgeListener({
        protocolVersion: V12_BRIDGE_PROTOCOL_VERSION,
        type,
        payload: payload || {},
        timestampMs: Date.now()
      });
    } catch (_) {}
  }

  function transition(nextState, reason) {
    const allowed = V12_VALID_TRANSITIONS[state] || [];
    if (allowed.indexOf(nextState) === -1 && state !== nextState) {
      v12Throw("E_V12_INVALID_TRANSITION", "Invalid lifecycle transition " + state + " -> " + nextState + (reason ? " (" + reason + ")" : ""));
    }
    const prev = state;
    state = nextState;
    return { prev, next: state, reason: reason || null };
  }

  function detachContextListeners(s) {
    if (!s || !s.glCanvas || typeof s.glCanvas.removeEventListener !== "function") return;
    try {
      if (s.onContextLost) s.glCanvas.removeEventListener("webglcontextlost", s.onContextLost, false);
      if (s.onContextRestored) s.glCanvas.removeEventListener("webglcontextrestored", s.onContextRestored, false);
    } catch (_) {}
  }

  function disposeSessionInternal(reason) {
    if (!session) {
      if (state !== V12_LIFECYCLE_STATES.DISPOSED && state !== V12_LIFECYCLE_STATES.UNINITIALIZED) {
        transition(V12_LIFECYCLE_STATES.DISPOSED, reason || "dispose");
      } else {
        state = V12_LIFECYCLE_STATES.DISPOSED;
      }
      return { alreadyDisposed: true, disposedResources: 0 };
    }

    const s = session;
    session = null;
    detachContextListeners(s);

    let disposedResources = 0;
    if (s.stage25d && typeof s.stage25d.disposeAllStages === "function") {
      try { s.stage25d.disposeAllStages(); } catch (_) {}
    }
    if (s.rig2d && typeof s.rig2d.disposeAllRigs === "function") {
      try { s.rig2d.disposeAllRigs(); } catch (_) {}
    }
    if (s.compositor && typeof s.compositor.dispose === "function") {
      try { s.compositor.dispose(); } catch (_) {}
    }
    if (s.pmremCache && typeof s.pmremCache.disposeAll === "function") {
      try { s.pmremCache.disposeAll(); } catch (_) {}
    }
    if (s.geoFactory && typeof s.geoFactory.disposeCache === "function") {
      try { s.geoFactory.disposeCache(); } catch (_) {}
    }
    if (s.accum) {
      try { s.accum.dispose(); } catch (_) {}
    }
    if (s.tracker) {
      try {
        s.tracker.trackSceneTree(s.scene);
        const res = s.tracker.dispose();
        disposedResources = res.disposedNow || 0;
      } catch (_) {}
    }
    if (s.renderer && typeof s.renderer.dispose === "function") {
      try { s.renderer.dispose(); } catch (_) {}
    }
    transition(V12_LIFECYCLE_STATES.DISPOSED, reason || "dispose");
    return { alreadyDisposed: false, disposedResources, projectId: s.projectId };
  }

  function createSessionRenderer(width, height, isExport) {
    ensureThreeLoaded();
    const glCanvas = makeCanvas(width, height);
    const renderer = new THREE.WebGLRenderer({
      canvas: glCanvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: isExport ? "high-performance" : "default"
    });
    if (typeof renderer.setPixelRatio === "function") renderer.setPixelRatio(1);
    if (typeof renderer.setSize === "function") renderer.setSize(width, height, false);
    configureRendererColorPipeline(renderer, { mode: "cinema", toneMapping: "agx", exposure: 1.0 });
    return { glCanvas, renderer };
  }

  function buildStudioContextObject(s, message) {
    let setupRegistrar = null;
    let onFrameRegistrar = null;
    const geoFactory = createV12GeoFactory(s.tracker);
    s.geoFactory = geoFactory;

    const getRuntimeCtx = () => ({
      projectId: s.projectId,
      projectRevision: s.projectRevision || 1,
      setProjectRevision: (rev) => { s.projectRevision = Number(rev) || 1; },
      renderer: s.renderer,
      scene: s.scene,
      camera: s.camera,
      tracker: s.tracker,
      capabilities: s.capabilities,
      qualityTier: s.capabilities.qualityTier,
      renderMode: s.activeRenderMode || V12_RENDER_MODES.VIEWPORT_PREVIEW,
      contextGeneration: s.contextGeneration,
      pmremCache: s.pmremCache,
      lookdev: s.lookdev,
      compositor: s.compositor,
      vault: s.vault,
      ibl: s.iblNamespace || null,
      iblNamespace: s.iblNamespace || null,
      stage25d: s.stage25d || null
    });

    const iblNamespace = typeof createV12IblNamespace === "function"
      ? createV12IblNamespace(getRuntimeCtx)
      : Object.freeze({
          createStudioSoftbox: (preset, opts) => createV12ProceduralIbl(s.renderer, preset, s.tracker, opts)
        });
    s.iblNamespace = iblNamespace;

    const matNamespace = typeof createV12MaterialNamespace === "function"
      ? createV12MaterialNamespace(s.tracker, getRuntimeCtx)
      : Object.freeze({
          physical: (opts) => createV12PhysicalMaterial(opts, s.tracker),
          toon: (color, opts) => {
            const m = typeof createToonMaterial === "function" ? createToonMaterial(color, opts) : new THREE.MeshToonMaterial({ color });
            s.tracker.track(m, "material");
            return m;
          }
        });
    const stage25dNamespace = typeof createV12Stage25DNamespace === "function"
      ? createV12Stage25DNamespace(getRuntimeCtx)
      : null;
    const rig2dNamespace = typeof createV12Rig2DNamespace === "function"
      ? createV12Rig2DNamespace(getRuntimeCtx)
      : null;
    const modelNamespace = typeof createV12ModelNamespace === "function"
      ? createV12ModelNamespace(getRuntimeCtx)
      : null;

    s.stage25d = stage25dNamespace;
    s.rig2d = rig2dNamespace;
    s.model = modelNamespace;

    const placeNamespace = typeof createV12PlaceNamespace === "function"
      ? createV12PlaceNamespace(getRuntimeCtx)
      : null;
    const lookdevDirector = typeof createV12LookDevPresetDirector === "function"
      ? createV12LookDevPresetDirector(getRuntimeCtx)
      : s.lookdev;
    const camDirector = typeof createV12CameraDirector === "function"
      ? createV12CameraDirector(getRuntimeCtx)
      : null;
    const studioLinter = typeof createV12StudioLinter === "function"
      ? createV12StudioLinter(getRuntimeCtx, (lintEv) => {
          if (lintEv && lintEv.type) {
            emitBridgeEvent(lintEv.type, lintEv);
          }
        })
      : null;

    s.place = placeNamespace;
    s.lookdevDirector = lookdevDirector;
    s.camDirector = camDirector;
    s.studioLinter = studioLinter;

    // Phase 4 Audio-First Director runtime (word timeline, canonical ducking, Auto-Karaoke, word triggers)
    const audioDirector = typeof createV12AudioDirectorRuntime === "function"
      ? createV12AudioDirectorRuntime({
          wordTimestamps: message && message.wordTimestamps ? message.wordTimestamps : null,
          duckingCurve: message && message.duckingCurve ? message.duckingCurve : null,
          masteringResult: message && message.masteringResult ? message.masteringResult : null,
          subtitlesConfig: (message && (message.karaokeSubtitles || (message.subtitles && message.subtitles.karaoke))) || null,
          fps: (message && message.fps) || 30
        })
      : null;
    s.audioDirector = audioDirector;
    if (studioLinter && typeof createV12Phase4AudioLintProvider === "function" && message && (message.masteringResult || message.duckingCurve)) {
      studioLinter.registerAudioProvider(createV12Phase4AudioLintProvider({
        masteringResult: message.masteringResult || null,
        duckingCurve: message.duckingCurve || null,
        wordTimestamps: message.wordTimestamps || null
      }));
    }

    const postNamespace = Object.freeze({
      configure(cfg) {
        const res = s.compositor ? s.compositor.configure(cfg) : null;
        if (s.lookdev && cfg && typeof cfg === "object") {
          s.lookdev.configure({ postProcessing: cfg });
        }
        return res;
      },
      getStatus() {
        return s.compositor ? s.compositor.getStatus() : null;
      },
      getConfig() {
        return s.compositor ? s.compositor.getConfig() : s.postConfig;
      }
    });

    const topSc = typeof makeV11TopLevelScController === "function" ? makeV11TopLevelScController() : {};
    const mergedCam = Object.assign({}, topSc.cam || {}, camDirector ? {
      direct: camDirector.direct,
      OPTICAL_CONTRACT: camDirector.OPTICAL_CONTRACT,
      SHOT_TYPES: camDirector.SHOT_TYPES,
      getActiveController: camDirector.getActiveController
    } : {});

    const mergedMat = Object.assign({}, topSc.mat || {}, matNamespace || {});
    const v12Sc = Object.assign({}, topSc, {
      geo: geoFactory,
      mat: mergedMat,
      ibl: iblNamespace,
      lookdev: lookdevDirector || s.lookdev,
      post: postNamespace,
      model: modelNamespace,
      stage25d: stage25dNamespace,
      rig2d: rig2dNamespace,
      vault: s.vault,
      place: placeNamespace,
      cam: mergedCam
    });

    const studioObj = {
      schemaVersion: V12_SCHEMA_VERSION,
      projectId: s.projectId,
      get projectRevision() { return s.projectRevision || 1; },
      contextGeneration: s.contextGeneration,
      THREE,
      scene: s.scene,
      camera: s.camera,
      renderer: s.renderer,
      capabilities: s.capabilities,
      qualityTier: s.capabilities.qualityTier,
      state: s.userState,
      props: Object.freeze(message.props || {}),
      seed: (message.seed | 0) || 42,
      sc: v12Sc,
      geo: geoFactory,
      mat: matNamespace,
      ibl: iblNamespace,
      lookdev: lookdevDirector || s.lookdev,
      post: postNamespace,
      model: modelNamespace,
      stage25d: stage25dNamespace,
      rig2d: rig2dNamespace,
      vault: s.vault,
      place: placeNamespace,
      cam: mergedCam,
      audio: audioDirector ? Object.freeze({
        atWord: audioDirector.atWord,
        betweenWords: audioDirector.betweenWords,
        words: audioDirector.words,
        ducking: audioDirector.ducking,
        subtitles: audioDirector.subtitles
      }) : null,
      timeline: audioDirector ? audioDirector.timeline : null,
      subtitles: audioDirector ? audioDirector.subtitles : null,
      lint(opts) {
        return studioLinter ? studioLinter.lint(opts) : null;
      },
      revertLintFixes(fixes) {
        return studioLinter ? studioLinter.revertFixes(fixes) : { ok: false, revertedCount: 0, revertedIds: [] };
      },
      registerAudioLintProvider(providerFn) {
        return studioLinter ? studioLinter.registerAudioProvider(providerFn) : { ok: false };
      },
      track(resource, kind) {
        return s.tracker.track(resource, kind);
      },
      getCapabilities() {
        return typeof buildV12Phase2CapabilityReport === "function"
          ? buildV12Phase2CapabilityReport(
              s.capabilities,
              s.compositor ? s.compositor.getStatus() : null,
              s.lookdev ? s.lookdev.getConfig() : null
            )
          : s.capabilities;
      },
      setEnvironment(presetName, opts) {
        const o = opts || {};
        s.ibl = iblNamespace.createStudioSoftbox(presetName || "clean_cyclorama", Object.assign({}, o, {
          applyToScene: true,
          applyBackground: !!o.background
        }));
        if (s.lookdev && (o.exposure !== undefined || o.toneMapping !== undefined || o.intensity !== undefined)) {
          s.lookdev.configure({
            toneMapping: o.toneMapping || undefined,
            exposure: o.exposure !== undefined ? o.exposure : undefined,
            environment: {
              preset: s.ibl.preset,
              intensity: o.intensity !== undefined ? o.intensity : undefined
            }
          });
        }
        return s.ibl;
      },
      setToneMapping(modeName, exposure) {
        if (s.lookdev) {
          s.lookdev.configure({
            toneMapping: modeName || "AGX",
            exposure: exposure !== undefined ? Number(exposure) : undefined
          });
        } else {
          configureRendererColorPipeline(s.renderer, {
            mode: modeName === "none" ? "toon" : "cinema",
            toneMapping: modeName || "agx",
            exposure: exposure !== undefined ? exposure : 1.0
          });
        }
        s.postConfig.toneMapping = modeName || "agx";
        if (exposure !== undefined) s.postConfig.exposure = Number(exposure);
      },
      setup(fn) {
        if (setupRegistrar) setupRegistrar(fn);
      },
      onFrame(fn) {
        if (onFrameRegistrar) onFrameRegistrar(fn);
      },
      __bindRegistrars(regSetup, regOnFrame) {
        setupRegistrar = regSetup;
        onFrameRegistrar = regOnFrame;
      }
    };
    return studioObj;
  }

  function initializeSession(projectId, sourceBody, width, height, message, isExport, isRestore) {
    if (!isRestore) {
      disposeSessionInternal("reinitialize");
    }
    transition(isRestore ? V12_LIFECYCLE_STATES.RESTORING : V12_LIFECYCLE_STATES.INITIALIZING, projectId);
    contextGeneration++;
    const gen = contextGeneration;

    let glCanvas = null;
    let renderer = null;
    let tracker = createV12ResourceRegistry(projectId, gen);
    try {
      const created = createSessionRenderer(width, height, isExport);
      glCanvas = created.glCanvas;
      renderer = created.renderer;
      const capabilities = detectV12RendererCapabilities(renderer);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, Math.max(0.1, width / Math.max(1, height)), 0.1, 200);
      camera.position.set(0, 1.5, 5);
      camera.lookAt(0, 0, 0);

      // Apply quality-tier shadow settings
      const tier = V12_QUALITY_TIERS[capabilities.qualityTier] || V12_QUALITY_TIERS.MOBILE_LOW;
      if (renderer.shadowMap) {
        renderer.shadowMap.enabled = tier.shadowMapSize >= 512;
        if (typeof THREE.PCFSoftShadowMap !== "undefined") {
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }
      }

      const accum = createV12AccumulationBuffer(tracker);
      const pmremCache = typeof createV12PmremCache === "function" ? createV12PmremCache(6) : null;
      const compositor = typeof createV12MultiPassCompositor === "function"
        ? createV12MultiPassCompositor(renderer, capabilities, tracker, {
            contextGeneration: gen,
            seed: (message.seed | 0) || 42
          })
        : null;
      const vault = typeof createV12VaultNamespace === "function"
        ? createV12VaultNamespace(() => ({ projectId }))
        : null;
      if (vault && message && message.vaultManifest) {
        try { vault.syncManifest(message.vaultManifest); } catch (_) {}
      }

      const postConfig = {
        toneMapping: "agx",
        exposure: 1.0,
        bloom: { enabled: tier.bloomEnabled, threshold: 0.9, strength: 0.2 },
        vignette: 0.0,
        chromaticAberration: 0.0,
        grain: 0.0
      };

      const newSession = {
        projectId,
        projectRevision: Number.isInteger(message && message.projectRevision) ? message.projectRevision : 1,
        activeRenderMode: isExport ? V12_RENDER_MODES.CINEMA_EXPORT : V12_RENDER_MODES.VIEWPORT_PREVIEW,
        sourceBody,
        sourceHash: v12HashString(sourceBody),
        contextGeneration: gen,
        glCanvas,
        renderer,
        capabilities,
        scene,
        camera,
        tracker,
        accum,
        pmremCache,
        compositor,
        lookdev: null,
        lookdevDirector: null,
        place: null,
        camDirector: null,
        studioLinter: null,
        iblNamespace: null,
        geoFactory: null,
        stage25d: null,
        rig2d: null,
        model: null,
        vault,
        ibl: null,
        postConfig,
        userState: {},
        setupCount: 0,
        frameCount: 0,
        lastTelemetry: null,
        callbacks: null,
        studioObj: null,
        lastMessage: message,
        onContextLost: null,
        onContextRestored: null
      };

      newSession.lookdev = typeof createV12LookDevController === "function"
        ? createV12LookDevController(newSession)
        : null;

      // Attach real WebGL context loss / restoration handlers
      newSession.onContextLost = (ev) => {
        if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
        if (session !== newSession) return;
        contextGeneration++;
        newSession.staleGeneration = newSession.contextGeneration;
        if (newSession.compositor && typeof newSession.compositor.handleContextLost === "function") {
          try { newSession.compositor.handleContextLost(); } catch (_) {}
        }
        if (newSession.pmremCache && typeof newSession.pmremCache.disposeAll === "function") {
          try { newSession.pmremCache.disposeAll(); } catch (_) {}
        }
        transition(V12_LIFECYCLE_STATES.CONTEXT_LOST, "webglcontextlost");
        emitBridgeEvent("runtime.contextLost", {
          projectId: newSession.projectId,
          contextGeneration: contextGeneration,
          lifecycleState: state
        });
      };

      newSession.onContextRestored = () => {
        if (session !== newSession) return;
        try {
          if (newSession.compositor && typeof newSession.compositor.dispose === "function") {
            newSession.compositor.dispose();
          }
          if (newSession.pmremCache && typeof newSession.pmremCache.disposeAll === "function") {
            newSession.pmremCache.disposeAll();
          }
          if (newSession.tracker) {
            newSession.tracker.trackSceneTree(newSession.scene);
            newSession.tracker.dispose();
          }
          if (newSession.accum) newSession.accum.dispose();
          initializeSession(
            newSession.projectId,
            newSession.sourceBody,
            newSession.glCanvas.width || width,
            newSession.glCanvas.height || height,
            newSession.lastMessage || message,
            isExport,
            true
          );
          emitBridgeEvent("runtime.contextRestored", {
            projectId: newSession.projectId,
            contextGeneration: contextGeneration,
            lifecycleState: state,
            setupCount: session ? session.setupCount : 0
          });
        } catch (restoreErr) {
          transition(V12_LIFECYCLE_STATES.FAILED, restoreErr.message);
          emitBridgeEvent("runtime.contextRestoreFailed", {
            projectId: newSession.projectId,
            error: String(restoreErr && restoreErr.message || restoreErr)
          });
        }
      };

      if (glCanvas && typeof glCanvas.addEventListener === "function") {
        glCanvas.addEventListener("webglcontextlost", newSession.onContextLost, false);
        glCanvas.addEventListener("webglcontextrestored", newSession.onContextRestored, false);
      }

      const studioObj = buildStudioContextObject(newSession, message);
      newSession.studioObj = studioObj;

      const resolveCallbacks = compileV12PersistentScript(sourceBody);
      const S = Math.min(width, height) / 1080;
      const baseUi = typeof makeUiApi === "function" ? makeUiApi(S) : {};
      const audioStub = typeof makeAudioReactRuntime === "function"
        ? makeAudioReactRuntime(message, 0, message.fps || 30, message.totalFrames || 180)
        : null;
      const helpers = {
        THREE,
        sc: studioObj.sc,
        stage25d: studioObj.stage25d,
        rig2d: studioObj.rig2d,
        vault: studioObj.vault,
        ease,
        spring,
        interpolate,
        bezier,
        lerp: lerpNum,
        clamp: clampNum,
        rand: (idx) => seededRandom((message.seed | 0) || 42, idx | 0),
        ktype: typeof V115_KTYPE_NAMESPACE !== "undefined" ? V115_KTYPE_NAMESPACE : null,
        layout: typeof V115_LAYOUT_NAMESPACE !== "undefined" ? V115_LAYOUT_NAMESPACE : null,
        vec2d: typeof V115_VEC2D_NAMESPACE !== "undefined" ? V115_VEC2D_NAMESPACE : null,
        ui: baseUi,
        fx: {},
        audio: Object.freeze(Object.assign({ react: audioStub }, newSession.audioDirector ? {
          atWord: newSession.audioDirector.atWord,
          betweenWords: newSession.audioDirector.betweenWords,
          words: newSession.audioDirector.words,
          ducking: newSession.audioDirector.ducking,
          subtitles: newSession.audioDirector.subtitles
        } : {})),
        timeline: newSession.audioDirector ? newSession.audioDirector.timeline : null
      };

      const callbacks = resolveCallbacks(studioObj, helpers);
      newSession.callbacks = callbacks;

      // Invoke setup(studio) EXACTLY ONCE for this context generation
      if (typeof callbacks.setupFn === "function") {
        const origRandom = Math.random;
        let detIdx = ((message.seed | 0) ^ 0x51a7f3) | 0;
        Math.random = () => {
          detIdx = (detIdx + 1) | 0;
          return seededRandom((message.seed | 0) || 42, detIdx);
        };
        try {
          callbacks.setupFn(studioObj);
          newSession.setupCount = 1;
        } finally {
          Math.random = origRandom;
        }
      }

      newSession.tracker.trackSceneTree(newSession.scene);
      session = newSession;
      transition(V12_LIFECYCLE_STATES.READY, "setup_complete");
      return session;
    } catch (err) {
      // Failed initialization cleanly disposes partial GPU allocations & enters FAILED state
      try { tracker.dispose(); } catch (_) {}
      try { if (renderer && typeof renderer.dispose === "function") renderer.dispose(); } catch (_) {}
      session = null;
      if (state !== V12_LIFECYCLE_STATES.FAILED) {
        transition(V12_LIFECYCLE_STATES.FAILED, String(err && err.message || err));
      }
      throw err;
    }
  }

  function evaluateFrame(displayCanvas, displayCtx, message, isExportMode) {
    const tFrameStart = typeof performance !== "undefined" ? performance.now() : Date.now();
    const { W, H, frame, fps, D, totalFrames } = validateMessage(message);
    const projectId = String(message.projectId || "v12_default_project");
    const sourceHash = v12HashString(message.sourceBody);

    // Suspended during WebGL context loss
    if (state === V12_LIFECYCLE_STATES.CONTEXT_LOST && session && session.projectId === projectId && session.sourceHash === sourceHash) {
      return {
        suspended: true,
        lifecycleState: state,
        contextGeneration,
        frame,
        width: W,
        height: H,
        renderMs: 0
      };
    }

    // Initialize or reload ONLY when session is absent, project changed, source changed, or previous session was disposed/failed
    const needsInit =
      !session ||
      state === V12_LIFECYCLE_STATES.UNINITIALIZED ||
      state === V12_LIFECYCLE_STATES.DISPOSED ||
      state === V12_LIFECYCLE_STATES.FAILED ||
      session.projectId !== projectId ||
      session.sourceHash !== sourceHash;

    if (needsInit) {
      initializeSession(projectId, message.sourceBody, W, H, message, isExportMode, false);
    }

    if (state !== V12_LIFECYCLE_STATES.READY || !session) {
      v12Throw("E_V12_SESSION_NOT_READY", "Persistent scene session is in state " + state);
    }

    session.lastMessage = message;

    // Resolve dual-speed mode config (VIEWPORT_PREVIEW vs CINEMA_EXPORT)
    const rawModeCfg = Object.assign(
      {},
      activeRuntimeConfig || {},
      message.runtimeConfig || {},
      {
        renderMode: isExportMode ? V12_RENDER_MODES.CINEMA_EXPORT : (message.renderMode || V12_RENDER_MODES.VIEWPORT_PREVIEW),
        outputWidth: W,
        outputHeight: H
      }
    );
    if (message.temporal && typeof message.temporal === "object") {
      rawModeCfg.temporal = Object.assign({}, rawModeCfg.temporal || {}, message.temporal);
    } else if (isExportMode && message.temporalSampleCount !== undefined) {
      rawModeCfg.temporal = Object.assign({}, rawModeCfg.temporal || {}, {
        enabled: Number(message.temporalSampleCount) > 1,
        sampleCount: Number(message.temporalSampleCount),
        shutterAngle: message.shutterAngle !== undefined ? Number(message.shutterAngle) : 180
      });
    } else if (isExportMode && message.motionBlurSamples !== undefined && Number(message.motionBlurSamples) > 1) {
      rawModeCfg.temporal = Object.assign({}, rawModeCfg.temporal || {}, {
        enabled: true,
        sampleCount: Number(message.motionBlurSamples),
        shutterAngle: message.shutterAngle !== undefined ? Number(message.shutterAngle) : 180
      });
    }

    const modeConfig = validateV12RuntimeModeConfig(rawModeCfg, session.capabilities);
    session.activeRenderMode = modeConfig.renderMode;
    const accumPlan = resolveV12AccumulationPlan(session.capabilities, modeConfig, {
      forceAllocationFailure: forceAccumAllocFail || !!message.__forceAccumAllocFail
    });

    const renderW = modeConfig.renderWidth;
    const renderH = modeConfig.renderHeight;

    // Resize WebGL renderer & camera aspect ONLY when render dimensions change
    if (session.glCanvas.width !== renderW || session.glCanvas.height !== renderH) {
      if (typeof session.renderer.setSize === "function") {
        session.renderer.setSize(renderW, renderH, false);
      } else {
        session.glCanvas.width = renderW;
        session.glCanvas.height = renderH;
      }
    }
    if (session.camera && session.camera.isPerspectiveCamera) {
      const targetAspect = renderW / Math.max(1, renderH);
      if (Math.abs((session.camera.aspect || 0) - targetAspect) > 1e-4) {
        session.camera.aspect = targetAspect;
        if (typeof session.camera.updateProjectionMatrix === "function") {
          session.camera.updateProjectionMatrix();
        }
      }
    }

    const schedule = computeV12TemporalSampleSchedule(
      frame,
      fps,
      accumPlan.activeSampleCount,
      modeConfig.temporal.shutterAngle
    );

    let jsEvalMs = 0;
    let gpuSubmitMs = 0;
    let readbackMs = 0;
    let finalPixelsBuffer = null;

    const audioReact = typeof makeAudioReactRuntime === "function"
      ? makeAudioReactRuntime(message, frame, fps, totalFrames)
      : null;

    const runSingleSubSample = (sampleSpec) => {
      if (session.audioDirector && typeof session.audioDirector.setTime === "function") {
        session.audioDirector.setTime(sampleSpec.sampleTimeSec);
      }
      const frameAudio = Object.freeze(Object.assign(
        {},
        audioReact || {},
        { react: audioReact },
        session.audioDirector ? {
          atWord: session.audioDirector.atWord,
          betweenWords: session.audioDirector.betweenWords,
          words: session.audioDirector.words,
          ducking: session.audioDirector.ducking,
          subtitles: session.audioDirector.subtitles
        } : {}
      ));
      const frameState = validateV12FrameState({
        schemaVersion: V12_SCHEMA_VERSION,
        projectId: session.projectId,
        frameIndex: frame,
        timeSec: Number((frame / fps).toFixed(9)),
        fps,
        durationInFrames: totalFrames,
        renderMode: modeConfig.renderMode,
        sampleIndex: sampleSpec.sampleIndex,
        sampleCount: sampleSpec.sampleCount,
        sampleTimeSec: sampleSpec.sampleTimeSec,
        qualityTier: modeConfig.qualityTier,
        // Ergonomic deterministic aliases
        t: sampleSpec.sampleTimeSec,
        frame,
        duration: D,
        progress: frame / Math.max(1, totalFrames - 1),
        width: renderW,
        height: renderH,
        outputWidth: W,
        outputHeight: H,
        seed: (message.seed | 0) || 42,
        props: Object.freeze(message.props || {}),
        isExport: modeConfig.renderMode === V12_RENDER_MODES.CINEMA_EXPORT,
        audio: frameAudio,
        timeline: session.audioDirector ? session.audioDirector.timeline : null,
        subtitles: session.audioDirector ? session.audioDirector.subtitles : null,
        scene: session.scene,
        camera: session.camera,
        renderer: session.renderer,
        studio: session.studioObj,
        state: session.userState
      });

      const tEval0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      const origRandom = Math.random;
      // Deterministic PRNG keyed strictly to (seed, frameIndex, sampleIndex)
      let detIdx = (((message.seed | 0) ^ (frame * 2654435761)) ^ (sampleSpec.sampleIndex * 2246822519)) | 0;
      Math.random = () => {
        detIdx = (detIdx + 1) | 0;
        return seededRandom((message.seed | 0) || 42, detIdx);
      };
      try {
        session.callbacks.onFrameFn(frameState);
      } finally {
        Math.random = origRandom;
      }
      jsEvalMs += (typeof performance !== "undefined" ? performance.now() : Date.now()) - tEval0;

      // Apply deterministic Halton sub-pixel camera jitter when multi-sampling
      const useJitter = sampleSpec.sampleCount > 1 && session.camera && typeof session.camera.setViewOffset === "function";
      if (useJitter) {
        session.camera.setViewOffset(renderW, renderH, sampleSpec.jitterX, sampleSpec.jitterY, renderW, renderH);
      }

      const tGpu0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      try {
        if (session.compositor && typeof session.compositor.execute === "function") {
          session.compositor.execute(session.scene, session.camera, renderW, renderH, {
            frameIndex: frame,
            sampleIndex: sampleSpec.sampleIndex,
            seed: (message.seed | 0) || 42,
            renderMode: modeConfig.renderMode
          });
        } else if (typeof session.renderer.render === "function") {
          session.renderer.render(session.scene, session.camera);
        }
      } finally {
        if (useJitter && typeof session.camera.clearViewOffset === "function") {
          session.camera.clearViewOffset();
        }
      }
      gpuSubmitMs += (typeof performance !== "undefined" ? performance.now() : Date.now()) - tGpu0;
    };

    if (displayCanvas.width !== W || displayCanvas.height !== H) {
      displayCanvas.width = W;
      displayCanvas.height = H;
    }
    displayCtx.setTransform(1, 0, 0, 1, 0, 0);
    displayCtx.globalAlpha = 1;
    displayCtx.globalCompositeOperation = "source-over";
    displayCtx.clearRect(0, 0, W, H);

    if (accumPlan.activeSampleCount > 1) {
      // Clear accumulation buffer every output frame -> ZERO cross-frame carry-over
      session.accum.clearForFrame(W, H);
      if (accumPlan.usesGpuFloatFbo) {
        try {
          session.accum.ensureGpuTarget(renderW, renderH, accumPlan.accumulationFormat);
        } catch (_) {}
      }
      for (let s = 0; s < schedule.length; s++) {
        runSingleSubSample(schedule[s]);
        const tRead0 = typeof performance !== "undefined" ? performance.now() : Date.now();
        displayCtx.clearRect(0, 0, W, H);
        displayCtx.drawImage(session.glCanvas, 0, 0, W, H);
        const px = displayCtx.getImageData(0, 0, W, H).data;
        session.accum.accumulateRgba(px, schedule[s].weight);
        readbackMs += (typeof performance !== "undefined" ? performance.now() : Date.now()) - tRead0;
      }
      const resolved = session.accum.resolveToUint8();
      if (typeof displayCtx.putImageData === "function" && typeof ImageData !== "undefined") {
        try {
          displayCtx.putImageData(new ImageData(resolved, W, H), 0, 0);
        } catch (_) {}
      }
      finalPixelsBuffer = resolved.buffer;
    } else {
      runSingleSubSample(schedule[0]);
      const tRead0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      displayCtx.drawImage(session.glCanvas, 0, 0, W, H);
      if (isExportMode) {
        const px = displayCtx.getImageData(0, 0, W, H).data;
        finalPixelsBuffer = (px.byteOffset === 0 && px.byteLength === px.buffer.byteLength)
          ? px.buffer
          : px.buffer.slice(px.byteOffset, px.byteOffset + px.byteLength);
      }
      readbackMs += (typeof performance !== "undefined" ? performance.now() : Date.now()) - tRead0;
    }

    // Phase 4 Auto-Karaoke HUD overlay rendered AFTER 3D/FBO post-processing (excludeFromPost: true)
    if (
      session.audioDirector &&
      session.audioDirector.subtitles &&
      session.audioDirector.subtitles.enabled &&
      !(message && message.karaokeSubtitles && message.karaokeSubtitles.autoRender === false)
    ) {
      const frameTimeSec = Number((frame / fps).toFixed(9));
      const drawn = session.audioDirector.subtitles.render(displayCtx, frameTimeSec, W, H);
      if (isExportMode && drawn && drawn.visible) {
        const pxHud = displayCtx.getImageData(0, 0, W, H).data;
        finalPixelsBuffer = (pxHud.byteOffset === 0 && pxHud.byteLength === pxHud.buffer.byteLength)
          ? pxHud.buffer
          : pxHud.buffer.slice(pxHud.byteOffset, pxHud.byteOffset + pxHud.byteLength);
      }
    }

    session.frameCount++;
    session.tracker.trackSceneTree(session.scene);

    const frameTimeMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - tFrameStart;
    const rInfo = session.renderer && session.renderer.info ? session.renderer.info : null;
    const trackerCounts = session.tracker.getCounts();

    const telemetry = Object.freeze({
      protocolVersion: V12_BRIDGE_PROTOCOL_VERSION,
      schemaVersion: V12_SCHEMA_VERSION,
      projectId: session.projectId,
      lifecycleState: state,
      contextGeneration: session.contextGeneration,
      renderMode: modeConfig.renderMode,
      qualityTier: modeConfig.qualityTier,
      frameIndex: frame,
      renderWidth: renderW,
      renderHeight: renderH,
      outputWidth: W,
      outputHeight: H,
      resolutionScale: modeConfig.resolutionScale,
      frameTimeMs: Number(frameTimeMs.toFixed(3)),
      jsEvalMs: Number(jsEvalMs.toFixed(3)),
      gpuSubmitMs: Number(gpuSubmitMs.toFixed(3)),
      readbackMs: Number(readbackMs.toFixed(3)),
      encodeMs: null,
      drawCalls: rInfo && rInfo.render && typeof rInfo.render.calls === "number" ? rInfo.render.calls : null,
      triangles: rInfo && rInfo.render && typeof rInfo.render.triangles === "number" ? rInfo.render.triangles : null,
      activeGeometries: rInfo && rInfo.memory && typeof rInfo.memory.geometries === "number"
        ? rInfo.memory.geometries
        : trackerCounts.byKind.geometry,
      activeTextures: rInfo && rInfo.memory && typeof rInfo.memory.textures === "number"
        ? rInfo.memory.textures
        : trackerCounts.byKind.texture,
      trackedGpuResources: trackerCounts.totalActive,
      gpuMemoryEstimateBytes: trackerCounts.gpuMemoryEstimateBytes,
      requestedSampleCount: accumPlan.requestedSampleCount,
      activeSampleCount: accumPlan.activeSampleCount,
      accumulationFormat: accumPlan.accumulationFormat,
      fallbackReason: accumPlan.fallbackReason,
      setupCount: session.setupCount,
      evaluatedFrames: session.frameCount
    });

    session.lastTelemetry = telemetry;
    emitBridgeEvent("render.telemetry", telemetry);

    return {
      frame,
      token: message.token,
      width: W,
      height: H,
      buffer: finalPixelsBuffer,
      verticalFlipped: false,
      renderMs: frameTimeMs,
      runtimeMode: "v12-persistent",
      schemaVersion: V12_SCHEMA_VERSION,
      isDomMode: false,
      fontsLoaded: __fontsLoaded,
      threeLoaded: __threeReady,
      uses3d: true,
      softwareGpu: __gpuProfile.isSoftware,
      telemetry
    };
  }

  return Object.freeze({
    evaluateFrame,
    configureRuntimeMode(config) {
      const caps = session ? session.capabilities : detectV12RendererCapabilities(null);
      activeRuntimeConfig = validateV12RuntimeModeConfig(config, caps);
      return activeRuntimeConfig;
    },
    getLifecycleState() {
      return {
        state,
        contextGeneration,
        projectId: session ? session.projectId : null,
        setupCount: session ? session.setupCount : 0,
        frameCount: session ? session.frameCount : 0,
        capabilities: session ? session.capabilities : null,
        resources: session && session.tracker ? session.tracker.getCounts() : null
      };
    },
    getLastTelemetry() {
      return session ? session.lastTelemetry : null;
    },
    getActiveScene() {
      return session ? session.scene : null;
    },
    getActiveCamera() {
      return session ? session.camera : null;
    },
    getActiveRenderer() {
      return session ? session.renderer : null;
    },
    triggerContextLost(eventObj) {
      if (session && typeof session.onContextLost === "function") {
        session.onContextLost(eventObj || { preventDefault() {} });
        return true;
      }
      return false;
    },
    triggerContextRestored() {
      if (session && typeof session.onContextRestored === "function") {
        session.onContextRestored();
        return true;
      }
      return false;
    },
    syncVaultManifest(manifest) {
      if (session && session.vault && typeof session.vault.syncManifest === "function") {
        return session.vault.syncManifest(manifest);
      }
      return typeof validateV12VaultManifest === "function" ? validateV12VaultManifest(manifest) : null;
    },
    getPhase2Capabilities() {
      if (session && session.studioObj && typeof session.studioObj.getCapabilities === "function") {
        return session.studioObj.getCapabilities();
      }
      return typeof buildV12Phase2CapabilityReport === "function"
        ? buildV12Phase2CapabilityReport(detectV12RendererCapabilities(null), null, null)
        : null;
    },
    getCompositorStatus() {
      return session && session.compositor ? session.compositor.getStatus() : null;
    },
    runLint(options) {
      if (session && session.studioObj && typeof session.studioObj.lint === "function") {
        return session.studioObj.lint(options);
      }
      if (typeof createV12StudioLinter === "function") {
        return createV12StudioLinter(() => ({}), (ev) => { if (ev && ev.type) emitBridgeEvent(ev.type, ev); }).lint(options);
      }
      return null;
    },
    revertLintFixes(fixes) {
      return session && session.studioObj && typeof session.studioObj.revertLintFixes === "function"
        ? session.studioObj.revertLintFixes(fixes)
        : { ok: false, revertedCount: 0, revertedIds: [] };
    },
    registerAudioLintProvider(fn) {
      return session && session.studioObj && typeof session.studioObj.registerAudioLintProvider === "function"
        ? session.studioObj.registerAudioLintProvider(fn)
        : { ok: false };
    },
    setForceAccumulationAllocFail(flag) {
      forceAccumAllocFail = !!flag;
    },
    setBridgeEventListener,
    dispose(reason) {
      return disposeSessionInternal(reason || "explicit_dispose");
    }
  });
}

const __v12SessionController = createV12SessionController();
