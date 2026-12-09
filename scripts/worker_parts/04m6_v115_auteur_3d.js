// =======================================================
// CODETOVIDEO STUDIO v11.5.0 — PHASE 7.1 MODULE A
// DIRECTOR-GRADE AUTEUR 3D ENGINE
// - Unified Grounding: sc.ground (createHeightfield, createStairSurface,
//   heightAt, normalAt, snapObject, resolveCameraClearance)
// - Sculpted Expressive Mannequin v2: sc.rig.createSculptedMannequin
// - Procedural PBR Materials: sc.mat.createProceduralPBR (256px FAST / 512px REF)
// - Cinematic Atmosphere & Lighting: sc.light.createAtmosphereRig
// - Grounded Instanced Foliage: sc.foliage.createGroundedMeadow (50% FAST / 100% REF)
// - Deterministic Cloth & Ribbon: sc.cloth.createDeterministicRibbon
// - Cinematic Camera Spline: sc.cam.createSplineTrack / sc.cam.applySpline
// =======================================================

const V115_PBR_MATERIAL_CACHE = new Map(); // canonicalKey -> { material, textures, resolution, epoch, trackerId, kind }
let __v115PbrCacheInvalidatorRegistered = false;
let __v115NextOwnerSeq = 1;

function v115NextOwnerId(prefix) {
  return `${prefix || "v115"}_${__v115NextOwnerSeq++}`;
}

function v115Throw(code, message) {
  const err = new Error(`[${code}] ${message}`);
  err.code = code;
  throw err;
}

function v115EnsureTrackerRegistration(resource, opts) {
  if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker && resource) {
    return __sceneResourceTracker.register(resource, opts);
  }
  return null;
}

function v115Hash2D(ix, iz, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function v115Smoothstep(edge0, edge1, x) {
  const t = clampNum((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function v115ValueNoise2D(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = v115Hash2D(ix, iz, seed);
  const b = v115Hash2D(ix + 1, iz, seed);
  const c = v115Hash2D(ix, iz + 1, seed);
  const d = v115Hash2D(ix + 1, iz + 1, seed);
  return lerpNum(lerpNum(a, b, ux), lerpNum(c, d, ux), uz);
}

function v115Fbm2D(x, z, seed, octaves, persistence, lacunarity) {
  let sum = 0;
  let amp = 1.0;
  let freq = 1.0;
  let norm = 0;
  const oct = clampNum(Math.round(Number(octaves) || 4), 1, 8);
  const pers = clampNum(Number(persistence ?? 0.5), 0.1, 0.9);
  const lac = clampNum(Number(lacunarity ?? 2.02), 1.2, 4.0);
  for (let i = 0; i < oct; i++) {
    sum += (v115ValueNoise2D(x * freq, z * freq, (seed | 0) + i * 1013) * 2 - 1) * amp;
    norm += amp;
    amp *= pers;
    freq *= lac;
  }
  return norm > 0 ? sum / norm : 0;
}

function v115ReadVec3Obj(v, fallback, label) {
  if (v === undefined || v === null) {
    return { x: fallback[0], y: fallback[1], z: fallback[2] };
  }
  if (Array.isArray(v) && v.length >= 3) {
    const x = Number(v[0]), y = Number(v[1]), z = Number(v[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      v115Throw("E_V115_INVALID_VEC3", `${label || "vector"} contains non-finite numbers.`);
    }
    return { x, y, z };
  }
  if (typeof v === "object") {
    const x = Number(v.x ?? 0), y = Number(v.y ?? 0), z = Number(v.z ?? 0);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      v115Throw("E_V115_INVALID_VEC3", `${label || "vector"} contains non-finite numbers.`);
    }
    return { x, y, z };
  }
  v115Throw("E_V115_INVALID_VEC3", `${label || "vector"} must be [x,y,z] or {x,y,z}.`);
}

function v115IsFastPlayback(opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  if (o.isExportMode === true) return false;
  if (typeof o.qualityProfile === "string") {
    return String(o.qualityProfile).trim().toUpperCase() === "FAST_PLAYBACK";
  }
  if (typeof isFastPlaybackActive === "function") {
    return isFastPlaybackActive(!!o.isExportMode);
  }
  return false;
}

// =======================================================
// 1. UNIFIED GROUNDING SYSTEM (sc.ground.*)
// =======================================================

function createHeightfieldSurface(options, attachScene) {
  const o = options && typeof options === "object" ? options : {};
  const width = Number(o.width ?? 28);
  const depth = Number(o.depth ?? 28);
  const amplitude = Number(o.amplitude ?? 1.4);
  const frequency = Number(o.frequency ?? 0.12);
  const octaves = clampNum(Math.round(Number(o.octaves ?? 4)), 1, 8);
  const persistence = clampNum(Number(o.persistence ?? 0.48), 0.1, 0.9);
  const lacunarity = clampNum(Number(o.lacunarity ?? 2.05), 1.2, 4.0);
  const baseY = Number(o.baseY ?? 0);
  const seed = (Number(o.seed ?? 11501) | 0);
  const ridgeStrength = clampNum(Number(o.ridgeStrength ?? 0.18), 0, 1);
  const flatCenterRadius = Math.max(0, Number(o.flatCenterRadius ?? 0));
  const flatCenterBlend = Math.max(0.25, Number(o.flatCenterBlend ?? 2.5));
  const slopeX = Number(o.slopeX ?? 0);
  const slopeZ = Number(o.slopeZ ?? 0);
  const customOffsetFn = typeof o.heightModifier === "function" ? o.heightModifier : null;

  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(depth) || depth <= 0) {
    v115Throw("E_GROUND_INVALID_CONFIG", "createHeightfield width and depth must be positive finite numbers.");
  }
  if (!Number.isFinite(amplitude) || !Number.isFinite(frequency) || frequency < 0) {
    v115Throw("E_GROUND_INVALID_CONFIG", "createHeightfield amplitude and frequency must be valid finite numbers.");
  }

  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  function heightAt(x, z) {
    const nx = Number(x);
    const nz = Number(z);
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) {
      v115Throw("E_GROUND_INVALID_COORDS", "heightAt requires finite x and z coordinates.");
    }
    const cx = clampNum(nx, -halfW, halfW);
    const cz = clampNum(nz, -halfD, halfD);
    const n1 = v115Fbm2D(cx * frequency, cz * frequency, seed, octaves, persistence, lacunarity);
    const ridge = (1 - Math.abs(v115Fbm2D(cx * frequency * 0.7 + 13.7, cz * frequency * 0.7 - 9.2, seed + 77, 2, 0.5, 2.0))) * 2 - 1;
    let relief = (n1 * (1 - ridgeStrength) + ridge * ridgeStrength) * amplitude;
    if (flatCenterRadius > 0) {
      const dist = Math.hypot(cx, cz);
      const mask = v115Smoothstep(flatCenterRadius, flatCenterRadius + flatCenterBlend, dist);
      relief *= mask;
    }
    let y = baseY + relief + cx * slopeX + cz * slopeZ;
    if (customOffsetFn) {
      const delta = Number(customOffsetFn(cx, cz, y));
      if (Number.isFinite(delta)) y += delta;
    }
    return y;
  }

  function normalAt(x, z) {
    const nx = Number(x);
    const nz = Number(z);
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) {
      v115Throw("E_GROUND_INVALID_COORDS", "normalAt requires finite x and z coordinates.");
    }
    const eps = 0.08;
    const hL = heightAt(nx - eps, nz);
    const hR = heightAt(nx + eps, nz);
    const hD = heightAt(nx, nz - eps);
    const hU = heightAt(nx, nz + eps);
    const dx = (hR - hL) / (2 * eps);
    const dz = (hU - hD) / (2 * eps);
    const len = Math.hypot(-dx, 1, -dz) || 1;
    return { x: -dx / len, y: 1 / len, z: -dz / len };
  }

  let mesh = null;
  const ownerId = v115NextOwnerId("ground_hf");
  let disposed = false;

  const shouldBuildMesh = o.buildMesh !== false && typeof THREE !== "undefined";
  if (shouldBuildMesh) {
    const fast = v115IsFastPlayback(o);
    const segX = clampNum(Math.round(Number(o.segmentsX ?? (fast ? 28 : 48))), 4, 128);
    const segZ = clampNum(Math.round(Number(o.segmentsZ ?? (fast ? 28 : 48))), 4, 128);
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      pos.setY(i, heightAt(vx, vz));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();

    let mat = o.material || null;
    let ownsMat = false;
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: o.color || "#5B6F46",
        roughness: clampNum(Number(o.roughness ?? 0.92), 0.1, 1.0),
        metalness: clampNum(Number(o.metalness ?? 0.02), 0.0, 1.0)
      });
      ownsMat = true;
    }

    mesh = new THREE.Mesh(geo, mat);
    mesh.name = String(o.name || "v115_heightfield");
    mesh.receiveShadow = o.receiveShadow !== false;
    mesh.castShadow = !!o.castShadow;

    v115EnsureTrackerRegistration(geo, { ownership: "owned", ownerId, kind: "geometry" });
    if (ownsMat) {
      v115EnsureTrackerRegistration(mat, { ownership: "owned", ownerId, kind: "material" });
    }
    const targetScene = o.scene || attachScene || null;
    if (targetScene && typeof targetScene.add === "function" && o.attach !== false) {
      targetScene.add(mesh);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (mesh && mesh.parent && typeof mesh.parent.remove === "function") {
      try { mesh.parent.remove(mesh); } catch (_) {}
    }
    if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
      __sceneResourceTracker.disposeOwner(ownerId);
    } else if (mesh) {
      try { if (mesh.geometry) mesh.geometry.dispose(); } catch (_) {}
    }
  }

  return Object.freeze({
    kind: "heightfield",
    width,
    depth,
    amplitude,
    frequency,
    baseY,
    seed,
    bounds: Object.freeze({ minX: -halfW, maxX: halfW, minZ: -halfD, maxZ: halfD }),
    mesh,
    heightAt,
    normalAt,
    dispose,
    isDisposed: () => disposed
  });
}

function createStairSurface(options, attachScene) {
  const o = options && typeof options === "object" ? options : {};
  const stepCount = clampNum(Math.round(Number(o.stepCount ?? 10)), 1, 120);
  const rise = Number(o.rise ?? 0.18);
  const run = Number(o.run ?? 0.34);
  const width = Number(o.width ?? 3.2);
  const landingDepth = Math.max(0, Number(o.landingDepth ?? 1.6));
  const topLandingDepth = Math.max(0, Number(o.topLandingDepth ?? 2.2));
  const baseY = Number(o.baseY ?? 0);
  const startPos = v115ReadVec3Obj(o.origin || [0, baseY, Number(o.startZ ?? 0)], [0, baseY, 0], "origin");
  const directionRaw = String(o.direction || "-z").trim().toLowerCase();

  if (!Number.isFinite(rise) || rise <= 0.01 || !Number.isFinite(run) || run <= 0.05 || !Number.isFinite(width) || width <= 0.2) {
    v115Throw("E_GROUND_INVALID_CONFIG", "createStairSurface requires positive finite rise, run, and width.");
  }

  let dirX = 0, dirZ = -1;
  if (directionRaw === "+z" || directionRaw === "z") { dirX = 0; dirZ = 1; }
  else if (directionRaw === "-z") { dirX = 0; dirZ = -1; }
  else if (directionRaw === "+x" || directionRaw === "x") { dirX = 1; dirZ = 0; }
  else if (directionRaw === "-x") { dirX = -1; dirZ = 0; }
  else {
    v115Throw("E_GROUND_INVALID_CONFIG", `Unsupported stair direction '${directionRaw}'. Use '+z', '-z', '+x', or '-x'.`);
  }

  // Orthogonal lateral axis
  const latX = -dirZ;
  const latZ = dirX;
  const totalRun = stepCount * run;
  const totalRise = stepCount * rise;
  const originY = Number.isFinite(Number(o.baseY)) ? Number(o.baseY) : startPos.y;

  function projectLocal(x, z) {
    const dx = x - startPos.x;
    const dz = z - startPos.z;
    const along = dx * dirX + dz * dirZ;
    const across = dx * latX + dz * latZ;
    return { along, across };
  }

  function stepIndexAt(x, z) {
    const nx = Number(x);
    const nz = Number(z);
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) {
      v115Throw("E_GROUND_INVALID_COORDS", "stepIndexAt requires finite x and z coordinates.");
    }
    const { along } = projectLocal(nx, nz);
    if (along < 0) return -1; // bottom landing
    if (along >= totalRun) return stepCount; // top landing
    return Math.min(stepCount - 1, Math.max(0, Math.floor(along / run)));
  }

  function heightAt(x, z) {
    const nx = Number(x);
    const nz = Number(z);
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) {
      v115Throw("E_GROUND_INVALID_COORDS", "heightAt requires finite x and z coordinates.");
    }
    const { along } = projectLocal(nx, nz);
    if (along < 0) return originY;
    if (along >= totalRun) return originY + totalRise;
    const idx = Math.floor(along / run);
    return originY + (idx + 1) * rise;
  }

  function normalAt(x, z) {
    const nx = Number(x);
    const nz = Number(z);
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) {
      v115Throw("E_GROUND_INVALID_COORDS", "normalAt requires finite x and z coordinates.");
    }
    const { along } = projectLocal(nx, nz);
    if (along >= 0 && along < totalRun) {
      const rem = along - Math.floor(along / run) * run;
      // Within 2cm of a riser face, report blended riser-facing normal so clearance pushes cleanly away from vertical riser
      if (rem < 0.02) {
        const inv = 1 / Math.SQRT2;
        return { x: -dirX * inv, y: inv, z: -dirZ * inv };
      }
    }
    return { x: 0, y: 1, z: 0 };
  }

  function getStepCenter(stepIndex) {
    const idx = clampNum(Math.round(Number(stepIndex) || 0), -1, stepCount);
    let along;
    let y;
    if (idx < 0) {
      along = -Math.max(0.5, landingDepth * 0.5);
      y = originY;
    } else if (idx >= stepCount) {
      along = totalRun + Math.max(0.5, topLandingDepth * 0.5);
      y = originY + totalRise;
    } else {
      along = (idx + 0.5) * run;
      y = originY + (idx + 1) * rise;
    }
    return {
      x: startPos.x + dirX * along,
      y,
      z: startPos.z + dirZ * along,
      stepIndex: idx
    };
  }

  let group = null;
  const ownerId = v115NextOwnerId("ground_stair");
  let disposed = false;

  if (o.buildMesh !== false && typeof THREE !== "undefined") {
    group = new THREE.Group();
    group.name = String(o.name || "v115_stair_surface");
    let mat = o.material || null;
    let ownsMat = false;
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: o.color || "#B7B1A6",
        roughness: clampNum(Number(o.roughness ?? 0.82), 0.1, 1.0),
        metalness: clampNum(Number(o.metalness ?? 0.05), 0.0, 1.0)
      });
      ownsMat = true;
      v115EnsureTrackerRegistration(mat, { ownership: "owned", ownerId, kind: "material" });
    }

    const placeSlab = (alongStart, alongLen, topY, thickness, slabWidth) => {
      const h = Math.max(0.08, thickness);
      const sx = dirX !== 0 ? alongLen : slabWidth;
      const sz = dirZ !== 0 ? alongLen : slabWidth;
      const geo = new THREE.BoxGeometry(sx, h, sz);
      v115EnsureTrackerRegistration(geo, { ownership: "owned", ownerId, kind: "geometry" });
      const m = new THREE.Mesh(geo, mat);
      const midAlong = alongStart + alongLen * 0.5;
      m.position.set(
        startPos.x + dirX * midAlong,
        topY - h * 0.5,
        startPos.z + dirZ * midAlong
      );
      m.castShadow = o.castShadow !== false;
      m.receiveShadow = o.receiveShadow !== false;
      group.add(m);
      return m;
    };

    if (landingDepth > 0) {
      placeSlab(-landingDepth, landingDepth, originY, 0.24, width);
    }
    for (let i = 0; i < stepCount; i++) {
      const topY = originY + (i + 1) * rise;
      const thickness = (i + 1) * rise + 0.16;
      placeSlab(i * run, run + 0.004, topY, thickness, width);
    }
    if (topLandingDepth > 0) {
      placeSlab(totalRun, topLandingDepth, originY + totalRise, totalRise + 0.24, width);
    }

    const targetScene = o.scene || attachScene || null;
    if (targetScene && typeof targetScene.add === "function" && o.attach !== false) {
      targetScene.add(group);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (group && group.parent && typeof group.parent.remove === "function") {
      try { group.parent.remove(group); } catch (_) {}
    }
    if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
      __sceneResourceTracker.disposeOwner(ownerId);
    }
  }

  return Object.freeze({
    kind: "stairs",
    stepCount,
    rise,
    run,
    width,
    landingDepth,
    topLandingDepth,
    baseY: originY,
    totalRise,
    totalRun,
    direction: directionRaw,
    origin: Object.freeze({ x: startPos.x, y: originY, z: startPos.z }),
    mesh: group,
    group,
    heightAt,
    normalAt,
    stepIndexAt,
    getStepCenter,
    dispose,
    isDisposed: () => disposed
  });
}

