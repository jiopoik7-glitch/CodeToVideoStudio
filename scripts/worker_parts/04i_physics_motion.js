// ---------------------------------------------------------------------------
// 04i_physics_motion.js — Checkpointed Deterministic Physics Engine v11.5
// Phase 4.5: CheckpointedPhysicsSolver (fixed DT=1/60s, checkpoints every 60
// steps across 0–180s / 10,800 steps, LRU memory-budgeted cache + invalidation).
// Mathematically eliminates:
//   - ~1.5s chain snap (caused by sliding 90-step window restarting from rest)
//   - ~40s rigid-body & ~60s chain freeze (caused by 2400/3600 step caps)
// ---------------------------------------------------------------------------

const PHYSICS_SOLVER_VERSION = "11.5.0-cp60";
const PHYSICS_FIXED_DT = 1 / 60;
const PHYSICS_CHECKPOINT_INTERVAL = 60; // Every 60 fixed steps (1.0s)
const PHYSICS_MAX_DURATION_SEC = 180;
const PHYSICS_MAX_STEPS = PHYSICS_MAX_DURATION_SEC * 60; // 10,800 fixed steps
const PHYSICS_CACHE_BUDGET_BYTES = 4 * 1024 * 1024; // 4 MiB LRU checkpoint budget
const MAX_PHYS_CACHE_ENTRIES = 64;

