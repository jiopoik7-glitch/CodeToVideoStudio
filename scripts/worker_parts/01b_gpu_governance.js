// =======================================================
// CODETOVIDEO STUDIO v11.5.0 — PHASE 4 GPU GOVERNANCE
// - PreviewQualityProfile (REFERENCE vs FAST_PLAYBACK)
// - SceneResourceTracker (Ownership: owned | shared | cached | borrowed)
// - LightRigPool (Reusable light pool with active cap & disposal guard)
// - WebGLContextArbiter (Strict <= 2 active WebGL contexts governance)
// =======================================================

const STUDIO_PREVIEW_PROFILES = Object.freeze({
  REFERENCE: "REFERENCE",
  FAST_PLAYBACK: "FAST_PLAYBACK"
});

let __activePreviewQualityProfile = STUDIO_PREVIEW_PROFILES.REFERENCE;

function normalizePreviewQualityProfile(profile) {
  const s = String(profile || "").trim().toUpperCase();
  if (s === STUDIO_PREVIEW_PROFILES.FAST_PLAYBACK || s === "FAST") {
    return STUDIO_PREVIEW_PROFILES.FAST_PLAYBACK;
  }
  return STUDIO_PREVIEW_PROFILES.REFERENCE;
}

function setPreviewQualityProfile(profile) {
  const next = normalizePreviewQualityProfile(profile);
  const changed = next !== __activePreviewQualityProfile;
  __activePreviewQualityProfile = next;
  return { profile: __activePreviewQualityProfile, changed };
}

function getPreviewQualityProfile() {
  return __activePreviewQualityProfile;
}

function isFastPlaybackActive(isExportMode) {
  if (isExportMode) return false;
  return __activePreviewQualityProfile === STUDIO_PREVIEW_PROFILES.FAST_PLAYBACK;
}

// =======================================================
// 1. SceneResourceTracker (Centralized GPU Ownership Registry)
// =======================================================

function disposeThreeShadowResources(obj) {
  if (!obj) return false;
  let disposedAny = false;
  const shadow = obj.shadow;
  if (shadow) {
    if (shadow.map && typeof shadow.map.dispose === "function") {
      try { shadow.map.dispose(); disposedAny = true; } catch (_) {}
      shadow.map = null;
    }
    if (shadow.mapPass && typeof shadow.mapPass.dispose === "function") {
      try { shadow.mapPass.dispose(); disposedAny = true; } catch (_) {}
      shadow.mapPass = null;
    }
  }
  return disposedAny;
}

function safeDisposeGpuObject(res, customDisposeFn) {
  if (!res && typeof customDisposeFn !== "function") return;
  if (typeof customDisposeFn === "function") {
    try { customDisposeFn(res); } catch (_) {}
    return;
  }
  if (!res) return;
  try {
    if (res.shadow) disposeThreeShadowResources(res);
    if (typeof res.dispose === "function") {
      res.dispose();
    }
    if (typeof res === "object") {
      res.__disposed = true;
    }
  } catch (_) {}
}

