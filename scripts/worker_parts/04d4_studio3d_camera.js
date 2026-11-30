// =======================================================
// STUDIO3D v3.1 — STORY CAMERA, 3D->2D PROJECTION & POV PROP PASS
// Portrait-safe shot presets (fovEff = min(vFov, hFov)), 65-84% overlapping
// camera chain evaluator, sequence orchestrator, deterministic shake/follow,
// and dedicated 2nd-pass POV viewmodel rig (no wall clipping).
// =======================================================

const STUDIO3D_CAM_EZ = Object.freeze({
  amTail: bezier(0.42, 0.0, 0.356, 1.0),
  amMid: bezier(0.42, 0.0, 0.439, 1.0),
  amSym: bezier(0.42, 0.0, 0.58, 1.0),
  amSmooth: bezier(0.42, 0.0, 0.498, 1.0),
  amOut: bezier(0.42, 0.0, 0.0, 1.0),
  whip: bezier(0.68, 0.0, 0.28, 1.0)
});

function resolveStudio3DTargetPos(target, fallbackArr) {
  if (typeof THREE === "undefined") {
    const fb = fallbackArr || [0, 1.0, 0];
    return { x: fb[0], y: fb[1], z: fb[2] };
  }
  if (!target) {
    const fb = fallbackArr || [0, 1.0, 0];
    return new THREE.Vector3(fb[0], fb[1], fb[2]);
  }
  if (target.isVector3) return target.clone();
  if (Array.isArray(target)) {
    return new THREE.Vector3(Number(target[0] || 0), Number(target[1] || 0), Number(target[2] || 0));
  }
  if (target.isObject3D) {
    target.updateWorldMatrix(true, false);
    const v = new THREE.Vector3();
    target.getWorldPosition(v);
    return v;
  }
  if (target.root && target.root.isObject3D) {
    target.root.updateWorldMatrix(true, false);
    const v = new THREE.Vector3();
    target.root.getWorldPosition(v);
    return v;
  }
  if (typeof target === "object" && target.x !== undefined && target.y !== undefined) {
    return new THREE.Vector3(Number(target.x || 0), Number(target.y || 0), Number(target.z || 0));
  }
  const fb = fallbackArr || [0, 1.0, 0];
  return new THREE.Vector3(fb[0], fb[1], fb[2]);
}

function resolveStudio3DTargetBounds(target, fallbackRadius) {
  const fbR = fallbackRadius !== undefined ? fallbackRadius : 1.15;
  if (typeof THREE === "undefined" || !target) {
    return { center: resolveStudio3DTargetPos(target, [0, 1.0, 0]), radius: fbR };
  }
  const obj = target.isObject3D ? target : (target.root && target.root.isObject3D ? target.root : null);
  if (obj) {
    obj.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(obj);
    if (!box.isEmpty()) {
      const sphere = new THREE.Sphere();
      box.getBoundingSphere(sphere);
      return {
        center: sphere.center.clone(),
        radius: clampNum(sphere.radius || fbR, 0.22, 40)
      };
    }
  }
  return { center: resolveStudio3DTargetPos(target, [0, 1.0, 0]), radius: fbR };
}

function projectToScreenHelper(targetOrVec3, camera, width, height) {
  const W = Math.max(1, Number(width || 1080));
  const H = Math.max(1, Number(height || 1920));
  if (typeof THREE === "undefined" || !camera) {
    return { x: W * 0.5, y: H * 0.5, visible: false, depth: 0, distance: 1, scale: 1, behind: true };
  }
  camera.updateMatrixWorld(true);
  if (typeof camera.updateProjectionMatrix === "function") {
    camera.updateProjectionMatrix();
  }
  const worldPos = resolveStudio3DTargetPos(targetOrVec3, [0, 0, 0]);
  const camSpace = worldPos.clone().applyMatrix4(camera.matrixWorldInverse);
  const behind = camSpace.z >= -0.0001;
  const distance = Math.max(0.001, worldPos.distanceTo(camera.position));

  const ndc = worldPos.clone().project(camera);
  const sx = (ndc.x * 0.5 + 0.5) * W;
  const sy = (-ndc.y * 0.5 + 0.5) * H;

  const vFovRad = ((camera.fov || 45) * Math.PI) / 180;
  const pixelsPerUnit = H / (2 * Math.max(0.05, distance * Math.tan(vFovRad * 0.5)));
  const relScale = clampNum(pixelsPerUnit / Math.max(1, H * 0.12), 0.15, 6.0);
  const visible = !behind &&
    ndc.z >= -1 && ndc.z <= 1 &&
    sx >= -W * 0.08 && sx <= W * 1.08 &&
    sy >= -H * 0.08 && sy <= H * 1.08;

  return {
    x: sx,
    y: sy,
    visible,
    depth: ndc.z,
    distance,
    scale: relScale,
    behind
  };
}