function groundHeightAt(surface, x, z) {
  const nx = Number(x);
  const nz = Number(z);
  if (!Number.isFinite(nx) || !Number.isFinite(nz)) {
    v115Throw("E_GROUND_INVALID_COORDS", "sc.ground.heightAt requires finite x and z coordinates.");
  }
  if (typeof surface === "number" && Number.isFinite(surface)) return surface;
  if (typeof surface === "function") {
    const y = Number(surface(nx, nz));
    if (!Number.isFinite(y)) v115Throw("E_GROUND_INVALID_RESULT", "Custom ground surface function returned non-finite height.");
    return y;
  }
  if (surface && typeof surface.heightAt === "function") {
    return surface.heightAt(nx, nz);
  }
  v115Throw("E_GROUND_INVALID_SURFACE", "sc.ground.heightAt requires a surface created by sc.ground, a function(x,z), or a finite number.");
}

function groundNormalAt(surface, x, z) {
  const nx = Number(x);
  const nz = Number(z);
  if (!Number.isFinite(nx) || !Number.isFinite(nz)) {
    v115Throw("E_GROUND_INVALID_COORDS", "sc.ground.normalAt requires finite x and z coordinates.");
  }
  if (surface && typeof surface.normalAt === "function") {
    const n = surface.normalAt(nx, nz);
    const len = Math.hypot(n.x, n.y, n.z) || 1;
    return { x: n.x / len, y: n.y / len, z: n.z / len };
  }
  if (typeof surface === "function") {
    const eps = 0.08;
    const hL = groundHeightAt(surface, nx - eps, nz);
    const hR = groundHeightAt(surface, nx + eps, nz);
    const hD = groundHeightAt(surface, nx, nz - eps);
    const hU = groundHeightAt(surface, nx, nz + eps);
    const dx = (hR - hL) / (2 * eps);
    const dz = (hU - hD) / (2 * eps);
    const len = Math.hypot(-dx, 1, -dz) || 1;
    return { x: -dx / len, y: 1 / len, z: -dz / len };
  }
  if (typeof surface === "number" && Number.isFinite(surface)) {
    return { x: 0, y: 1, z: 0 };
  }
  v115Throw("E_GROUND_INVALID_SURFACE", "sc.ground.normalAt requires a valid ground surface.");
}

function snapObjectToGround(obj, surface, x, z, opts) {
  if (!obj || typeof obj !== "object" || !obj.position) {
    v115Throw("E_GROUND_INVALID_OBJECT", "sc.ground.snapObject requires a valid Three.js Object3D with position.");
  }
  const o = opts && typeof opts === "object" ? opts : {};
  const targetX = Number(x !== undefined ? x : obj.position.x);
  const targetZ = Number(z !== undefined ? z : obj.position.z);
  const surfaceY = groundHeightAt(surface, targetX, targetZ);
  const normal = groundNormalAt(surface, targetX, targetZ);
  const contactOffset = Number(o.contactOffset ?? 0);
  const alignNormalWeight = clampNum(Number(o.alignNormal ?? 0), 0, 1);

  let aligned = false;
  if (alignNormalWeight > 0 && typeof THREE !== "undefined" && obj.quaternion) {
    const upVec = new THREE.Vector3(0, 1, 0);
    const surfNorm = new THREE.Vector3(normal.x, normal.y, normal.z).normalize();
    const targetQ = new THREE.Quaternion().setFromUnitVectors(upVec, surfNorm);
    const yawQ = new THREE.Quaternion().setFromAxisAngle(upVec, Number(o.yaw ?? obj.rotation?.y ?? 0));
    const blendedQ = new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), targetQ, alignNormalWeight);
    obj.quaternion.copy(blendedQ).multiply(yawQ);
    aligned = true;
  }

  obj.position.set(targetX, surfaceY, targetZ);
  if (typeof obj.updateMatrixWorld === "function") obj.updateMatrixWorld(true);

  let bottomOffset = 0;
  let residualGap = 0;
  if (typeof THREE !== "undefined" && typeof THREE.Box3 === "function") {
    const box = new THREE.Box3().setFromObject(obj);
    if (!box.isEmpty() && Number.isFinite(box.min.y)) {
      bottomOffset = box.min.y - obj.position.y;
      obj.position.y = surfaceY - bottomOffset + contactOffset;
      if (typeof obj.updateMatrixWorld === "function") obj.updateMatrixWorld(true);
      const afterBox = new THREE.Box3().setFromObject(obj);
      residualGap = Number.isFinite(afterBox.min.y) ? (afterBox.min.y - (surfaceY + contactOffset)) : 0;
    } else {
      obj.position.y = surfaceY + contactOffset;
    }
  } else {
    obj.position.y = surfaceY + contactOffset;
  }

  return {
    x: obj.position.x,
    y: obj.position.y,
    z: obj.position.z,
    surfaceY,
    bottomOffset,
    normal,
    aligned,
    residualGap
  };
}

function resolveCameraGroundClearance(camPos, surface, minHeight, opts) {
  const pos = v115ReadVec3Obj(camPos, [0, 1.5, 4], "camPos");
  const minClearance = Math.max(0.05, Number(minHeight ?? 0.6));
  const o = opts && typeof opts === "object" ? opts : {};
  const footprintRadius = clampNum(Number(o.footprintRadius ?? 0.35), 0, 2.5);
  const normalMargin = clampNum(Number(o.normalMargin ?? 0.14), 0, 1.0);
  const samples = clampNum(Math.round(Number(o.samples ?? 8)), 4, 16);

  const centerH = groundHeightAt(surface, pos.x, pos.z);
  const centerNormal = groundNormalAt(surface, pos.x, pos.z);
  let maxSurfaceH = centerH;

  if (footprintRadius > 0) {
    for (let i = 0; i < samples; i++) {
      const ang = (i / samples) * Math.PI * 2;
      const sx = pos.x + Math.cos(ang) * footprintRadius;
      const sz = pos.z + Math.sin(ang) * footprintRadius;
      const sh = groundHeightAt(surface, sx, sz);
      if (sh > maxSurfaceH) maxSurfaceH = sh;
    }
    // Inner ring catches sharp stair riser transitions close to camera lens
    const innerR = footprintRadius * 0.45;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const sh = groundHeightAt(surface, pos.x + Math.cos(ang) * innerR, pos.z + Math.sin(ang) * innerR);
      if (sh > maxSurfaceH) maxSurfaceH = sh;
    }
  }

  // Extra clearance on steep slopes or stair risers
  const slopeExtra = (1 - clampNum(centerNormal.y, 0, 1)) * normalMargin;
  const requiredY = maxSurfaceH + minClearance + slopeExtra;
  let outX = pos.x;
  let outY = pos.y;
  let outZ = pos.z;
  let adjusted = false;

  if (outY < requiredY) {
    outY = requiredY;
    // Slight normal nudge away from vertical riser faces
    if (centerNormal.y < 0.92) {
      outX += centerNormal.x * normalMargin * 0.35;
      outZ += centerNormal.z * normalMargin * 0.35;
    }
    adjusted = true;
  }

  if (o.mutate === true && camPos && typeof camPos === "object" && !Array.isArray(camPos)) {
    camPos.x = outX;
    camPos.y = outY;
    camPos.z = outZ;
  }

  return {
    position: { x: outX, y: outY, z: outZ },
    adjusted,
    clearance: outY - maxSurfaceH,
    surfaceHeight: centerH,
    maxFootprintHeight: maxSurfaceH,
    normal: centerNormal
  };
}

function makeV115GroundNamespace(attachScene) {
  return Object.freeze({
    createHeightfield: (options) => createHeightfieldSurface(options, attachScene || null),
    createStairSurface: (options) => createStairSurface(options, attachScene || null),
    heightAt: groundHeightAt,
    normalAt: groundNormalAt,
    snapObject: snapObjectToGround,
    resolveCameraClearance: resolveCameraGroundClearance
  });
}

const V115_GROUND_NAMESPACE = makeV115GroundNamespace(null);

// =======================================================
// 2. PROCEDURAL PBR MATERIALS (sc.mat.createProceduralPBR)
// =======================================================

const V115_PBR_KINDS = Object.freeze(["wood", "brass", "rock", "fabric", "plaster", "botanical_leaf"]);

