// =======================================================
// CODETOVIDEO STUDIO v12.0 (PHASE 3) — AI DIRECTOR SEMANTIC DSL
// PART B: PHYSICAL CINEMATOGRAPHY GRAMMAR — sc.cam.direct(config)
// 7 Shots · 35mm Optical Mapping · Phase 2 DoF · Seeded Handheld · Obstacle Clearance
// =======================================================

const V12_OPTICAL_SENSOR_CONTRACT = Object.freeze({
  sensorStandard: "35mm_full_frame",
  sensorWidthMm: 36.0,
  sensorHeightMm: 24.0,
  projectionModel: "PerspectiveCamera_vertical_fov_from_24mm_gate",
  fovFormula: "vFovDeg = 2 * atan((sensorHeightMm / 2) / lensMM) * (180 / PI)",
  minLensMM: 12,
  maxLensMM: 200,
  minFStop: 1.0,
  maxFStop: 22.0
});

const V12_CAMERA_SHOT_TYPES = Object.freeze([
  "macro_orbit_reveal",
  "dolly_push",
  "crane_rise",
  "handheld_intimate",
  "whip_pan_cut",
  "multiplane_drift",
  "rack_focus_dialogue"
]);

const V12_CAMERA_EASINGS = Object.freeze({
  linear: (u) => clampNum(u, 0, 1),
  cinematic_smooth: (u) => {
    const x = clampNum(u, 0, 1);
    return x * x * x * (x * (x * 6 - 15) + 10); // quintic smootherstep
  },
  ease_in_out: (u) => {
    const x = clampNum(u, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  ease_out: (u) => {
    const x = clampNum(u, 0, 1);
    return 1 - Math.pow(1 - x, 3);
  },
  whip_accel: (u) => {
    const x = clampNum(u, 0, 1);
    return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
  }
});

// Pure physical optical mapping: 35mm full-frame vertical gate (24mm) -> vertical FOV in degrees
function v12LensMmToVerticalFovDeg(lensMM, sensorHeightMm) {
  const f = clampNum(Number(lensMM || 50), V12_OPTICAL_SENSOR_CONTRACT.minLensMM, V12_OPTICAL_SENSOR_CONTRACT.maxLensMM);
  const sh = Number(sensorHeightMm || V12_OPTICAL_SENSOR_CONTRACT.sensorHeightMm);
  const fovRad = 2.0 * Math.atan((sh * 0.5) / f);
  return Number((fovRad * (180 / Math.PI)).toFixed(6));
}

// Deterministic seeded 1D/3D handheld micro-motion using repository's deterministic fBM noise (ZERO Math.random())
function v12EvaluateHandheldNoise(sampleTimeSec, seed, frequency, amplitude, axisWeights) {
  const t = Number(sampleTimeSec || 0);
  const s = (Number(seed !== undefined ? seed : 707) | 0);
  const freq = clampNum(Number(frequency !== undefined ? frequency : 1.0), 0.05, 20.0);
  const amp = clampNum(Number(amplitude !== undefined ? amplitude : 0.01), 0.0, 0.35);
  const w = axisWeights && typeof axisWeights === "object"
    ? { x: Number(axisWeights.x ?? 1.0), y: Number(axisWeights.y ?? 0.85), z: Number(axisWeights.z ?? 0.45), roll: Number(axisWeights.roll ?? 0.35) }
    : { x: 1.0, y: 0.85, z: 0.45, roll: 0.35 };

  const fbm = typeof v115Fbm2D === "function"
    ? v115Fbm2D
    : (x, z, sd) => Math.sin(x * 1.7 + sd * 0.13) * Math.cos(z * 1.3 - sd * 0.07);

  const nx = fbm(t * freq, 1.31, s + 11, 3, 0.5, 2.0);
  const ny = fbm(t * freq + 17.3, 4.77, s + 37, 3, 0.5, 2.0);
  const nz = fbm(t * freq - 9.1, 8.23, s + 73, 3, 0.5, 2.0);
  const nRoll = fbm(t * freq * 0.85 + 3.4, 12.1, s + 109, 2, 0.5, 2.0);

  return {
    dx: clampNum(nx * amp * w.x, -amp * 1.5, amp * 1.5),
    dy: clampNum(ny * amp * w.y, -amp * 1.5, amp * 1.5),
    dz: clampNum(nz * amp * w.z, -amp * 1.5, amp * 1.5),
    rollRad: clampNum(nRoll * amp * 0.5 * w.roll, -0.08, 0.08)
  };
}

// Resolve a focus target (Object3D, object ID string in scene, or [x,y,z] / {x,y,z}) into a world Vector3
function v12ResolveFocusPoint(targetSpec, scene, fallbackVec) {
  const fb = fallbackVec ? fallbackVec.clone() : new THREE.Vector3(0, 0.8, 0);
  if (targetSpec === undefined || targetSpec === null) return fb;

  if (Array.isArray(targetSpec) && targetSpec.length >= 3) {
    const x = Number(targetSpec[0]), y = Number(targetSpec[1]), z = Number(targetSpec[2]);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      return new THREE.Vector3(x, y, z);
    }
    return fb;
  }

  let obj = null;
  if (typeof targetSpec === "string" && scene && typeof scene.traverse === "function") {
    const wanted = targetSpec.trim();
    scene.traverse((child) => {
      if (obj) return;
      if (!child) return;
      if (child.name === wanted || (child.userData && child.userData.id === wanted)) {
        obj = child;
      }
    });
  } else if (typeof targetSpec === "object") {
    if (targetSpec.isObject3D || targetSpec.root || targetSpec.mesh || targetSpec.group) {
      obj = v12ExtractThreeObject(targetSpec);
    } else if (Number.isFinite(Number(targetSpec.x)) && Number.isFinite(Number(targetSpec.y)) && Number.isFinite(Number(targetSpec.z))) {
      return new THREE.Vector3(Number(targetSpec.x), Number(targetSpec.y), Number(targetSpec.z));
    }
  }

  if (obj) {
    const box = typeof v12ComputeTightWorldBox === "function" ? v12ComputeTightWorldBox(obj) : null;
    if (box) {
      const c = new THREE.Vector3();
      box.getCenter(c);
      return c;
    }
    const wp = new THREE.Vector3();
    obj.getWorldPosition(wp);
    return wp;
  }
  return fb;
}

// Practical camera obstacle clearance using real Three.js Raycaster sweep from focusTarget -> desiredCamPos
function v12ResolveCameraObstacles(scene, targetPos, desiredCamPos, opts) {
  const o = opts || {};
  const margin = clampNum(Number(o.clearanceMargin !== undefined ? o.clearanceMargin : 0.25), 0.05, 2.0);
  const minDistance = clampNum(Number(o.minDistance !== undefined ? o.minDistance : 0.45), 0.15, 5.0);
  const ignoreSet = new Set(Array.isArray(o.ignoreObjectIds) ? o.ignoreObjectIds : []);
  const warnings = [];

  if (!scene || typeof THREE === "undefined" || typeof THREE.Raycaster !== "function") {
    return { position: desiredCamPos.clone(), adjusted: false, blockedBy: null, warnings };
  }

  const rayVec = new THREE.Vector3().subVectors(desiredCamPos, targetPos);
  const fullDist = rayVec.length();
  if (!Number.isFinite(fullDist) || fullDist < 1e-4) {
    warnings.push("Camera desired position coincides with focus target; preserving fallback offset.");
    return {
      position: targetPos.clone().add(new THREE.Vector3(0, 0.2, minDistance)),
      adjusted: true,
      blockedBy: null,
      warnings
    };
  }

  const dir = rayVec.clone().divideScalar(fullDist);
  const colliders = [];
  scene.traverse((obj) => {
    if (!obj || !obj.visible || !obj.isMesh) return;
    if (obj.isPoints || obj.isLine) return;
    const ud = obj.userData || {};
    if (ud.v12ExcludeFromPost || ud.v12HudOverlay || ud.v12Decorative || ud.v12CameraCollidable === false) return;
    if (ignoreSet.has(obj.name) || (ud.id && ignoreSet.has(ud.id))) return;
    if (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
      obj.updateWorldMatrix(true, false);
      colliders.push(obj);
    }
  });

  if (colliders.length === 0) {
    return { position: desiredCamPos.clone(), adjusted: false, blockedBy: null, warnings };
  }

  // Start ray slightly away from focusTarget center so the focus subject's own front surface doesn't falsely self-block
  const startOffset = Math.min(0.12, fullDist * 0.1);
  const origin = targetPos.clone().addScaledVector(dir, startOffset);
  const maxRayDist = Math.max(0.01, fullDist - startOffset);
  const raycaster = new THREE.Raycaster(origin, dir, 0, maxRayDist);
  const hits = raycaster.intersectObjects(colliders, false);

  if (!hits || hits.length === 0) {
    return { position: desiredCamPos.clone(), adjusted: false, blockedBy: null, warnings };
  }

  const hit = hits[0];
  const hitDistFromTarget = startOffset + hit.distance;
  const blockedId = v12ObjectIdOf(hit.object, "obstacle");
  const safeDist = hitDistFromTarget - margin;

  if (safeDist < minDistance) {
    warnings.push("clearObstacles detected close obstruction '" + blockedId + "' at " + hitDistFromTarget.toFixed(2) + "m; clamping to safe fallback distance " + minDistance.toFixed(2) + "m.");
    return {
      position: targetPos.clone().addScaledVector(dir, Math.max(0.15, Math.min(minDistance, hitDistFromTarget * 0.85))),
      adjusted: true,
      unresolved: true,
      blockedBy: blockedId,
      warnings
    };
  }

  return {
    position: targetPos.clone().addScaledVector(dir, safeDist),
    adjusted: true,
    unresolved: false,
    blockedBy: blockedId,
    warnings
  };
}

// Create sc.cam.direct(config) factory bound to the active v120 scene context
function createV12CameraDirector(runtimeCtxProvider) {
  const getCtx = () => (typeof runtimeCtxProvider === "function" ? runtimeCtxProvider() : (runtimeCtxProvider || {}));
  let activeController = null;

  function direct(config) {
    const cfg = config && typeof config === "object" ? config : {};
    const shot = String(cfg.shot || "dolly_push").trim();
    const ctx = getCtx();
    const camera = cfg.camera || ctx.camera || null;
    const cameraId = v12ObjectIdOf(camera, "main-camera");

    if (!V12_CAMERA_SHOT_TYPES.includes(shot)) {
      return Object.freeze({
        ok: false,
        shot,
        cameraId,
        durationInFrames: 0,
        active: false,
        warnings: [],
        error: Object.freeze({
          code: "CAMERA_UNKNOWN_SHOT",
          message: "Unsupported camera shot '" + shot + "'. Supported shots: " + V12_CAMERA_SHOT_TYPES.join(", ") + "."
        })
      });
    }

    const lensMM = Number(cfg.lensMM !== undefined ? cfg.lensMM : 50);
    const fStop = Number(cfg.fStop !== undefined ? cfg.fStop : 2.8);
    const durationInFrames = Math.max(1, Math.round(Number(cfg.durationInFrames !== undefined ? cfg.durationInFrames : 90)));
    const startFrame = Math.max(0, Math.round(Number(cfg.startFrame !== undefined ? cfg.startFrame : 0)));
    const easingKey = String(cfg.easing || "cinematic_smooth").trim();
    const easeFnLocal = V12_CAMERA_EASINGS[easingKey] || V12_CAMERA_EASINGS.cinematic_smooth;
    const clearObstacles = cfg.clearObstacles !== false;

    if (!Number.isFinite(lensMM) || lensMM < V12_OPTICAL_SENSOR_CONTRACT.minLensMM || lensMM > V12_OPTICAL_SENSOR_CONTRACT.maxLensMM) {
      return Object.freeze({
        ok: false,
        shot,
        cameraId,
        durationInFrames,
        active: false,
        warnings: [],
        error: Object.freeze({
          code: "CAMERA_INVALID_LENS",
          message: "lensMM must be finite within [" + V12_OPTICAL_SENSOR_CONTRACT.minLensMM + ", " + V12_OPTICAL_SENSOR_CONTRACT.maxLensMM + "] (got " + cfg.lensMM + ")."
        })
      });
    }
    if (!Number.isFinite(fStop) || fStop < V12_OPTICAL_SENSOR_CONTRACT.minFStop || fStop > V12_OPTICAL_SENSOR_CONTRACT.maxFStop) {
      return Object.freeze({
        ok: false,
        shot,
        cameraId,
        durationInFrames,
        active: false,
        warnings: [],
        error: Object.freeze({
          code: "CAMERA_INVALID_FSTOP",
          message: "fStop must be finite within [" + V12_OPTICAL_SENSOR_CONTRACT.minFStop + ", " + V12_OPTICAL_SENSOR_CONTRACT.maxFStop + "] (got " + cfg.fStop + ")."
        })
      });
    }

    const hh = cfg.handheldMicro && typeof cfg.handheldMicro === "object" ? cfg.handheldMicro : {};
    const handheldConfig = Object.freeze({
      enabled: hh.enabled !== undefined ? !!hh.enabled : (shot === "handheld_intimate"),
      amplitude: clampNum(Number(hh.amplitude !== undefined ? hh.amplitude : (shot === "handheld_intimate" ? 0.045 : 0.01)), 0, 0.35),
      frequency: clampNum(Number(hh.frequency !== undefined ? hh.frequency : 1.0), 0.05, 20.0),
      seed: Number.isFinite(Number(hh.seed)) ? (Number(hh.seed) | 0) : 707
    });

    const verticalFovDeg = v12LensMmToVerticalFovDeg(lensMM, V12_OPTICAL_SENSOR_CONTRACT.sensorHeightMm);
    const warnings = [];
    if (!V12_CAMERA_EASINGS[easingKey]) {
      warnings.push("Unknown camera easing '" + easingKey + "'; falling back to 'cinematic_smooth'.");
    }

    // Serializable immutable shot config snapshot (never contains THREE.Object3D / functions)
    const serializedConfig = Object.freeze({
      shot,
      lensMM,
      fStop,
      verticalFovDeg,
      sensorHeightMm: V12_OPTICAL_SENSOR_CONTRACT.sensorHeightMm,
      focusTarget: typeof cfg.focusTarget === "string" ? cfg.focusTarget : (cfg.focusTarget ? v12ObjectIdOf(cfg.focusTarget, "focus_target") : null),
      secondaryFocusTarget: typeof cfg.secondaryFocusTarget === "string" ? cfg.secondaryFocusTarget : (cfg.secondaryFocusTarget ? v12ObjectIdOf(cfg.secondaryFocusTarget, "secondary_target") : null),
      handheldMicro: handheldConfig,
      clearObstacles,
      startFrame,
      durationInFrames,
      easing: V12_CAMERA_EASINGS[easingKey] ? easingKey : "cinematic_smooth"
    });

    // Pure absolute-time camera trajectory evaluator (zero cross-frame incremental accumulation!)
    function evaluateAt(frameState) {
      const liveCtx = getCtx();
      const cam = cfg.camera || liveCtx.camera || null;
      const scene = cfg.scene || liveCtx.scene || null;
      const compositor = liveCtx.compositor || null;

      if (!cam || typeof THREE === "undefined") {
        return { ok: false, warnings: ["Camera unavailable for evaluation."], error: { code: "CAMERA_UNAVAILABLE", message: "No active Three.js camera." } };
      }

      const fs = frameState && typeof frameState === "object" ? frameState : {};
      const fIdx = Number.isFinite(Number(fs.frameIndex)) ? Number(fs.frameIndex) : (Number.isFinite(Number(fs.frame)) ? Number(fs.frame) : 0);
      const fps = Math.max(1, Number(fs.fps || 30));
      const sampleTimeSec = Number.isFinite(Number(fs.sampleTimeSec))
        ? Number(fs.sampleTimeSec)
        : (Number.isFinite(Number(fs.t)) ? Number(fs.t) : (fIdx / fps));

      const rawProgress = clampNum((fIdx - startFrame) / Math.max(1, durationInFrames - 1), 0, 1);
      const u = easeFnLocal(rawProgress);

      const focusA = v12ResolveFocusPoint(cfg.focusTarget, scene, new THREE.Vector3(0, 0.8, 0));
      const focusB = v12ResolveFocusPoint(
        cfg.secondaryFocusTarget !== undefined ? cfg.secondaryFocusTarget : cfg.focusTargetEnd,
        scene,
        focusA.clone().add(new THREE.Vector3(0, 0, -2.5))
      );

      const baseDistance = clampNum(Number(cfg.distance !== undefined ? cfg.distance : (shot === "macro_orbit_reveal" ? 1.8 : 4.2)), 0.4, 80.0);
      const desiredPos = new THREE.Vector3();
      const lookAtPos = focusA.clone();
      let rollOffset = 0;
      let focusDistanceOverride = null;
      const evalWarnings = warnings.slice();

      if (shot === "macro_orbit_reveal") {
        const startAngle = Number(cfg.startAngle !== undefined ? cfg.startAngle : -0.65);
        const sweepAngle = Number(cfg.sweepAngle !== undefined ? cfg.sweepAngle : 1.3);
        const angle = lerpNum(startAngle, startAngle + sweepAngle, u);
        const elevation = Number(cfg.elevation !== undefined ? cfg.elevation : 0.35);
        const radius = lerpNum(baseDistance * 1.15, baseDistance * 0.9, u);
        desiredPos.set(
          focusA.x + Math.sin(angle) * radius,
          focusA.y + elevation + Math.sin(u * Math.PI) * 0.12,
          focusA.z + Math.cos(angle) * radius
        );
      } else if (shot === "dolly_push") {
        const startDist = Number(cfg.startDistance !== undefined ? cfg.startDistance : baseDistance * 1.35);
        const endDist = Number(cfg.endDistance !== undefined ? cfg.endDistance : baseDistance * 0.72);
        const d = lerpNum(startDist, endDist, u);
        const heightOffset = Number(cfg.heightOffset !== undefined ? cfg.heightOffset : 0.25);
        desiredPos.set(focusA.x, focusA.y + heightOffset, focusA.z + d);
      } else if (shot === "crane_rise") {
        const startY = Math.max(0.25, Number(cfg.startHeight !== undefined ? cfg.startHeight : focusA.y + 0.35));
        const endY = Math.max(startY + 0.2, Number(cfg.endHeight !== undefined ? cfg.endHeight : focusA.y + 3.2));
        const d = lerpNum(baseDistance * 0.95, baseDistance * 1.25, u);
        desiredPos.set(focusA.x, lerpNum(startY, endY, u), focusA.z + d);
      } else if (shot === "handheld_intimate") {
        const d = Number(cfg.distance !== undefined ? cfg.distance : 2.2);
        desiredPos.set(focusA.x + Math.sin(u * 0.8) * 0.18, focusA.y + 0.12, focusA.z + d);
      } else if (shot === "whip_pan_cut") {
        // Bounded high-energy S-curve yaw sweep compatible with whip_pan transition (max angular excursion clamped to +/- PI)
        const maxYaw = clampNum(Number(cfg.panAngleRad !== undefined ? cfg.panAngleRad : Math.PI * 0.55), -Math.PI, Math.PI);
        const whipU = V12_CAMERA_EASINGS.whip_accel(rawProgress);
        const yaw = lerpNum(-maxYaw * 0.5, maxYaw * 0.5, whipU);
        desiredPos.set(focusA.x, focusA.y + 0.2, focusA.z + baseDistance);
        lookAtPos.set(
          desiredPos.x + Math.sin(yaw) * baseDistance,
          focusA.y,
          desiredPos.z - Math.cos(yaw) * baseDistance
        );
      } else if (shot === "multiplane_drift") {
        // Calibrated for stage25d layers: gentle lateral + subtle depth drift preventing near-plane clipping
        const driftX = Number(cfg.driftX !== undefined ? cfg.driftX : 1.1);
        const driftY = Number(cfg.driftY !== undefined ? cfg.driftY : 0.18);
        const camZ = Math.max(focusA.z + (cam.near || 0.1) + 1.5, Number(cfg.baseZ !== undefined ? cfg.baseZ : 6.0));
        const driftZ = clampNum(Number(cfg.driftZ !== undefined ? cfg.driftZ : -0.45), -(camZ - (cam.near || 0.1) - 1.2), 1.5);
        desiredPos.set(
          focusA.x + lerpNum(-driftX * 0.5, driftX * 0.5, u),
          focusA.y + lerpNum(-driftY * 0.5, driftY * 0.5, u),
          camZ + lerpNum(0, driftZ, u)
        );
        lookAtPos.set(focusA.x + lerpNum(-driftX * 0.18, driftX * 0.18, u), focusA.y, focusA.z);
      } else if (shot === "rack_focus_dialogue") {
        // Camera stays locked; focus distance transitions smoothly between focusA and focusB!
        desiredPos.set(
          Number(cfg.cameraPos ? cfg.cameraPos[0] : focusA.x + 0.45),
          Number(cfg.cameraPos ? cfg.cameraPos[1] : focusA.y + 0.2),
          Number(cfg.cameraPos ? cfg.cameraPos[2] : focusA.z + baseDistance)
        );
        const distA = desiredPos.distanceTo(focusA);
        const distB = desiredPos.distanceTo(focusB);
        focusDistanceOverride = lerpNum(distA, distB, u);
        lookAtPos.copy(focusA).lerp(focusB, 0.35);
      }

      // Deterministic seeded handheld micro-motion
      if (handheldConfig.enabled) {
        const hhOff = v12EvaluateHandheldNoise(
          sampleTimeSec,
          handheldConfig.seed,
          handheldConfig.frequency,
          handheldConfig.amplitude,
          hh.axisWeights
        );
        desiredPos.x += hhOff.dx;
        desiredPos.y += hhOff.dy;
        desiredPos.z += hhOff.dz;
        rollOffset += hhOff.rollRad;
      }

      // Practical scene-geometry obstacle clearance
      let obstacleInfo = { position: desiredPos, adjusted: false, blockedBy: null, warnings: [] };
      if (clearObstacles && scene) {
        obstacleInfo = v12ResolveCameraObstacles(scene, lookAtPos, desiredPos, {
          clearanceMargin: cfg.clearanceMargin,
          minDistance: cfg.minDistance,
          ignoreObjectIds: cfg.ignoreObstacles
        });
        if (obstacleInfo.warnings.length > 0) {
          for (let i = 0; i < obstacleInfo.warnings.length; i++) evalWarnings.push(obstacleInfo.warnings[i]);
        }
      }

      // Apply physical optical lens projection (preserve camera aspect!)
      if (cam.isPerspectiveCamera) {
        cam.fov = verticalFovDeg;
        if (typeof cam.updateProjectionMatrix === "function") {
          cam.updateProjectionMatrix();
        }
      }

      // Guard against NaN transforms
      const finalPos = obstacleInfo.position;
      if (!Number.isFinite(finalPos.x) || !Number.isFinite(finalPos.y) || !Number.isFinite(finalPos.z)) {
        evalWarnings.push("Non-finite camera position prevented; applied safe fallback.");
        cam.position.set(0, 1.5, 5);
      } else {
        cam.position.copy(finalPos);
      }
      cam.lookAt(lookAtPos);
      if (Math.abs(rollOffset) > 1e-6) {
        cam.rotateZ(rollOffset);
      }
      cam.updateMatrixWorld(true);

      // Compute exact focusDistance & wire into Phase 2 depth-aware DoF pipeline
      const focusDistance = focusDistanceOverride !== null
        ? Math.max(0.15, focusDistanceOverride)
        : Math.max(0.15, cam.position.distanceTo(focusA));

      let dofSynced = false;
      if (compositor && typeof compositor.configure === "function") {
        compositor.configure({
          dof: {
            enabled: cfg.enableDoF !== false,
            focusDistance,
            fStop,
            focalLengthMM: lensMM
          }
        });
        dofSynced = true;
      }

      return {
        ok: true,
        shot,
        frameIndex: fIdx,
        sampleTimeSec,
        progress: u,
        lensMM,
        fStop,
        verticalFovDeg,
        focusDistance: Number(focusDistance.toFixed(5)),
        dofSynced,
        obstacleAdjusted: !!obstacleInfo.adjusted,
        blockedBy: obstacleInfo.blockedBy || null,
        position: { x: Number(cam.position.x.toFixed(6)), y: Number(cam.position.y.toFixed(6)), z: Number(cam.position.z.toFixed(6)) },
        rotation: { x: Number(cam.rotation.x.toFixed(6)), y: Number(cam.rotation.y.toFixed(6)), z: Number(cam.rotation.z.toFixed(6)) },
        warnings: evalWarnings,
        error: null
      };
    }

    // Apply initial frame-0 optical lens settings immediately so `camera.fov` & DoF reflect configuration right away
    if (camera && camera.isPerspectiveCamera) {
      camera.fov = verticalFovDeg;
      if (typeof camera.updateProjectionMatrix === "function") camera.updateProjectionMatrix();
    }
    if (ctx.compositor && typeof ctx.compositor.configure === "function") {
      const initTarget = v12ResolveFocusPoint(cfg.focusTarget, ctx.scene, new THREE.Vector3(0, 0.8, 0));
      const initDist = camera ? Math.max(0.15, camera.position.distanceTo(initTarget)) : 3.5;
      ctx.compositor.configure({
        dof: {
          enabled: cfg.enableDoF !== false,
          focusDistance: initDist,
          fStop,
          focalLengthMM: lensMM
        }
      });
    }

    const controller = Object.freeze({
      ok: true,
      shot,
      cameraId,
      durationInFrames,
      active: true,
      lensMM,
      fStop,
      verticalFovDeg,
      opticalContract: V12_OPTICAL_SENSOR_CONTRACT,
      warnings: Object.freeze(warnings),
      error: null,
      evaluateAt,
      getConfig: () => serializedConfig,
      serialize: () => JSON.parse(JSON.stringify(serializedConfig))
    });

    activeController = controller;
    return controller;
  }

  return Object.freeze({
    direct,
    getActiveController: () => activeController,
    clearActiveController: () => { activeController = null; },
    lensMmToVerticalFovDeg: v12LensMmToVerticalFovDeg,
    evaluateHandheldNoise: v12EvaluateHandheldNoise,
    SHOT_TYPES: V12_CAMERA_SHOT_TYPES,
    OPTICAL_CONTRACT: V12_OPTICAL_SENSOR_CONTRACT
  });
}