function createSceneResourceTracker() {
  const VALID_OWNERSHIPS = new Set(["owned", "shared", "cached", "borrowed"]);
  let seq = 0;
  const entries = new Map(); // id -> entry
  const ownerIndex = new Map(); // ownerId -> Set<id>
  const resourceToIds = new WeakMap(); // object -> Set<id>
  const cacheInvalidators = new Map(); // name -> fn
  let disposedCount = 0;
  let doubleDisposePrevented = 0;
  let cacheInvalidationCount = 0;

  function indexOwner(ownerId, id) {
    let set = ownerIndex.get(ownerId);
    if (!set) {
      set = new Set();
      ownerIndex.set(ownerId, set);
    }
    set.add(id);
  }

  function unindexOwner(ownerId, id) {
    const set = ownerIndex.get(ownerId);
    if (!set) return;
    set.delete(id);
    if (set.size === 0) ownerIndex.delete(ownerId);
  }

  function register(resource, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const ownership = VALID_OWNERSHIPS.has(o.ownership) ? o.ownership : "owned";
    const ownerId = String(o.ownerId || "default");
    const kind = String(o.kind || "generic");
    const disposeFn = typeof o.disposeFn === "function" ? o.disposeFn : null;

    // Deduplicate same resource for shared/cached or identical (resource, ownerId)
    if (resource && typeof resource === "object") {
      const existingIds = resourceToIds.get(resource);
      if (existingIds) {
        for (const eid of existingIds) {
          const ex = entries.get(eid);
          if (!ex || ex.disposed) continue;
          if (ownership === "shared" && ex.ownership === "shared") {
            ex.refCount += 1;
            ex.holders.add(ownerId);
            indexOwner(ownerId, eid);
            return eid;
          }
          if (ex.ownerId === ownerId && ex.ownership === ownership) {
            return eid;
          }
        }
      }
    }

    const id = `gpu_res_${++seq}`;
    const entry = {
      id,
      ownerId,
      kind,
      ownership,
      resource,
      refCount: 1,
      holders: new Set([ownerId]),
      disposeFn,
      disposed: false,
      createdAtSeq: seq
    };
    entries.set(id, entry);
    indexOwner(ownerId, id);

    if (resource && typeof resource === "object") {
      let idSet = resourceToIds.get(resource);
      if (!idSet) {
        idSet = new Set();
        resourceToIds.set(resource, idSet);
      }
      idSet.add(id);
    }
    return id;
  }

  function retain(id, holderOwnerId) {
    const entry = entries.get(id);
    if (!entry || entry.disposed) return false;
    entry.refCount += 1;
    if (holderOwnerId) {
      const hid = String(holderOwnerId);
      entry.holders.add(hid);
      indexOwner(hid, id);
    }
    return true;
  }

  function forceDisposeEntry(entry) {
    if (!entry) return false;
    if (entry.disposed) {
      doubleDisposePrevented += 1;
      return false;
    }
    entry.disposed = true;
    entry.refCount = 0;
    for (const hid of entry.holders) {
      unindexOwner(hid, entry.id);
    }
    entry.holders.clear();
    entries.delete(entry.id);
    if (entry.ownership !== "borrowed") {
      safeDisposeGpuObject(entry.resource, entry.disposeFn);
      disposedCount += 1;
    }
    return true;
  }

  function release(id, callerOwnerId) {
    const entry = entries.get(id);
    if (!entry) {
      doubleDisposePrevented += 1;
      return false;
    }
    if (entry.disposed) {
      doubleDisposePrevented += 1;
      return false;
    }
    const hid = callerOwnerId ? String(callerOwnerId) : entry.ownerId;
    if (entry.ownership === "borrowed") {
      entry.holders.delete(hid);
      unindexOwner(hid, id);
      if (entry.holders.size === 0) {
        entry.disposed = true;
        entries.delete(id);
      }
      return true;
    }
    if (entry.ownership === "cached") {
      // Cached resources stay alive until explicit invalidateCaches() or disposeAll(true)
      entry.holders.delete(hid);
      unindexOwner(hid, id);
      return false;
    }
    if (entry.ownership === "shared") {
      entry.holders.delete(hid);
      unindexOwner(hid, id);
      entry.refCount = Math.max(0, entry.refCount - 1);
      if (entry.refCount <= 0) {
        return forceDisposeEntry(entry);
      }
      return false;
    }
    // ownership === "owned"
    return forceDisposeEntry(entry);
  }

  function disposeOwner(ownerId) {
    const key = String(ownerId || "");
    const ids = ownerIndex.get(key);
    if (!ids || ids.size === 0) return 0;
    let count = 0;
    const snapshot = Array.from(ids);
    for (let i = 0; i < snapshot.length; i++) {
      const id = snapshot[i];
      const entry = entries.get(id);
      if (!entry) {
        unindexOwner(key, id);
        continue;
      }
      if (entry.ownership === "owned") {
        if (forceDisposeEntry(entry)) count++;
      } else if (entry.ownership === "shared") {
        if (release(id, key)) count++;
      } else if (entry.ownership === "borrowed") {
        release(id, key);
      } else if (entry.ownership === "cached") {
        entry.holders.delete(key);
        unindexOwner(key, id);
      }
    }
    ownerIndex.delete(key);
    return count;
  }

  function registerCacheInvalidator(name, fn) {
    if (typeof fn === "function") {
      cacheInvalidators.set(String(name), fn);
    }
  }

  function invalidateCaches(reason) {
    cacheInvalidationCount += 1;
    let count = 0;
    const snapshot = Array.from(entries.values());
    for (let i = 0; i < snapshot.length; i++) {
      const entry = snapshot[i];
      if (entry.ownership === "cached") {
        if (forceDisposeEntry(entry)) count++;
      }
    }
    cacheInvalidators.forEach((fn) => {
      try { fn(reason || "invalidateCaches"); } catch (_) {}
    });
    return count;
  }

  function disposeAll(includeCached) {
    let count = 0;
    const snapshot = Array.from(entries.values());
    for (let i = 0; i < snapshot.length; i++) {
      const entry = snapshot[i];
      if (!includeCached && entry.ownership === "cached") continue;
      if (forceDisposeEntry(entry)) count++;
    }
    if (includeCached) {
      invalidateCaches("disposeAll");
    }
    return count;
  }

  function getDiagnostics() {
    const byOwnership = { owned: 0, shared: 0, cached: 0, borrowed: 0 };
    const byKind = {};
    entries.forEach((e) => {
      if (byOwnership[e.ownership] !== undefined) byOwnership[e.ownership] += 1;
      byKind[e.kind] = (byKind[e.kind] || 0) + 1;
    });
    return {
      activeCount: entries.size,
      byOwnership,
      byKind,
      disposedCount,
      doubleDisposePrevented,
      cacheInvalidationCount,
      activeOwners: Array.from(ownerIndex.keys())
    };
  }

  return Object.freeze({
    register,
    retain,
    release,
    disposeOwner,
    registerCacheInvalidator,
    invalidateCaches,
    disposeAll,
    disposeThreeShadowResources,
    getDiagnostics
  });
}

