// =======================================================
// CODETOVIDEO STUDIO v11.0.0 — CORE RUNTIME PROTECTION
// Additive Registration, Cache State Machine, Ownership,
// Isolated PRNG Streams, and WebGL2/Canvas 2D State Isolation
// =======================================================

const STUDIO_RUNTIME_VERSION = "11.0.0";
const STUDIO_CONTRACT_VERSION = "11.0.0";

const V11_CACHE_STATE = Object.freeze({
  UNREGISTERED: "UNREGISTERED",
  CREATING: "CREATING",
  READY: "READY",
  FAILED: "FAILED"
});

let __v11RendererContextEpoch = 1;
let __v11NextObjectIdentityId = 1;
const __v11ObjectIdentityMap = typeof WeakMap !== "undefined" ? new WeakMap() : null;

function getV11RendererContextEpoch() {
  return __v11RendererContextEpoch;
}

function bumpV11RendererContextEpoch() {
  __v11RendererContextEpoch++;
  if (typeof __v11MaterialPoolCache !== "undefined" && __v11MaterialPoolCache) {
    __v11MaterialPoolCache.invalidateEpoch(__v11RendererContextEpoch);
  }
  return __v11RendererContextEpoch;
}

function getStableObjectIdentityId(obj) {
  if (!obj || (typeof obj !== "object" && typeof obj !== "function")) return "0";
  if (typeof obj.uuid === "string" && obj.uuid.length > 0) return "u:" + obj.uuid;
  if (typeof obj.id === "number" && Number.isFinite(obj.id)) return "i:" + obj.id;
  if (__v11ObjectIdentityMap) {
    let id = __v11ObjectIdentityMap.get(obj);
    if (!id) {
      id = "o:" + (__v11NextObjectIdentityId++);
      __v11ObjectIdentityMap.set(obj, id);
    }
    return id;
  }
  return "o:anon";
}

/**
 * Stable canonical serializer for cache keys:
 * Handles unsorted keys, circular references, functions, textures/Three.js objects, and primitives.
 */
function canonicalizeCacheValue(val, seen) {
  if (val === null) return "null";
  if (val === undefined) return "undef";
  const t = typeof val;
  if (t === "number") {
    if (Number.isNaN(val)) return "NaN";
    if (!Number.isFinite(val)) return val > 0 ? "Inf" : "-Inf";
    return Object.is(val, -0) ? "0" : String(Math.round(val * 100000) / 100000);
  }
  if (t === "boolean") return val ? "1" : "0";
  if (t === "string") return JSON.stringify(val);
  if (t === "function") return "fn:" + getStableObjectIdentityId(val);
  if (t === "symbol") return "sym:" + String(val);

  if (val.isTexture || val.isMaterial || val.isBufferGeometry || val.isObject3D || val.isWebGLRenderer) {
    return (val.type || "ThreeObj") + "#" + getStableObjectIdentityId(val);
  }
  if (val.isColor && typeof val.getHexString === "function") {
    return "col:#" + val.getHexString();
  }
  if (val.isVector3) {
    return "v3:" + canonicalizeCacheValue(val.x) + "," + canonicalizeCacheValue(val.y) + "," + canonicalizeCacheValue(val.z);
  }

  const visited = seen || new Set();
  if (visited.has(val)) return "[Circular]";
  visited.add(val);
  try {
    if (Array.isArray(val)) {
      return "[" + val.map((item) => canonicalizeCacheValue(item, visited)).join(",") + "]";
    }
    const keys = Object.keys(val).sort();
    const parts = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (val[k] === undefined) continue;
      parts.push(JSON.stringify(k) + ":" + canonicalizeCacheValue(val[k], visited));
    }
    return "{" + parts.join(",") + "}";
  } finally {
    visited.delete(val);
  }
}