function hashPhysicsConfig(str) {
  const s = String(str || "");
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function createCheckpointedPhysicsSolver(options) {
  const o = options && typeof options === "object" ? options : {};
  const solverVersion = String(o.solverVersion || PHYSICS_SOLVER_VERSION);
  const seed = Number(o.seed ?? 1337);
  const fixedDt = Number(o.fixedDt || PHYSICS_FIXED_DT);
  const checkpointInterval = Math.max(1, Math.round(Number(o.checkpointInterval) || PHYSICS_CHECKPOINT_INTERVAL));
  const maxSteps = Math.max(checkpointInterval, Math.round(Number(o.maxSteps) || PHYSICS_MAX_STEPS));
  const budgetBytes = Math.max(64 * 1024, Number(o.budgetBytes) || PHYSICS_CACHE_BUDGET_BYTES);
  const configHash = String(o.configHash || "default");
  const initialStateId = String(o.initialStateId || "init");
  const constraintsHash = String(o.constraintsHash || "none");
  const createInitialState = o.createInitialState;
  const cloneState = o.cloneState;
  const stepOne = o.stepOne;
  const estimateStateBytes = typeof o.estimateStateBytes === "function"
    ? o.estimateStateBytes
    : () => 2048;

  const signature = `${solverVersion}|${seed}|${configHash}|${fixedDt}|${initialStateId}|${constraintsHash}`;
  const checkpoints = new Map(); // stepIndex -> { meta, state, byteEstimate, lastAccess }
  let totalBytes = 0;
  let accessSeq = 0;
  let cacheHits = 0;
  let cacheMisses = 0;
  let evictions = 0;
  let invalidations = 0;

  function evictIfNeeded(incomingBytes) {
    while (totalBytes + incomingBytes > budgetBytes && checkpoints.size > 1) {
      let victimStep = null;
      let oldestSeq = Infinity;
      checkpoints.forEach((cp, stepIdx) => {
        if (stepIdx === 0) return; // Always keep step 0 anchor if possible
        if (cp.lastAccess < oldestSeq) {
          oldestSeq = cp.lastAccess;
          victimStep = stepIdx;
        }
      });
      if (victimStep === null) break;
      const removed = checkpoints.get(victimStep);
      checkpoints.delete(victimStep);
      totalBytes = Math.max(0, totalBytes - (removed ? removed.byteEstimate : 0));
      evictions += 1;
    }
  }

  function storeCheckpoint(stepIndex, state) {
    const snap = cloneState(state);
    const bytes = Math.max(128, Number(estimateStateBytes(snap)) || 2048);
    if (checkpoints.has(stepIndex)) {
      const prev = checkpoints.get(stepIndex);
      totalBytes = Math.max(0, totalBytes - (prev ? prev.byteEstimate : 0));
    }
    evictIfNeeded(bytes);
    const meta = Object.freeze({
      solverVersion,
      seed,
      configHash,
      fixedDt,
      stepIndex,
      initialStateId,
      constraintsHash,
      signature
    });
    checkpoints.set(stepIndex, {
      meta,
      state: snap,
      byteEstimate: bytes,
      lastAccess: ++accessSeq
    });
    totalBytes += bytes;
  }

  function findNearestCheckpoint(targetStep) {
    let bestStep = -1;
    checkpoints.forEach((_cp, stepIdx) => {
      if (stepIdx <= targetStep && stepIdx > bestStep) {
        bestStep = stepIdx;
      }
    });
    if (bestStep < 0) return null;
    const cp = checkpoints.get(bestStep);
    cp.lastAccess = ++accessSeq;
    return cp;
  }

  function invalidate(reason) {
    checkpoints.clear();
    totalBytes = 0;
    invalidations += 1;
    return reason || "manual";
  }

  function solveToStep(rawStep) {
    const targetStep = Math.max(0, Math.min(maxSteps, Math.round(Number(rawStep) || 0)));

    // Exact checkpoint hit
    if (checkpoints.has(targetStep)) {
      const exact = checkpoints.get(targetStep);
      exact.lastAccess = ++accessSeq;
      cacheHits += 1;
      return {
        step: targetStep,
        state: cloneState(exact.state),
        stepsSimulated: 0,
        fromCheckpoint: targetStep,
        meta: exact.meta
      };
    }

    let cp = findNearestCheckpoint(targetStep);
    let currentStep = 0;
    let state;
    if (cp) {
      currentStep = cp.meta.stepIndex;
      state = cloneState(cp.state);
      cacheHits += 1;
    } else {
      cacheMisses += 1;
      state = createInitialState();
      storeCheckpoint(0, state);
      currentStep = 0;
    }

    const startStep = currentStep;
    let stepsSimulated = 0;
    for (let step = currentStep + 1; step <= targetStep; step++) {
      stepOne(state, step, fixedDt);
      stepsSimulated++;
      if (step % checkpointInterval === 0) {
        storeCheckpoint(step, state);
      }
    }

    return {
      step: targetStep,
      state,
      stepsSimulated,
      fromCheckpoint: startStep,
      meta: Object.freeze({
        solverVersion,
        seed,
        configHash,
        fixedDt,
        stepIndex: targetStep,
        initialStateId,
        constraintsHash,
        signature
      })
    };
  }

  function solveToTime(tSec) {
    const time = Math.max(0, Math.min(PHYSICS_MAX_DURATION_SEC, Number(tSec) || 0));
    const targetStep = Math.min(maxSteps, Math.max(0, Math.round(time / fixedDt)));
    return solveToStep(targetStep);
  }

  function getStats() {
    return {
      signature,
      solverVersion,
      seed,
      configHash,
      fixedDt,
      checkpointInterval,
      maxSteps,
      checkpointCount: checkpoints.size,
      storedSteps: Array.from(checkpoints.keys()).sort((a, b) => a - b),
      totalBytes,
      budgetBytes,
      cacheHits,
      cacheMisses,
      evictions,
      invalidations
    };
  }

  return Object.freeze({
    signature,
    solveToStep,
    solveToTime,
    invalidate,
    getStats
  });
}

const __physCacheRegistry = new Map();

function getOrCreatePhysSolver(key, factoryFn) {
  if (__physCacheRegistry.has(key)) {
    const existing = __physCacheRegistry.get(key);
    // LRU touch
    __physCacheRegistry.delete(key);
    __physCacheRegistry.set(key, existing);
    return existing;
  }
  if (__physCacheRegistry.size >= MAX_PHYS_CACHE_ENTRIES) {
    const oldest = __physCacheRegistry.keys().next().value;
    if (oldest !== undefined) __physCacheRegistry.delete(oldest);
  }
  const solver = factoryFn();
  __physCacheRegistry.set(key, solver);
  return solver;
}

function getPhysicsCheckpointStats() {
  let totalCheckpoints = 0;
  let totalBytes = 0;
  __physCacheRegistry.forEach((solver) => {
    if (solver && typeof solver.getStats === "function") {
      const st = solver.getStats();
      totalCheckpoints += st.checkpointCount;
      totalBytes += st.totalBytes;
    }
  });
  return {
    solverVersion: PHYSICS_SOLVER_VERSION,
    checkpointInterval: PHYSICS_CHECKPOINT_INTERVAL,
    maxDurationSec: PHYSICS_MAX_DURATION_SEC,
    maxSteps: PHYSICS_MAX_STEPS,
    activeSolvers: __physCacheRegistry.size,
    totalCheckpoints,
    totalBytes,
    budgetBytes: PHYSICS_CACHE_BUDGET_BYTES
  };
}

function clearPhysicsCheckpointCache() {
  __physCacheRegistry.forEach((solver) => {
    if (solver && typeof solver.invalidate === "function") solver.invalidate("global_clear");
  });
  __physCacheRegistry.clear();
}

function makeSeededPrng(seedNum) {
  let s = (Number(seedNum) || 1337) >>> 0;
  if (s === 0) s = 1337;
  return function nextRand() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// 1. VERLET CHAIN SIMULATION (2D & 3D) — Checkpointed 0–180s (Zero ~1.5s Snap!)
// ---------------------------------------------------------------------------
function createDeterministicChain3D(opts = {}, defaultTimeSec = 0) {
  const id = String(opts.id || `chain3d_${opts.seed || 101}_${opts.segments || 8}_${opts.segmentLength || 0.14}`);
  const segments = Math.max(2, Math.min(32, Math.round(opts.segments ?? 8)));
  const segLen = Math.max(0.02, Number(opts.segmentLength ?? opts.length ?? 0.14));
  const stiffness = clamp(Number(opts.stiffness ?? 0.85), 0.1, 1.0);
  const damping = clamp(Number(opts.damping ?? 0.92), 0.5, 0.995);
  const iterations = Math.max(2, Math.min(12, Math.round(opts.iterations ?? 5)));
  const gArr = opts.gravity || [0, -9.8, 0];
  const gx = Number(gArr.x ?? gArr[0] ?? 0);
  const gy = Number(gArr.y ?? gArr[1] ?? -9.8);
  const gz = Number(gArr.z ?? gArr[2] ?? 0);
  const baseWind = opts.windForce || opts.wind || [0, 0, 0];
  const wxBase = Number(baseWind.x ?? baseWind[0] ?? 0);
  const wyBase = Number(baseWind.y ?? baseWind[1] ?? 0);
  const wzBase = Number(baseWind.z ?? baseWind[2] ?? 0);
  const windFreq = Number(opts.windFreq ?? 2.6);
  const windTurbulence = Number(opts.windTurbulence ?? 0.45);
  const seed = Number(opts.seed ?? 42);
  const hasFloor = opts.floorY !== undefined && opts.floorY !== null;
  const floorYVal = hasFloor ? Number(opts.floorY) : null;

  const initAnchor = opts.anchor || opts.origin || [0, 1.2, 0];
  const ax0 = Number(initAnchor.x ?? initAnchor[0] ?? 0);
  const ay0 = Number(initAnchor.y ?? initAnchor[1] ?? 1.2);
  const az0 = Number(initAnchor.z ?? initAnchor[2] ?? 0);

  const dir = opts.direction || [0, -1, 0];
  const dx0 = Number(dir.x ?? dir[0] ?? 0);
  const dy0 = Number(dir.y ?? dir[1] ?? -1);
  const dz0 = Number(dir.z ?? dir[2] ?? 0);

  const DT = PHYSICS_FIXED_DT;
  let currentNodes = [];

  function makeNode(x, y, z, px = x, py = y, pz = z) {
    return {
      x,
      y,
      z,
      px,
      py,
      pz,
      get 0() {
        return this.x;
      },
      get 1() {
        return this.y;
      },
      get 2() {
        return this.z;
      },
      get pos() {
        return [this.x, this.y, this.z];
      },
    };
  }

  function buildInitialNodes(ax, ay, az) {
    const nodes = [];
    for (let i = 0; i <= segments; i++) {
      const x = ax + dx0 * segLen * i;
      const y = ay + dy0 * segLen * i;
      const z = az + dz0 * segLen * i;
      nodes.push(makeNode(x, y, z));
    }
    return nodes;
  }

  function cloneNodes(nodes) {
    return nodes.map((n) => makeNode(n.x, n.y, n.z, n.px, n.py, n.pz));
  }

  function evalAnchorAt(stepIdx, targetAnchor, anchorFn) {
    if (typeof anchorFn === "function") {
      const p = anchorFn(stepIdx * DT);
      if (p) {
        return {
          x: Number(p.x ?? p[0] ?? ax0),
          y: Number(p.y ?? p[1] ?? ay0),
          z: Number(p.z ?? p[2] ?? az0),
        };
      }
    }
    if (targetAnchor && typeof targetAnchor === "object") {
      return {
        x: Number(targetAnchor.x ?? targetAnchor[0] ?? ax0),
        y: Number(targetAnchor.y ?? targetAnchor[1] ?? ay0),
        z: Number(targetAnchor.z ?? targetAnchor[2] ?? az0),
      };
    }
    return { x: ax0, y: ay0, z: az0 };
  }

  const baseConfigHash = hashPhysicsConfig(
    `chain3d|${id}|${segments}|${segLen}|${stiffness}|${damping}|${iterations}|${gx},${gy},${gz}|${wxBase},${wyBase},${wzBase}|${windFreq}|${windTurbulence}|${ax0},${ay0},${az0}|${dx0},${dy0},${dz0}`
  );
  const constraintsHash = hashPhysicsConfig(`floor:${hasFloor ? floorYVal : "none"}|iter:${iterations}|stiff:${stiffness}`);

  function getSolverForInputs(anchorInput, windOverride) {
    const wOver = windOverride || null;
    const wx0 = wOver ? Number(wOver.x ?? wOver[0] ?? wxBase) : wxBase;
    const wy0 = wOver ? Number(wOver.y ?? wOver[1] ?? wyBase) : wyBase;
    const wz0 = wOver ? Number(wOver.z ?? wOver[2] ?? wzBase) : wzBase;

    const hasFn = typeof opts.anchorFn === "function";
    const anchorStatic = evalAnchorAt(0, anchorInput, opts.anchorFn);
    const avx = (!hasFn && anchorInput && typeof anchorInput === "object" && anchorInput.vx) ? Number(anchorInput.vx) : 0;
    const avy = (!hasFn && anchorInput && typeof anchorInput === "object" && anchorInput.vy) ? Number(anchorInput.vy) : 0;
    const avz = (!hasFn && anchorInput && typeof anchorInput === "object" && anchorInput.vz) ? Number(anchorInput.vz) : 0;

    // For custom anchorFn closures, isolate solver per chain instance to prevent cross-closure cache aliasing
    const key = hasFn
      ? null
      : `chain3d|${baseConfigHash}|${anchorStatic.x.toFixed(4)},${anchorStatic.y.toFixed(4)},${anchorStatic.z.toFixed(4)}|v:${avx.toFixed(3)},${avy.toFixed(3)},${avz.toFixed(3)}|w:${wx0.toFixed(3)},${wy0.toFixed(3)},${wz0.toFixed(3)}`;

    const buildSolver = () => createCheckpointedPhysicsSolver({
      seed,
      configHash: `${baseConfigHash}_${hashPhysicsConfig(`${wx0},${wy0},${wz0}`)}`,
      initialStateId: hashPhysicsConfig(`${anchorStatic.x},${anchorStatic.y},${anchorStatic.z}|${avx},${avy},${avz}`),
      constraintsHash,
      fixedDt: DT,
      checkpointInterval: PHYSICS_CHECKPOINT_INTERVAL,
      maxSteps: PHYSICS_MAX_STEPS,
      createInitialState: () => buildInitialNodes(anchorStatic.x, anchorStatic.y, anchorStatic.z),
      cloneState: (nodes) => cloneNodes(nodes),
      estimateStateBytes: (nodes) => (nodes ? nodes.length * 64 + 128 : 512),
      stepOne: (nodes, step, dt) => {
        const stTime = step * dt;
        const anchorPos = hasFn
          ? evalAnchorAt(step, anchorInput, opts.anchorFn)
          : {
              x: anchorStatic.x + avx * stTime,
              y: anchorStatic.y + avy * stTime,
              z: anchorStatic.z + avz * stTime,
            };

        nodes[0].px = nodes[0].x;
        nodes[0].py = nodes[0].y;
        nodes[0].pz = nodes[0].z;
        nodes[0].x = anchorPos.x;
        nodes[0].y = anchorPos.y;
        nodes[0].z = anchorPos.z;

        for (let i = 1; i < nodes.length; i++) {
          const n = nodes[i];
          const vx = (n.x - n.px) * damping;
          const vy = (n.y - n.py) * damping;
          const vz = (n.z - n.pz) * damping;
          n.px = n.x;
          n.py = n.y;
          n.pz = n.z;

          const phase = stTime * windFreq + i * 0.55 + seed * 0.13;
          const gust = 1 + Math.sin(phase) * windTurbulence + Math.cos(phase * 1.7) * (windTurbulence * 0.5);
          const wWeight = i / segments;
          const axForce = gx + wx0 * gust * wWeight;
          const ayForce = gy + wy0 * gust * wWeight;
          const azForce = gz + wz0 * gust * wWeight;

          n.x += vx + axForce * dt * dt;
          n.y += vy + ayForce * dt * dt;
          n.z += vz + azForce * dt * dt;
        }

        for (let iter = 0; iter < iterations; iter++) {
          nodes[0].x = anchorPos.x;
          nodes[0].y = anchorPos.y;
          nodes[0].z = anchorPos.z;
          for (let i = 0; i < nodes.length - 1; i++) {
            const a = nodes[i];
            const b = nodes[i + 1];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dz = b.z - a.z;
            const dist = Math.hypot(dx, dy, dz) || 0.0001;
            const diff = ((dist - segLen) / dist) * stiffness;
            if (i === 0) {
              b.x -= dx * diff;
              b.y -= dy * diff;
              b.z -= dz * diff;
            } else {
              a.x += dx * diff * 0.5;
              a.y += dy * diff * 0.5;
              a.z += dz * diff * 0.5;
              b.x -= dx * diff * 0.5;
              b.y -= dy * diff * 0.5;
              b.z -= dz * diff * 0.5;
            }
            if (hasFloor && b.y < floorYVal) {
              b.y = floorYVal;
            }
          }
        }
      }
    });

    if (key) return getOrCreatePhysSolver(key, buildSolver);
    if (!fnSolverInstance) fnSolverInstance = buildSolver();
    return fnSolverInstance;
  }

  let fnSolverInstance = null;

  function solveToTime(tSec, anchorInput, windOverride) {
    const time = Math.max(0, Math.min(PHYSICS_MAX_DURATION_SEC, Number(tSec ?? defaultTimeSec) || 0));
    const solver = getSolverForInputs(anchorInput, windOverride);
    const res = solver.solveToTime(time);
    currentNodes = cloneNodes(res.state);
    return currentNodes;
  }

  solveToTime(defaultTimeSec, initAnchor, null);

  let attachedMeshes = null;

  return {
    id,
    get points() {
      return currentNodes;
    },
    getNodes() {
      return currentNodes;
    },
    getSolverStats() {
      return getSolverForInputs(initAnchor, null).getStats();
    },
    update(anchorOrTime, maybeTimeSec, windOverride) {
      let anchorArg = initAnchor;
      let timeArg = defaultTimeSec;
      if (typeof anchorOrTime === "number") {
        timeArg = anchorOrTime;
      } else if (anchorOrTime && typeof anchorOrTime === "object") {
        anchorArg = anchorOrTime;
        if (typeof maybeTimeSec === "number") timeArg = maybeTimeSec;
      }
      const pts = solveToTime(timeArg, anchorArg, windOverride);
      if (attachedMeshes && Array.isArray(attachedMeshes)) {
        for (let i = 0; i < attachedMeshes.length && i < pts.length; i++) {
          const m = attachedMeshes[i];
          if (m && m.position) {
            m.position.set(pts[i].x, pts[i].y, pts[i].z);
          }
        }
      }
      return pts;
    },
    attachToThree(parentGroupOrScene, meshOpts = {}) {
      const THREE = globalThis.THREE;
      if (!THREE || !parentGroupOrScene) return [];
      const radius = Number(meshOpts.radius ?? meshOpts.thickness ?? 0.035);
      const color = meshOpts.color ?? 0x38bdf8;
      const taper = Number(meshOpts.taper ?? 0.55);
      const group = new THREE.Group();
      const meshes = [];
      for (let i = 0; i < currentNodes.length; i++) {
        const u = i / Math.max(1, currentNodes.length - 1);
        const r = Math.max(0.005, radius * (1 - u * (1 - taper)));
        const geo = new THREE.SphereGeometry(r, 10, 8);
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: Number(meshOpts.roughness ?? 0.45),
          metalness: Number(meshOpts.metalness ?? 0.1),
        });
        const m = new THREE.Mesh(geo, mat);
        m.position.set(currentNodes[i].x, currentNodes[i].y, currentNodes[i].z);
        group.add(m);
        meshes.push(m);
      }
      parentGroupOrScene.add(group);
      attachedMeshes = meshes;
      return meshes;
    },
  };
}