function v115ParseHexRgb(hex, fallback) {
  const s = String(hex || "").trim();
  const m = s.match(/^#([0-9a-f]{6})$/i);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function v115SynthesizePbrMaps(kind, resolution, seed, opts) {
  const size = resolution;
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const bumpData = new Uint8Array(size * size * 4);

  const defaults = {
    wood: { base: [164, 114, 72], accent: [108, 66, 38], roughBase: 0.62, roughVar: 0.22 },
    brass: { base: [212, 174, 96], accent: [152, 114, 48], roughBase: 0.28, roughVar: 0.14 },
    rock: { base: [122, 118, 112], accent: [74, 71, 68], roughBase: 0.86, roughVar: 0.14 },
    fabric: { base: [216, 206, 190], accent: [176, 162, 146], roughBase: 0.88, roughVar: 0.10 },
    plaster: { base: [232, 226, 214], accent: [204, 196, 184], roughBase: 0.82, roughVar: 0.12 },
    botanical_leaf: { base: [64, 116, 62], accent: [34, 74, 38], roughBase: 0.56, roughVar: 0.22 }
  };
  const cfg = defaults[kind] || defaults.plaster;
  const baseRgb = opts.color ? v115ParseHexRgb(opts.color, cfg.base) : cfg.base;
  const accentRgb = opts.accentColor ? v115ParseHexRgb(opts.accentColor, cfg.accent) : cfg.accent;

  // Precompute two fast periodic/smooth FBM fields on a 64x64 lattice (16x-64x faster on mobile WebView)
  // while evaluating crisp high-frequency rings, weave, brushed streaks, and leaf veins at full resolution!
  const gridN = 64;
  const fbmA = new Float32Array(gridN * gridN);
  const fbmB = new Float32Array(gridN * gridN);
  const freqA = kind === "wood" ? 4.5 : (kind === "rock" ? 7.0 : (kind === "botanical_leaf" ? 10.0 : 6.0));
  const freqB = kind === "rock" ? 11.0 : (kind === "brass" ? 18.0 : 14.0);
  const octA = kind === "rock" || kind === "plaster" ? 4 : 3;
  for (let gy = 0; gy < gridN; gy++) {
    const gv = gy / gridN;
    for (let gx = 0; gx < gridN; gx++) {
      const gu = gx / gridN;
      const gi = gy * gridN + gx;
      fbmA[gi] = v115Fbm2D(gu * freqA, gv * (kind === "wood" ? 1.8 : freqA), seed + 11, octA, 0.52, 2.0);
      fbmB[gi] = v115Fbm2D(gu * freqB + 3.1, gv * freqB - 1.7, seed + 47, 2, 0.5, 2.0);
    }
  }
  const sampleGrid = (arr, u, v) => {
    const fx = u * (gridN - 1);
    const fy = v * (gridN - 1);
    const x0 = fx | 0;
    const y0 = fy | 0;
    const x1 = x0 + 1 < gridN ? x0 + 1 : x0;
    const y1 = y0 + 1 < gridN ? y0 + 1 : y0;
    const tx = fx - x0;
    const ty = fy - y0;
    const row0 = y0 * gridN;
    const row1 = y1 * gridN;
    const a = arr[row0 + x0] + (arr[row0 + x1] - arr[row0 + x0]) * tx;
    const b = arr[row1 + x0] + (arr[row1 + x1] - arr[row1 + x0]) * tx;
    return a + (b - a) * ty;
  };

  const baseR = baseRgb[0], baseG = baseRgb[1], baseB = baseRgb[2];
  const accR = accentRgb[0], accG = accentRgb[1], accB = accentRgb[2];
  const dR = baseR - accR, dG = baseG - accG, dB = baseB - accB;
  const invSize = 1 / size;

  for (let y = 0; y < size; y++) {
    const v = y * invSize;
    for (let x = 0; x < size; x++) {
      const u = x * invSize;
      const nA = sampleGrid(fbmA, u, v);
      const nB = sampleGrid(fbmB, u, v);
      let grain = 0.5;
      let bump = 0.5;
      let rough = cfg.roughBase;

      if (kind === "wood") {
        const warp = nA * 0.25;
        const rings = Math.sin((u * 14 + warp * 8) * Math.PI * 2) * 0.5 + 0.5;
        const pore = nB * 0.5 + 0.5;
        grain = rings * 0.72 + pore * 0.28;
        bump = 0.35 + rings * 0.45 + pore * 0.2;
        rough = cfg.roughBase + (1 - grain) * cfg.roughVar;
      } else if (kind === "brass") {
        const brushed = (Math.sin(v * size * 0.45 + nB * 2.5) * 0.5 + 0.5) * 0.55 + (nB * 0.5 + 0.5) * 0.45;
        const patina = nA * 0.5 + 0.5;
        grain = brushed * 0.65 + patina * 0.35;
        bump = 0.45 + brushed * 0.25;
        rough = cfg.roughBase + patina * cfg.roughVar;
      } else if (kind === "rock") {
        const macro = nA * 0.5 + 0.5;
        const crack = Math.min(1, Math.abs(nB) * 2.2);
        const strata = Math.sin((v * 8 + macro * 1.4) * Math.PI * 2) * 0.5 + 0.5;
        grain = macro * 0.55 + strata * 0.25 + crack * 0.2;
        bump = macro * 0.65 + crack * 0.35;
        rough = cfg.roughBase + (1 - grain) * cfg.roughVar;
      } else if (kind === "fabric") {
        const warpThread = Math.sin(u * size * 0.75) * 0.5 + 0.5;
        const weftThread = Math.sin(v * size * 0.75) * 0.5 + 0.5;
        const weave = ((x + y) & 1) === 0 ? warpThread : weftThread;
        const slub = nA * 0.5 + 0.5;
        grain = weave * 0.62 + slub * 0.38;
        bump = 0.3 + weave * 0.55 + slub * 0.15;
        rough = cfg.roughBase + (1 - weave) * cfg.roughVar;
      } else if (kind === "botanical_leaf") {
        const centerDist = Math.abs(u - 0.5) * 2;
        const midrib = 1 - v115Smoothstep(0.0, 0.06, centerDist);
        const veinAngle = (v * 10 - centerDist * 3.5);
        const sVein = Math.max(0, Math.sin(veinAngle * Math.PI * 2));
        const s2 = sVein * sVein;
        const lateralVeins = (s2 * s2 * s2) * (1 - centerDist * 0.5);
        const cell = nA * 0.5 + 0.5;
        const veinMask = Math.min(1, midrib * 0.85 + lateralVeins * 0.55);
        grain = cell * 0.55 + veinMask * 0.45;
        bump = 0.35 + veinMask * 0.6 + cell * 0.1;
        rough = cfg.roughBase - veinMask * 0.14 + cell * cfg.roughVar;
      } else {
        const trowel = nA * 0.5 + 0.5;
        const fine = nB * 0.5 + 0.5;
        grain = trowel * 0.72 + fine * 0.28;
        bump = 0.35 + trowel * 0.45 + fine * 0.2;
        rough = cfg.roughBase + (1 - grain) * cfg.roughVar;
      }

      if (grain < 0) grain = 0; else if (grain > 1) grain = 1;
      if (bump < 0) bump = 0; else if (bump > 1) bump = 1;
      if (rough < 0.08) rough = 0.08; else if (rough > 0.99) rough = 0.99;

      const idx = (y * size + x) * 4;
      albedoData[idx] = (accR + dR * grain + 0.5) | 0;
      albedoData[idx + 1] = (accG + dG * grain + 0.5) | 0;
      albedoData[idx + 2] = (accB + dB * grain + 0.5) | 0;
      albedoData[idx + 3] = 255;

      const rByte = (rough * 255 + 0.5) | 0;
      roughData[idx] = rByte;
      roughData[idx + 1] = rByte;
      roughData[idx + 2] = rByte;
      roughData[idx + 3] = 255;

      const bByte = (bump * 255 + 0.5) | 0;
      bumpData[idx] = bByte;
      bumpData[idx + 1] = bByte;
      bumpData[idx + 2] = bByte;
      bumpData[idx + 3] = 255;
    }
  }

  return { albedoData, roughData, bumpData, width: size, height: size };
}

function v115CreateThreeTextureFromRgba(rgba, size, isColor, repeatX, repeatY) {
  if (typeof THREE === "undefined") {
    return {
      isTexture: true,
      __v115Procedural: true,
      width: size,
      height: size,
      data: rgba,
      needsUpdate: false,
      __disposed: false,
      dispose() { this.__disposed = true; }
    };
  }
  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor && typeof THREE.SRGBColorSpace !== "undefined") {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  tex.__v115Procedural = true;
  return tex;
}

function invalidateProceduralPbrCache() {
  let count = 0;
  V115_PBR_MATERIAL_CACHE.forEach((entry) => {
    try {
      if (entry.textures) {
        for (let i = 0; i < entry.textures.length; i++) {
          const t = entry.textures[i];
          if (t && typeof t.dispose === "function" && !t.__disposed) {
            t.dispose();
            t.__disposed = true;
          }
        }
      }
      if (entry.material && typeof entry.material.dispose === "function" && !entry.material.__disposed) {
        entry.material.dispose();
        entry.material.__disposed = true;
      }
      count++;
    } catch (_) {}
  });
  V115_PBR_MATERIAL_CACHE.clear();
  return count;
}

function ensurePbrInvalidatorRegistered() {
  if (__v115PbrCacheInvalidatorRegistered) return;
  __v115PbrCacheInvalidatorRegistered = true;
  if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker && typeof __sceneResourceTracker.registerCacheInvalidator === "function") {
    __sceneResourceTracker.registerCacheInvalidator("v115_procedural_pbr", () => {
      invalidateProceduralPbrCache();
    });
  }
}

function createProceduralPBRMaterial(kind, options) {
  const k = String(kind || "").trim().toLowerCase();
  if (!V115_PBR_KINDS.includes(k)) {
    v115Throw(
      "E_MAT_UNKNOWN_KIND",
      `Unsupported procedural PBR kind '${kind}'. Supported kinds: ${V115_PBR_KINDS.join(", ")}.`
    );
  }
  if (typeof THREE === "undefined") {
    v115Throw("E_MAT_NO_THREE", "Three.js runtime is required for sc.mat.createProceduralPBR.");
  }

  ensurePbrInvalidatorRegistered();

  const o = options && typeof options === "object" ? options : {};
  const fast = v115IsFastPlayback(o);
  const defaultRes = fast ? 256 : 512;
  const reqRes = o.resolution !== undefined ? Number(o.resolution) : defaultRes;
  if (!Number.isFinite(reqRes) || reqRes < 32 || reqRes > 1024) {
    v115Throw("E_MAT_INVALID_RESOLUTION", `Procedural PBR resolution must be in [32, 1024], got ${o.resolution}.`);
  }
  // Snap to nearest power of two for mobile WebGL2 mipmap safety
  const resolution = Math.pow(2, clampNum(Math.round(Math.log2(reqRes)), 5, 10));
  const seed = (Number(o.seed ?? 1157) | 0);
  const repeatX = clampNum(Number(o.repeatX ?? o.repeat ?? 1), 0.25, 16);
  const repeatY = clampNum(Number(o.repeatY ?? o.repeat ?? 1), 0.25, 16);
  const metalnessDefault = k === "brass" ? 0.88 : (k === "rock" ? 0.04 : 0.02);
  const roughnessDefault = k === "brass" ? 0.30 : (k === "wood" ? 0.66 : (k === "botanical_leaf" ? 0.55 : 0.84));
  const bumpScaleDefault = k === "rock" ? 0.06 : (k === "wood" ? 0.025 : (k === "botanical_leaf" ? 0.02 : 0.018));

  const metalness = clampNum(Number(o.metalness ?? metalnessDefault), 0, 1);
  const roughness = clampNum(Number(o.roughness ?? roughnessDefault), 0.05, 1);
  const bumpScale = clampNum(Number(o.bumpScale ?? bumpScaleDefault), 0, 0.25);
  const doubleSide = o.side === "double" || k === "botanical_leaf" || k === "fabric";
  const epoch = typeof getV11RendererContextEpoch === "function" ? getV11RendererContextEpoch() : 1;

  const cacheKey = typeof buildCanonicalCacheKey === "function"
    ? buildCanonicalCacheKey("v115_pbr", k, {
        seed,
        resolution,
        color: o.color || null,
        accentColor: o.accentColor || null,
        repeatX,
        repeatY,
        metalness,
        roughness,
        bumpScale,
        doubleSide
      }, epoch)
    : `v115_pbr|${k}|e${epoch}|s${seed}|r${resolution}|${o.color || ""}|${repeatX}x${repeatY}`;

  const existing = V115_PBR_MATERIAL_CACHE.get(cacheKey);
  if (
    existing &&
    existing.epoch === epoch &&
    existing.material &&
    !existing.material.__disposed &&
    existing.textures.every((tx) => tx && !tx.__disposed)
  ) {
    existing.cacheHits += 1;
    return existing.material;
  }

  const maps = v115SynthesizePbrMaps(k, resolution, seed, o);
  const albedoTex = v115CreateThreeTextureFromRgba(maps.albedoData, resolution, true, repeatX, repeatY);
  const roughTex = v115CreateThreeTextureFromRgba(maps.roughData, resolution, false, repeatX, repeatY);
  const bumpTex = v115CreateThreeTextureFromRgba(maps.bumpData, resolution, false, repeatX, repeatY);

  const mat = new THREE.MeshStandardMaterial({
    map: albedoTex,
    roughnessMap: roughTex,
    bumpMap: bumpTex,
    bumpScale,
    roughness,
    metalness,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
  });
  mat.name = `v115_pbr_${k}_${resolution}`;
  mat.userData = Object.assign({}, mat.userData, {
    v115PbrKind: k,
    resolution,
    seed,
    cacheKey,
    epoch,
    qualityProfile: fast ? "FAST_PLAYBACK" : "REFERENCE",
    cacheHit: false
  });

  const textures = [albedoTex, roughTex, bumpTex];
  const ownerId = `pbr_cache_${k}`;
  v115EnsureTrackerRegistration(albedoTex, { ownership: "cached", ownerId, kind: "texture" });
  v115EnsureTrackerRegistration(roughTex, { ownership: "cached", ownerId, kind: "texture" });
  v115EnsureTrackerRegistration(bumpTex, { ownership: "cached", ownerId, kind: "texture" });
  const trackerId = v115EnsureTrackerRegistration(mat, { ownership: "cached", ownerId, kind: "material" });

  V115_PBR_MATERIAL_CACHE.set(cacheKey, {
    material: mat,
    textures,
    resolution,
    epoch,
    trackerId,
    kind: k,
    cacheHits: 0
  });

  return mat;
}

function getProceduralPbrCacheStats() {
  let activeEntries = 0;
  let totalHits = 0;
  const resolutions = {};
  V115_PBR_MATERIAL_CACHE.forEach((entry) => {
    if (entry.material && !entry.material.__disposed) {
      activeEntries++;
      totalHits += entry.cacheHits;
      resolutions[entry.resolution] = (resolutions[entry.resolution] || 0) + 1;
    }
  });
  return {
    activeEntries,
    totalHits,
    resolutions,
    epoch: typeof getV11RendererContextEpoch === "function" ? getV11RendererContextEpoch() : 1
  };
}

const V115_MAT_NAMESPACE = Object.freeze({
  createProceduralPBR: createProceduralPBRMaterial,
  getCacheStats: getProceduralPbrCacheStats,
  invalidateCache: invalidateProceduralPbrCache,
  kinds: V115_PBR_KINDS
});

// =======================================================
// 3. SCULPTED EXPRESSIVE MANNEQUIN RIG v2
//    (sc.rig.createSculptedMannequin)
// =======================================================

const V115_MANNEQUIN_PRESETS = Object.freeze({
  warm_wood: Object.freeze({
    bodyKind: "wood",
    bodyColor: "#B88456",
    bodyAccent: "#7D4E2B",
    jointKind: "brass",
    jointColor: "#D8AE5E",
    jointAccent: "#99722E",
    clothColor: "#EAE0CE"
  }),
  matte_plaster: Object.freeze({
    bodyKind: "plaster",
    bodyColor: "#ECE6DA",
    bodyAccent: "#CEC5B5",
    jointKind: "rock",
    jointColor: "#C5BCAC",
    jointAccent: "#998F7E",
    clothColor: "#DCD4C4"
  }),
  sculpted_ceramic: Object.freeze({
    bodyKind: "plaster",
    bodyColor: "#F4F1EA",
    bodyAccent: "#DCD8CE",
    jointKind: "brass",
    jointColor: "#D4AF6A",
    jointAccent: "#9B7B3C",
    clothColor: "#E5E2DC",
    bodyRoughness: 0.28
  }),
  botanical_accent: Object.freeze({
    bodyKind: "plaster",
    bodyColor: "#CFC9B8",
    bodyAccent: "#A6A08C",
    jointKind: "botanical_leaf",
    jointColor: "#4E7A52",
    jointAccent: "#2C4D30",
    clothColor: "#638462"
  })
});

function v115BuildLatheLimb(pointsPairs, segments) {
  const pts = pointsPairs.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  return new THREE.LatheGeometry(pts, segments);
}

