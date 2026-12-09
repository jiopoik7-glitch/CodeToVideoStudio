(() => {
  'use strict';

  // Phase 3 / Q1: Capture studioNative inside private closure and remove it from global window
  // so arbitrary user scripts can NEVER reach or spoof the native Android WebMessage bridge.
  const nativeBridge = (typeof window !== 'undefined' && window.studioNative) ? window.studioNative : null;
  if (typeof window !== 'undefined') {
    try { delete window.studioNative; } catch (_) {}
    try {
      Object.defineProperty(window, 'studioNative', {
        value: undefined,
        writable: false,
        configurable: false,
        enumerable: false
      });
    } catch (_) {}
  }

  const canvas = document.getElementById('preview');
  const previewContext = canvas ? canvas.getContext('2d', { alpha: true, willReadFrequently: true }) : null;
  const engine = window.StudioEngine || null;

  let engineReady = false;
  let fontsLoaded = false;
  let threeLoaded = typeof window.THREE !== 'undefined';
  let softwareGpu = false;

  let latestPreview = null;
  let isRenderingPreview = false;
  let activePreviewWatchdog = null;
  let initPromise = null;

  // BridgeProtocolV2 session cache (avoids re-serializing sourceBody/props/media/audioReact every preview frame)
  let activeSession = null;
  let outboundSeq = 0;

  function inferChannelForType(type) {
    switch (type) {
      case 'initProgress':
      case 'ready':
      case 'status':
        return 'lifecycle';
      case 'previewOk':
        return 'preview';
      case 'frame':
        return 'export';
      case 'preFlightResult':
        return 'preflight';
      default:
        return 'telemetry';
    }
  }

  function postNative(obj) {
    if (!nativeBridge) return;
    try {
      const envelope = {
        protocolVersion: 2,
        channel: (obj && obj.channel) || inferChannelForType(obj && obj.type),
        sequence: ++outboundSeq,
        projectSessionId: (obj && obj.projectSessionId) || (activeSession && activeSession.projectSessionId) || '',
        requestId: (obj && (obj.requestId || obj.token)) ? String(obj.requestId || obj.token) : '',
        ...obj
      };
      nativeBridge.postMessage(JSON.stringify(envelope));
    } catch (_) {}
  }

  function resolveEffectivePayload(input) {
    if (!input || typeof input !== 'object') {
      throw new Error('Bridge payload kosong.');
    }
    if (typeof input.sourceBody === 'string') {
      return input;
    }
    const reqSessionId = String(input.projectSessionId || '');
    if (!activeSession || !activeSession.projectSessionId) {
      throw new Error('BridgeProtocolV2: Sesi proyek belum diinisialisasi (setProjectSession diperlukan).');
    }
    if (reqSessionId && reqSessionId !== activeSession.projectSessionId) {
      throw new Error('BridgeProtocolV2: Stale projectSessionId ditolak.');
    }
    return {
      sourceBody: activeSession.sourceBody,
      props: activeSession.props,
      mediaAssets: activeSession.mediaAssets,
      subtitles: activeSession.subtitles,
      audioReact: activeSession.audioReact,
      onlineAssetMap: activeSession.onlineAssetMap,
      colorGradePreset: activeSession.colorGradePreset,
      fps: activeSession.fps,
      D: activeSession.D,
      totalFrames: activeSession.totalFrames,
      seed: activeSession.seed,
      runtimeMode: activeSession.runtimeMode,
      overlayExportMode: activeSession.overlayExportMode,
      ...input,
      projectSessionId: activeSession.projectSessionId
    };
  }

  function nextFrame() {
    return new Promise((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    });
  }

  function startInit() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      if (!engine) {
        postNative({
          type: 'userError',
          channel: 'lifecycle',
          message: 'StudioEngine gagal dimuat dari bundle aset lokal.'
        });
        return;
      }

      postNative({ type: 'initProgress', channel: 'lifecycle', stage: 'Menyiapkan Engine 3D…' });

      // 25s non-fatal cold-start safety watchdog: never kills GPU contexts or shows red error box.
      const initWatchdog = setTimeout(() => {
        if (!engineReady) {
          postNative({ type: 'initProgress', channel: 'lifecycle', stage: 'Menyelesaikan inisialisasi GPU…' });
        }
      }, 25000);

      try {
        const status = await engine.init((stage) => {
          postNative({ type: 'initProgress', channel: 'lifecycle', stage: String(stage || 'Menyiapkan Engine…') });
        });
        fontsLoaded = !!(status && status.fontsLoaded);
        threeLoaded = !!(status && status.threeLoaded);
        softwareGpu = !!(status && status.softwareGpu);
      } catch (_) {
        // Non-fatal: fonts or warmup may degrade silently while engine remains usable
        const st = engine.getStatus ? engine.getStatus() : {};
        fontsLoaded = !!st.fontsLoaded;
        threeLoaded = !!st.threeLoaded || typeof window.THREE !== 'undefined';
        softwareGpu = !!st.softwareGpu;
      } finally {
        clearTimeout(initWatchdog);
        engineReady = true;
      }

      postNative({
        type: 'ready',
        channel: 'lifecycle',
        fontsLoaded,
        threeLoaded,
        softwareGpu
      });

      if (latestPreview && !isRenderingPreview) {
        drainPreviewQueue();
      }
    })();
    return initPromise;
  }

  async function drainPreviewQueue() {
    if (isRenderingPreview || !engineReady || !engine || !canvas) return;
    isRenderingPreview = true;
    try {
      while (latestPreview) {
        const rawJob = latestPreview;
        latestPreview = null;

        let job;
        try {
          job = resolveEffectivePayload(rawJob);
        } catch (sessionErr) {
          postNative({
            type: 'userError',
            channel: 'preview',
            requestId: rawJob && rawJob.requestId ? String(rawJob.requestId) : '',
            projectSessionId: (rawJob && rawJob.projectSessionId) || '',
            generation: (rawJob && rawJob.generation) || 0,
            frame: rawJob && rawJob.frame,
            message: String((sessionErr && sessionErr.message) || sessionErr || 'Sesi proyek tidak valid.').slice(0, 320)
          });
          continue;
        }

        const needsWarmup = typeof engine.needsWarmup === 'function' && engine.needsWarmup(job.sourceBody);
        if (needsWarmup) {
          postNative({ type: 'initProgress', channel: 'preview', stage: 'Menyiapkan Scene 3D…' });
          await nextFrame();
          await nextFrame();
        } else {
          await nextFrame();
        }

        if (latestPreview) continue;

        if (activePreviewWatchdog) clearTimeout(activePreviewWatchdog);
        activePreviewWatchdog = setTimeout(() => {
          postNative({ type: 'initProgress', channel: 'preview', stage: 'Mengoptimalkan shader 3D…' });
        }, 15000);

        try {
          const res = await engine.renderPreviewToCanvas(canvas, job);
          if (activePreviewWatchdog) {
            clearTimeout(activePreviewWatchdog);
            activePreviewWatchdog = null;
          }
          if (res) {
            fontsLoaded = !!res.fontsLoaded;
            threeLoaded = !!res.threeLoaded;
            softwareGpu = !!res.softwareGpu;
            postNative({
              type: 'previewOk',
              channel: 'preview',
              requestId: job.requestId || '',
              projectSessionId: job.projectSessionId || '',
              previewProfile: job.previewProfile || 'fast_playback',
              generation: job.generation || 0,
              frame: job.frame,
              width: res.width || canvas.width,
              height: res.height || canvas.height,
              renderMs: res.renderMs || 0,
              runtimeMode: res.runtimeMode || '',
              fontsLoaded,
              threeLoaded,
              uses3d: !!res.uses3d,
              blankFrame: !!res.blankFrame,
              blankReason: res.blankReason || '',
              softwareGpu
            });
          }
        } catch (err) {
          if (activePreviewWatchdog) {
            clearTimeout(activePreviewWatchdog);
            activePreviewWatchdog = null;
          }
          const loc = engine.extractLineColumn ? engine.extractLineColumn(err) : { line: null, column: null };
          const detectedMode = (typeof engine.detectRuntimeMode === 'function')
            ? engine.detectRuntimeMode(job.sourceBody, job.runtimeMode)
            : (job.runtimeMode || 'studio-v6');
          postNative({
            type: 'userError',
            channel: 'preview',
            requestId: job.requestId || '',
            projectSessionId: job.projectSessionId || '',
            generation: job.generation || 0,
            frame: job.frame,
            runtimeMode: detectedMode,
            line: loc.line || null,
            column: loc.column || null,
            stack: String((err && err.stack) || '').slice(0, 900),
            message: String((err && err.message) || err || 'Kesalahan saat merender preview').slice(0, 320)
          });
        }
      }
    } finally {
      if (activePreviewWatchdog) {
        clearTimeout(activePreviewWatchdog);
        activePreviewWatchdog = null;
      }
      isRenderingPreview = false;
    }
  }

  window.setProjectSession = (sessionEnvelope) => {
    if (!sessionEnvelope || typeof sessionEnvelope !== 'object') return false;
    const data = (sessionEnvelope.payload && typeof sessionEnvelope.payload === 'object')
      ? sessionEnvelope.payload
      : sessionEnvelope;
    const sessionId = String(sessionEnvelope.projectSessionId || data.projectSessionId || '');
    if (!sessionId || typeof data.sourceBody !== 'string') return false;
    activeSession = {
      projectSessionId: sessionId,
      sourceBody: data.sourceBody,
      props: data.props || {},
      mediaAssets: Array.isArray(data.mediaAssets) ? data.mediaAssets : [],
      subtitles: data.subtitles || {},
      audioReact: data.audioReact || {},
      onlineAssetMap: data.onlineAssetMap || {},
      colorGradePreset: data.colorGradePreset || 'none',
      fps: Number(data.fps || 30),
      D: Number(data.D || 5),
      totalFrames: Number(data.totalFrames || 150),
      seed: Number(data.seed || 42),
      runtimeMode: String(data.runtimeMode || 'auto'),
      overlayExportMode: String(data.overlayExportMode || 'normal')
    };
    if (engine && typeof engine.invalidateSandboxSession === 'function') {
      engine.invalidateSandboxSession(sessionId);
    }
    return true;
  };

  window.invalidateProjectSession = () => {
    activeSession = null;
    latestPreview = null;
    if (engine && typeof engine.invalidateSandboxSession === 'function') {
      engine.invalidateSandboxSession('');
    }
    return true;
  };

  window.studioRuntimeStatus = () => ({
    protocolVersion: 2,
    workerSupported: true,
    exportSupported: !!engine && !!nativeBridge,
    engineReady,
    fontsLoaded,
    threeLoaded,
    softwareGpu,
    hasActiveSession: !!activeSession,
    projectSessionId: activeSession ? activeSession.projectSessionId : '',
    nativeBridgeExposedGlobally: typeof window.studioNative !== 'undefined'
  });

  window.renderPreview = (payload) => {
    if (!engine || !canvas) return false;
    latestPreview = { ...payload, mode: 'preview' };
    if (engineReady && !isRenderingPreview) {
      drainPreviewQueue();
    }
    return true;
  };

  window.renderExportFrame = (payload) => {
    if (!engine || !nativeBridge) {
      postNative({
        type: 'userError',
        channel: 'export',
        requestId: (payload && (payload.requestId || payload.token)) || '',
        projectSessionId: (payload && payload.projectSessionId) || '',
        generation: (payload && payload.generation) || 0,
        frame: payload && payload.frame,
        token: payload && payload.token,
        message: 'StudioEngine atau native ArrayBuffer bridge tidak tersedia.'
      });
      return false;
    }
    (async () => {
      let effective;
      try {
        if (!engineReady) await startInit();
        effective = resolveEffectivePayload(payload);
        const res = await engine.renderExportFrame({ ...effective, mode: 'export' });
        if (!res || !res.buffer) {
          throw new Error('Frame buffer ekspor kosong.');
        }
        postNative({
          type: 'frame',
          channel: 'export',
          requestId: (payload && (payload.requestId || payload.token)) || '',
          projectSessionId: effective.projectSessionId || '',
          generation: (payload && payload.generation) || 0,
          frame: effective.frame,
          token: payload.token,
          renderMs: res.renderMs || 0
        });
        nativeBridge.postMessage(res.buffer);
      } catch (err) {
        const loc = engine.extractLineColumn ? engine.extractLineColumn(err) : { line: null, column: null };
        const detectedMode = (typeof engine.detectRuntimeMode === 'function')
          ? engine.detectRuntimeMode(effective && effective.sourceBody, effective && effective.runtimeMode)
          : ((payload && payload.runtimeMode) || 'studio-v6');
        postNative({
          type: 'userError',
          channel: 'export',
          requestId: (payload && (payload.requestId || payload.token)) || '',
          projectSessionId: (effective && effective.projectSessionId) || (payload && payload.projectSessionId) || '',
          generation: (payload && payload.generation) || 0,
          frame: payload && payload.frame,
          token: payload && payload.token,
          runtimeMode: detectedMode,
          line: loc.line || null,
          column: loc.column || null,
          stack: String((err && err.stack) || '').slice(0, 900),
          message: String((err && err.message) || err || 'Ekspor frame gagal').slice(0, 320)
        });
      }
    })();
    return true;
  };

  window.cancelStudioRender = () => {
    latestPreview = null;
    if (activePreviewWatchdog) {
      clearTimeout(activePreviewWatchdog);
      activePreviewWatchdog = null;
    }
    if (engine && typeof engine.cancel === 'function') {
      engine.cancel();
    }
  };
  window.abortWorker = window.cancelStudioRender;

  window.runPreFlight = (payload) => {
    // Phase 3: Strictly FAIL-CLOSED when Pre-Flight engine is unavailable
    if (!engine || typeof engine.runPreFlight !== 'function') {
      postNative({
        type: 'preFlightResult',
        channel: 'preflight',
        requestId: (payload && (payload.requestId || payload.token)) || '',
        projectSessionId: (payload && payload.projectSessionId) || '',
        token: (payload && payload.token) || '',
        status: 'BLOCKED BY ERRORS',
        allowExport: false,
        summaryLabel: 'Pre-Flight Blocked • Runtime Pre-Flight Engine Unavailable',
        summaryLabelId: 'Pre-Flight Diblokir • Engine Pre-Flight Tidak Tersedia',
        errors: [{
          severity: 'error',
          stage: 'bootstrap',
          code: 'E_PREFLIGHT_UNAVAILABLE',
          message: 'Pre-Flight engine is unavailable; export is blocked (fail-closed).',
          messageId: 'Engine Pre-Flight tidak tersedia; ekspor diblokir (fail-closed).'
        }],
        warnings: []
      });
      return false;
    }
    (async () => {
      try {
        if (!engineReady) await startInit();
        const effective = resolveEffectivePayload(payload || {});
        const report = await engine.runPreFlight(effective);
        postNative({
          type: 'preFlightResult',
          channel: 'preflight',
          requestId: (payload && (payload.requestId || payload.token)) || '',
          projectSessionId: effective.projectSessionId || '',
          token: (payload && payload.token) || '',
          ...report
        });
      } catch (err) {
        postNative({
          type: 'preFlightResult',
          channel: 'preflight',
          requestId: (payload && (payload.requestId || payload.token)) || '',
          projectSessionId: (payload && payload.projectSessionId) || '',
          token: (payload && payload.token) || '',
          status: 'BLOCKED BY ERRORS',
          allowExport: false,
          summaryLabel: 'Pre-Flight Blocked • Critical Errors Detected',
          summaryLabelId: 'Pre-Flight Diblokir • Ditemukan Kesalahan Kritis',
          errors: [{
            severity: 'error',
            stage: 'deterministicDryRun',
            code: 'E_PREFLIGHT_INTERNAL',
            message: String((err && err.message) || err || 'Pre-Flight gagal dijalankan.'),
            messageId: String((err && err.message) || err || 'Pre-Flight gagal dijalankan.')
          }],
          warnings: []
        });
      }
    })();
    return true;
  };

  window.clearPreview = () => {
    if (previewContext && canvas) {
      previewContext.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  startInit();
})();