function worldToScreenRectHelper(object3D, camera, width, height) {
  const W = Math.max(1, Number(width || 1080));
  const H = Math.max(1, Number(height || 1920));
  if (typeof THREE === "undefined" || !camera || !object3D) {
    return { x: 0, y: 0, w: 0, h: 0, cx: W * 0.5, cy: H * 0.5, visible: false };
  }
  const rootObj = object3D.isObject3D ? object3D : (object3D.root && object3D.root.isObject3D ? object3D.root : null);
  if (!rootObj) {
    const pt = projectToScreenHelper(object3D, camera, W, H);
    return { x: pt.x, y: pt.y, w: 0, h: 0, cx: pt.x, cy: pt.y, visible: pt.visible };
  }
  rootObj.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(rootObj);
  if (box.isEmpty()) {
    const pt = projectToScreenHelper(rootObj, camera, W, H);
    return { x: pt.x, y: pt.y, w: 0, h: 0, cx: pt.x, cy: pt.y, visible: pt.visible };
  }
  const min = box.min;
  const max = box.max;
  const corners = [
    new THREE.Vector3(min.x, min.y, min.z),
    new THREE.Vector3(min.x, min.y, max.z),
    new THREE.Vector3(min.x, max.y, min.z),
    new THREE.Vector3(min.x, max.y, max.z),
    new THREE.Vector3(max.x, min.y, min.z),
    new THREE.Vector3(max.x, min.y, max.z),
    new THREE.Vector3(max.x, max.y, min.z),
    new THREE.Vector3(max.x, max.y, max.z)
  ];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let anyInFront = false;
  for (let i = 0; i < corners.length; i++) {
    const p = projectToScreenHelper(corners[i], camera, W, H);
    if (!p.behind) {
      anyInFront = true;
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  if (!anyInFront || !isFinite(minX)) {
    return { x: 0, y: 0, w: 0, h: 0, cx: W * 0.5, cy: H * 0.5, visible: false };
  }
  const rx = minX;
  const ry = minY;
  const rw = Math.max(0, maxX - minX);
  const rh = Math.max(0, maxY - minY);
  const visible = (rx + rw) >= 0 && rx <= W && (ry + rh) >= 0 && ry <= H;
  return {
    x: rx,
    y: ry,
    w: rw,
    h: rh,
    cx: rx + rw * 0.5,
    cy: ry + rh * 0.5,
    visible
  };
}

function evalCamChain3DCore(f, moves, base) {
  const b = base || {};
  const list = Array.isArray(moves) ? moves : [];

  const evalAt = (frameVal) => {
    let x = Number(b.x || 0);
    let y = Number(b.y || 0);
    let z = Number(b.z || 0);
    let s = b.s !== undefined ? Number(b.s) : 1;
    let r = Number(b.r || 0);
    let tx = Number(b.tx || 0);
    let ty = Number(b.ty || 0);
    let tz = Number(b.tz || 0);
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m) continue;
      const start = Number(m.s !== undefined ? m.s : (m.start || 0));
      const end = Number(m.e !== undefined ? m.e : (m.end !== undefined ? m.end : start + 1));
      const span = Math.max(0.0001, end - start);
      const u = clampNum((frameVal - start) / span, 0, 1);
      const ez = typeof m.ez === "function"
        ? m.ez
        : (typeof m.ez === "string" && STUDIO3D_CAM_EZ[m.ez] ? STUDIO3D_CAM_EZ[m.ez] : STUDIO3D_CAM_EZ.amMid);
      const k = ez(u);
      if (m.dx) x += m.dx * k;
      if (m.dy) y += m.dy * k;
      if (m.dz) z += m.dz * k;
      if (m.ds) s += m.ds * k;
      if (m.dr) r += m.dr * k;
      if (m.dtx) tx += m.dtx * k;
      if (m.dty) ty += m.dty * k;
      if (m.dtz) tz += m.dtz * k;
    }
    return { x, y, z, s, r, tx, ty, tz };
  };

  const cur = evalAt(f);
  const df = 0.25;
  const prev = evalAt(f - df);
  const next = evalAt(f + df);
  const vx = (next.x - prev.x) / (2 * df);
  const vy = (next.y - prev.y) / (2 * df);
  const vz = (next.z - prev.z) / (2 * df);
  const speed = Math.hypot(vx, vy, vz);

  return {
    x: cur.x,
    y: cur.y,
    z: cur.z,
    s: cur.s,
    r: cur.r,
    tx: cur.tx,
    ty: cur.ty,
    tz: cur.tz,
    vx,
    vy,
    vz,
    speed
  };
}