function createSculptedMannequinRig(options, attachScene) {
  if (typeof THREE === "undefined") {
    v115Throw("E_RIG_NO_THREE", "Three.js runtime is required for sc.rig.createSculptedMannequin.");
  }

  const o = options && typeof options === "object" ? options : {};
  const height = Number(o.height ?? 1.72);
  if (!Number.isFinite(height) || height < 0.4 || height > 4.0) {
    v115Throw("E_RIG_INVALID_HEIGHT", `createSculptedMannequin height must be finite in [0.4, 4.0], got ${o.height}.`);
  }

  // Confirmed user decision: default preset is warm_wood (warm wood with brass joints)
  const presetKey = String(o.materialPreset || o.preset || "warm_wood").trim().toLowerCase();
  if (!V115_MANNEQUIN_PRESETS[presetKey]) {
    v115Throw(
      "E_RIG_UNKNOWN_PRESET",
      `Unknown mannequin materialPreset '${presetKey}'. Valid presets: ${Object.keys(V115_MANNEQUIN_PRESETS).join(", ")}.`
    );
  }
  const preset = V115_MANNEQUIN_PRESETS[presetKey];
  const scale = height / 1.72;
  const seed = (Number(o.seed ?? 11520) | 0);
  const fast = v115IsFastPlayback(o);
  const radialSegs = fast ? 12 : 20;
  const ownerId = v115NextOwnerId("sculpted_mannequin");

  const bodyMat = o.bodyMaterial || createProceduralPBRMaterial(preset.bodyKind, {
    color: o.bodyColor || preset.bodyColor,
    accentColor: preset.bodyAccent,
    roughness: preset.bodyRoughness,
    seed: seed + 1,
    isExportMode: o.isExportMode,
    qualityProfile: o.qualityProfile
  });
  const jointMat = o.jointMaterial || createProceduralPBRMaterial(preset.jointKind, {
    color: o.jointColor || preset.jointColor,
    accentColor: preset.jointAccent,
    seed: seed + 2,
    isExportMode: o.isExportMode,
    qualityProfile: o.qualityProfile
  });

  const ownedGeos = [];
  const trackGeo = (g) => {
    ownedGeos.push(g);
    v115EnsureTrackerRegistration(g, { ownership: "owned", ownerId, kind: "geometry" });
    return g;
  };

  const dims = Object.freeze({
    height,
    scale,
    hipHeight: 0.90 * scale,
    pelvisWidth: 0.24 * scale,
    shoulderWidth: 0.37 * scale,
    torsoHeight: 0.46 * scale,
    neckHeight: 0.08 * scale,
    headHeight: 0.21 * scale,
    upperArmLength: 0.28 * scale,
    lowerArmLength: 0.26 * scale,
    upperLegLength: 0.42 * scale,
    lowerLegLength: 0.41 * scale,
    footHeight: 0.07 * scale
  });

  const root = new THREE.Group();
  root.name = String(o.name || "v115_sculpted_mannequin");

  // Pelvis pivot at hipHeight
  const pelvis = new THREE.Group();
  pelvis.name = "pelvis";
  pelvis.position.set(0, dims.hipHeight, 0);
  root.add(pelvis);

  const pelvisGeo = trackGeo(v115BuildLatheLimb([
    [0.01, -0.09 * scale],
    [0.105 * scale, -0.05 * scale],
    [0.132 * scale, 0.02 * scale],
    [0.118 * scale, 0.08 * scale],
    [0.088 * scale, 0.11 * scale],
    [0.01, 0.12 * scale]
  ], radialSegs));
  pelvisGeo.scale(1.08, 1.0, 0.78);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, bodyMat);
  pelvis.add(pelvisMesh);

  // Waist articulation collar (brass/accent ring)
  const waistCollarGeo = trackGeo(new THREE.TorusGeometry(0.082 * scale, 0.015 * scale, 8, radialSegs));
  waistCollarGeo.rotateX(Math.PI / 2);
  const waistCollar = new THREE.Mesh(waistCollarGeo, jointMat);
  waistCollar.position.y = 0.105 * scale;
  pelvis.add(waistCollar);

  // Spine & sculpted ribcage torso
  const spine = new THREE.Group();
  spine.name = "spine";
  spine.position.set(0, 0.11 * scale, 0);
  pelvis.add(spine);

  const torsoGeo = trackGeo(v115BuildLatheLimb([
    [0.01, 0.0],
    [0.092 * scale, 0.02 * scale],
    [0.105 * scale, 0.11 * scale],
    [0.145 * scale, 0.25 * scale],
    [0.156 * scale, 0.34 * scale],
    [0.120 * scale, 0.39 * scale],
    [0.058 * scale, 0.415 * scale],
    [0.01, 0.42 * scale]
  ], radialSegs));
  torsoGeo.scale(1.16, 1.0, 0.74);
  const torsoMesh = new THREE.Mesh(torsoGeo, bodyMat);
  torsoMesh.name = "ribcage";
  spine.add(torsoMesh);

  // Clavicle bar
  const clavicleGroup = new THREE.Group();
  clavicleGroup.name = "clavicle";
  clavicleGroup.position.set(0, 0.385 * scale, 0);
  spine.add(clavicleGroup);

  const clavGeo = trackGeo(new THREE.CapsuleGeometry(0.024 * scale, dims.shoulderWidth * 0.72, 6, radialSegs));
  clavGeo.rotateZ(Math.PI / 2);
  const clavMesh = new THREE.Mesh(clavGeo, jointMat);
  clavicleGroup.add(clavMesh);

  // Neck + Sculpted Head (cranium + jawline + brow + nose bridge + ears)
  const neck = new THREE.Group();
  neck.name = "neck";
  neck.position.set(0, 0.41 * scale, 0);
  spine.add(neck);

  const neckGeo = trackGeo(v115BuildLatheLimb([
    [0.052 * scale, 0.0],
    [0.044 * scale, 0.035 * scale],
    [0.042 * scale, 0.075 * scale],
    [0.046 * scale, 0.095 * scale]
  ], radialSegs));
  neck.add(new THREE.Mesh(neckGeo, bodyMat));

  const neckCollarGeo = trackGeo(new THREE.SphereGeometry(0.048 * scale, radialSegs, 10));
  const neckJointMesh = new THREE.Mesh(neckCollarGeo, jointMat);
  neckJointMesh.position.y = 0.088 * scale;
  neck.add(neckJointMesh);

  const head = new THREE.Group();
  head.name = "head";
  head.position.set(0, 0.095 * scale, 0);
  neck.add(head);

  const craniumGeo = trackGeo(v115BuildLatheLimb([
    [0.008, 0.0],
    [0.046 * scale, 0.025 * scale],
    [0.072 * scale, 0.075 * scale],
    [0.086 * scale, 0.135 * scale],
    [0.082 * scale, 0.185 * scale],
    [0.056 * scale, 0.215 * scale],
    [0.006, 0.228 * scale]
  ], radialSegs));
  craniumGeo.scale(0.88, 1.0, 1.04);
  const headMesh = new THREE.Mesh(craniumGeo, bodyMat);
  head.add(headMesh);

  // Subtle sculpted nose bridge & brow ridge for directional silhouette readability
  const noseGeo = trackGeo(new THREE.ConeGeometry(0.014 * scale, 0.046 * scale, 6));
  noseGeo.rotateX(Math.PI * 0.42);
  const noseMesh = new THREE.Mesh(noseGeo, bodyMat);
  noseMesh.position.set(0, 0.092 * scale, 0.088 * scale);
  head.add(noseMesh);

  const earGeo = trackGeo(new THREE.SphereGeometry(0.018 * scale, 8, 8));
  earGeo.scale(0.45, 1.25, 0.85);
  const leftEar = new THREE.Mesh(earGeo, jointMat);
  leftEar.position.set(-0.076 * scale, 0.098 * scale, 0.0);
  const rightEar = new THREE.Mesh(earGeo, jointMat);
  rightEar.position.set(0.076 * scale, 0.098 * scale, 0.0);
  head.add(leftEar, rightEar);

  // Build sculpted arms
  function buildSculptedArm(sideSign, sideName) {
    const shoulder = new THREE.Group();
    shoulder.name = `${sideName}Shoulder`;
    shoulder.position.set(sideSign * dims.shoulderWidth * 0.5, 0.37 * scale, 0);
    spine.add(shoulder);

    const shoulderBallGeo = trackGeo(new THREE.SphereGeometry(0.044 * scale, radialSegs, 12));
    shoulder.add(new THREE.Mesh(shoulderBallGeo, jointMat));

    const upperArm = new THREE.Group();
    upperArm.name = `${sideName}UpperArm`;
    shoulder.add(upperArm);

    const upperArmGeo = trackGeo(v115BuildLatheLimb([
      [0.032 * scale, -dims.upperArmLength],
      [0.036 * scale, -dims.upperArmLength * 0.6],
      [0.045 * scale, -dims.upperArmLength * 0.18],
      [0.038 * scale, 0]
    ], radialSegs));
    upperArm.add(new THREE.Mesh(upperArmGeo, bodyMat));

    const elbow = new THREE.Group();
    elbow.name = `${sideName}Elbow`;
    elbow.position.set(0, -dims.upperArmLength, 0);
    upperArm.add(elbow);

    const elbowBallGeo = trackGeo(new THREE.SphereGeometry(0.033 * scale, radialSegs, 10));
    elbow.add(new THREE.Mesh(elbowBallGeo, jointMat));

    const lowerArm = new THREE.Group();
    lowerArm.name = `${sideName}LowerArm`;
    elbow.add(lowerArm);

    const forearmGeo = trackGeo(v115BuildLatheLimb([
      [0.022 * scale, -dims.lowerArmLength],
      [0.028 * scale, -dims.lowerArmLength * 0.52],
      [0.035 * scale, -dims.lowerArmLength * 0.15],
      [0.030 * scale, 0]
    ], radialSegs));
    lowerArm.add(new THREE.Mesh(forearmGeo, bodyMat));

    const hand = new THREE.Group();
    hand.name = `${sideName}Hand`;
    hand.position.set(0, -dims.lowerArmLength, 0);
    lowerArm.add(hand);

    const wristBallGeo = trackGeo(new THREE.SphereGeometry(0.023 * scale, 10, 8));
    hand.add(new THREE.Mesh(wristBallGeo, jointMat));

    const palmGeo = trackGeo(new THREE.CapsuleGeometry(0.024 * scale, 0.068 * scale, 6, 10));
    palmGeo.scale(0.62, 1.0, 1.05);
    const palmMesh = new THREE.Mesh(palmGeo, bodyMat);
    palmMesh.position.set(0, -0.052 * scale, 0.008 * scale);
    hand.add(palmMesh);

    return { shoulder, upperArm, elbow, lowerArm, hand };
  }

  // Build sculpted legs
  function buildSculptedLeg(sideSign, sideName) {
    const hip = new THREE.Group();
    hip.name = `${sideName}Hip`;
    hip.position.set(sideSign * dims.pelvisWidth * 0.48, -0.02 * scale, 0);
    pelvis.add(hip);

    const hipBallGeo = trackGeo(new THREE.SphereGeometry(0.052 * scale, radialSegs, 12));
    hip.add(new THREE.Mesh(hipBallGeo, jointMat));

    const upperLeg = new THREE.Group();
    upperLeg.name = `${sideName}UpperLeg`;
    hip.add(upperLeg);

    const thighGeo = trackGeo(v115BuildLatheLimb([
      [0.044 * scale, -dims.upperLegLength],
      [0.054 * scale, -dims.upperLegLength * 0.55],
      [0.066 * scale, -dims.upperLegLength * 0.16],
      [0.055 * scale, 0]
    ], radialSegs));
    upperLeg.add(new THREE.Mesh(thighGeo, bodyMat));

    const knee = new THREE.Group();
    knee.name = `${sideName}Knee`;
    knee.position.set(0, -dims.upperLegLength, 0);
    upperLeg.add(knee);

    const kneeBallGeo = trackGeo(new THREE.SphereGeometry(0.044 * scale, radialSegs, 10));
    knee.add(new THREE.Mesh(kneeBallGeo, jointMat));

    const lowerLeg = new THREE.Group();
    lowerLeg.name = `${sideName}LowerLeg`;
    knee.add(lowerLeg);

    const calfGeo = trackGeo(v115BuildLatheLimb([
      [0.030 * scale, -dims.lowerLegLength],
      [0.038 * scale, -dims.lowerLegLength * 0.58],
      [0.050 * scale, -dims.lowerLegLength * 0.22],
      [0.042 * scale, 0]
    ], radialSegs));
    lowerLeg.add(new THREE.Mesh(calfGeo, bodyMat));

    const foot = new THREE.Group();
    foot.name = `${sideName}Foot`;
    foot.position.set(0, -dims.lowerLegLength, 0);
    lowerLeg.add(foot);

    const ankleBallGeo = trackGeo(new THREE.SphereGeometry(0.031 * scale, 10, 8));
    foot.add(new THREE.Mesh(ankleBallGeo, jointMat));

    const footSoleGeo = trackGeo(new THREE.CapsuleGeometry(0.034 * scale, 0.135 * scale, 6, 10));
    footSoleGeo.rotateX(Math.PI / 2);
    footSoleGeo.scale(1.05, 0.72, 1.0);
    const footMesh = new THREE.Mesh(footSoleGeo, bodyMat);
    footMesh.position.set(0, -dims.footHeight * 0.55, 0.052 * scale);
    foot.add(footMesh);

    return { hip, upperLeg, knee, lowerLeg, foot };
  }

  const leftArm = buildSculptedArm(-1, "left");
  const rightArm = buildSculptedArm(1, "right");
  const leftLeg = buildSculptedLeg(-1, "left");
  const rightLeg = buildSculptedLeg(1, "right");

  // Natural standing arm drape
  leftArm.upperArm.rotation.z = -0.10;
  rightArm.upperArm.rotation.z = 0.10;
  leftArm.lowerArm.rotation.x = -0.14;
  rightArm.lowerArm.rotation.x = -0.14;

  // Contact shadow disc
  const shadowGeo = trackGeo(new THREE.CircleGeometry(0.36 * scale, 24));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: "#0A0C10",
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });
  v115EnsureTrackerRegistration(shadowMat, { ownership: "owned", ownerId, kind: "material" });
  const contactShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadowMesh.position.set(0, 0.008, 0);
  root.add(contactShadowMesh);

  root.traverse((obj) => {
    if (obj && obj.isMesh && obj !== contactShadowMesh) {
      obj.castShadow = o.castShadow !== false;
      obj.receiveShadow = o.receiveShadow !== false;
    }
  });

  if (o.position) {
    const p = v115ReadVec3Obj(o.position, [0, 0, 0], "position");
    root.position.set(p.x, p.y, p.z);
  }
  if (Number.isFinite(Number(o.rotationY))) {
    root.rotation.y = Number(o.rotationY);
  }

  const targetScene = o.scene || attachScene || null;
  if (targetScene && typeof targetScene.add === "function" && o.attach !== false) {
    targetScene.add(root);
  }
  root.updateMatrixWorld(true);

  const restSpinePosY = spine.position.y;
  const restClavPosY = clavicleGroup.position.y;
  const restPelvisPosY = pelvis.position.y;

  let disposed = false;

  function setGaze(targetVec3, weight) {
    const target = v115ReadVec3Obj(targetVec3, [0, dims.hipHeight + 0.55 * scale, 2], "targetVec3");
    const w = clampNum(Number(weight ?? 1.0), 0, 1);
    root.updateMatrixWorld(true);

    const headWorld = new THREE.Vector3();
    head.getWorldPosition(headWorld);
    const invRootQ = new THREE.Quaternion();
    root.getWorldQuaternion(invRootQ).invert();

    const dir = new THREE.Vector3(target.x - headWorld.x, target.y - headWorld.y, target.z - headWorld.z);
    if (dir.lengthSq() < 1e-6) {
      neck.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
      return { yaw: 0, pitch: 0, weight: w };
    }
    dir.applyQuaternion(invRootQ).normalize();

    // Forward is +Z; clamp to natural anatomical neck+head range
    const rawYaw = Math.atan2(dir.x, dir.z);
    const rawPitch = Math.atan2(-dir.y, Math.hypot(dir.x, dir.z));
    const maxYaw = 1.02;   // ~58 deg
    const maxPitch = 0.56; // ~32 deg
    const yaw = clampNum(rawYaw, -maxYaw, maxYaw) * w;
    const pitch = clampNum(rawPitch, -maxPitch, maxPitch) * w;

    neck.rotation.set(pitch * 0.35, yaw * 0.35, 0);
    head.rotation.set(pitch * 0.65, yaw * 0.65, 0);
    root.updateMatrixWorld(true);

    return { yaw, pitch, weight: w };
  }

  function applyBreathing(tSec, amp) {
    const t = Number(tSec || 0);
    const a = clampNum(Number(amp ?? 1.0), 0, 3.0);
    const cycle = Math.sin(t * 1.45) * 0.5 + 0.5;
    const secondary = Math.sin(t * 2.9 - 0.6) * 0.12;
    const breath = (cycle + secondary) * a;

    torsoMesh.scale.set(
      1 + breath * 0.022,
      1 + breath * 0.012,
      1 + breath * 0.032
    );
    spine.position.y = restSpinePosY + breath * 0.008 * scale;
    clavicleGroup.position.y = restClavPosY + breath * 0.010 * scale;
    leftArm.shoulder.position.y = 0.37 * scale + breath * 0.009 * scale;
    rightArm.shoulder.position.y = 0.37 * scale + breath * 0.009 * scale;
    return { phase: cycle, chestScaleZ: torsoMesh.scale.z, shoulderLift: breath * 0.009 * scale };
  }

  const flipPlusYToMinusY = new THREE.Quaternion(1, 0, 0, 0);

  function solveLimbChain(upperObj, lowerObj, len1, len2, worldTarget, poleWorld) {
    root.updateMatrixWorld(true);
    const rootPos = new THREE.Vector3();
    upperObj.getWorldPosition(rootPos);
    const tgtVec = new THREE.Vector3(worldTarget.x, worldTarget.y, worldTarget.z);
    const poleVec = new THREE.Vector3(poleWorld.x, poleWorld.y, poleWorld.z);

    if (typeof solve2BoneIK === "function" && typeof worldToLocalQuaternion === "function") {
      const ik = solve2BoneIK(rootPos, tgtVec, len1, len2, poleVec);
      const upperWorldQ = (ik.upperQuat || ik.upperRot).clone().multiply(flipPlusYToMinusY);
      const upperParentQ = new THREE.Quaternion();
      if (upperObj.parent) upperObj.parent.getWorldQuaternion(upperParentQ);
      upperObj.quaternion.copy(worldToLocalQuaternion(upperParentQ, upperWorldQ));
      upperObj.updateMatrixWorld(true);

      const lowerWorldQ = (ik.lowerQuat || ik.lowerRot).clone().multiply(flipPlusYToMinusY);
      const lowerParentQ = new THREE.Quaternion();
      if (lowerObj.parent) lowerObj.parent.getWorldQuaternion(lowerParentQ);
      lowerObj.quaternion.copy(worldToLocalQuaternion(lowerParentQ, lowerWorldQ));
      lowerObj.updateMatrixWorld(true);
      return ik;
    }
    return null;
  }

  function lockFootToGround(side, groundSurfaceOrY, frame, opts) {
    const sideKey = String(side || "left").toLowerCase();
    const isLeft = sideKey === "left" || sideKey === "l";
    const leg = isLeft ? leftLeg : rightLeg;
    const oLock = opts && typeof opts === "object" ? opts : {};

    root.updateMatrixWorld(true);
    const footWorld = new THREE.Vector3();
    leg.foot.getWorldPosition(footWorld);
    const fx = Number.isFinite(Number(oLock.x)) ? Number(oLock.x) : footWorld.x;
    const fz = Number.isFinite(Number(oLock.z)) ? Number(oLock.z) : footWorld.z;

    let groundY = 0;
    let normal = { x: 0, y: 1, z: 0 };
    if (typeof groundSurfaceOrY === "number" && Number.isFinite(groundSurfaceOrY)) {
      groundY = groundSurfaceOrY;
    } else if (groundSurfaceOrY) {
      groundY = groundHeightAt(groundSurfaceOrY, fx, fz);
      normal = groundNormalAt(groundSurfaceOrY, fx, fz);
    }

    const lift = Math.max(0, Number(oLock.lift ?? 0));
    const ankleTargetY = groundY + dims.footHeight + lift;
    const hipWorld = new THREE.Vector3();
    leg.hip.getWorldPosition(hipWorld);

    // Smooth pelvic drop if leg would overextend on descending stair/slope
    const maxReach = (dims.upperLegLength + dims.lowerLegLength) * 0.985;
    const distToTarget = Math.hypot(fx - hipWorld.x, ankleTargetY - hipWorld.y, fz - hipWorld.z);
    if (distToTarget > maxReach && oLock.allowPelvisDrop !== false) {
      const deficit = distToTarget - maxReach;
      pelvis.position.y = Math.max(dims.hipHeight * 0.55, pelvis.position.y - deficit * 0.85);
      root.updateMatrixWorld(true);
    }

    // Forward-pointing knee pole in world space
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion).normalize();
    const poleWorld = {
      x: (hipWorld.x + fx) * 0.5 + fwd.x * 0.45 * scale,
      y: (hipWorld.y + ankleTargetY) * 0.5,
      z: (hipWorld.z + fz) * 0.5 + fwd.z * 0.45 * scale
    };

    const ik = solveLimbChain(
      leg.upperLeg,
      leg.lowerLeg,
      dims.upperLegLength,
      dims.lowerLegLength,
      { x: fx, y: ankleTargetY, z: fz },
      poleWorld
    );

    // Align foot sole gently to surface normal
    const pitchFromNormal = clampNum(Math.atan2(normal.z, normal.y) * 0.65, -0.42, 0.42);
    const rollFromNormal = clampNum(-Math.atan2(normal.x, normal.y) * 0.65, -0.35, 0.35);
    leg.foot.rotation.set(pitchFromNormal, 0, rollFromNormal);
    root.updateMatrixWorld(true);

    const solvedFoot = new THREE.Vector3();
    leg.foot.getWorldPosition(solvedFoot);
    const soleY = solvedFoot.y - dims.footHeight;
    const error = Math.abs(soleY - (groundY + lift));

    return {
      side: isLeft ? "left" : "right",
      groundY,
      soleY,
      lift,
      normal,
      error,
      frame: Number(frame || 0),
      ik
    };
  }

  function reachHand(side, targetVec3, opts) {
    const isLeft = String(side || "right").toLowerCase().startsWith("l");
    const arm = isLeft ? leftArm : rightArm;
    const tgt = v115ReadVec3Obj(targetVec3, [isLeft ? -0.35 : 0.35, dims.hipHeight + 0.35, 0.35], "target");
    const oReach = opts && typeof opts === "object" ? opts : {};
    const shWorld = new THREE.Vector3();
    arm.shoulder.getWorldPosition(shWorld);
    const back = new THREE.Vector3(isLeft ? -0.3 : 0.3, -0.25, -0.45).applyQuaternion(root.quaternion);
    const pole = oReach.pole
      ? v115ReadVec3Obj(oReach.pole, [shWorld.x, shWorld.y - 0.3, shWorld.z - 0.4], "pole")
      : { x: shWorld.x + back.x, y: shWorld.y + back.y, z: shWorld.z + back.z };

    return solveLimbChain(
      arm.upperArm,
      arm.lowerArm,
      dims.upperArmLength,
      dims.lowerArmLength,
      tgt,
      pole
    );
  }

  function stepFoot(side, targetVec3, opts) {
    const oStep = opts && typeof opts === "object" ? opts : {};
    const tgt = v115ReadVec3Obj(targetVec3, [0, 0, 0], "stepTarget");
    return lockFootToGround(side, tgt.y, oStep.frame || 0, Object.assign({}, oStep, { x: tgt.x, z: tgt.z }));
  }

  function updateContactShadow(groundY, footElevation) {
    const gy = Number(groundY || 0);
    const elev = Math.max(0, Number(footElevation || 0));
    contactShadowMesh.position.y = gy - root.position.y + 0.008;
    const s = clampNum(1 + elev * 0.45, 0.8, 2.0);
    contactShadowMesh.scale.set(s, 1, s);
    shadowMat.opacity = clampNum(0.36 / (1 + elev * 1.4), 0.05, 0.42);
  }

  function resetPelvis() {
    pelvis.position.y = restPelvisPosY;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (root.parent && typeof root.parent.remove === "function") {
      try { root.parent.remove(root); } catch (_) {}
    }
    if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
      __sceneResourceTracker.disposeOwner(ownerId);
    } else {
      for (let i = 0; i < ownedGeos.length; i++) {
        try { ownedGeos[i].dispose(); } catch (_) {}
      }
      try { shadowMat.dispose(); } catch (_) {}
    }
  }

  const joints = Object.freeze({
    root, pelvis, spine, clavicle: clavicleGroup, neck, head,
    leftShoulder: leftArm.shoulder, leftUpperArm: leftArm.upperArm, leftElbow: leftArm.elbow, leftLowerArm: leftArm.lowerArm, leftHand: leftArm.hand,
    rightShoulder: rightArm.shoulder, rightUpperArm: rightArm.upperArm, rightElbow: rightArm.elbow, rightLowerArm: rightArm.lowerArm, rightHand: rightArm.hand,
    leftHip: leftLeg.hip, leftUpperLeg: leftLeg.upperLeg, leftKnee: leftLeg.knee, leftLowerLeg: leftLeg.lowerLeg, leftFoot: leftLeg.foot,
    rightHip: rightLeg.hip, rightUpperLeg: rightLeg.upperLeg, rightKnee: rightLeg.knee, rightLowerLeg: rightLeg.lowerLeg, rightFoot: rightLeg.foot
  });

  return Object.freeze({
    kind: "sculpted_mannequin_v2",
    materialPreset: presetKey,
    root,
    joints,
    bones: joints,
    dimensions: dims,
    measurements: dims,
    materials: Object.freeze({ body: bodyMat, joint: jointMat }),
    contactShadow: contactShadowMesh,
    setGaze,
    applyBreathing,
    lockFootToGround,
    reachHand,
    stepFoot,
    resetPelvis,
    updateContactShadow,
    dispose,
    isDisposed: () => disposed
  });
}

