// =======================================================
// CODETOVIDEO STUDIO v11.0.0 — PROCEDURAL SYSTEMS & CAMERA
// Deterministic Scatter (`sc.scatter`), Draped Skirt (`sc.mesh`),
// Stateless Camera Choreography (`sc.cam`)
// 100% Deterministic | 100% Offline | Zero External Assets
// =======================================================

// =======================================================
// 1. DETERMINISTIC ENVIRONMENTAL SCATTER (`sc.scatter`)
// =======================================================

function v11ValidateExclusionZones(zones) {
  if (!zones) return [];
  if (!Array.isArray(zones)) {
    throw new Error("[sc.scatter.distribute] excludeZones must be an array.");
  }
  const normalized = [];
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (typeof z === "function") {
      normalized.push({ kind: "predicate", fn: z });
      continue;
    }
    if (!z || typeof z !== "object") {
      throw new Error(`[sc.scatter.distribute] excludeZones[${i}] must be a box, circle, or predicate function.`);
    }
    const type = String(z.type || "").toLowerCase().trim();
    const pad = z.padding !== undefined ? Number(z.padding) : 0;
    if (!Number.isFinite(pad) || pad < 0) {
      throw new Error(`[sc.scatter.distribute] excludeZones[${i}].padding must be >= 0.`);
    }
    if (type === "box") {
      const minX = Number(z.minX), maxX = Number(z.maxX), minZ = Number(z.minZ), maxZ = Number(z.maxZ);
      if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) {
        throw new Error(`[sc.scatter.distribute] Box zone [${i}] has non-finite bounds.`);
      }
      if (minX > maxX || minZ > maxZ) {
        throw new Error(`[sc.scatter.distribute] Box zone [${i}] has inverted bounds (min > max).`);
      }
      normalized.push({ kind: "box", minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad });
    } else if (type === "circle") {
      const cx = Number(z.x), cz = Number(z.z), r = Number(z.radius);
      if (!Number.isFinite(cx) || !Number.isFinite(cz) || !Number.isFinite(r) || r < 0) {
        throw new Error(`[sc.scatter.distribute] Circle zone [${i}] requires finite x, z and radius >= 0.`);
      }
      const effR = r + pad;
      normalized.push({ kind: "circle", x: cx, z: cz, rSq: effR * effR });
    } else if (type === "predicate" && (typeof z.fn === "function" || typeof z.test === "function")) {
      normalized.push({ kind: "predicate", fn: z.fn || z.test });
    } else {
      throw new Error(`[sc.scatter.distribute] Unsupported excludeZones[${i}].type "${z.type}".`);
    }
  }
  return normalized;
}

function v11IsPointExcluded(x, z, index, zones) {
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    if (zone.kind === "box") {
      // Inclusive boundary convention
      if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) return true;
    } else if (zone.kind === "circle") {
      const dx = x - zone.x;
      const dz = z - zone.z;
      if (dx * dx + dz * dz <= zone.rSq) return true;
    } else if (zone.kind === "predicate") {
      if (zone.fn(x, z, index) === true) return true;
    }
  }
  return false;
}

function v11ParseRange(rangeOpt, fallbackMin, fallbackMax, label) {
  if (rangeOpt === undefined || rangeOpt === null) {
    return [fallbackMin, fallbackMax];
  }
  let lo, hi;
  if (Array.isArray(rangeOpt)) {
    if (rangeOpt.length < 2) {
      throw new Error(`[sc.scatter.distribute] ${label} tuple must have [min, max].`);
    }
    lo = Number(rangeOpt[0]);
    hi = Number(rangeOpt[1]);
  } else if (typeof rangeOpt === "object") {
    lo = Number(rangeOpt.min !== undefined ? rangeOpt.min : fallbackMin);
    hi = Number(rangeOpt.max !== undefined ? rangeOpt.max : fallbackMax);
  } else {
    throw new Error(`[sc.scatter.distribute] ${label} must be [min, max] or { min, max }.`);
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo > hi) {
    throw new Error(`[sc.scatter.distribute] Invalid ${label}: expected finite min <= max, got [${lo}, ${hi}].`);
  }
  return [lo, hi];
}