const __sceneResourceTracker = createSceneResourceTracker();

// =======================================================
// 2. LightRigPool (Reusable Light Pool with Active Cap)
// =======================================================

function createLightRigPool(maxActiveLights) {
  const maxActive = Math.max(1, Number(maxActiveLights) || 10);
  const pools = new Map(); // type -> Array<light>
  const active = new Map(); // light -> { type, ownerId, acquiredSeq }
  let seq = 0;
  let capHits = 0;
  let disposedSkipped = 0;

  function isLightDisposed(light) {
    if (!light || typeof light !== "object") return true;
    return !!light.__disposed;
  }

  function resetLightForReuse(light, type) {
    if (!light) return;
    if (light.parent && typeof light.parent.remove === "function") {
      try { light.parent.remove(light); } catch (_) {}
    }
    light.visible = true;
    if (light.position && typeof light.position.set === "function") light.position.set(0, 0, 0);
    if (light.intensity !== undefined) light.intensity = 1;
    if (light.castShadow !== undefined) light.castShadow = false;
    if (light.userData && typeof light.userData === "object") {
      delete light.userData.rig;
      delete light.userData.__poolOwnerId;
    }
    if (type === "point" || type === "spot") {
      if (light.distance !== undefined) light.distance = 0;
    }
  }

  function acquire(type, ownerId, factoryFn) {
    const kind = String(type || "point").toLowerCase();
    const owner = String(ownerId || "default");
    if (active.size >= maxActive) {
      capHits += 1;
      return null;
    }
    let list = pools.get(kind);
    let light = null;
    if (list && list.length > 0) {
      while (list.length > 0) {
        const candidate = list.pop();
        if (!isLightDisposed(candidate)) {
          light = candidate;
          break;
        }
        disposedSkipped += 1;
      }
    }
    if (!light) {
      if (typeof factoryFn !== "function") return null;
      light = factoryFn();
      if (!light || isLightDisposed(light)) return null;
    }
    resetLightForReuse(light, kind);
    light.userData = Object.assign({}, light.userData, { __poolType: kind, __poolOwnerId: owner });
    active.set(light, { type: kind, ownerId: owner, acquiredSeq: ++seq });
    return light;
  }

  function release(light, ownerId) {
    if (!light) return false;
    const rec = active.get(light);
    if (!rec) return false;
    if (ownerId && rec.ownerId !== String(ownerId)) {
      // Only owner (or force release without ownerId) can return
      return false;
    }
    active.delete(light);
    if (light.parent && typeof light.parent.remove === "function") {
      try { light.parent.remove(light); } catch (_) {}
    }
    if (isLightDisposed(light)) {
      disposedSkipped += 1;
      disposeThreeShadowResources(light);
      return false;
    }
    resetLightForReuse(light, rec.type);
    let list = pools.get(rec.type);
    if (!list) {
      list = [];
      pools.set(rec.type, list);
    }
    if (!list.includes(light)) {
      list.push(light);
    }
    return true;
  }

  function releaseOwner(ownerId) {
    const owner = String(ownerId || "");
    let released = 0;
    const toRelease = [];
    active.forEach((rec, light) => {
      if (rec.ownerId === owner) toRelease.push(light);
    });
    for (let i = 0; i < toRelease.length; i++) {
      if (release(toRelease[i], owner)) released++;
    }
    return released;
  }

  function invalidateAll() {
    let disposed = 0;
    active.forEach((_rec, light) => {
      if (light.parent && typeof light.parent.remove === "function") {
        try { light.parent.remove(light); } catch (_) {}
      }
      disposeThreeShadowResources(light);
      try { if (typeof light.dispose === "function") light.dispose(); } catch (_) {}
      light.__disposed = true;
      disposed++;
    });
    active.clear();
    pools.forEach((list) => {
      for (let i = 0; i < list.length; i++) {
        const l = list[i];
        disposeThreeShadowResources(l);
        try { if (typeof l.dispose === "function") l.dispose(); } catch (_) {}
        l.__disposed = true;
        disposed++;
      }
    });
    pools.clear();
    return disposed;
  }

  function getDiagnostics() {
    let pooledCount = 0;
    pools.forEach((list) => { pooledCount += list.length; });
    return {
      activeCount: active.size,
      pooledCount,
      maxActiveLights: maxActive,
      capHits,
      disposedSkipped
    };
  }

  return Object.freeze({
    acquire,
    release,
    releaseOwner,
    invalidateAll,
    getDiagnostics
  });
}