// =======================================================
// 4. CINEMATIC ATMOSPHERE & LIGHTING (sc.light.createAtmosphereRig)
// =======================================================

const V115_ATMOSPHERE_PRESETS = Object.freeze({
  golden_hour_meadow: Object.freeze({
    skyTop: "#2E4A72",
    skyHorizon: "#F3B574",
    skyBottom: "#7A5D3F",
    fogColor: "#E8B780",
    fogDensity: 0.016,
    hemiSky: "#FFE3B8",
    hemiGround: "#4A5834",
    hemiIntensity: 0.85,
    keyColor: "#FFC67A",
    keyIntensity: 2.35,
    keyPos: [11, 7.5, 9],
    rimColor: "#9AC2FF",
    rimIntensity: 0.72,
    rimPos: [-9, 5.5, -8],
    toneMapping: "aces",
    exposure: 1.08,
    lightShaft: { enabled: true, color: "#FFD796", opacity: 0.24, position: [6, 5.5, 3], radiusTop: 0.6, radiusBottom: 3.4, height: 11 },
    dof: { enabled: true, focusDistance: 6.5, aperture: 2.4, maxBlur: 0.014 },
    darkSceneIntent: false
  }),
  chiaroscuro_stage: Object.freeze({
    skyTop: "#090B10",
    skyHorizon: "#1B1E28",
    skyBottom: "#06070A",
    fogColor: "#14161D",
    fogDensity: 0.022,
    hemiSky: "#434E68",
    hemiGround: "#151210",
    hemiIntensity: 0.28,
    keyColor: "#FFE2B6",
    keyIntensity: 2.85,
    keyPos: [5.5, 8.8, 3.8],
    rimColor: "#789CE0",
    rimIntensity: 0.95,
    rimPos: [-6.5, 4.2, -5.5],
    toneMapping: "aces",
    exposure: 1.02,
    lightShaft: { enabled: true, color: "#FFE6BE", opacity: 0.28, position: [2.2, 6.0, 1.2], radiusTop: 0.35, radiusBottom: 2.4, height: 10 },
    dof: { enabled: true, focusDistance: 5.2, aperture: 2.0, maxBlur: 0.016 },
    darkSceneIntent: true
  }),
  overcast_melancholy: Object.freeze({
    skyTop: "#5C6B78",
    skyHorizon: "#B4BEC6",
    skyBottom: "#464D52",
    fogColor: "#9BA7B2",
    fogDensity: 0.024,
    hemiSky: "#CBD6DF",
    hemiGround: "#485156",
    hemiIntensity: 1.05,
    keyColor: "#DEE7EE",
    keyIntensity: 1.25,
    keyPos: [-4, 11, 6],
    rimColor: "#A5B8C8",
    rimIntensity: 0.55,
    rimPos: [8, 6, -7],
    toneMapping: "aces",
    exposure: 0.96,
    lightShaft: { enabled: false },
    dof: { enabled: true, focusDistance: 7.0, aperture: 3.2, maxBlur: 0.010 },
    darkSceneIntent: false
  }),
  botanical_greenhouse: Object.freeze({
    skyTop: "#527B6E",
    skyHorizon: "#DCE6D6",
    skyBottom: "#384B3C",
    fogColor: "#C8D6C3",
    fogDensity: 0.015,
    hemiSky: "#EEF6E8",
    hemiGround: "#3B5238",
    hemiIntensity: 1.0,
    keyColor: "#FFF2D4",
    keyIntensity: 2.05,
    keyPos: [7.5, 10.5, 6.5],
    rimColor: "#A8D6B4",
    rimIntensity: 0.68,
    rimPos: [-7, 5, -6],
    toneMapping: "aces",
    exposure: 1.05,
    lightShaft: { enabled: true, color: "#F6F0D2", opacity: 0.20, position: [3.2, 6.8, 2.0], radiusTop: 0.55, radiusBottom: 2.8, height: 10.5 },
    dof: { enabled: true, focusDistance: 4.5, aperture: 2.2, maxBlur: 0.015 },
    darkSceneIntent: false
  }),
  midnight_noir: Object.freeze({
    skyTop: "#05070E",
    skyHorizon: "#131C31",
    skyBottom: "#040509",
    fogColor: "#0D1322",
    fogDensity: 0.028,
    hemiSky: "#2D3F68",
    hemiGround: "#0C0E14",
    hemiIntensity: 0.30,
    keyColor: "#8DB8FF",
    keyIntensity: 1.85,
    keyPos: [-6, 8.5, 5.5],
    rimColor: "#F5A86E",
    rimIntensity: 0.88,
    rimPos: [6.5, 3.8, -5.5],
    toneMapping: "aces",
    exposure: 0.98,
    lightShaft: { enabled: true, color: "#8EB8FF", opacity: 0.22, position: [-2.4, 6.0, 1.5], radiusTop: 0.4, radiusBottom: 2.5, height: 10 },
    dof: { enabled: true, focusDistance: 5.8, aperture: 2.0, maxBlur: 0.016 },
    darkSceneIntent: true
  })
});