function distributeScatter(options) {
  const o = options || {};
  const seed = o.seed !== undefined ? o.seed : 1101;
  const count = o.count !== undefined ? Math.floor(Number(o.count)) : 100;
  if (!Number.isFinite(count) || count < 0 || count > 50000) {
    throw new Error(`[sc.scatter.distribute] count must be an integer in [0, 50000], got ${o.count}.`);
  }

  const bounds = o.bounds || { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const minX = Number(bounds.minX), maxX = Number(bounds.maxX);
  const minZ = Number(bounds.minZ), maxZ = Number(bounds.maxZ);
  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minZ) || !Number.isFinite(maxZ)) {
    throw new Error("[sc.scatter.distribute] bounds minX/maxX/minZ/maxZ must be finite numbers.");
  }
  if (minX >= maxX || minZ >= maxZ) {
    throw new Error(`[sc.scatter.distribute] bounds require minX < maxX and minZ < maxZ.`);
  }

  const minDistanceRaw = o.minSpacing !== undefined ? o.minSpacing : o.minDistance;
  const minDistance = minDistanceRaw !== undefined ? Number(minDistanceRaw) : 0.5;
  if (!Number.isFinite(minDistance) || minDistance < 0) {
    throw new Error(`[sc.scatter.distribute] minSpacing must be >= 0, got ${minDistanceRaw}.`);
  }
  const maxAttemptsPerItem = o.maxAttemptsPerItem !== undefined
    ? Math.floor(Number(o.maxAttemptsPerItem))
    : 32;
  if (!Number.isFinite(maxAttemptsPerItem) || maxAttemptsPerItem < 1 || maxAttemptsPerItem > 512) {
    throw new Error(`[sc.scatter.distribute] maxAttemptsPerItem must be in [1, 512], got ${o.maxAttemptsPerItem}.`);
  }

  const [rotMin, rotMax] = v11ParseRange(
    o.rotationYRange !== undefined ? o.rotationYRange : o.rotationY,
    0,
    Math.PI * 2,
    "rotationYRange"
  );
  const [scaleMin, scaleMax] = v11ParseRange(
    o.scaleRange !== undefined ? o.scaleRange : o.scale,
    0.85,
    1.15,
    "scaleRange"
  );

  const ySpec = o.y !== undefined ? o.y : 0;
  if (typeof ySpec !== "function" && !Number.isFinite(Number(ySpec))) {
    throw new Error("[sc.scatter.distribute] y must be a finite number or deterministic function(x, z, index).");
  }

  const zones = v11ValidateExclusionZones(o.exclusions || o.excludeZones || o.exclude);
  const rng = createIsolatedPrngStream(seed, "scatter");

  const items = [];
  const useSpacing = minDistance > 0;
  const minDistSq = minDistance * minDistance;
  const cellSize = useSpacing ? minDistance : 1;
  const grid = new Map();

  function cellKey(gx, gz) {
    return gx + "," + gz;
  }

  function hasNeighborConflict(x, z) {
    if (!useSpacing) return false;
    const gx = Math.floor(x / cellSize);
    const gz = Math.floor(z / cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = grid.get(cellKey(gx + dx, gz + dz));
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const item = bucket[k];
          const ox = x - item.x;
          const oz = z - item.z;
          if (ox * ox + oz * oz < minDistSq) return true;
        }
      }
    }
    return false;
  }

  function insertIntoGrid(item) {
    if (!useSpacing) return;
    const gx = Math.floor(item.x / cellSize);
    const gz = Math.floor(item.z / cellSize);
    const k = cellKey(gx, gz);
    let bucket = grid.get(k);
    if (!bucket) {
      bucket = [];
      grid.set(k, bucket);
    }
    bucket.push(item);
  }

  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  for (let i = 0; i < count; i++) {
    let placedItem = null;
    for (let attempt = 0; attempt < maxAttemptsPerItem; attempt++) {
      const cx = minX + rng() * spanX;
      const cz = minZ + rng() * spanZ;
      if (v11IsPointExcluded(cx, cz, items.length, zones)) continue;
      if (hasNeighborConflict(cx, cz)) continue;

      const rotY = rotMin + rng() * (rotMax - rotMin);
      const scVal = scaleMin + rng() * (scaleMax - scaleMin);
      const cy = typeof ySpec === "function" ? Number(ySpec(cx, cz, items.length)) : Number(ySpec);
      if (!Number.isFinite(cy)) {
        throw new Error(`[sc.scatter.distribute] y callback returned non-finite height ${cy}.`);
      }

      placedItem = {
        index: items.length,
        x: cx,
        y: cy,
        z: cz,
        rotationY: rotY,
        scale: scVal
      };
      break;
    }
    if (placedItem) {
      items.push(placedItem);
      insertIntoGrid(placedItem);
    }
  }

  return {
    items,
    requested: count,
    placed: items.length,
    complete: items.length === count
  };
}