const __lightRigPool = createLightRigPool(10);

// =======================================================
// 3. WebGLContextArbiter (Strict <= 2 Active WebGL Contexts)
// =======================================================

function createWebGLContextArbiter(maxActiveContexts) {
  const MAX_CONTEXTS = Math.max(1, Number(maxActiveContexts) || 2);
  const contexts = new Map(); // id -> record
  let seq = 0;
  let totalEvictions = 0;
  let totalContextLosses = 0;
  let totalRestorations = 0;

  function getActiveRecords() {
    const out = [];
    contexts.forEach((rec) => {
      if (rec.status === "active") out.push(rec);
    });
    return out;
  }

  function forceLoseGlIfSupported(rec) {
    try {
      if (rec.gl && typeof rec.gl.getExtension === "function") {
        const ext = rec.gl.getExtension("WEBGL_lose_context");
        if (ext && typeof ext.loseContext === "function") {
          ext.loseContext();
        }
      }
    } catch (_) {}
  }

  function acquire(id, opts) {
    const key = String(id || "").trim();
    if (!key) throw new Error("WebGLContextArbiter.acquire requires a non-empty context id.");
    const o = opts && typeof opts === "object" ? opts : {};
    const priority = Number.isFinite(Number(o.priority)) ? Number(o.priority) : 50;
    const owner = String(o.owner || key);
    const onSuspend = typeof o.onSuspend === "function" ? o.onSuspend : null;
    const onRestore = typeof o.onRestore === "function" ? o.onRestore : null;

    const existing = contexts.get(key);
    if (existing && existing.status === "active") {
      existing.priority = priority;
      existing.owner = owner;
      if (o.canvas !== undefined) existing.canvas = o.canvas;
      if (o.gl !== undefined) existing.gl = o.gl;
      if (onSuspend) existing.onSuspend = onSuspend;
      if (onRestore) existing.onRestore = onRestore;
      existing.lastUsedSeq = ++seq;
      return { granted: true, id: key, evicted: [], activeCount: getActiveRecords().length };
    }

    const evicted = [];
    const activeList = getActiveRecords().filter((r) => r.id !== key);

    if (activeList.length >= MAX_CONTEXTS) {
      // Sort candidates: lowest priority first, then least recently used
      const sorted = activeList.slice().sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return a.lastUsedSeq - b.lastUsedSeq;
      });
      const needed = activeList.length - MAX_CONTEXTS + 1;
      for (let i = 0; i < sorted.length && evicted.length < needed; i++) {
        const victim = sorted[i];
        // Do not evict a strictly higher-priority locked context (e.g. active export renderer)
        if (victim.locked && victim.priority > priority) continue;
        victim.status = "suspended";
        totalEvictions += 1;
        try {
          if (typeof victim.onSuspend === "function") {
            victim.onSuspend("evicted_by_" + key);
          }
        } catch (_) {}
        forceLoseGlIfSupported(victim);
        victim.gl = null;
        victim.canvas = null;
        evicted.push(victim.id);
      }

      if (getActiveRecords().filter((r) => r.id !== key).length >= MAX_CONTEXTS) {
        return { granted: false, id: key, reason: "max_contexts_locked", evicted, activeCount: getActiveRecords().length };
      }
    }

    const rec = {
      id: key,
      owner,
      priority,
      locked: !!o.locked,
      canvas: o.canvas || null,
      gl: o.gl || null,
      status: "active",
      onSuspend,
      onRestore,
      lastUsedSeq: ++seq
    };
    contexts.set(key, rec);
    return { granted: true, id: key, evicted, activeCount: getActiveRecords().length };
  }

  function attachContext(id, canvas, gl) {
    const rec = contexts.get(String(id || ""));
    if (!rec) return false;
    rec.canvas = canvas || rec.canvas;
    rec.gl = gl || rec.gl;
    rec.lastUsedSeq = ++seq;
    return true;
  }

  function setLocked(id, locked) {
    const rec = contexts.get(String(id || ""));
    if (!rec) return false;
    rec.locked = !!locked;
    return true;
  }

  function suspend(id, reason) {
    const rec = contexts.get(String(id || ""));
    if (!rec || rec.status !== "active") return false;
    rec.status = "suspended";
    try {
      if (typeof rec.onSuspend === "function") rec.onSuspend(reason || "manual_suspend");
    } catch (_) {}
    forceLoseGlIfSupported(rec);
    rec.gl = null;
    rec.canvas = null;
    return true;
  }

  function release(id) {
    const rec = contexts.get(String(id || ""));
    if (!rec) return false;
    const wasActive = rec.status === "active";
    rec.status = "released";
    if (wasActive) {
      try {
        if (typeof rec.onSuspend === "function") rec.onSuspend("released");
      } catch (_) {}
      forceLoseGlIfSupported(rec);
    }
    rec.gl = null;
    rec.canvas = null;
    contexts.delete(rec.id);
    return true;
  }

  function notifyContextLost(id) {
    const rec = contexts.get(String(id || ""));
    if (!rec) return false;
    rec.status = "lost";
    rec.gl = null;
    totalContextLosses += 1;
    try {
      if (typeof rec.onSuspend === "function") rec.onSuspend("webglcontextlost");
    } catch (_) {}
    return true;
  }

  function notifyContextRestored(id, newGl) {
    const rec = contexts.get(String(id || ""));
    if (!rec) return false;
    // Enforce cap on restoration too
    const activeOther = getActiveRecords().filter((r) => r.id !== rec.id);
    if (activeOther.length >= MAX_CONTEXTS) {
      const res = acquire(rec.id, {
        owner: rec.owner,
        priority: rec.priority,
        locked: rec.locked,
        canvas: rec.canvas,
        gl: newGl || rec.gl,
        onSuspend: rec.onSuspend,
        onRestore: rec.onRestore
      });
      if (!res.granted) return false;
    } else {
      rec.status = "active";
      if (newGl) rec.gl = newGl;
      rec.lastUsedSeq = ++seq;
    }
    totalRestorations += 1;
    try {
      if (typeof rec.onRestore === "function") rec.onRestore(rec.gl);
    } catch (_) {}
    return true;
  }

  function getStats() {
    const activeIds = [];
    const suspendedIds = [];
    const lostIds = [];
    contexts.forEach((r) => {
      if (r.status === "active") activeIds.push(r.id);
      else if (r.status === "suspended") suspendedIds.push(r.id);
      else if (r.status === "lost") lostIds.push(r.id);
    });
    return {
      maxActiveContexts: MAX_CONTEXTS,
      activeCount: activeIds.length,
      activeIds,
      suspendedIds,
      lostIds,
      totalEvictions,
      totalContextLosses,
      totalRestorations
    };
  }

  return Object.freeze({
    MAX_CONTEXTS,
    acquire,
    attachContext,
    setLocked,
    suspend,
    release,
    notifyContextLost,
    notifyContextRestored,
    getStats
  });
}

const __webglContextArbiter = createWebGLContextArbiter(2);