function createAtmosphereRig(presetName, options, attachScene) {
  if (typeof THREE === "undefined") {
    v115Throw("E_LIGHT_NO_THREE", "Three.js runtime is required for sc.light.createAtmosphereRig.");
  }

  const key = String(presetName || "golden_hour_meadow").trim().toLowerCase();
  const preset = V115_ATMOSPHERE_PRESETS[key];
  if (!preset) {
    v115Throw(
      "E_LIGHT_UNKNOWN_PRESET",
      `Unknown atmosphere preset '${presetName}'. Valid presets: ${Object.keys(V115_ATMOSPHERE_PRESETS).join(", ")}.`
    );
  }

  const o = options && typeof options === "object" ? options : {};
  const fast = v115IsFastPlayback(o);
  const isSoftwareGpu = !!(typeof __gpuProfile !== "undefined" && __gpuProfile && __gpuProfile.isSoftware);
  const ownerId = v115NextOwnerId(`atmo_${key}`);
  const targetScene = o.scene || attachScene || null;

  const root = new THREE.Group();
  root.name = `v115_atmosphere_${key}`;

  // 1. Mobile-safe gradient sky dome (vertex-colored sphere — zero volumetric raymarching)
  let skyDome = null;
  if (o.skyDome !== false) {
    const skyRadius = clampNum(Number(o.skyRadius ?? 65), 15, 250);
    const skyGeo = new THREE.SphereGeometry(skyRadius, 18, 12);
    const posAttr = skyGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const topCol = new THREE.Color(o.skyTop || preset.skyTop);
    const horCol = new THREE.Color(o.skyHorizon || preset.skyHorizon);
    const botCol = new THREE.Color(o.skyBottom || preset.skyBottom);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const ny = clampNum(posAttr.getY(i) / skyRadius, -1, 1);
      if (ny >= 0) {
        tmpCol.copy(horCol).lerp(topCol, Math.pow(ny, 0.65));
      } else {
        tmpCol.copy(horCol).lerp(botCol, Math.pow(-ny, 0.7));
      }
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    skyGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    v115EnsureTrackerRegistration(skyGeo, { ownership: "owned", ownerId, kind: "geometry" });
    v115EnsureTrackerRegistration(skyMat, { ownership: "owned", ownerId, kind: "material" });
    skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.name = "atmosphere_sky_dome";
    root.add(skyDome);
  }

  // 2. Pooled Hemisphere + Key Directional + Rim Directional lights
  const pooledLights = [];
  const acquirePooled = (type, factoryFn) => {
    let l = null;
    if (typeof __lightRigPool !== "undefined" && __lightRigPool) {
      l = __lightRigPool.acquire(type, ownerId, factoryFn);
    }
    if (!l) {
      l = factoryFn();
      v115EnsureTrackerRegistration(l, { ownership: "owned", ownerId, kind: "light" });
    } else {
      pooledLights.push(l);
    }
    return l;
  };

  const hemiLight = acquirePooled("hemisphere", () => new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, preset.hemiIntensity));
  if (hemiLight.color) hemiLight.color.set(o.hemiSky || preset.hemiSky);
  if (hemiLight.groundColor) hemiLight.groundColor.set(o.hemiGround || preset.hemiGround);
  hemiLight.intensity = Number(o.hemiIntensity ?? preset.hemiIntensity);
  root.add(hemiLight);

  const keyLight = acquirePooled("directional", () => new THREE.DirectionalLight(preset.keyColor, preset.keyIntensity));
  if (keyLight.color) keyLight.color.set(o.keyColor || preset.keyColor);
  keyLight.intensity = Number(o.keyIntensity ?? preset.keyIntensity);
  const kp = v115ReadVec3Obj(o.keyPosition || preset.keyPos, preset.keyPos, "keyPosition");
  keyLight.position.set(kp.x, kp.y, kp.z);

  const shadowsEnabled = o.shadows !== false && !isSoftwareGpu;
  const shadowSize = fast ? 512 : 1024;
  keyLight.castShadow = shadowsEnabled;
  if (shadowsEnabled && keyLight.shadow) {
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    if (keyLight.shadow.camera) {
      const span = Number(o.shadowSpan ?? 12);
      keyLight.shadow.camera.left = -span;
      keyLight.shadow.camera.right = span;
      keyLight.shadow.camera.top = span;
      keyLight.shadow.camera.bottom = -span;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 45;
    }
    keyLight.shadow.bias = -0.0005;
  }
  root.add(keyLight);

  const rimLight = acquirePooled("directional", () => new THREE.DirectionalLight(preset.rimColor, preset.rimIntensity));
  if (rimLight.color) rimLight.color.set(o.rimColor || preset.rimColor);
  rimLight.intensity = Number(o.rimIntensity ?? preset.rimIntensity);
  const rp = v115ReadVec3Obj(o.rimPosition || preset.rimPos, preset.rimPos, "rimPosition");
  rimLight.position.set(rp.x, rp.y, rp.z);
  rimLight.castShadow = false;
  root.add(rimLight);

  // 3. Optional controlled translucent light shaft (no raymarching)
  let lightShaft = null;
  const wantShaft = o.lightShafts !== false && preset.lightShaft && preset.lightShaft.enabled;
  if (wantShaft && typeof createLightShaft === "function") {
    try {
      const shCfg = Object.assign({}, preset.lightShaft, o.lightShaftOptions || {}, { attach: false });
      lightShaft = createLightShaft(shCfg, null);
      if (lightShaft && lightShaft.mesh) {
        root.add(lightShaft.mesh);
      }
    } catch (_) {
      lightShaft = null;
    }
  }

  // 4. Fog & ACES tone mapping + GPU-tier-safe DoF metadata
  const fogDensity = o.fog === false ? 0 : Number(o.fogDensity ?? preset.fogDensity);
  const fogColor = o.fogColor || preset.fogColor;
  const fog = fogDensity > 0 ? new THREE.FogExp2(fogColor, fogDensity) : null;
  if (targetScene) {
    if (typeof targetScene.add === "function" && o.attach !== false) {
      targetScene.add(root);
    }
    if (fog && o.applyFog !== false) {
      targetScene.fog = fog;
    }
  }

  const dofAllowed = !isSoftwareGpu && !fast && o.dof !== false;
  const dofState = {
    enabled: !!(dofAllowed && preset.dof && preset.dof.enabled),
    focusDistance: Number(o.focusDistance ?? (preset.dof ? preset.dof.focusDistance : 6.0)),
    aperture: Number(o.aperture ?? (preset.dof ? preset.dof.aperture : 2.8)),
    maxBlur: Number(o.maxBlur ?? (preset.dof ? preset.dof.maxBlur : 0.012))
  };

  const toneMappingConfig = Object.freeze({
    toneMapping: preset.toneMapping,
    exposure: Number(o.exposure ?? preset.exposure),
    shadowsEnabled,
    shadowMapSize: shadowsEnabled ? shadowSize : 0,
    darkSceneIntent: !!preset.darkSceneIntent
  });

  function applyToRenderer(renderer) {
    if (!renderer) return false;
    if (typeof configureRendererColorPipeline === "function") {
      configureRendererColorPipeline(renderer, {
        mode: "pbr",
        exposure: toneMappingConfig.exposure
      });
    }
    if (renderer.shadowMap) {
      renderer.shadowMap.enabled = shadowsEnabled;
    }
    return true;
  }

  function setFocus(focusDistance, aperture) {
    if (Number.isFinite(Number(focusDistance))) dofState.focusDistance = Math.max(0.2, Number(focusDistance));
    if (Number.isFinite(Number(aperture))) dofState.aperture = clampNum(Number(aperture), 1.2, 16);
    return Object.assign({}, dofState);
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (lightShaft && typeof lightShaft.dispose === "function") {
      try { lightShaft.dispose(); } catch (_) {}
    }
    if (typeof __lightRigPool !== "undefined" && __lightRigPool) {
      __lightRigPool.releaseOwner(ownerId);
    }
    if (root.parent && typeof root.parent.remove === "function") {
      try { root.parent.remove(root); } catch (_) {}
    }
    if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
      __sceneResourceTracker.disposeOwner(ownerId);
    }
  }

  return Object.freeze({
    preset: key,
    root,
    skyDome,
    lights: Object.freeze({ hemisphere: hemiLight, key: keyLight, rim: rimLight }),
    lightShaft,
    fog,
    toneMappingConfig,
    darkSceneIntent: !!preset.darkSceneIntent,
    get dof() { return Object.freeze(Object.assign({}, dofState)); },
    applyToRenderer,
    setFocus,
    dispose,
    isDisposed: () => disposed
  });
}

function makeV115LightNamespace(attachScene) {
  return Object.freeze({
    createAtmosphereRig: (preset, options) => createAtmosphereRig(preset, options, attachScene || null),
    presets: Object.freeze(Object.keys(V115_ATMOSPHERE_PRESETS))
  });
}

const V115_LIGHT_NAMESPACE = makeV115LightNamespace(null);

// =======================================================
// 5. GROUNDED INSTANCED FOLIAGE (sc.foliage.createGroundedMeadow)
// =======================================================

const V115_FOLIAGE_KINDS = Object.freeze(["grass", "flowers", "rocks", "botanical_clusters"]);

function v115IsExcludedPoint(x, z, exclusions, footZones, excludeFn) {
  if (typeof excludeFn === "function" && excludeFn(x, z)) return true;
  if (Array.isArray(footZones)) {
    for (let i = 0; i < footZones.length; i++) {
      const fz = footZones[i];
      if (!fz) continue;
      const r = Number(fz.radius ?? 0.45);
      if (Math.hypot(x - Number(fz.x || 0), z - Number(fz.z || 0)) <= r) return true;
    }
  }
  if (Array.isArray(exclusions)) {
    for (let i = 0; i < exclusions.length; i++) {
      const ex = exclusions[i];
      if (!ex || typeof ex !== "object") continue;
      const type = String(ex.type || "circle").toLowerCase();
      if (type === "circle") {
        const r = Number(ex.radius ?? 1.0);
        if (Math.hypot(x - Number(ex.x || 0), z - Number(ex.z || 0)) <= r) return true;
      } else if (type === "box" || type === "rect") {
        if (x >= Number(ex.minX) && x <= Number(ex.maxX) && z >= Number(ex.minZ) && z <= Number(ex.maxZ)) {
          return true;
        }
      } else if (type === "path" && Array.isArray(ex.points) && ex.points.length >= 2) {
        const halfW = Number(ex.width ?? 1.2) * 0.5;
        for (let k = 0; k < ex.points.length - 1; k++) {
          const p0 = ex.points[k];
          const p1 = ex.points[k + 1];
          const ax = Number(p0.x ?? p0[0] ?? 0);
          const az = Number(p0.z ?? p0[1] ?? 0);
          const bx = Number(p1.x ?? p1[0] ?? 0);
          const bz = Number(p1.z ?? p1[1] ?? 0);
          const vx = bx - ax, vz = bz - az;
          const lenSq = vx * vx + vz * vz;
          const u = lenSq > 1e-6 ? clampNum(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1) : 0;
          const px = ax + vx * u;
          const pz = az + vz * u;
          if (Math.hypot(x - px, z - pz) <= halfW) return true;
        }
      }
    }
  }
  return false;
}

function v115BuildFoliageGeometry(kind) {
  if (kind === "rocks") {
    const geo = new THREE.DodecahedronGeometry(0.18, 0);
    geo.scale(1.2, 0.72, 1.0);
    geo.translate(0, 0.08, 0);
    return geo;
  }
  if (kind === "flowers") {
    // Tapered stem + blossom crown in a single merged BufferGeometry
    const geo = new THREE.ConeGeometry(0.08, 0.42, 6);
    geo.translate(0, 0.21, 0);
    return geo;
  }
  if (kind === "botanical_clusters") {
    const geo = new THREE.ConeGeometry(0.14, 0.58, 7);
    geo.translate(0, 0.29, 0);
    return geo;
  }
  // grass blade tuft (tapered low-poly blade cluster anchored at y=0)
  const geo = new THREE.ConeGeometry(0.042, 0.48, 4);
  geo.translate(0, 0.24, 0);
  return geo;
}