function createDeterministicChain2D(opts = {}, defaultTimeSec = 0) {
  const g2 = opts.gravity || [0, 720];
  const w2 = opts.windForce || opts.wind || [95, 0];
  const anchor2 = opts.anchor || opts.origin || [540, 400];
  const inner3D = createDeterministicChain3D(
    {
      ...opts,
      segmentLength: Number(opts.segmentLength ?? opts.length ?? 26),
      gravity: [Number(g2.x ?? g2[0] ?? 0), Number(g2.y ?? g2[1] ?? 720), 0],
      windForce: [Number(w2.x ?? w2[0] ?? 95), Number(w2.y ?? w2[1] ?? 0), 0],
      anchor: [Number(anchor2.x ?? anchor2[0] ?? 540), Number(anchor2.y ?? anchor2[1] ?? 400), 0],
      direction: [0, 1, 0],
    },
    defaultTimeSec
  );

  return {
    id: inner3D.id,
    get points() {
      return inner3D.points;
    },
    getNodes() {
      return inner3D.getNodes();
    },
    getSolverStats() {
      return inner3D.getSolverStats();
    },
    update(anchorOrTime, maybeTimeSec, windOverride) {
      return inner3D.update(anchorOrTime, maybeTimeSec, windOverride);
    },
    draw(ctx, style = {}) {
      if (!ctx) return;
      const pts = inner3D.points;
      if (!pts || pts.length < 2) return;
      ctx.save();
      ctx.strokeStyle = style.color || opts.color || "#38bdf8";
      ctx.lineWidth = Number(style.width ?? opts.width ?? 6);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const xc = (pts[i].x + pts[i + 1].x) * 0.5;
        const yc = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();

      if (style.drawNodes) {
        ctx.fillStyle = style.nodeColor || style.color || "#f8fafc";
        const r = Number(style.nodeRadius ?? 4);
        for (let i = 0; i < pts.length; i++) {
          ctx.beginPath();
          ctx.arc(pts[i].x, pts[i].y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    },
  };
}

// ---------------------------------------------------------------------------
// 2. LIGHTWEIGHT RIGID-BODY WORLD (2D & 3D) — Checkpointed 0–180s (Zero ~40s Freeze!)
// ---------------------------------------------------------------------------
function createDeterministicWorld3D(opts = {}, defaultTimeSec = 0) {
  const seed = Number(opts.seed ?? 2026);
  const gArr = opts.gravity || [0, -9.8, 0];
  const gx = Number(gArr.x ?? gArr[0] ?? 0);
  const gy = Number(gArr.y ?? gArr[1] ?? -9.8);
  const gz = Number(gArr.z ?? gArr[2] ?? 0);
  const floorY = Number(opts.floorY ?? 0);
  const defaultRestitution = clamp(Number(opts.restitution ?? 0.58), 0, 0.98);
  const defaultFriction = clamp(Number(opts.friction ?? 0.88), 0.1, 0.999);
  const boundsX = opts.boundsX || [-6, 6];
  const boundsZ = opts.boundsZ || [-6, 6];

  const bodySpecs = [];
  let simulatedBodies = [];
  let cachedSolver = null;
  let cachedBodiesSignature = "";

  function addBody(spec = {}) {
    const idx = bodySpecs.length;
    const pos = spec.pos || spec.position || [0, 2 + idx * 0.5, 0];
    const vel = spec.vel || spec.velocity || [0, 0, 0];
    const rot = spec.rot || spec.rotation || [0, 0, 0];
    const angVel = spec.angVel || [0.8, 1.2, 0.5];
    const b = {
      id: spec.id || `body_${idx}`,
      shape: spec.shape || "sphere",
      radius: Math.max(0.04, Number(spec.radius ?? (spec.size ? Number(spec.size) * 0.5 : 0.25))),
      size: spec.size || [0.4, 0.4, 0.4],
      mass: Math.max(0.05, Number(spec.mass ?? 1.0)),
      restitution: clamp(Number(spec.restitution ?? defaultRestitution), 0, 0.98),
      friction: clamp(Number(spec.friction ?? defaultFriction), 0.1, 0.999),
      spawnTime: Math.max(0, Number(spec.spawnTime ?? 0)),
      x0: Number(pos.x ?? pos[0] ?? 0),
      y0: Number(pos.y ?? pos[1] ?? 2),
      z0: Number(pos.z ?? pos[2] ?? 0),
      vx0: Number(vel.x ?? vel[0] ?? 0),
      vy0: Number(vel.y ?? vel[1] ?? 0),
      vz0: Number(vel.z ?? vel[2] ?? 0),
      rx0: Number(rot.x ?? rot[0] ?? 0),
      ry0: Number(rot.y ?? rot[1] ?? 0),
      rz0: Number(rot.z ?? rot[2] ?? 0),
      avx0: Number(angVel.x ?? angVel[0] ?? 0.8),
      avy0: Number(angVel.y ?? angVel[1] ?? 1.1),
      avz0: Number(angVel.z ?? angVel[2] ?? 0.5),
      color: spec.color || "#f59e0b",
      mesh: spec.mesh || null,
      x: Number(pos.x ?? pos[0] ?? 0),
      y: Number(pos.y ?? pos[1] ?? 2),
      z: Number(pos.z ?? pos[2] ?? 0),
      vx: Number(vel.x ?? vel[0] ?? 0),
      vy: Number(vel.y ?? vel[1] ?? 0),
      vz: Number(vel.z ?? vel[2] ?? 0),
      rx: Number(rot.x ?? rot[0] ?? 0),
      ry: Number(rot.y ?? rot[1] ?? 0),
      rz: Number(rot.z ?? rot[2] ?? 0),
      pos: [Number(pos.x ?? pos[0] ?? 0), Number(pos.y ?? pos[1] ?? 2), Number(pos.z ?? pos[2] ?? 0)],
      vel: [Number(vel.x ?? vel[0] ?? 0), Number(vel.y ?? vel[1] ?? 0), Number(vel.z ?? vel[2] ?? 0)],
      rot: [Number(rot.x ?? rot[0] ?? 0), Number(rot.y ?? rot[1] ?? 0), Number(rot.z ?? rot[2] ?? 0)],
      bounces: 0,
      active: true,
    };
    bodySpecs.push(b);
    // Invalidate solver cache when bodies mutate
    cachedSolver = null;
    cachedBodiesSignature = "";
    return b;
  }

  if (Array.isArray(opts.bodies)) {
    opts.bodies.forEach((b) => addBody(b));
  }

  function cloneWorld3DState(arr) {
    return arr.map((s) => ({
      id: s.id,
      shape: s.shape,
      radius: s.radius,
      size: s.size,
      mass: s.mass,
      restitution: s.restitution,
      friction: s.friction,
      spawnTime: s.spawnTime,
      color: s.color,
      x: s.x,
      y: s.y,
      z: s.z,
      vx: s.vx,
      vy: s.vy,
      vz: s.vz,
      rx: s.rx,
      ry: s.ry,
      rz: s.rz,
      avx: s.avx,
      avy: s.avy,
      avz: s.avz,
      pos: [s.x, s.y, s.z],
      vel: [s.vx, s.vy, s.vz],
      rot: [s.rx, s.ry, s.rz],
      bounces: s.bounces,
      active: s.active,
    }));
  }

  function getWorldSolver() {
    const bodySig = hashPhysicsConfig(
      bodySpecs.map((s) => `${s.id}:${s.radius}:${s.mass}:${s.restitution}:${s.friction}:${s.spawnTime}:${s.x0},${s.y0},${s.z0},${s.vx0},${s.vy0},${s.vz0},${s.rx0},${s.ry0},${s.rz0},${s.avx0},${s.avy0},${s.avz0}`).join(";")
    );
    if (cachedSolver && cachedBodiesSignature === bodySig) {
      return cachedSolver;
    }
    const cfgHash = hashPhysicsConfig(`world3d|${seed}|${gx},${gy},${gz}|${floorY}|${boundsX[0]},${boundsX[1]}|${boundsZ[0]},${boundsZ[1]}`);
    const key = `world3d|${cfgHash}|${bodySig}`;
    cachedBodiesSignature = bodySig;
    cachedSolver = getOrCreatePhysSolver(key, () => createCheckpointedPhysicsSolver({
      seed,
      configHash: cfgHash,
      initialStateId: bodySig,
      constraintsHash: hashPhysicsConfig(`floor:${floorY}|bx:${boundsX}|bz:${boundsZ}`),
      fixedDt: PHYSICS_FIXED_DT,
      checkpointInterval: PHYSICS_CHECKPOINT_INTERVAL,
      maxSteps: PHYSICS_MAX_STEPS,
      createInitialState: () => bodySpecs.map((s) => ({
        id: s.id,
        shape: s.shape,
        radius: s.radius,
        size: s.size,
        mass: s.mass,
        restitution: s.restitution,
        friction: s.friction,
        spawnTime: s.spawnTime,
        color: s.color,
        x: s.x0,
        y: s.y0,
        z: s.z0,
        vx: s.vx0,
        vy: s.vy0,
        vz: s.vz0,
        rx: s.rx0,
        ry: s.ry0,
        rz: s.rz0,
        avx: s.avx0,
        avy: s.avy0,
        avz: s.avz0,
        pos: [s.x0, s.y0, s.z0],
        vel: [s.vx0, s.vy0, s.vz0],
        rot: [s.rx0, s.ry0, s.rz0],
        bounces: 0,
        active: s.spawnTime <= 0,
      })),
      cloneState: cloneWorld3DState,
      estimateStateBytes: (st) => (st ? st.length * 192 + 256 : 512),
      stepOne: (state, step, DT) => {
        const simT = step * DT;
        for (let i = 0; i < state.length; i++) {
          const b = state[i];
          if (simT < b.spawnTime) {
            b.active = false;
            continue;
          }
          b.active = true;
          b.vx += gx * DT;
          b.vy += gy * DT;
          b.vz += gz * DT;

          b.x += b.vx * DT;
          b.y += b.vy * DT;
          b.z += b.vz * DT;

          b.rx += b.avx * DT;
          b.ry += b.avy * DT;
          b.rz += b.avz * DT;

          const minY = floorY + b.radius;
          if (b.y < minY) {
            b.y = minY;
            if (b.vy < 0) {
              b.vy = -b.vy * b.restitution;
              b.vx *= b.friction;
              b.vz *= b.friction;
              b.avx *= b.friction;
              b.avy *= b.friction;
              b.avz *= b.friction;
              b.bounces++;
              if (Math.abs(b.vy) < 0.08) b.vy = 0;
            }
          }

          if (b.x - b.radius < boundsX[0]) {
            b.x = boundsX[0] + b.radius;
            b.vx = Math.abs(b.vx) * b.restitution;
          } else if (b.x + b.radius > boundsX[1]) {
            b.x = boundsX[1] - b.radius;
            b.vx = -Math.abs(b.vx) * b.restitution;
          }

          if (b.z - b.radius < boundsZ[0]) {
            b.z = boundsZ[0] + b.radius;
            b.vz = Math.abs(b.vz) * b.restitution;
          } else if (b.z + b.radius > boundsZ[1]) {
            b.z = boundsZ[1] - b.radius;
            b.vz = -Math.abs(b.vz) * b.restitution;
          }
        }

        for (let i = 0; i < state.length; i++) {
          const a = state[i];
          if (!a.active) continue;
          for (let j = i + 1; j < state.length; j++) {
            const b = state[j];
            if (!b.active) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dz = b.z - a.z;
            const minDist = a.radius + b.radius;
            const distSq = dx * dx + dy * dy + dz * dz;
            if (distSq > 0.000001 && distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const ny = dy / dist;
              const nz = dz / dist;
              const overlap = minDist - dist;
              const totalMass = a.mass + b.mass;
              const ratioA = b.mass / totalMass;
              const ratioB = a.mass / totalMass;

              a.x -= nx * overlap * ratioA;
              a.y -= ny * overlap * ratioA;
              a.z -= nz * overlap * ratioA;
              b.x += nx * overlap * ratioB;
              b.y += ny * overlap * ratioB;
              b.z += nz * overlap * ratioB;

              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const rvz = b.vz - a.vz;
              const velAlongNormal = rvx * nx + rvy * ny + rvz * nz;
              if (velAlongNormal < 0) {
                const e = Math.min(a.restitution, b.restitution);
                const jImpulse = (-(1 + e) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
                const ix = jImpulse * nx;
                const iy = jImpulse * ny;
                const iz = jImpulse * nz;
                a.vx -= ix / a.mass;
                a.vy -= iy / a.mass;
                a.vz -= iz / a.mass;
                b.vx += ix / b.mass;
                b.vy += iy / b.mass;
                b.vz += iz / b.mass;
              }
            }
          }
        }
      }
    }));
    return cachedSolver;
  }

  function stepTo(timeOrFrame, fpsHint = 30) {
    let targetSec = Number(timeOrFrame ?? defaultTimeSec) || 0;
    if (opts.useFrames && targetSec > 10) {
      targetSec = targetSec / Math.max(1, fpsHint);
    }
    targetSec = Math.max(0, Math.min(PHYSICS_MAX_DURATION_SEC, targetSec));

    const solver = getWorldSolver();
    const res = solver.solveToTime(targetSec);
    const state = res.state;

    for (let i = 0; i < state.length; i++) {
      const st = state[i];
      st.active = targetSec >= st.spawnTime;
      st.pos = [st.x, st.y, st.z];
      st.vel = [st.vx, st.vy, st.vz];
      st.rot = [st.rx, st.ry, st.rz];
      const orig = bodySpecs[i];
      orig.x = st.x;
      orig.y = st.y;
      orig.z = st.z;
      orig.vx = st.vx;
      orig.vy = st.vy;
      orig.vz = st.vz;
      orig.rx = st.rx;
      orig.ry = st.ry;
      orig.rz = st.rz;
      orig.pos = st.pos;
      orig.vel = st.vel;
      orig.rot = st.rot;
      orig.bounces = st.bounces;
      orig.active = st.active;
      if (orig.mesh && orig.mesh.position) {
        orig.mesh.visible = st.active;
        orig.mesh.position.set(st.x, st.y, st.z);
        if (orig.mesh.rotation) {
          orig.mesh.rotation.set(st.rx, st.ry, st.rz);
        }
      }
    }

    simulatedBodies = state;
    return simulatedBodies;
  }

  if (bodySpecs.length > 0) {
    stepTo(defaultTimeSec);
  }

  return {
    seed,
    addBody,
    stepTo,
    update: stepTo,
    getSolverStats() {
      return getWorldSolver().getStats();
    },
    getBodies() {
      return simulatedBodies.length ? simulatedBodies : bodySpecs;
    },
    get bodies() {
      return simulatedBodies.length ? simulatedBodies : bodySpecs;
    },
  };
}

function createDeterministicWorld2D(opts = {}, defaultTimeSec = 0) {
  const g2 = opts.gravity || [0, 980];
  const floorY = Number(opts.floorY ?? 1550);
  const boundsX = opts.boundsX || [40, 1040];
  const specs2D = [];
  const seed = Number(opts.seed ?? 404);
  const seedRand = makeSeededPrng(seed);
  const restitutionDefault = clamp(Number(opts.restitution ?? 0.62), 0, 0.96);
  const frictionDefault = clamp(Number(opts.friction ?? 0.88), 0.1, 0.999);
  const gx = Number(g2.x ?? g2[0] ?? 0);
  const gy = Number(g2.y ?? g2[1] ?? 980);

  let cachedSolver = null;
  let cachedSig = "";

  function addBody(spec = {}) {
    const idx = specs2D.length;
    const r = Math.max(6, Number(spec.radius ?? spec.r ?? 24));
    const b = {
      id: spec.id || `b2d_${idx}`,
      shape: spec.shape || "circle",
      radius: r,
      w: Number(spec.w ?? r * 2),
      h: Number(spec.h ?? r * 2),
      x0: Number(spec.x ?? (spec.pos ? spec.pos[0] : 540 + (seedRand() - 0.5) * 180)),
      y0: Number(spec.y ?? (spec.pos ? spec.pos[1] : 200 - idx * 60)),
      vx0: Number(spec.vx ?? (spec.vel ? spec.vel[0] : (seedRand() - 0.5) * 160)),
      vy0: Number(spec.vy ?? (spec.vel ? spec.vel[1] : 0)),
      angle0: Number(spec.angle ?? 0),
      angVel0: Number(spec.angVel ?? (seedRand() - 0.5) * 3.5),
      mass: Math.max(0.1, Number(spec.mass ?? 1)),
      restitution: clamp(Number(spec.restitution ?? restitutionDefault), 0, 0.96),
      friction: clamp(Number(spec.friction ?? frictionDefault), 0.1, 0.999),
      spawnTime: Math.max(0, Number(spec.spawnTime ?? 0)),
      color: spec.color || "#f59e0b",
      label: spec.label || "",
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      bounces: 0,
      active: true,
    };
    b.x = b.x0;
    b.y = b.y0;
    specs2D.push(b);
    cachedSolver = null;
    cachedSig = "";
    return b;
  }

  if (Array.isArray(opts.bodies)) {
    opts.bodies.forEach((b) => addBody(b));
  }

  let current2D = [];

  function cloneWorld2DState(arr) {
    return arr.map((s) => ({
      id: s.id,
      shape: s.shape,
      radius: s.radius,
      w: s.w,
      h: s.h,
      mass: s.mass,
      restitution: s.restitution,
      friction: s.friction,
      spawnTime: s.spawnTime,
      color: s.color,
      label: s.label,
      x: s.x,
      y: s.y,
      vx: s.vx,
      vy: s.vy,
      angle: s.angle,
      angVel: s.angVel,
      bounces: s.bounces,
      active: s.active,
    }));
  }

  function getWorld2DSolver() {
    const bodySig = hashPhysicsConfig(
      specs2D.map((s) => `${s.id}:${s.radius}:${s.mass}:${s.restitution}:${s.friction}:${s.spawnTime}:${s.x0},${s.y0},${s.vx0},${s.vy0},${s.angle0},${s.angVel0}`).join(";")
    );
    if (cachedSolver && cachedSig === bodySig) return cachedSolver;
    const cfgHash = hashPhysicsConfig(`world2d|${seed}|${gx},${gy}|${floorY}|${boundsX[0]},${boundsX[1]}`);
    const key = `world2d|${cfgHash}|${bodySig}`;
    cachedSig = bodySig;
    cachedSolver = getOrCreatePhysSolver(key, () => createCheckpointedPhysicsSolver({
      seed,
      configHash: cfgHash,
      initialStateId: bodySig,
      constraintsHash: hashPhysicsConfig(`floor2d:${floorY}|bx:${boundsX}`),
      fixedDt: PHYSICS_FIXED_DT,
      checkpointInterval: PHYSICS_CHECKPOINT_INTERVAL,
      maxSteps: PHYSICS_MAX_STEPS,
      createInitialState: () => specs2D.map((s) => ({
        id: s.id,
        shape: s.shape,
        radius: s.radius,
        w: s.w,
        h: s.h,
        mass: s.mass,
        restitution: s.restitution,
        friction: s.friction,
        spawnTime: s.spawnTime,
        color: s.color,
        label: s.label,
        x: s.x0,
        y: s.y0,
        vx: s.vx0,
        vy: s.vy0,
        angle: s.angle0,
        angVel: s.angVel0,
        bounces: 0,
        active: s.spawnTime <= 0,
      })),
      cloneState: cloneWorld2DState,
      estimateStateBytes: (st) => (st ? st.length * 144 + 256 : 512),
      stepOne: (st, step, DT) => {
        const simT = step * DT;
        for (let i = 0; i < st.length; i++) {
          const b = st[i];
          if (simT < b.spawnTime) {
            b.active = false;
            continue;
          }
          b.active = true;
          b.vx += gx * DT;
          b.vy += gy * DT;
          b.x += b.vx * DT;
          b.y += b.vy * DT;
          b.angle += b.angVel * DT;

          if (b.y + b.radius > floorY) {
            b.y = floorY - b.radius;
            if (b.vy > 0) {
              b.vy = -b.vy * b.restitution;
              b.vx *= b.friction;
              b.angVel *= b.friction;
              b.bounces++;
              if (Math.abs(b.vy) < 12) b.vy = 0;
            }
          }
          if (b.x - b.radius < boundsX[0]) {
            b.x = boundsX[0] + b.radius;
            b.vx = Math.abs(b.vx) * b.restitution;
          } else if (b.x + b.radius > boundsX[1]) {
            b.x = boundsX[1] - b.radius;
            b.vx = -Math.abs(b.vx) * b.restitution;
          }
        }

        for (let i = 0; i < st.length; i++) {
          const a = st[i];
          if (!a.active) continue;
          for (let j = i + 1; j < st.length; j++) {
            const b = st[j];
            if (!b.active) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.radius + b.radius;
            const dSq = dx * dx + dy * dy;
            if (dSq > 0.0001 && dSq < minDist * minDist) {
              const d = Math.sqrt(dSq);
              const nx = dx / d;
              const ny = dy / d;
              const overlap = minDist - d;
              a.x -= nx * overlap * 0.5;
              a.y -= ny * overlap * 0.5;
              b.x += nx * overlap * 0.5;
              b.y += ny * overlap * 0.5;
              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const vn = rvx * nx + rvy * ny;
              if (vn < 0) {
                const e = Math.min(a.restitution, b.restitution);
                const imp = (-(1 + e) * vn) / (1 / a.mass + 1 / b.mass);
                a.vx -= (imp * nx) / a.mass;
                a.vy -= (imp * ny) / a.mass;
                b.vx += (imp * nx) / b.mass;
                b.vy += (imp * ny) / b.mass;
              }
            }
          }
        }
      }
    }));
    return cachedSolver;
  }

  function stepTo(tSec = defaultTimeSec) {
    const targetSec = Math.max(0, Math.min(PHYSICS_MAX_DURATION_SEC, Number(tSec ?? defaultTimeSec) || 0));
    const solver = getWorld2DSolver();
    const res = solver.solveToTime(targetSec);
    const st = res.state;
    for (let i = 0; i < st.length; i++) {
      st[i].active = targetSec >= st[i].spawnTime;
    }
    current2D = st;
    return current2D;
  }

  if (specs2D.length > 0) {
    stepTo(defaultTimeSec);
  }

  return {
    addBody,
    stepTo,
    update: stepTo,
    getSolverStats() {
      return getWorld2DSolver().getStats();
    },
    getBodies() {
      return current2D.length ? current2D : specs2D;
    },
    get bodies() {
      return current2D.length ? current2D : specs2D;
    },
    draw(ctx) {
      if (!ctx) return;
      const list = current2D.length ? current2D : specs2D;
      ctx.save();
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (!b.active) continue;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        ctx.fillStyle = b.color || "#f59e0b";
        if (b.shape === "box" || b.shape === "card") {
          const w = b.w || b.radius * 2;
          const h = b.h || b.radius * 2;
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") {
            ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 8);
          } else {
            ctx.rect(-w * 0.5, -h * 0.5, w, h);
          }
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    },
  };
}

// ---------------------------------------------------------------------------
// 3. VOLUME-PRESERVING SQUASH-STRETCH & JELLY DEFORMER
// ---------------------------------------------------------------------------
function applySquashStretch3D(meshOrTarget, amount = 0, axis = "y") {
  const clampedAmt = clamp(Number(amount) || 0, -0.65, 1.4);
  const mainScale = Math.max(0.25, 1 + clampedAmt);
  // Volume preservation: mainScale * perpScale * perpScale = 1  => perpScale = 1 / sqrt(mainScale)
  const perpScale = 1 / Math.sqrt(mainScale);

  const ax = String(axis || "y").toLowerCase();
  const sx = ax === "x" ? mainScale : perpScale;
  const sy = ax === "y" ? mainScale : perpScale;
  const sz = ax === "z" ? mainScale : perpScale;

  const target = meshOrTarget && (meshOrTarget.group || meshOrTarget.mesh || meshOrTarget.root || meshOrTarget);
  if (target && target.scale && typeof target.scale.set === "function") {
    const baseScale = Number(target.__baseUniformScale ?? 1);
    target.scale.set(sx * baseScale, sy * baseScale, sz * baseScale);
  }
  return { x: sx, y: sy, z: sz, mainScale, perpScale };
}

function makePhysics3DApi(tSec = 0) {
  return {
    createChain: (opts = {}) => createDeterministicChain3D(opts, tSec),
    world: (opts = {}) => createDeterministicWorld3D(opts, tSec),
    squashStretch: (meshOrActor, amount = 0, axis = "y") => applySquashStretch3D(meshOrActor, amount, axis),
    jellyPulse: (meshOrActor, tLocal, opts = {}) => {
      const freq = Number(opts.freq ?? 11);
      const decay = Number(opts.decay ?? 4.5);
      const amp = Number(opts.amp ?? 0.32);
      const dt = Math.max(0, Number(tLocal) || 0);
      const val = Math.sin(dt * freq) * Math.exp(-dt * decay) * amp;
      return applySquashStretch3D(meshOrActor, val, opts.axis || "y");
    },
    followSpring: (fromPos, toPos, dtOrU, opts = {}) => {
      const a = Array.isArray(fromPos) ? fromPos : [0, 0, 0];
      const b = Array.isArray(toPos) ? toPos : [0, 0, 0];
      const u = clamp(Number(dtOrU !== undefined ? dtOrU : tSec), 0, 1);
      const stiffness = Number(opts.stiffness ?? 8.5);
      const damping = Number(opts.damping ?? 0.68);
      const k = 1 - Math.exp(-stiffness * u) * Math.cos(Math.sqrt(Math.max(0.1, stiffness * 1.6)) * u * (1.25 - damping));
      return [
        a[0] + (b[0] - a[0]) * k,
        a[1] + (b[1] - a[1]) * k,
        a[2] + (b[2] - a[2]) * k
      ];
    },
    orbit: (center, radius = 2.0, speed = 1.0, opts = {}) => {
      const c = Array.isArray(center) ? center : [0, 0, 0];
      const phase = Number(opts.phase ?? 0);
      const tilt = Number(opts.tilt ?? 0);
      const time = Number(opts.t !== undefined ? opts.t : tSec);
      const ang = time * speed + phase;
      const ox = Math.cos(ang) * radius;
      const oz = Math.sin(ang) * radius;
      const oy = Math.sin(ang) * Math.sin(tilt) * radius;
      return [c[0] + ox, c[1] + oy, c[2] + oz];
    },
    gravityArc: (startPos, velocity, timeVal, gravity = 9.8) => {
      const s = Array.isArray(startPos) ? startPos : [0, 0, 0];
      const v = Array.isArray(velocity) ? velocity : [0, 5, 0];
      const dt = Math.max(0, Number(timeVal !== undefined ? timeVal : tSec) || 0);
      return [
        s[0] + v[0] * dt,
        s[1] + v[1] * dt - 0.5 * gravity * dt * dt,
        s[2] + v[2] * dt
      ];
    },
    turbulence: (seedOrIndex = 1, amp = 0.15, freq = 1.8) => {
      const s = Number(seedOrIndex) || 1;
      const tt = tSec * freq + s * 1.73;
      return [
        (Math.sin(tt * 1.1) + Math.cos(tt * 2.3) * 0.5) * amp,
        (Math.cos(tt * 1.3 + 0.8) + Math.sin(tt * 2.7) * 0.5) * amp,
        (Math.sin(tt * 0.9 + 1.9) + Math.cos(tt * 2.1) * 0.5) * amp
      ];
    },
    jiggle: (meshOrActor, tLocal, opts = {}) => {
      const freq = Number(opts.freq ?? 12);
      const decay = Number(opts.decay ?? 4.2);
      const amp = Number(opts.amp ?? 0.25);
      const dt = Math.max(0, Number(tLocal !== undefined ? tLocal : tSec) || 0);
      const val = Math.sin(dt * freq) * Math.exp(-dt * decay) * amp;
      return applySquashStretch3D(meshOrActor, val, opts.axis || "y");
    },
  };
}

function makePhysics2DApi(tSec = 0) {
  return {
    createChain: (opts = {}) => createDeterministicChain2D(opts, tSec),
    chain: (opts = {}) => createDeterministicChain2D(opts, tSec),
    world: (opts = {}) => createDeterministicWorld2D(opts, tSec),
    squashStretch: (amount = 0, axis = "y") => {
      const s = applySquashStretch3D(null, amount, axis);
      return { scaleX: s.x, scaleY: s.y };
    },
    bounceY: (timeVal, opts = {}) => {
      const dt = Math.max(0, Number(timeVal !== undefined ? timeVal : tSec) || 0);
      const h0 = Math.max(1, Number(opts.height ?? 200));
      const g = Math.max(10, Number(opts.gravity ?? 1400));
      const e = clamp(Number(opts.restitution ?? 0.65), 0.05, 0.95);
      const tFirst = Math.sqrt((2 * h0) / g);
      if (dt <= tFirst) {
        const y = Math.max(0, h0 - 0.5 * g * dt * dt);
        return { y, vy: -g * dt, bounceCount: 0, impact: dt > tFirst - 0.03 };
      }
      let rem = dt - tFirst;
      let vBounce = Math.sqrt(2 * g * h0) * e;
      let bounces = 1;
      while (bounces < 12 && vBounce > 18) {
        const tArc = (2 * vBounce) / g;
        if (rem <= tArc) {
          const y = Math.max(0, vBounce * rem - 0.5 * g * rem * rem);
          const vy = vBounce - g * rem;
          return { y, vy, bounceCount: bounces, impact: rem < 0.03 || rem > tArc - 0.03 };
        }
        rem -= tArc;
        vBounce *= e;
        bounces++;
      }
      return { y: 0, vy: 0, bounceCount: bounces, impact: false };
    },
    pendulum: (timeVal, opts = {}) => {
      const dt = Math.max(0, Number(timeVal !== undefined ? timeVal : tSec) || 0);
      const amp = Number(opts.amplitude ?? 0.55);
      const freq = Number(opts.freq ?? 2.6);
      const damping = Number(opts.damping ?? 0.12);
      const len = Number(opts.length ?? 180);
      const angle = amp * Math.exp(-damping * dt) * Math.cos(freq * dt);
      return { angle, x: Math.sin(angle) * len, y: Math.cos(angle) * len };
    },
    projectile: (timeVal, opts = {}) => {
      const dt = Math.max(0, Number(timeVal !== undefined ? timeVal : tSec) || 0);
      const vx = Number(opts.vx ?? 220);
      const vy = Number(opts.vy ?? -460);
      const g = Number(opts.gravity ?? 980);
      return { x: vx * dt, y: vy * dt + 0.5 * g * dt * dt, vx, vy: vy + g * dt };
    },
    spring1D: (timeVal, opts = {}) => {
      const dt = Math.max(0, Number(timeVal !== undefined ? timeVal : tSec) || 0);
      const from = Number(opts.from ?? 0);
      const to = Number(opts.to ?? 1);
      const stiffness = Number(opts.stiffness ?? 120);
      const damping = Number(opts.damping ?? 12);
      const omega = Math.sqrt(Math.max(1, stiffness));
      const zeta = damping / (2 * omega);
      let progress;
      if (zeta < 1) {
        const wd = omega * Math.sqrt(1 - zeta * zeta);
        progress = 1 - Math.exp(-zeta * omega * dt) * (Math.cos(wd * dt) + (zeta * omega / wd) * Math.sin(wd * dt));
      } else {
        progress = 1 - Math.exp(-omega * dt) * (1 + omega * dt);
      }
      return from + (to - from) * progress;
    },
    waveField: (xNorm, timeVal, opts = {}) => {
      const tt = Number(timeVal !== undefined ? timeVal : tSec) || 0;
      const amp = Number(opts.amplitude ?? 24);
      const freq = Number(opts.freq ?? 4.0);
      const speed = Number(opts.speed ?? 3.0);
      return Math.sin(xNorm * freq + tt * speed) * amp * 0.65 + Math.cos(xNorm * freq * 1.7 - tt * speed * 0.7) * amp * 0.35;
    },
  };
}