const V11_SCATTER_NAMESPACE = Object.freeze({
  distribute: distributeScatter
});

// =======================================================
// 2. PROCEDURAL DRAPED-SKIRT GEOMETRY (`sc.mesh`)
// Coordinate convention: +Y vertical axis, waist at y = 0, hem at y = -height
// =======================================================

function createDrapedSkirtMesh(options) {
  if (typeof THREE === "undefined") {
    throw new Error("[sc.mesh.createDrapedSkirt] Three.js runtime is required.");
  }
  const o = options || {};
  const radiusTopRaw = o.waistRadius !== undefined ? o.waistRadius : o.radiusTop;
  const radiusBottomRaw = o.hemRadius !== undefined ? o.hemRadius : o.radiusBottom;
  const radiusTop = Number(radiusTopRaw !== undefined ? radiusTopRaw : 0.24);
  const radiusBottom = Number(radiusBottomRaw !== undefined ? radiusBottomRaw : 0.68);
  const height = Number(o.height !== undefined ? o.height : 0.92);

  if (!Number.isFinite(radiusTop) || radiusTop <= 0.01) {
    throw new Error(`[sc.mesh.createDrapedSkirt] waistRadius must be > 0.01, got ${radiusTopRaw}.`);
  }
  if (!Number.isFinite(radiusBottom) || radiusBottom <= 0.01) {
    throw new Error(`[sc.mesh.createDrapedSkirt] hemRadius must be > 0.01, got ${radiusBottomRaw}.`);
  }
  if (!Number.isFinite(height) || height <= 0.01) {
    throw new Error(`[sc.mesh.createDrapedSkirt] height must be > 0.01, got ${o.height}.`);
  }

  // Mobile-safe bounded segment limits (Section 13.7)
  const radialSegments = clampNum(Math.round(Number(o.radialSegments !== undefined ? o.radialSegments : 48)), 8, 128);
  const heightSegments = clampNum(Math.round(Number(o.heightSegments !== undefined ? o.heightSegments : 16)), 1, 32);
  const pleatCount = clampNum(Math.round(Number(o.pleatCount !== undefined ? o.pleatCount : 10)), 1, 32);

  const pleatDepthRaw = o.pleatDepth !== undefined ? o.pleatDepth : o.pleatAmplitude;
  const waveAmpRaw = o.waveAmp !== undefined ? o.waveAmp : o.waveAmplitude;
  const pleatAmp = clampNum(Number(pleatDepthRaw !== undefined ? pleatDepthRaw : 0.065), 0, radiusBottom * 0.35);
  const waveAmp = clampNum(Number(waveAmpRaw !== undefined ? waveAmpRaw : 0.025), 0, radiusBottom * 0.25);
  const seed = o.seed !== undefined ? o.seed : 1103;

  const rng = createIsolatedPrngStream(seed, "draped_skirt");
  const phasePrimary = rng() * Math.PI * 2;
  const phaseSecondary = rng() * Math.PI * 2;
  const phaseWaveA = rng() * Math.PI * 2;
  const phaseWaveB = rng() * Math.PI * 2;

  const cols = radialSegments + 1;
  const rows = heightSegments + 1;
  const vertCount = cols * rows;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  let pIdx = 0;
  let uvIdx = 0;
  for (let iy = 0; iy < rows; iy++) {
    const v = iy / heightSegments; // 0 = waist (y=0), 1 = hem (y=-height)
    // Smooth flare curve with subtle catenary fullness
    const flareU = v * v * (3 - 2 * v) * 0.35 + v * 0.65;
    const baseR = lerpNum(radiusTop, radiusBottom, flareU);
    // Zero displacement at waist so garment meets waist seamlessly; smooth growth toward hem
    const foldEnv = Math.pow(v, 1.35);
    const waveEnv = Math.sin(v * Math.PI * 0.85) * v;
    const yBase = -v * height;

    for (let ix = 0; ix < cols; ix++) {
      const u = ix / radialSegments;
      const theta = u * Math.PI * 2;
      // Primary soft pleats + gentle harmonic sub-fold
      const pleatHarmonic =
        Math.sin(theta * pleatCount + phasePrimary) * 0.78 +
        Math.sin(theta * (pleatCount * 2) + phaseSecondary) * 0.22;
      const organicWave =
        Math.sin(theta * 3 + v * 2.4 + phaseWaveA) * 0.65 +
        Math.cos(theta * 5 - v * 1.8 + phaseWaveB) * 0.35;

      const r = Math.max(0.02, baseR + pleatHarmonic * pleatAmp * foldEnv + organicWave * waveAmp * waveEnv);
      // Subtle vertical hem drape undulation
      const hemWaveY = Math.sin(theta * pleatCount + phasePrimary) * pleatAmp * 0.18 * v * v;
      const vx = Math.cos(theta) * r;
      const vy = yBase + hemWaveY;
      const vz = Math.sin(theta) * r;

      positions[pIdx++] = vx;
      positions[pIdx++] = vy;
      positions[pIdx++] = vz;
      uvs[uvIdx++] = u;
      uvs[uvIdx++] = 1 - v;
    }
  }

  const indices = [];
  for (let iy = 0; iy < heightSegments; iy++) {
    for (let ix = 0; ix < radialSegments; ix++) {
      const a = iy * cols + ix;
      const b = (iy + 1) * cols + ix;
      const c = (iy + 1) * cols + (ix + 1);
      const d = iy * cols + (ix + 1);
      // Outward-facing CCW winding
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const callerSuppliedMat = !!(o.material && o.material.isMaterial);
  const mat = callerSuppliedMat
    ? o.material
    : new THREE.MeshStandardMaterial({
        color: clampAlbedoHex(o.color || "#D8C9B8"),
        roughness: clampNum(o.roughness !== undefined ? Number(o.roughness) : 0.82, 0.08, 1.0),
        metalness: clampNum(o.metalness !== undefined ? Number(o.metalness) : 0.02, 0, 1.0),
        side: THREE.DoubleSide
      });

  if (!callerSuppliedMat) {
    mat.userData = Object.assign({}, mat.userData, { __ownership: "mesh_owned" });
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = o.name || "v11_draped_skirt";
  mesh.castShadow = o.castShadow !== false;
  mesh.receiveShadow = o.receiveShadow !== false;
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (mesh.parent) mesh.parent.remove(mesh);
    try { geo.dispose(); } catch (_) {}
    if (!callerSuppliedMat) {
      try { mat.dispose(); } catch (_) {}
    }
  };

  mesh.userData = Object.assign({}, mesh.userData, {
    __ownedGeometry: true,
    __ownedMaterial: !callerSuppliedMat,
    __ephemeralGeo: true,
    __ephemeralMat: !callerSuppliedMat,
    coordinateConvention: "waist_at_y0_hem_at_minus_height_plusY_up",
    segments: { radialSegments, heightSegments, pleatCount },
    dispose
  });

  return mesh;
}

const V11_MESH_NAMESPACE = Object.freeze({
  createDrapedSkirt: createDrapedSkirtMesh
});

// =======================================================
// 3. DETERMINISTIC CAMERA CHOREOGRAPHY (`sc.cam`)
// Stateless absolute-time evaluation | Scrub-safe | Matrix-validated
// =======================================================

function v11ReadVec3(input, fallback, label) {
  if (input === undefined || input === null) {
    return { x: fallback[0], y: fallback[1], z: fallback[2] };
  }
  return v11EnsureFiniteVec3(input, label);
}

function v11EvalEase(easeOpt, u) {
  const clamped = clampNum(u, 0, 1);
  if (typeof easeOpt === "function") return clampNum(Number(easeOpt(clamped)), 0, 1);
  if (typeof easeOpt === "string" && typeof ease === "function") return ease(easeOpt, clamped);
  return ease.inOutCubic(clamped);
}

function v11ValidateMatrix16(mat, label) {
  if (!mat || !mat.elements || mat.elements.length < 16) return;
  for (let i = 0; i < 16; i++) {
    if (!Number.isFinite(mat.elements[i])) {
      throw new Error(`[sc.cam.applyShot] Non-finite value in camera ${label} at element ${i}.`);
    }
  }
}

/**
 * Stateless absolute-time camera choreography (`sc.cam.applyShot`).
 * Supported types: "orbit" | "pushIn" | "crane" | "pan" | "static"
 * "pan" semantics: interpolates camera position (from/to if supplied) AND look-at target (fromTarget/toTarget if supplied).
 */
function applyCameraShot(camera, shotConfig, t) {
  if (!camera || typeof camera !== "object" || !camera.position || typeof camera.lookAt !== "function") {
    throw new Error("[sc.cam.applyShot] Valid THREE.Camera / THREE.PerspectiveCamera required.");
  }
  if (!shotConfig || typeof shotConfig !== "object") {
    throw new Error("[sc.cam.applyShot] shotConfig object required.");
  }
  const timeSec = Number(t);
  if (!Number.isFinite(timeSec)) {
    throw new Error(`[sc.cam.applyShot] Explicit time t must be finite, got ${t}.`);
  }

  // Validate camera clipping planes
  if (camera.near !== undefined && (!Number.isFinite(camera.near) || camera.near <= 0)) {
    throw new Error(`[sc.cam.applyShot] Invalid camera.near=${camera.near}: must be > 0.`);
  }
  if (camera.far !== undefined && camera.near !== undefined && (!Number.isFinite(camera.far) || camera.far <= camera.near)) {
    throw new Error(`[sc.cam.applyShot] Invalid camera.far=${camera.far}: must be > near (${camera.near}).`);
  }

  const type = String(shotConfig.type || shotConfig.mode || "static").trim();
  const SUPPORTED_TYPES = ["orbit", "pushIn", "crane", "pan", "static"];
  if (SUPPORTED_TYPES.indexOf(type) === -1) {
    throw new Error(`[sc.cam.applyShot] Unsupported shot type "${type}". Supported: ${SUPPORTED_TYPES.join(", ")}.`);
  }

  const startTime = Number(shotConfig.startTime !== undefined ? shotConfig.startTime : 0);
  const duration = Number(shotConfig.duration !== undefined ? shotConfig.duration : 1);
  if (!Number.isFinite(startTime) || !Number.isFinite(duration) || duration <= 0) {
    throw new Error(`[sc.cam.applyShot] startTime must be finite and duration > 0.`);
  }
  const rawU = clampNum((timeSec - startTime) / duration, 0, 1);
  const u = v11EvalEase(shotConfig.ease || shotConfig.easing, rawU);

  const rawStartTarget = shotConfig.targetStart || shotConfig.fromTarget || shotConfig.targetFrom;
  const rawEndTarget = shotConfig.targetEnd || shotConfig.toTarget || shotConfig.targetTo;
  const baseTarget = v11ReadVec3(shotConfig.target, [0, 1, 0], "shotConfig.target");
  const startTarget = rawStartTarget ? v11ReadVec3(rawStartTarget, [0, 1, 0], "targetStart") : baseTarget;
  const endTarget = rawEndTarget ? v11ReadVec3(rawEndTarget, [0, 1, 0], "targetEnd") : startTarget;

  let tx = lerpNum(startTarget.x, endTarget.x, u);
  let ty = lerpNum(startTarget.y, endTarget.y, u);
  let tz = lerpNum(startTarget.z, endTarget.z, u);

  let px = 0, py = 1.6, pz = 6;

  if (type === "static") {
    const pos = v11ReadVec3(shotConfig.position || shotConfig.from, [0, 1.6, 6], "position");
    px = pos.x; py = pos.y; pz = pos.z;
  } else if (type === "orbit") {
    const center = v11ReadVec3(shotConfig.center || shotConfig.target || rawStartTarget, [tx, ty, tz], "center");
    const rStartRaw = shotConfig.radiusStart !== undefined
      ? shotConfig.radiusStart
      : (shotConfig.startRadius !== undefined ? shotConfig.startRadius : (shotConfig.radius !== undefined ? shotConfig.radius : 6));
    const rEndRaw = shotConfig.radiusEnd !== undefined
      ? shotConfig.radiusEnd
      : (shotConfig.endRadius !== undefined ? shotConfig.endRadius : rStartRaw);
    const hStartRaw = shotConfig.heightStart !== undefined
      ? shotConfig.heightStart
      : (shotConfig.startHeight !== undefined ? shotConfig.startHeight : (shotConfig.height !== undefined ? shotConfig.height : 1.6));
    const hEndRaw = shotConfig.heightEnd !== undefined
      ? shotConfig.heightEnd
      : (shotConfig.endHeight !== undefined ? shotConfig.endHeight : hStartRaw);
    const aStartRaw = shotConfig.startAngle !== undefined
      ? shotConfig.startAngle
      : (shotConfig.angleFrom !== undefined ? shotConfig.angleFrom : 0);
    const aEndRaw = shotConfig.endAngle !== undefined
      ? shotConfig.endAngle
      : (shotConfig.angleTo !== undefined ? shotConfig.angleTo : Math.PI * 0.5);

    const rStart = Number(rStartRaw);
    const rEnd = Number(rEndRaw);
    const hStart = Number(hStartRaw);
    const hEnd = Number(hEndRaw);
    const aStart = Number(aStartRaw);
    const aEnd = Number(aEndRaw);
    if (!Number.isFinite(rStart) || !Number.isFinite(rEnd) || rStart <= 0 || rEnd <= 0) {
      throw new Error("[sc.cam.applyShot] Orbit radius must be positive finite.");
    }
    if (!Number.isFinite(hStart) || !Number.isFinite(hEnd) || !Number.isFinite(aStart) || !Number.isFinite(aEnd)) {
      throw new Error("[sc.cam.applyShot] Orbit height and angle must be finite.");
    }
    const r = lerpNum(rStart, rEnd, u);
    const h = lerpNum(hStart, hEnd, u);
    const ang = lerpNum(aStart, aEnd, u);
    px = center.x + Math.sin(ang) * r;
    py = center.y + h;
    pz = center.z + Math.cos(ang) * r;
    if (!rawStartTarget && !rawEndTarget) {
      tx = center.x; ty = center.y; tz = center.z;
    }
  } else if (type === "pushIn") {
    const fromPos = shotConfig.from
      ? v11ReadVec3(shotConfig.from, [0, 1.6, 8], "from")
      : v11ReadVec3(shotConfig.position, [0, 1.6, 8], "position");
    if (shotConfig.to) {
      const toPos = v11ReadVec3(shotConfig.to, [0, 1.6, 3], "to");
      px = lerpNum(fromPos.x, toPos.x, u);
      py = lerpNum(fromPos.y, toPos.y, u);
      pz = lerpNum(fromPos.z, toPos.z, u);
    } else {
      const dirX = fromPos.x - tx;
      const dirY = fromPos.y - ty;
      const dirZ = fromPos.z - tz;
      const baseDist = Math.hypot(dirX, dirY, dirZ) || 1;
      const startDist = Number(shotConfig.startDistance !== undefined ? shotConfig.startDistance : baseDist);
      const endDist = Number(shotConfig.endDistance !== undefined ? shotConfig.endDistance : Math.max(0.5, startDist * 0.55));
      if (!Number.isFinite(startDist) || !Number.isFinite(endDist) || startDist <= 0 || endDist <= 0) {
        throw new Error("[sc.cam.applyShot] pushIn distances must be positive finite.");
      }
      const dist = lerpNum(startDist, endDist, u);
      px = tx + (dirX / baseDist) * dist;
      py = ty + (dirY / baseDist) * dist;
      pz = tz + (dirZ / baseDist) * dist;
    }
  } else if (type === "crane") {
    const fromPos = v11ReadVec3(shotConfig.from || shotConfig.position, [0, 1.2, 6.5], "from");
    const toPos = shotConfig.to
      ? v11ReadVec3(shotConfig.to, [fromPos.x, fromPos.y + 3, fromPos.z], "to")
      : {
          x: fromPos.x,
          y: Number(shotConfig.endY !== undefined ? shotConfig.endY : (fromPos.y + Number(shotConfig.rise !== undefined ? shotConfig.rise : 2.5))),
          z: fromPos.z
        };
    if (!Number.isFinite(toPos.y)) {
      throw new Error("[sc.cam.applyShot] crane endY/rise must be finite.");
    }
    px = lerpNum(fromPos.x, toPos.x, u);
    py = lerpNum(fromPos.y, toPos.y, u);
    pz = lerpNum(fromPos.z, toPos.z, u);
  } else if (type === "pan") {
    const fromPos = v11ReadVec3(shotConfig.from || shotConfig.position, [0, 1.6, 6], "from");
    const toPos = shotConfig.to ? v11ReadVec3(shotConfig.to, [fromPos.x, fromPos.y, fromPos.z], "to") : fromPos;
    px = lerpNum(fromPos.x, toPos.x, u);
    py = lerpNum(fromPos.y, toPos.y, u);
    pz = lerpNum(fromPos.z, toPos.z, u);
  }

  // Deterministic seeded handheld micro-drift (canonical `handheld` object or legacy `handheldAmplitude`)
  const hasHandheldObj = shotConfig.handheld && shotConfig.handheld.enabled !== false;
  const hasLegacyHandheld = shotConfig.handheldAmplitude !== undefined && Number(shotConfig.handheldAmplitude) > 0;
  if (hasHandheldObj || hasLegacyHandheld) {
    const hh = (shotConfig.handheld && typeof shotConfig.handheld === "object") ? shotConfig.handheld : {};
    const ampRaw = hh.amplitude !== undefined ? hh.amplitude : (hasLegacyHandheld ? shotConfig.handheldAmplitude : 0.03);
    const amp = clampNum(Number(ampRaw), 0, 0.5);
    const freq = clampNum(Number(hh.frequency !== undefined ? hh.frequency : 1.2), 0.05, 12);
    const hhSeed = hh.seed !== undefined ? hh.seed : (shotConfig.seed !== undefined ? shotConfig.seed : 1101);
    const hRng = createIsolatedPrngStream(hhSeed, "cam_handheld");
    const p1 = hRng() * Math.PI * 2;
    const p2 = hRng() * Math.PI * 2;
    const p3 = hRng() * Math.PI * 2;
    px += (Math.sin(timeSec * freq * 1.7 + p1) * 0.65 + Math.cos(timeSec * freq * 3.1 + p2) * 0.35) * amp;
    py += (Math.cos(timeSec * freq * 1.4 + p2) * 0.65 + Math.sin(timeSec * freq * 2.7 + p3) * 0.35) * amp * 0.8;
    pz += Math.sin(timeSec * freq * 1.1 + p3) * amp * 0.45;
  }

  // Validate non-zero look direction
  const lookX = tx - px;
  const lookY = ty - py;
  const lookZ = tz - pz;
  const lookLen = Math.hypot(lookX, lookY, lookZ);
  if (!Number.isFinite(lookLen) || lookLen < 1e-6) {
    throw new Error("[sc.cam.applyShot] Camera position and look-at target coincide (zero-length look direction).");
  }

  // Validate up vector and protect against parallel view/up singularity
  const reqUp = v11ReadVec3(shotConfig.up, [0, 1, 0], "up");
  let ux = reqUp.x, uy = reqUp.y, uz = reqUp.z;
  let upLen = Math.hypot(ux, uy, uz);
  if (upLen < 1e-6) {
    ux = 0; uy = 1; uz = 0; upLen = 1;
  } else {
    ux /= upLen; uy /= upLen; uz /= upLen;
  }
  let parallelUpFallback = false;
  const dotViewUp = Math.abs((lookX / lookLen) * ux + (lookY / lookLen) * uy + (lookZ / lookLen) * uz);
  if (dotViewUp > 0.9995) {
    parallelUpFallback = true;
    // Deterministic orthogonal fallback up axis
    if (Math.abs(lookZ / lookLen) < 0.9) { ux = 0; uy = 0; uz = 1; }
    else { ux = 1; uy = 0; uz = 0; }
  }

  // Optional FOV interpolation (canonical fovStart/fovEnd + legacy fovFrom/fovTo + fov scalar/tuple/object)
  let appliedFov = camera.fov;
  const fovStartRaw = shotConfig.fovStart !== undefined ? shotConfig.fovStart : shotConfig.fovFrom;
  const fovEndRaw = shotConfig.fovEnd !== undefined ? shotConfig.fovEnd : shotConfig.fovTo;
  let fovVal;
  if (fovStartRaw !== undefined || fovEndRaw !== undefined) {
    const fs = Number(fovStartRaw !== undefined ? fovStartRaw : (camera.fov || 45));
    const fe = Number(fovEndRaw !== undefined ? fovEndRaw : fs);
    fovVal = lerpNum(fs, fe, u);
  } else if (shotConfig.fov !== undefined) {
    if (typeof shotConfig.fov === "number") {
      fovVal = shotConfig.fov;
    } else if (Array.isArray(shotConfig.fov) && shotConfig.fov.length >= 2) {
      fovVal = lerpNum(Number(shotConfig.fov[0]), Number(shotConfig.fov[1]), u);
    } else if (shotConfig.fov && typeof shotConfig.fov === "object") {
      fovVal = lerpNum(Number(shotConfig.fov.start), Number(shotConfig.fov.end), u);
    }
  }
  if (fovVal !== undefined) {
    if (!Number.isFinite(fovVal) || fovVal < 5 || fovVal > 160) {
      throw new Error(`[sc.cam.applyShot] Invalid FOV ${fovVal}: expected finite number in [5, 160].`);
    }
    camera.fov = fovVal;
    appliedFov = fovVal;
    if (typeof camera.updateProjectionMatrix === "function") {
      camera.updateProjectionMatrix();
    }
  }

  // Apply position, up, and lookAt cleanly (respecting parent transforms if present)
  if (camera.parent && typeof camera.parent.updateMatrixWorld === "function") {
    camera.parent.updateMatrixWorld(true);
  }
  camera.position.set(px, py, pz);
  if (camera.up && typeof camera.up.set === "function") {
    camera.up.set(ux, uy, uz);
  }
  camera.lookAt(tx, ty, tz);
  if (typeof camera.updateMatrixWorld === "function") {
    camera.updateMatrixWorld(true);
  }

  v11ValidateMatrix16(camera.matrixWorld, "matrixWorld");
  v11ValidateMatrix16(camera.projectionMatrix, "projectionMatrix");

  return {
    u,
    progress: u,
    type,
    t: timeSec,
    position: { x: px, y: py, z: pz },
    target: { x: tx, y: ty, z: tz },
    up: { x: ux, y: uy, z: uz },
    fov: appliedFov,
    parallelUpFallback
  };
}

const V11_CAM_NAMESPACE = Object.freeze({
  applyShot: applyCameraShot,
  createSplineTrack: (options) => createCameraSplineTrack(options),
  applySpline: (camera, track, frame, config) => applyCameraSpline(camera, track, frame, config)
});