function createGroundedMeadow(surface, options, attachScene) {
  if (typeof THREE === "undefined") {
    v115Throw("E_FOLIAGE_NO_THREE", "Three.js runtime is required for sc.foliage.createGroundedMeadow.");
  }
  if (surface === undefined || surface === null) {
    v115Throw("E_FOLIAGE_NO_SURFACE", "sc.foliage.createGroundedMeadow requires a ground surface.");
  }

  const o = options && typeof options === "object" ? options : {};
  const kind = String(o.kind || "grass").trim().toLowerCase();
  if (!V115_FOLIAGE_KINDS.includes(kind)) {
    v115Throw("E_FOLIAGE_UNKNOWN_KIND", `Unsupported foliage kind '${kind}'. Valid: ${V115_FOLIAGE_KINDS.join(", ")}.`);
  }

  const requestedCount = clampNum(Math.round(Number(o.count ?? 400)), 1, 8000);
  const fast = v115IsFastPlayback(o);
  // Confirmed user decision: 50% foliage density in FAST_PLAYBACK, 100% in REFERENCE & export
  const targetCount = fast ? Math.max(1, Math.round(requestedCount * 0.5)) : requestedCount;

  const width = Number(o.width ?? (surface && surface.width ? surface.width * 0.9 : 18));
  const depth = Number(o.depth ?? (surface && surface.depth ? surface.depth * 0.9 : 18));
  const centerX = Number(o.centerX ?? 0);
  const centerZ = Number(o.centerZ ?? 0);
  const seed = (Number(o.seed ?? 11540) | 0);
  const minScale = clampNum(Number(o.minScale ?? 0.65), 0.1, 4.0);
  const maxScale = clampNum(Number(o.maxScale ?? 1.35), minScale, 6.0);
  const alignNormal = clampNum(Number(o.alignNormal ?? (kind === "rocks" ? 0.85 : 0.45)), 0, 1);
  const sinkOffset = Number(o.sinkOffset ?? (kind === "rocks" ? -0.04 : -0.01));
  const exclusions = o.exclusions || [];
  const footZones = o.footZones || [];
  const excludeFn = typeof o.excludeFn === "function" ? o.excludeFn : null;
  const ownerId = v115NextOwnerId(`foliage_${kind}`);

  const rng = typeof createIsolatedPrngStream === "function"
    ? createIsolatedPrngStream(seed, `foliage_${kind}`)
    : (() => { let i = 0; return () => v115Hash2D(++i, seed, 71); });

  const instances = [];
  const maxAttempts = targetCount * 8;
  let attempts = 0;
  while (instances.length < targetCount && attempts < maxAttempts) {
    attempts++;
    const x = centerX + (rng() - 0.5) * width;
    const z = centerZ + (rng() - 0.5) * depth;
    if (v115IsExcludedPoint(x, z, exclusions, footZones, excludeFn)) continue;

    const surfaceY = groundHeightAt(surface, x, z);
    const normal = groundNormalAt(surface, x, z);
    const scale = lerpNum(minScale, maxScale, rng());
    const yaw = rng() * Math.PI * 2;
    const phase = rng() * Math.PI * 2;
    const tint = 0.84 + rng() * 0.32;
    instances.push({
      x,
      y: surfaceY + sinkOffset,
      surfaceY,
      z,
      nx: normal.x,
      ny: normal.y,
      nz: normal.z,
      scale,
      yaw,
      phase,
      tint
    });
  }

  const count = instances.length;
  const geo = v115BuildFoliageGeometry(kind);
  v115EnsureTrackerRegistration(geo, { ownership: "owned", ownerId, kind: "geometry" });

  const defaultColors = {
    grass: "#597A3E",
    flowers: "#E7B44A",
    rocks: "#87837C",
    botanical_clusters: "#3F6D45"
  };
  let mat = o.material || null;
  if (!mat) {
    if (kind === "rocks") {
      mat = createProceduralPBRMaterial("rock", {
        color: o.color || defaultColors.rocks,
        seed: seed + 5,
        isExportMode: o.isExportMode,
        qualityProfile: o.qualityProfile
      });
    } else if (kind === "botanical_clusters" || kind === "grass") {
      mat = createProceduralPBRMaterial("botanical_leaf", {
        color: o.color || defaultColors[kind],
        seed: seed + 9,
        isExportMode: o.isExportMode,
        qualityProfile: o.qualityProfile
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: o.color || defaultColors.flowers,
        roughness: 0.62,
        metalness: 0.02
      });
      v115EnsureTrackerRegistration(mat, { ownership: "owned", ownerId, kind: "material" });
    }
  }

  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
  mesh.count = count;
  mesh.name = String(o.name || `v115_meadow_${kind}`);
  mesh.castShadow = o.castShadow !== false && kind !== "grass";
  mesh.receiveShadow = o.receiveShadow !== false;
  v115EnsureTrackerRegistration(mesh, { ownership: "owned", ownerId, kind: "instanced_mesh" });

  // Pre-allocated scratch math objects (ZERO per-frame allocation in updateWind!)
  const scratchPos = new THREE.Vector3();
  const scratchScale = new THREE.Vector3();
  const scratchUp = new THREE.Vector3(0, 1, 0);
  const scratchNormal = new THREE.Vector3();
  const scratchAlignQ = new THREE.Quaternion();
  const scratchIdentityQ = new THREE.Quaternion();
  const scratchYawQ = new THREE.Quaternion();
  const scratchWindQ = new THREE.Quaternion();
  const scratchFinalQ = new THREE.Quaternion();
  const scratchEuler = new THREE.Euler(0, 0, 0, "XYZ");
  const scratchMat4 = new THREE.Matrix4();
  const scratchCol = new THREE.Color();
  const baseCol = new THREE.Color(o.color || defaultColors[kind]);

  // Apply static color variation once
  for (let i = 0; i < count; i++) {
    const inst = instances[i];
    scratchCol.copy(baseCol).multiplyScalar(inst.tint);
    if (typeof mesh.setColorAt === "function") {
      mesh.setColorAt(i, scratchCol);
    }
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  let disposed = false;

  function updateWind(tSec, windOpts) {
    if (disposed) return { updated: 0 };
    const t = Number(tSec || 0);
    const wo = windOpts && typeof windOpts === "object" ? windOpts : {};
    const strength = kind === "rocks" ? 0 : clampNum(Number(wo.strength ?? o.windStrength ?? 0.24), 0, 1.5);
    const speed = clampNum(Number(wo.speed ?? o.windSpeed ?? 1.8), 0, 10);
    const gustFreq = clampNum(Number(wo.gustFrequency ?? 0.35), 0.05, 4.0);
    const dirAngle = Number(wo.direction ?? 0.45);
    const dirX = Math.cos(dirAngle);
    const dirZ = Math.sin(dirAngle);

    for (let i = 0; i < count; i++) {
      const inst = instances[i];
      scratchPos.set(inst.x, inst.y, inst.z);
      scratchScale.set(inst.scale, inst.scale, inst.scale);

      scratchNormal.set(inst.nx, inst.ny, inst.nz).normalize();
      scratchAlignQ.setFromUnitVectors(scratchUp, scratchNormal);
      if (alignNormal < 1) {
        scratchAlignQ.slerpQuaternions(scratchIdentityQ, scratchAlignQ, alignNormal);
      }

      scratchYawQ.setFromAxisAngle(scratchUp, inst.yaw);

      if (strength > 0) {
        const waveCoord = (inst.x * dirX + inst.z * dirZ) * gustFreq - t * speed;
        const gust = Math.sin(waveCoord + inst.phase * 0.35) * 0.68 + Math.sin(waveCoord * 2.13 + inst.phase) * 0.32;
        const bend = gust * strength;
        scratchEuler.set(bend * dirZ, 0, -bend * dirX);
        scratchWindQ.setFromEuler(scratchEuler);
        scratchFinalQ.copy(scratchAlignQ).multiply(scratchWindQ).multiply(scratchYawQ);
      } else {
        scratchFinalQ.copy(scratchAlignQ).multiply(scratchYawQ);
      }

      scratchMat4.compose(scratchPos, scratchFinalQ, scratchScale);
      mesh.setMatrixAt(i, scratchMat4);
    }

    if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
    return { updated: count, t, strength };
  }

  // Initial pose at t=0
  updateWind(0);

  const targetScene = o.scene || attachScene || null;
  if (targetScene && typeof targetScene.add === "function" && o.attach !== false) {
    targetScene.add(mesh);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (mesh.parent && typeof mesh.parent.remove === "function") {
      try { mesh.parent.remove(mesh); } catch (_) {}
    }
    if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
      __sceneResourceTracker.disposeOwner(ownerId);
    } else {
      try { geo.dispose(); } catch (_) {}
    }
  }

  return Object.freeze({
    kind,
    mesh,
    count,
    requestedCount,
    qualityProfile: fast ? "FAST_PLAYBACK" : "REFERENCE",
    instances,
    updateWind,
    dispose,
    isDisposed: () => disposed
  });
}

function makeV115FoliageNamespace(attachScene) {
  return Object.freeze({
    createGroundedMeadow: (surface, options) => createGroundedMeadow(surface, options, attachScene || null),
    kinds: V115_FOLIAGE_KINDS
  });
}

const V115_FOLIAGE_NAMESPACE = makeV115FoliageNamespace(null);

// =======================================================
// 6. DETERMINISTIC CLOTH & RIBBON (sc.cloth.createDeterministicRibbon)
//    Built on CheckpointedPhysicsSolver (04i_physics_motion.js)
// =======================================================

function createDeterministicRibbon(anchorFn, options, attachScene) {
  if (typeof anchorFn !== "function") {
    v115Throw("E_CLOTH_INVALID_ANCHOR", "sc.cloth.createDeterministicRibbon requires an anchorFn(tSec) => {x,y,z}|[x,y,z].");
  }

  const o = options && typeof options === "object" ? options : {};
  const fast = v115IsFastPlayback(o);
  const requestedSegments = clampNum(Math.round(Number(o.segments ?? 16)), 3, 40);
  const segments = fast ? Math.max(4, Math.round(requestedSegments * 0.65)) : requestedSegments;
  const nodeCount = segments + 1;
  const length = clampNum(Number(o.length ?? 1.6), 0.15, 12.0);
  const ribbonWidth = clampNum(Number(o.width ?? 0.18), 0.01, 2.0);
  const segLen = length / segments;
  const gravity = Number(o.gravity ?? -6.2);
  const damping = clampNum(Number(o.damping ?? 0.965), 0.75, 0.999);
  const windStrength = Number(o.windStrength ?? 1.8);
  const windFreq = Number(o.windFrequency ?? 1.6);
  const windDir = v115ReadVec3Obj(o.windDirection || [1, 0.12, 0.35], [1, 0.12, 0.35], "windDirection");
  const constraintIters = clampNum(Math.round(Number(o.iterations ?? (fast ? 4 : 7))), 1, 14);
  const seed = (Number(o.seed ?? 11560) | 0);
  const surface = o.surface || null;
  const surfaceClearance = Math.max(0.01, Number(o.surfaceClearance ?? 0.03));

  const readAnchorAt = (tSec) => {
    const raw = anchorFn(tSec);
    return v115ReadVec3Obj(raw, [0, 1.5, 0], "anchorFn(t)");
  };

  const cfgHash = typeof hashPhysicsConfig === "function"
    ? hashPhysicsConfig(JSON.stringify({
        segments, length, gravity, damping, windStrength, windFreq, windDir, constraintIters, seed,
        hasSurface: !!surface
      }))
    : `ribbon_${segments}_${seed}`;

  const solver = createCheckpointedPhysicsSolver({
    solverVersion: "11.5.0-cloth-cp60",
    seed,
    fixedDt: PHYSICS_FIXED_DT,
    checkpointInterval: PHYSICS_CHECKPOINT_INTERVAL,
    maxSteps: PHYSICS_MAX_STEPS,
    configHash: cfgHash,
    initialStateId: "ribbon_rest",
    constraintsHash: `iter${constraintIters}`,
    createInitialState() {
      const a0 = readAnchorAt(0);
      const px = new Float64Array(nodeCount);
      const py = new Float64Array(nodeCount);
      const pz = new Float64Array(nodeCount);
      const ox = new Float64Array(nodeCount);
      const oy = new Float64Array(nodeCount);
      const oz = new Float64Array(nodeCount);
      for (let i = 0; i < nodeCount; i++) {
        px[i] = a0.x;
        py[i] = a0.y - i * segLen;
        pz[i] = a0.z;
        ox[i] = px[i];
        oy[i] = py[i];
        oz[i] = pz[i];
      }
      return { px, py, pz, ox, oy, oz };
    },
    cloneState(st) {
      return {
        px: new Float64Array(st.px),
        py: new Float64Array(st.py),
        pz: new Float64Array(st.pz),
        ox: new Float64Array(st.ox),
        oy: new Float64Array(st.oy),
        oz: new Float64Array(st.oz)
      };
    },
    estimateStateBytes() {
      return nodeCount * 6 * 8 + 256;
    },
    stepOne(st, stepIdx, dt) {
      const tSec = stepIdx * dt;
      const dtSq = dt * dt;
      const anc = readAnchorAt(tSec);

      // Pin node 0 to anchor
      st.px[0] = anc.x;
      st.py[0] = anc.y;
      st.pz[0] = anc.z;
      st.ox[0] = anc.x;
      st.oy[0] = anc.y;
      st.oz[0] = anc.z;

      for (let i = 1; i < nodeCount; i++) {
        const vx = (st.px[i] - st.ox[i]) * damping;
        const vy = (st.py[i] - st.oy[i]) * damping;
        const vz = (st.pz[i] - st.oz[i]) * damping;
        st.ox[i] = st.px[i];
        st.oy[i] = st.py[i];
        st.oz[i] = st.pz[i];

        const frac = i / segments;
        const gust = 0.65 + 0.35 * Math.sin(tSec * windFreq * 2.1 - frac * 3.8 + (seed % 17));
        const flutter = Math.cos(tSec * windFreq * 3.7 + frac * 5.2 + (seed % 11)) * 0.25;
        const ax = (windDir.x * gust + windDir.z * flutter) * windStrength;
        const ay = gravity + windDir.y * gust * windStrength;
        const az = (windDir.z * gust - windDir.x * flutter) * windStrength;

        st.px[i] += vx + ax * dtSq;
        st.py[i] += vy + ay * dtSq;
        st.pz[i] += vz + az * dtSq;
      }

      // Distance constraint relaxation + optional ground clearance
      for (let iter = 0; iter < constraintIters; iter++) {
        st.px[0] = anc.x;
        st.py[0] = anc.y;
        st.pz[0] = anc.z;
        for (let i = 0; i < segments; i++) {
          const dx = st.px[i + 1] - st.px[i];
          const dy = st.py[i + 1] - st.py[i];
          const dz = st.pz[i + 1] - st.pz[i];
          const dist = Math.hypot(dx, dy, dz) || 1e-6;
          const diff = (dist - segLen) / dist;
          if (i === 0) {
            st.px[1] -= dx * diff;
            st.py[1] -= dy * diff;
            st.pz[1] -= dz * diff;
          } else {
            const half = diff * 0.5;
            st.px[i] += dx * half;
            st.py[i] += dy * half;
            st.pz[i] += dz * half;
            st.px[i + 1] -= dx * half;
            st.py[i + 1] -= dy * half;
            st.pz[i + 1] -= dz * half;
          }
        }
        if (surface) {
          for (let i = 1; i < nodeCount; i++) {
            const gy = groundHeightAt(surface, st.px[i], st.pz[i]) + surfaceClearance;
            if (st.py[i] < gy) st.py[i] = gy;
          }
        }
      }
    }
  });

  // Build optional Three.js ribbon mesh
  let mesh = null;
  let geo = null;
  const ownerId = v115NextOwnerId("cloth_ribbon");
  let disposed = false;

  if (o.buildMesh !== false && typeof THREE !== "undefined") {
    geo = new THREE.BufferGeometry();
    const positions = new Float32Array(nodeCount * 2 * 3);
    const uvs = new Float32Array(nodeCount * 2 * 2);
    const indices = [];
    for (let i = 0; i < nodeCount; i++) {
      const v = i / segments;
      uvs[i * 4] = 0;
      uvs[i * 4 + 1] = v;
      uvs[i * 4 + 2] = 1;
      uvs[i * 4 + 3] = v;
      if (i < segments) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    v115EnsureTrackerRegistration(geo, { ownership: "owned", ownerId, kind: "geometry" });

    let mat = o.material || null;
    if (!mat) {
      mat = createProceduralPBRMaterial("fabric", {
        color: o.color || "#D66B4F",
        seed: seed + 3,
        side: "double",
        isExportMode: o.isExportMode,
        qualityProfile: o.qualityProfile
      });
    }
    mesh = new THREE.Mesh(geo, mat);
    mesh.name = String(o.name || "v115_deterministic_ribbon");
    mesh.castShadow = o.castShadow !== false;
    mesh.receiveShadow = o.receiveShadow !== false;

    const targetScene = o.scene || attachScene || null;
    if (targetScene && typeof targetScene.add === "function" && o.attach !== false) {
      targetScene.add(mesh);
    }
  }

  function evaluateAtTime(tSec) {
    const solved = solver.solveToTime(tSec);
    const st = solved.state;
    const nodes = new Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      nodes[i] = { x: st.px[i], y: st.py[i], z: st.pz[i] };
    }
    return {
      step: solved.step,
      t: solved.step * PHYSICS_FIXED_DT,
      fromCheckpoint: solved.fromCheckpoint,
      stepsSimulated: solved.stepsSimulated,
      nodes
    };
  }

  function updateMesh(tSec) {
    const res = evaluateAtTime(tSec);
    if (geo && !disposed) {
      const posAttr = geo.attributes.position;
      const arr = posAttr.array;
      const halfW = ribbonWidth * 0.5;
      for (let i = 0; i < nodeCount; i++) {
        const cur = res.nodes[i];
        const prev = res.nodes[Math.max(0, i - 1)];
        const next = res.nodes[Math.min(nodeCount - 1, i + 1)];
        // Ribbon tangent & lateral width vector
        const tx = next.x - prev.x;
        const ty = next.y - prev.y;
        const tz = next.z - prev.z;
        // Cross tangent with reference (0, 0, 1) or (1, 0, 0)
        let sx = -tz;
        let sy = 0;
        let sz = tx;
        let slen = Math.hypot(sx, sy, sz);
        if (slen < 1e-4) {
          sx = 1; sy = 0; sz = 0; slen = 1;
        }
        const taper = 1 - (i / segments) * clampNum(Number(o.taper ?? 0.25), 0, 0.85);
        const wScale = (halfW * taper) / slen;
        const ox = sx * wScale;
        const oy = sy * wScale;
        const oz = sz * wScale;

        const baseIdx = i * 6;
        arr[baseIdx] = cur.x - ox;
        arr[baseIdx + 1] = cur.y - oy;
        arr[baseIdx + 2] = cur.z - oz;
        arr[baseIdx + 3] = cur.x + ox;
        arr[baseIdx + 4] = cur.y + oy;
        arr[baseIdx + 5] = cur.z + oz;
      }
      posAttr.needsUpdate = true;
      geo.computeVertexNormals();
    }
    return res;
  }

  if (mesh) updateMesh(0);

  function dispose() {
    if (disposed) return;
    disposed = true;
    solver.invalidate("dispose");
    if (mesh && mesh.parent && typeof mesh.parent.remove === "function") {
      try { mesh.parent.remove(mesh); } catch (_) {}
    }
    if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
      __sceneResourceTracker.disposeOwner(ownerId);
    } else if (geo) {
      try { geo.dispose(); } catch (_) {}
    }
  }

  return Object.freeze({
    kind: "deterministic_ribbon",
    segments,
    requestedSegments,
    nodeCount,
    qualityProfile: fast ? "FAST_PLAYBACK" : "REFERENCE",
    mesh,
    evaluateAtTime,
    evaluateAtFrame: (frame, fps) => evaluateAtTime(Number(frame || 0) / Math.max(1, Number(fps || 30))),
    updateMesh,
    getStats: () => solver.getStats(),
    invalidateCache: (reason) => solver.invalidate(reason),
    dispose,
    isDisposed: () => disposed
  });
}