function buildCanonicalCacheKey(resourceType, className, configObj, contextEpoch) {
  const epoch = contextEpoch !== undefined ? contextEpoch : __v11RendererContextEpoch;
  return (
    String(resourceType || "res") + "|" +
    String(className || "default") + "|e" + epoch + "|" +
    canonicalizeCacheValue(configObj)
  );
}

/**
 * Explicit Resource Cache State Machine:
 * UNREGISTERED -> CREATING -> READY | FAILED
 * - Detects synchronous/re-entrant circular construction on the active call stack.
 * - Shares pending Promises for legitimate concurrent async callers without treating them as recursion.
 * - Cleans up partial resources on failure and never exposes FAILED entries as READY.
 * - Tracks ownership & renderer context epoch so stale WebGL resources are never reused.
 */
function createResourceCacheMachine(options) {
  const opts = options || {};
  const name = String(opts.name || "ResourceCache");
  const maxEntries = Math.max(8, Number(opts.maxEntries || 160));
  const disposeFn = typeof opts.dispose === "function" ? opts.dispose : (res) => {
    try { if (res && typeof res.dispose === "function") res.dispose(); } catch (_) {}
  };

  const entries = new Map();
  const activeSyncKeys = new Set();
  const activeAsyncTokens = new Set();

  function getEntryState(key) {
    const e = entries.get(key);
    return e ? e.state : V11_CACHE_STATE.UNREGISTERED;
  }

  function evictIfNeeded() {
    while (entries.size >= maxEntries) {
      let evicted = false;
      for (const [k, entry] of entries.entries()) {
        if (entry.state === V11_CACHE_STATE.CREATING) continue;
        if (entry.state === V11_CACHE_STATE.READY && entry.refCount <= 0 && entry.ownership === "pool") {
          disposeFn(entry.value, k);
          entries.delete(k);
          evicted = true;
          break;
        }
        if (entry.state === V11_CACHE_STATE.FAILED) {
          entries.delete(k);
          evicted = true;
          break;
        }
      }
      if (!evicted) {
        // Fallback: evict oldest non-CREATING pooled entry
        for (const [k, entry] of entries.entries()) {
          if (entry.state !== V11_CACHE_STATE.CREATING) {
            if (entry.state === V11_CACHE_STATE.READY && entry.ownership === "pool") {
              disposeFn(entry.value, k);
            }
            entries.delete(k);
            evicted = true;
            break;
          }
        }
      }
      if (!evicted) break;
    }
  }

  function getOrCreateSync(key, factoryFn, meta) {
    const epoch = __v11RendererContextEpoch;
    const existing = entries.get(key);

    if (activeSyncKeys.has(key)) {
      const err = new Error(
        `[${name}:E_CIRCULAR_REENTRY] Circular material/resource construction detected for key "${key}".`
      );
      err.code = "E_CIRCULAR_REENTRY";
      err.cacheKey = key;
      throw err;
    }

    if (existing) {
      if (existing.epoch !== epoch) {
        if (existing.state === V11_CACHE_STATE.READY && existing.ownership === "pool") {
          disposeFn(existing.value, key);
        }
        entries.delete(key);
      } else if (existing.state === V11_CACHE_STATE.READY) {
        return existing.value;
      } else if (existing.state === V11_CACHE_STATE.CREATING) {
        const err = new Error(
          `[${name}:E_CIRCULAR_REENTRY] Synchronous re-entry while key "${key}" is CREATING.`
        );
        err.code = "E_CIRCULAR_REENTRY";
        err.cacheKey = key;
        throw err;
      } else if (existing.state === V11_CACHE_STATE.FAILED) {
        // Explicit retry allowed after FAILED state; remove stale failed record before retrying
        entries.delete(key);
      }
    }

    evictIfNeeded();
    const record = {
      key,
      state: V11_CACHE_STATE.CREATING,
      value: null,
      error: null,
      promise: null,
      epoch,
      ownership: (meta && meta.ownership) || "pool",
      refCount: 0
    };
    entries.set(key, record);
    activeSyncKeys.add(key);

    let created = null;
    try {
      created = factoryFn();
      if (created === null || created === undefined) {
        throw new Error(`[${name}:E_EMPTY_RESOURCE] Factory returned null/undefined for "${key}".`);
      }
      record.value = created;
      record.state = V11_CACHE_STATE.READY;
      return created;
    } catch (err) {
      record.state = V11_CACHE_STATE.FAILED;
      record.error = err;
      record.value = null;
      if (created && record.ownership === "pool") {
        disposeFn(created, key);
      }
      throw err;
    } finally {
      activeSyncKeys.delete(key);
    }
  }

  function getOrCreateAsync(key, asyncFactoryFn, callerToken, meta) {
    const epoch = __v11RendererContextEpoch;
    const existing = entries.get(key);

    // Detect factory awaiting its own pending Promise via explicit re-entry token
    if (callerToken && activeAsyncTokens.has(key + "::" + callerToken)) {
      const err = new Error(
        `[${name}:E_ASYNC_CIRCULAR_REENTRY] Async factory recursively awaited its own key "${key}".`
      );
      err.code = "E_ASYNC_CIRCULAR_REENTRY";
      err.cacheKey = key;
      return Promise.reject(err);
    }

    if (existing) {
      if (existing.epoch !== epoch) {
        if (existing.state === V11_CACHE_STATE.READY && existing.ownership === "pool") {
          disposeFn(existing.value, key);
        }
        entries.delete(key);
      } else if (existing.state === V11_CACHE_STATE.READY) {
        return Promise.resolve(existing.value);
      } else if (existing.state === V11_CACHE_STATE.CREATING && existing.promise) {
        // Legitimate concurrent caller shares the same in-flight Promise
        return existing.promise;
      } else if (existing.state === V11_CACHE_STATE.FAILED) {
        entries.delete(key);
      }
    }

    evictIfNeeded();
    const token = callerToken || ("tok_" + (__v11NextObjectIdentityId++));
    const tokenKey = key + "::" + token;
    const record = {
      key,
      state: V11_CACHE_STATE.CREATING,
      value: null,
      error: null,
      promise: null,
      epoch,
      ownership: (meta && meta.ownership) || "pool",
      refCount: 0
    };
    entries.set(key, record);
    activeAsyncTokens.add(tokenKey);

    const p = Promise.resolve()
      .then(() => asyncFactoryFn(token))
      .then((val) => {
        activeAsyncTokens.delete(tokenKey);
        if (val === null || val === undefined) {
          throw new Error(`[${name}:E_EMPTY_RESOURCE] Async factory resolved to null/undefined for "${key}".`);
        }
        if (record.epoch !== __v11RendererContextEpoch) {
          if (record.ownership === "pool") disposeFn(val, key);
          record.state = V11_CACHE_STATE.FAILED;
          const staleErr = new Error(`[${name}:E_STALE_CONTEXT] WebGL context invalidated while creating "${key}".`);
          staleErr.code = "E_STALE_CONTEXT";
          throw staleErr;
        }
        record.value = val;
        record.state = V11_CACHE_STATE.READY;
        record.promise = null;
        return val;
      })
      .catch((err) => {
        activeAsyncTokens.delete(tokenKey);
        record.state = V11_CACHE_STATE.FAILED;
        record.error = err;
        record.value = null;
        record.promise = null;
        throw err;
      });

    record.promise = p;
    return p;
  }

  function invalidate(key) {
    const existing = entries.get(key);
    if (!existing) return false;
    if (existing.state === V11_CACHE_STATE.READY && existing.ownership === "pool") {
      disposeFn(existing.value, key);
    }
    entries.delete(key);
    return true;
  }

  function invalidateEpoch(newEpoch) {
    for (const [k, entry] of entries.entries()) {
      if (entry.epoch !== newEpoch) {
        if (entry.state === V11_CACHE_STATE.READY && entry.ownership === "pool") {
          disposeFn(entry.value, k);
        }
        entries.delete(k);
      }
    }
  }

  function clear() {
    for (const [k, entry] of entries.entries()) {
      if (entry.state === V11_CACHE_STATE.READY && entry.ownership === "pool") {
        disposeFn(entry.value, k);
      }
    }
    entries.clear();
    activeSyncKeys.clear();
    activeAsyncTokens.clear();
  }

  function stats() {
    let ready = 0, creating = 0, failed = 0;
    for (const e of entries.values()) {
      if (e.state === V11_CACHE_STATE.READY) ready++;
      else if (e.state === V11_CACHE_STATE.CREATING) creating++;
      else if (e.state === V11_CACHE_STATE.FAILED) failed++;
    }
    return { size: entries.size, ready, creating, failed, epoch: __v11RendererContextEpoch };
  }

  return Object.freeze({
    name,
    STATES: V11_CACHE_STATE,
    getState: getEntryState,
    getOrCreateSync,
    getOrCreateAsync,
    invalidate,
    invalidateEpoch,
    clear,
    stats
  });
}