function enhanceCam3DApi(cam3D, camera, lookTarget, scene, W, H, t, fps, aspect, setPovRig) {
  const safeAspect = Math.max(0.25, aspect || (W / Math.max(1, H)));
  const safeFps = Math.max(1, Number(fps || 30));

  function computeShotPose(name, target, opts) {
    const o = opts || {};
    const key = String(name || "wide").toLowerCase().replace(/[\s-]+/g, "_");
    const bounds = resolveStudio3DTargetBounds(target, o.radius || 1.15);
    const center = bounds.center.clone();
    if (o.targetOffset) {
      center.x += o.targetOffset[0] || 0;
      center.y += o.targetOffset[1] || 0;
      center.z += o.targetOffset[2] || 0;
    }

    const baseFov = o.fov !== undefined
      ? clampNum(Number(o.fov), 20, 82)
      : (key === "closeup" || key === "close_up" ? 38 : (key === "wide" ? (safeAspect < 0.8 ? 48 : 44) : (key === "low_angle" || key === "low" ? 44 : 42)));

    // Portrait-safe effective FOV: min(vFov, hFov) guarantees subject fits horizontally on 9:16
    const vFov = (baseFov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov * 0.5) * safeAspect);
    const fovEff = Math.min(vFov, hFov);
    const sinHalf = Math.max(0.14, Math.sin(fovEff * 0.5));
    const unitDist = bounds.radius / sinHalf;

    let fillMult = 1.38;
    let az = o.azimuth !== undefined ? Number(o.azimuth) : 0.34;
    let elev = o.elevation !== undefined ? Number(o.elevation) : 0.24;
    let yBias = 0;

    if (key === "closeup" || key === "close_up") {
      fillMult = o.padding !== undefined ? Number(o.padding) : 0.88;
      az = o.azimuth !== undefined ? Number(o.azimuth) : 0.16;
      elev = o.elevation !== undefined ? Number(o.elevation) : 0.10;
      yBias = bounds.radius * 0.24;
    } else if (key === "medium" || key === "mid") {
      fillMult = o.padding !== undefined ? Number(o.padding) : 1.18;
      az = o.azimuth !== undefined ? Number(o.azimuth) : 0.26;
      elev = o.elevation !== undefined ? Number(o.elevation) : 0.18;
      yBias = bounds.radius * 0.10;
    } else if (key === "topdown" || key === "top_down" || key === "overhead") {
      fillMult = o.padding !== undefined ? Number(o.padding) : 1.48;
      az = o.azimuth !== undefined ? Number(o.azimuth) : 0.0;
      elev = o.elevation !== undefined ? Number(o.elevation) : 1.28;
    } else if (key === "ots" || key === "over_shoulder") {
      fillMult = o.padding !== undefined ? Number(o.padding) : 1.14;
      const side = o.side === "left" ? -1 : 1;
      az = o.azimuth !== undefined ? Number(o.azimuth) : (side * 0.62);
      elev = o.elevation !== undefined ? Number(o.elevation) : 0.14;
      yBias = bounds.radius * 0.16;
    } else if (key === "low_angle" || key === "low" || key === "hero_low") {
      fillMult = o.padding !== undefined ? Number(o.padding) : 1.12;
      az = o.azimuth !== undefined ? Number(o.azimuth) : 0.22;
      elev = o.elevation !== undefined ? Number(o.elevation) : -0.18;
      yBias = bounds.radius * 0.08;
    } else {
      // wide
      fillMult = o.padding !== undefined ? Number(o.padding) : 1.56;
      az = o.azimuth !== undefined ? Number(o.azimuth) : 0.36;
      elev = o.elevation !== undefined ? Number(o.elevation) : 0.28;
    }

    const dist = o.distance !== undefined ? Number(o.distance) : (unitDist * fillMult);
    const tgt = center.clone();
    tgt.y += yBias;

    const driftT = o.drift !== false ? (o.t !== undefined ? Number(o.t) : t) : 0;
    const driftAmp = o.driftAmp !== undefined ? Number(o.driftAmp) : (o.drift === false ? 0 : 0.05);
    const azFinal = az + Math.sin(driftT * 0.65) * driftAmp;
    const elevFinal = clampNum(elev + Math.cos(driftT * 0.5) * driftAmp * 0.4, -0.45, 1.45);

    const camPos = new THREE.Vector3(
      tgt.x + Math.sin(azFinal) * Math.cos(elevFinal) * dist,
      tgt.y + Math.sin(elevFinal) * dist,
      tgt.z + Math.cos(azFinal) * Math.cos(elevFinal) * dist
    );
    if (o.offset) {
      camPos.x += o.offset[0] || 0;
      camPos.y += o.offset[1] || 0;
      camPos.z += o.offset[2] || 0;
    }
    if (o.minY !== undefined && camPos.y < o.minY) camPos.y = o.minY;

    return {
      pos: camPos,
      target: tgt,
      fov: baseFov,
      distance: dist,
      fovEff
    };
  }

  function applyPose(pose, rollRad) {
    if (Math.abs(camera.fov - pose.fov) > 0.05) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(pose.pos);
    lookTarget.copy(pose.target);
    camera.lookAt(lookTarget);
    if (rollRad) {
      camera.rotateZ(rollRad);
    }
    camera.updateMatrixWorld(true);
  }

  cam3D.shotPreset = function (name, target, opts) {
    const o = opts || {};
    const pose = computeShotPose(name, target, o);
    if (o.apply !== false) {
      applyPose(pose, o.roll || 0);
      if (o.shake) cam3D.shake(o.shake);
    }
    return pose;
  };

  cam3D.evalCamChain = function (fOrT, moves, base) {
    const b = base || {};
    const frameVal = fOrT !== undefined ? Number(fOrT) : (t * safeFps);
    const res = evalCamChain3DCore(frameVal, moves, b);
    if (b.apply) {
      const zVal = b.z !== undefined ? res.z : camera.position.z;
      const scaleZoom = res.s > 0.05 ? (1 / res.s) : 1;
      camera.position.set(res.x, res.y, zVal * scaleZoom);
      if (b.tx !== undefined || b.ty !== undefined || b.tz !== undefined) {
        lookTarget.set(res.tx, res.ty, res.tz);
      }
      camera.lookAt(lookTarget);
      if (res.r) camera.rotateZ((res.r * Math.PI) / 180);
      camera.updateMatrixWorld(true);
    }
    return res;
  };

  cam3D.follow = function (target, offset, opts) {
    const o = opts || {};
    const off = Array.isArray(offset) ? offset : [0, 1.8, 4.6];
    const tgtPos = resolveStudio3DTargetPos(target, [0, 1, 0]);
    const lead = Array.isArray(o.lead) ? o.lead : [0, 0, 0];
    const lookOff = Array.isArray(o.lookOffset) ? o.lookOffset : [0, 0.2, 0];
    const breath = o.breath !== undefined ? Number(o.breath) : 0.04;
    const curT = o.t !== undefined ? Number(o.t) : t;

    const desiredPos = new THREE.Vector3(
      tgtPos.x + off[0] + lead[0] + Math.sin(curT * 1.1) * breath,
      tgtPos.y + off[1] + lead[1] + Math.cos(curT * 0.85) * breath * 0.7,
      tgtPos.z + off[2] + lead[2]
    );
    const desiredLook = new THREE.Vector3(
      tgtPos.x + lookOff[0],
      tgtPos.y + lookOff[1],
      tgtPos.z + lookOff[2]
    );

    if (o.fov !== undefined && Math.abs(camera.fov - o.fov) > 0.05) {
      camera.fov = clampNum(Number(o.fov), 20, 85);
      camera.updateProjectionMatrix();
    }
    const damp = o.damp !== undefined ? clampNum(Number(o.damp), 0.05, 1) : 1;
    if (damp < 0.999) {
      camera.position.lerp(desiredPos, damp);
      lookTarget.lerp(desiredLook, damp);
    } else {
      camera.position.copy(desiredPos);
      lookTarget.copy(desiredLook);
    }
    if (o.shake) cam3D.shake(o.shake);
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld(true);
    return { pos: camera.position.clone(), target: lookTarget.clone() };
  };

  cam3D.shake = function (intensityOrOpts, speed) {
    let amp = 0.08;
    let freq = 1.4;
    let decay = 0;
    let localT = t;
    let rollAmp = 0;
    if (intensityOrOpts && typeof intensityOrOpts === "object") {
      amp = intensityOrOpts.amp !== undefined ? Number(intensityOrOpts.amp) : (intensityOrOpts.intensity !== undefined ? Number(intensityOrOpts.intensity) : 0.08);
      freq = intensityOrOpts.freq !== undefined ? Number(intensityOrOpts.freq) : (intensityOrOpts.speed !== undefined ? Number(intensityOrOpts.speed) : 1.8);
      decay = Math.max(0, Number(intensityOrOpts.decay || 0));
      localT = intensityOrOpts.t !== undefined ? Number(intensityOrOpts.t) : t;
      rollAmp = Number(intensityOrOpts.roll || 0);
    } else {
      amp = intensityOrOpts !== undefined ? Number(intensityOrOpts) : 0.08;
      freq = speed !== undefined ? Number(speed) : 1.4;
    }
    const env = decay > 0 ? Math.exp(-Math.max(0, localT) * decay) : 1;
    const eff = amp * env;
    if (eff <= 0.00001) return;
    const nx = (Math.sin(localT * 13.7 * freq) * 0.58 + Math.cos(localT * 27.3 * freq) * 0.42) * eff;
    const ny = (Math.cos(localT * 11.3 * freq) * 0.58 + Math.sin(localT * 23.9 * freq) * 0.42) * eff * 0.85;
    const nz = Math.sin(localT * 9.7 * freq) * eff * 0.45;
    camera.position.x += nx;
    camera.position.y += ny;
    camera.position.z += nz;
    camera.lookAt(lookTarget);
    if (rollAmp > 0) {
      camera.rotateZ(Math.sin(localT * 17.1 * freq) * rollAmp * env);
    }
    camera.updateMatrixWorld(true);
  };

  cam3D.sequence = function (shots, tSec) {
    if (!Array.isArray(shots) || !shots.length) return null;
    const now = tSec !== undefined ? Number(tSec) : t;

    const resolveShotPose = (sh, localT) => {
      if (sh.preset) {
        return computeShotPose(sh.preset, sh.target, Object.assign({}, sh.opts || {}, {
          fov: sh.fov !== undefined ? sh.fov : (sh.opts && sh.opts.fov),
          distance: sh.distance !== undefined ? sh.distance : (sh.opts && sh.opts.distance),
          azimuth: sh.azimuth !== undefined ? sh.azimuth : (sh.opts && sh.opts.azimuth),
          elevation: sh.elevation !== undefined ? sh.elevation : (sh.opts && sh.opts.elevation),
          offset: sh.offset || (sh.opts && sh.opts.offset),
          t: localT
        }));
      }
      const posArr = typeof sh.pos === "function" ? sh.pos(localT) : (sh.pos || [0, 2.2, 6.0]);
      const tgtArr = typeof sh.lookAt === "function" ? sh.lookAt(localT) : (sh.lookAt || sh.target || [0, 1.0, 0]);
      return {
        pos: resolveStudio3DTargetPos(posArr, [0, 2.2, 6.0]),
        target: resolveStudio3DTargetPos(tgtArr, [0, 1.0, 0]),
        fov: sh.fov !== undefined ? Number(sh.fov) : camera.fov,
        distance: 5
      };
    };

    let activeIdx = shots.length - 1;
    for (let i = 0; i < shots.length; i++) {
      const sh = shots[i];
      const from = Number(sh.from !== undefined ? sh.from : (sh.start || 0));
      const to = Number(sh.to !== undefined ? sh.to : (sh.end !== undefined ? sh.end : 1e9));
      if (now >= from && now < to) {
        activeIdx = i;
        break;
      }
    }

    const cur = shots[activeIdx];
    const curFrom = Number(cur.from !== undefined ? cur.from : (cur.start || 0));
    const curTo = Number(cur.to !== undefined ? cur.to : (cur.end !== undefined ? cur.end : curFrom + 3));
    const localT = Math.max(0, now - curFrom);
    let pose = resolveShotPose(cur, localT);

    // Smooth blend or overlapping transition from previous shot
    const blendDur = Number(cur.blend !== undefined ? cur.blend : (cur.overlap || 0));
    if (activeIdx > 0 && blendDur > 0 && localT < blendDur) {
      const prev = shots[activeIdx - 1];
      const prevFrom = Number(prev.from !== undefined ? prev.from : (prev.start || 0));
      const prevPose = resolveShotPose(prev, Math.max(0, now - prevFrom));
      const ez = typeof cur.ease === "function"
        ? cur.ease
        : (typeof cur.ease === "string" && STUDIO3D_CAM_EZ[cur.ease] ? STUDIO3D_CAM_EZ[cur.ease] : STUDIO3D_CAM_EZ.amMid);
      const u = ez(clampNum(localT / blendDur, 0, 1));
      pose = {
        pos: prevPose.pos.clone().lerp(pose.pos, u),
        target: prevPose.target.clone().lerp(pose.target, u),
        fov: lerpNum(prevPose.fov, pose.fov, u),
        distance: lerpNum(prevPose.distance, pose.distance, u)
      };
    }

    // Optional additive overlapping relay moves inside the shot
    let rollRad = cur.roll ? Number(cur.roll) : 0;
    if (Array.isArray(cur.moves) && cur.moves.length) {
      const chain = evalCamChain3DCore(localT * safeFps, cur.moves, { x: 0, y: 0, z: 0, s: 1, r: 0 });
      pose.pos.x += chain.x;
      pose.pos.y += chain.y;
      pose.pos.z += chain.z;
      pose.target.x += chain.tx;
      pose.target.y += chain.ty;
      pose.target.z += chain.tz;
      if (chain.s !== 1) {
        const dir = pose.pos.clone().sub(pose.target);
        dir.multiplyScalar(1 / Math.max(0.25, chain.s));
        pose.pos.copy(pose.target).add(dir);
      }
      rollRad += (chain.r * Math.PI) / 180;
    }

    applyPose(pose, rollRad);
    if (cur.shake) {
      if (typeof cur.shake === "object") {
        cam3D.shake(Object.assign({ t: localT }, cur.shake));
      } else {
        cam3D.shake({ amp: Number(cur.shake), t: localT });
      }
    }
    return { index: activeIdx, shot: cur, localTime: localT, progress: clampNum(localT / Math.max(0.001, curTo - curFrom), 0, 1), pose };
  };

  cam3D.attachPovProp = function (mesh, offset, opts) {
    if (typeof THREE === "undefined" || !mesh) return null;
    const o = opts || {};
    const povFov = clampNum(o.fov !== undefined ? Number(o.fov) : 62, 55, 70);
    const povScene = new THREE.Scene();
    const povCam = new THREE.PerspectiveCamera(povFov, safeAspect, 0.02, 24);
    povCam.position.set(0, 0, 0);
    povCam.lookAt(0, 0, -1);

    // Calibrated dedicated lighting for the viewmodel pass
    const pHemi = new THREE.HemisphereLight("#FFF6EA", "#5A6578", o.hemiIntensity !== undefined ? Number(o.hemiIntensity) : 0.72);
    const pKey = new THREE.DirectionalLight("#FFF8EC", o.sunIntensity !== undefined ? Number(o.sunIntensity) : 0.85);
    pKey.position.set(2.5, 4.0, 3.0);
    povScene.add(pHemi);
    povScene.add(pKey);

    const rig = new THREE.Group();
    const off = Array.isArray(offset) ? offset : [0.34, -0.30, -0.78];
    const swayAmt = o.sway !== undefined ? Number(o.sway) : 0.012;
    const swX = Math.sin(t * 2.1) * swayAmt;
    const swY = Math.cos(t * 1.7) * swayAmt * 0.7;
    rig.position.set(off[0] + swX, off[1] + swY, off[2]);
    if (o.rot) rig.rotation.set(o.rot[0] || 0, o.rot[1] || 0, o.rot[2] || 0);
    if (o.scale) {
      if (Array.isArray(o.scale)) rig.scale.set(o.scale[0], o.scale[1], o.scale[2]);
      else rig.scale.setScalar(Number(o.scale));
    }

    const obj = mesh.isObject3D ? mesh : (mesh.root && mesh.root.isObject3D ? mesh.root : null);
    if (obj) {
      if (obj.parent) obj.parent.remove(obj);
      rig.add(obj);
    }
    povScene.add(rig);

    if (typeof setPovRig === "function") {
      setPovRig(povScene, povCam);
    }
    return { scene: povScene, camera: povCam, rig, mesh: obj };
  };

  // v4.0 True 3D Depth-of-Field (Bokeh) & Rack Focus (isolated strictly to 3D Canvas layer)
  cam3D.setFocus = function (distanceOrTarget, aperture = 0.08) {
    const ap = clampNum(Number(aperture ?? 0.08), 0, 1);
    if (typeof distanceOrTarget === "number") {
      cam3D.__dofState = {
        enabled: ap > 0.0005,
        focusDistance: Math.max(0.1, Number(distanceOrTarget)),
        focusTarget: null,
        aperture: ap
      };
    } else if (distanceOrTarget && typeof distanceOrTarget === "object") {
      const tgtPos = resolveStudio3DTargetPos(distanceOrTarget, [0, 1, 0]);
      const dist = camera.position.distanceTo(tgtPos);
      cam3D.__dofState = {
        enabled: ap > 0.0005,
        focusDistance: Math.max(0.1, dist),
        focusTarget: distanceOrTarget,
        aperture: ap
      };
    } else {
      cam3D.__dofState = { enabled: false, focusDistance: 4.5, focusTarget: null, aperture: 0 };
    }
    return cam3D.__dofState;
  };

  // v4.0 1-Line Audio-Reactive Camera Beat Pump
  cam3D.beatPump = function (intensity = 0.25, opts = {}) {
    const o = opts || {};
    const amp = clampNum(Number(intensity ?? 0.25), 0, 1.5);
    const react = typeof globalThis !== "undefined" ? globalThis.__currentAudioReact : null;
    const fIdx = o.frame !== undefined ? Math.round(Number(o.frame)) : Math.round(t * safeFps);
    let beatVal = 0;
    if (react && typeof react.bgm === "function") {
      const bgm = react.bgm(fIdx);
      beatVal = clampNum(Number(bgm.beatIntensity ?? bgm.bass ?? 0) * 0.75 + Number(bgm.bass ?? 0) * 0.35, 0, 1.2);
    } else {
      beatVal = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4)), 4) * 0.65;
    }
    const zoomPunch = beatVal * amp;
    if (o.mode === "fov") {
      camera.fov = clampNum(camera.fov * (1 - zoomPunch * 0.14), 20, 85);
      camera.updateProjectionMatrix();
    } else {
      const dir = camera.position.clone().sub(lookTarget);
      const scaleDist = Math.max(0.55, 1 - zoomPunch * 0.16);
      camera.position.copy(lookTarget).add(dir.multiplyScalar(scaleDist));
      camera.updateMatrixWorld(true);
    }
    return beatVal;
  };

  return cam3D;
}