function makeV115ClothNamespace(attachScene) {
  return Object.freeze({
    createDeterministicRibbon: (anchorFn, options) => createDeterministicRibbon(anchorFn, options, attachScene || null)
  });
}

const V115_CLOTH_NAMESPACE = makeV115ClothNamespace(null);

// =======================================================
// 7. CINEMATIC CAMERA SPLINE TRACKS
//    (sc.cam.createSplineTrack / sc.cam.applySpline)
// =======================================================

const V115_CAM_SPLINE_MODES = Object.freeze(["tracking", "dolly", "orbit", "whipPan", "dollyZoom", "rackFocus"]);

function v115EvalSplineEasing(name, u) {
  const x = clampNum(Number(u), 0, 1);
  const k = String(name || "cinematic").toLowerCase();
  if (k === "linear") return x;
  if (k === "smoothstep") return x * x * (3 - 2 * x);
  if (k === "easeout" || k === "easeoutcubic") return 1 - Math.pow(1 - x, 3);
  if (k === "easein" || k === "easeincubic") return x * x * x;
  if (k === "whip") {
    // Crisp S-curve whip pan
    return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
  }
  // cinematic ease-in-out quintic/cubic blend
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function v115CatmullRomAxis(p0, p1, p2, p3, t, tension) {
  const s = (1 - tension) * 0.5;
  const m1 = s * (p2 - p0);
  const m2 = s * (p3 - p1);
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * p1 +
    (t3 - 2 * t2 + t) * m1 +
    (-2 * t3 + 3 * t2) * p2 +
    (t3 - t2) * m2
  );
}

function v115SampleVec3Track(points, u, interpolation, tension) {
  const n = points.length;
  if (n === 1) return { x: points[0].x, y: points[0].y, z: points[0].z, segmentIndex: 0, localU: 0 };
  const clampedU = clampNum(u, 0, 1);
  const segCount = n - 1;
  const scaled = clampedU * segCount;
  const segIdx = Math.min(segCount - 1, Math.floor(scaled));
  const localU = clampedU >= 1 ? 1 : (scaled - segIdx);

  const p0 = points[Math.max(0, segIdx - 1)];
  const p1 = points[segIdx];
  const p2 = points[Math.min(n - 1, segIdx + 1)];
  const p3 = points[Math.min(n - 1, segIdx + 2)];

  if (interpolation === "linear") {
    return {
      x: lerpNum(p1.x, p2.x, localU),
      y: lerpNum(p1.y, p2.y, localU),
      z: lerpNum(p1.z, p2.z, localU),
      segmentIndex: segIdx,
      localU
    };
  }
  const ten = interpolation === "hermite" ? clampNum(tension ?? 0.35, -1, 1) : clampNum(tension ?? 0.0, -1, 1);
  return {
    x: v115CatmullRomAxis(p0.x, p1.x, p2.x, p3.x, localU, ten),
    y: v115CatmullRomAxis(p0.y, p1.y, p2.y, p3.y, localU, ten),
    z: v115CatmullRomAxis(p0.z, p1.z, p2.z, p3.z, localU, ten),
    segmentIndex: segIdx,
    localU
  };
}

function createCameraSplineTrack(options) {
  const o = options && typeof options === "object" ? options : {};
  const rawPos = Array.isArray(o.positions) ? o.positions : (Array.isArray(o.keyframes) ? o.keyframes.map((k) => k.position || k.pos) : null);
  if (!rawPos || rawPos.length < 2) {
    v115Throw("E_CAM_SPLINE_KEYFRAMES", "sc.cam.createSplineTrack requires at least 2 position keyframes.");
  }
  const positions = rawPos.map((p, idx) => v115ReadVec3Obj(p, [0, 1.6, 5], `positions[${idx}]`));

  const rawTargets = Array.isArray(o.targets)
    ? o.targets
    : (Array.isArray(o.lookAt) ? o.lookAt : (Array.isArray(o.keyframes) && o.keyframes[0] && (o.keyframes[0].target || o.keyframes[0].lookAt)
        ? o.keyframes.map((k) => k.target || k.lookAt)
        : [[0, 1.0, 0]]));
  const targets = rawTargets.map((t, idx) => v115ReadVec3Obj(t, [0, 1.0, 0], `targets[${idx}]`));

  const mode = String(o.mode || "tracking").trim();
  if (!V115_CAM_SPLINE_MODES.includes(mode)) {
    v115Throw("E_CAM_SPLINE_MODE", `Unsupported spline mode '${mode}'. Valid: ${V115_CAM_SPLINE_MODES.join(", ")}.`);
  }

  const interpolation = String(o.interpolation || "catmullRom").trim();
  const easing = String(o.easing || (mode === "whipPan" ? "whip" : "cinematic")).trim();
  const tension = clampNum(Number(o.tension ?? 0.0), -1, 1);
  const fovStart = clampNum(Number(o.fovStart ?? o.fov ?? 42), 10, 135);
  const fovEnd = clampNum(Number(o.fovEnd ?? o.fov ?? fovStart), 10, 135);
  const focusStart = Math.max(0.2, Number(o.focusStart ?? 5.5));
  const focusEnd = Math.max(0.2, Number(o.focusEnd ?? focusStart));
  const durationFrames = Math.max(2, Math.round(Number(o.durationFrames ?? 150)));
  const startFrame = Math.max(0, Math.round(Number(o.startFrame ?? 0)));
  const fps = clampNum(Number(o.fps ?? 30), 1, 120);
  const seed = (Number(o.seed ?? 11590) | 0);
  const breathing = o.breathing !== false ? {
    amplitude: clampNum(Number(o.breathing?.amplitude ?? o.handheldAmplitude ?? 0.018), 0, 0.25),
    frequency: clampNum(Number(o.breathing?.frequency ?? 0.85), 0.1, 6.0)
  } : { amplitude: 0, frequency: 0 };

  return Object.freeze({
    kind: "camera_spline_track",
    mode,
    interpolation,
    easing,
    tension,
    positions: Object.freeze(positions.map((p) => Object.freeze(p))),
    targets: Object.freeze(targets.map((t) => Object.freeze(t))),
    fovStart,
    fovEnd,
    focusStart,
    focusEnd,
    startFrame,
    durationFrames,
    fps,
    seed,
    breathing: Object.freeze(breathing)
  });
}

function applyCameraSpline(camera, track, frame, config) {
  if (!camera || !camera.position || typeof camera.lookAt !== "function") {
    v115Throw("E_CAM_INVALID_CAMERA", "sc.cam.applySpline requires a valid Three.js camera.");
  }
  if (!track || track.kind !== "camera_spline_track") {
    v115Throw("E_CAM_INVALID_TRACK", "sc.cam.applySpline requires a track created by sc.cam.createSplineTrack().");
  }

  const cfg = config && typeof config === "object" ? config : {};
  const f = Number(frame ?? 0);
  if (!Number.isFinite(f)) {
    v115Throw("E_CAM_INVALID_FRAME", "sc.cam.applySpline requires a finite frame number.");
  }
  const fps = Math.max(1, Number(cfg.fps ?? track.fps ?? 30));
  const startF = Number(cfg.startFrame ?? track.startFrame ?? 0);
  const durF = Math.max(1, Number(cfg.durationFrames ?? track.durationFrames ?? 150));
  const rawU = clampNum((f - startF) / Math.max(1, durF - 1), 0, 1);
  const u = v115EvalSplineEasing(cfg.easing || track.easing, rawU);
  const tSec = f / fps;

  const posSample = v115SampleVec3Track(track.positions, u, track.interpolation, track.tension);
  const tgtSample = v115SampleVec3Track(track.targets, u, track.interpolation, track.tension);

  let px = posSample.x, py = posSample.y, pz = posSample.z;
  let tx = tgtSample.x, ty = tgtSample.y, tz = tgtSample.z;

  // Mode-specific deterministic kinematics (purely frame-evaluated, ZERO += accumulation)
  if (track.mode === "orbit") {
    const orbitAngle = u * Number(cfg.orbitSweep ?? Math.PI * 1.25);
    const rx = px - tx;
    const rz = pz - tz;
    const cosA = Math.cos(orbitAngle);
    const sinA = Math.sin(orbitAngle);
    px = tx + rx * cosA - rz * sinA;
    pz = tz + rx * sinA + rz * cosA;
  }

  // Deterministic seeded handheld breathing & micro-inertia
  const amp = cfg.breathingAmplitude !== undefined ? Number(cfg.breathingAmplitude) : track.breathing.amplitude;
  const freq = cfg.breathingFrequency !== undefined ? Number(cfg.breathingFrequency) : track.breathing.frequency;
  if (amp > 0 && freq > 0) {
    const ph1 = ((track.seed * 13) % 360) * (Math.PI / 180);
    const ph2 = ((track.seed * 29) % 360) * (Math.PI / 180);
    const ph3 = ((track.seed * 47) % 360) * (Math.PI / 180);
    px += (Math.sin(tSec * freq * 1.3 + ph1) * 0.65 + Math.cos(tSec * freq * 2.7 + ph2) * 0.35) * amp;
    py += (Math.cos(tSec * freq * 1.1 + ph2) * 0.72 + Math.sin(tSec * freq * 2.3 + ph3) * 0.28) * amp * 0.85;
    pz += Math.sin(tSec * freq * 0.9 + ph3) * amp * 0.4;
  }

  // Optional ground clearance protection via sc.ground.resolveCameraClearance
  let clearanceInfo = null;
  if (cfg.surface) {
    clearanceInfo = resolveCameraGroundClearance(
      { x: px, y: py, z: pz },
      cfg.surface,
      Number(cfg.minHeight ?? 0.6),
      { footprintRadius: cfg.footprintRadius ?? 0.35, normalMargin: cfg.normalMargin ?? 0.14 }
    );
    px = clearanceInfo.position.x;
    py = clearanceInfo.position.y;
    pz = clearanceInfo.position.z;
  }

  // Compute FOV (including Dolly Zoom framing compensation when mode === "dollyZoom")
  let fov = lerpNum(track.fovStart, track.fovEnd, u);
  if (track.mode === "dollyZoom") {
    const startDist = Math.max(0.4, Math.hypot(
      track.positions[0].x - track.targets[0].x,
      track.positions[0].y - track.targets[0].y,
      track.positions[0].z - track.targets[0].z
    ));
    const curDist = Math.max(0.4, Math.hypot(px - tx, py - ty, pz - tz));
    const refHalfH = startDist * Math.tan((track.fovStart * Math.PI / 180) * 0.5);
    fov = clampNum(2 * Math.atan(refHalfH / curDist) * (180 / Math.PI), 15, 115);
  }

  const focusDistance = track.mode === "rackFocus"
    ? lerpNum(track.focusStart, track.focusEnd, u)
    : Math.hypot(px - tx, py - ty, pz - tz);

  // Guard against degenerate look direction
  if (Math.hypot(tx - px, ty - py, tz - pz) < 1e-5) {
    pz += 0.5;
  }

  camera.position.set(px, py, pz);
  if (camera.fov !== undefined) {
    camera.fov = fov;
    if (typeof camera.updateProjectionMatrix === "function") {
      camera.updateProjectionMatrix();
    }
  }
  camera.lookAt(tx, ty, tz);
  if (typeof camera.updateMatrixWorld === "function") {
    camera.updateMatrixWorld(true);
  }

  if (typeof v11ValidateMatrix16 === "function") {
    v11ValidateMatrix16(camera.matrixWorld, "matrixWorld");
    v11ValidateMatrix16(camera.projectionMatrix, "projectionMatrix");
  }

  return {
    frame: f,
    u,
    rawU,
    mode: track.mode,
    segmentIndex: posSample.segmentIndex,
    position: { x: px, y: py, z: pz },
    target: { x: tx, y: ty, z: tz },
    fov,
    focusDistance,
    clearance: clearanceInfo
  };
}