// Shared v11 material cache machine backing getPooledStdMat
const __v11MaterialPoolCache = createResourceCacheMachine({
  name: "StudioMaterialPool",
  maxEntries: 160,
  dispose: (mat) => {
    try { if (mat && typeof mat.dispose === "function") mat.dispose(); } catch (_) {}
  }
});

/**
 * Isolated Deterministic PRNG Stream Factory (Section 18.2):
 * Guarantees that changing counts/calls in one subsystem (e.g. scatter)
 * never perturbs random numbers in another subsystem (e.g. glass fracture, skirt, camera drift).
 */
function createIsolatedPrngStream(seed, domainTag) {
  const normalizedSeed = (seed === undefined || seed === null) ? 2026 : seed;
  const tag = String(domainTag || "default");
  return createSeededRng("v11|" + tag + "|" + String(normalizedSeed));
}

/**
 * Collision-Safe Additive Namespace Registration (Section 3.1 / 3.2):
 * - Never replaces an existing controller object.
 * - Preserves existing v10 methods on any target namespace (e.g. sc.post.preset alongside sc.post.configure).
 * - Rejects incompatible collisions with an actionable error instead of silently clobbering.
 * - Never installs catch-all Proxies.
 */
function registerAdditiveNamespace(targetObj, namespaceName, methodMap, opts) {
  if (!targetObj || typeof targetObj !== "object") {
    throw new Error(`[v11:register] Target object required for namespace "${namespaceName}".`);
  }
  const o = opts || {};
  const existing = targetObj[namespaceName];
  if (existing !== undefined && existing !== null && typeof existing !== "object") {
    throw new Error(
      `[v11:register] Incompatible namespace collision on "${namespaceName}": existing value is ${typeof existing}.`
    );
  }

  const merged = existing ? Object.assign({}, existing) : {};
  const names = Object.keys(methodMap || {});
  for (let i = 0; i < names.length; i++) {
    const key = names[i];
    const impl = methodMap[key];
    if (Object.prototype.hasOwnProperty.call(merged, key)) {
      if (merged[key] === impl) continue;
      if (o.preserveExisting !== false && typeof merged[key] === "function") {
        continue;
      }
      if (!o.allowOverride) {
        throw new Error(
          `[v11:register] Method collision on "${namespaceName}.${key}". Refusing silent overwrite.`
        );
      }
    }
    merged[key] = impl;
  }

  targetObj[namespaceName] = o.freeze !== false ? Object.freeze(merged) : merged;
  return targetObj[namespaceName];
}

/**
 * Strict Canvas 2D State Isolation Guard (Section 7.4):
 * Saves/restores full Canvas 2D state and resets current path explicitly on exit.
 */
function withCanvasStateIsolated(c, drawFn) {
  if (!c || typeof drawFn !== "function") return undefined;
  if (typeof c.save === "function") c.save();
  try {
    return drawFn(c);
  } finally {
    if (typeof c.beginPath === "function") {
      try { c.beginPath(); } catch (_) {}
    }
    if (typeof c.restore === "function") c.restore();
  }
}

/**
 * Strict WebGL2 / Three.js State Isolation Guard (Section 7.3):
 * Captures and restores critical WebGL state (viewport, scissor, clearColor, blend, depth, framebuffer, colorMask)
 * without assuming non-standard Three.js renderer helpers exist.
 */
function withWebGLStatePreserved(gl, fn) {
  if (!gl || typeof fn !== "function") return fn ? fn(gl) : undefined;
  const hasGetParam = typeof gl.getParameter === "function";
  let prevViewport = null;
  let prevScissor = null;
  let prevScissorTest = false;
  let prevBlend = false;
  let prevDepthTest = false;
  let prevDepthMask = true;
  let prevColorMask = null;
  let prevFbo = null;
  let prevClearColor = null;

  if (hasGetParam) {
    try { prevViewport = gl.getParameter(gl.VIEWPORT); } catch (_) {}
    try { prevScissor = gl.getParameter(gl.SCISSOR_BOX); } catch (_) {}
    try { prevScissorTest = typeof gl.isEnabled === "function" ? !!gl.isEnabled(gl.SCISSOR_TEST) : false; } catch (_) {}
    try { prevBlend = typeof gl.isEnabled === "function" ? !!gl.isEnabled(gl.BLEND) : false; } catch (_) {}
    try { prevDepthTest = typeof gl.isEnabled === "function" ? !!gl.isEnabled(gl.DEPTH_TEST) : false; } catch (_) {}
    try { prevDepthMask = gl.getParameter(gl.DEPTH_WRITEMASK); } catch (_) {}
    try { prevColorMask = gl.getParameter(gl.COLOR_WRITEMASK); } catch (_) {}
    try { prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING); } catch (_) {}
    try { prevClearColor = gl.getParameter(gl.COLOR_CLEAR_VALUE); } catch (_) {}
  }

  try {
    return fn(gl);
  } finally {
    try {
      if (typeof gl.bindFramebuffer === "function" && prevFbo !== undefined) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo || null);
      }
      if (prevViewport && prevViewport.length >= 4 && typeof gl.viewport === "function") {
        gl.viewport(prevViewport[0], prevViewport[1], prevViewport[2], prevViewport[3]);
      }
      if (prevScissor && prevScissor.length >= 4 && typeof gl.scissor === "function") {
        gl.scissor(prevScissor[0], prevScissor[1], prevScissor[2], prevScissor[3]);
      }
      if (typeof gl.enable === "function" && typeof gl.disable === "function") {
        if (prevScissorTest) gl.enable(gl.SCISSOR_TEST); else gl.disable(gl.SCISSOR_TEST);
        if (prevBlend) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
        if (prevDepthTest) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
      }
      if (typeof gl.depthMask === "function" && typeof prevDepthMask === "boolean") {
        gl.depthMask(prevDepthMask);
      }
      if (prevColorMask && prevColorMask.length >= 4 && typeof gl.colorMask === "function") {
        gl.colorMask(!!prevColorMask[0], !!prevColorMask[1], !!prevColorMask[2], !!prevColorMask[3]);
      }
      if (prevClearColor && prevClearColor.length >= 4 && typeof gl.clearColor === "function") {
        gl.clearColor(prevClearColor[0], prevClearColor[1], prevClearColor[2], prevClearColor[3]);
      }
    } catch (_) {}
  }
}

// Pre-Flight dry-run side-effect isolation flag (Section 10)
let __v11DryRunActive = false;

function isV11DryRunActive() {
  return __v11DryRunActive;
}

function setV11DryRunActive(active) {
  __v11DryRunActive = !!active;
}
