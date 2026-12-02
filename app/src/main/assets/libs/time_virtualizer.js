/**
 * CodeToVideoStudio v6.0 — Deterministic Time Virtualizer (100% Offline)
 * Virtualizes performance.now(), Date.now(), requestAnimationFrame(),
 * setTimeout(), setInterval(), and Web Animations API (document.getAnimations())
 * so that HTML/CSS/SVG, GSAP, Three.js, and Remotion DOM animations render
 * frame-perfectly at tMs = (frame / fps) * 1000 during both preview & offline MP4 export.
 */
(function () {
  "use strict";

  const origPerfNow = typeof performance !== "undefined" && performance.now
    ? performance.now.bind(performance)
    : () => Date.now();
  const origDateNow = Date.now.bind(Date);
  const origRAF = typeof window !== "undefined" && window.requestAnimationFrame
    ? window.requestAnimationFrame.bind(window)
    : (cb) => setTimeout(() => cb(origPerfNow()), 16);
  const origCAF = typeof window !== "undefined" && window.cancelAnimationFrame
    ? window.cancelAnimationFrame.bind(window)
    : (id) => clearTimeout(id);
  const origSetTimeout = typeof window !== "undefined" && window.setTimeout
    ? window.setTimeout.bind(window)
    : setTimeout;
  const origClearTimeout = typeof window !== "undefined" && window.clearTimeout
    ? window.clearTimeout.bind(window)
    : clearTimeout;
  const origSetInterval = typeof window !== "undefined" && window.setInterval
    ? window.setInterval.bind(window)
    : setInterval;
  const origClearInterval = typeof window !== "undefined" && window.clearInterval
    ? window.clearInterval.bind(window)
    : clearInterval;

  let virtualActive = false;
  let currentVirtualMs = 0;
  let baseEpochMs = 1700000000000;
  let nextHandleId = 1;
  let rafQueue = [];
  let timerList = [];

  function resetQueues() {
    rafQueue = [];
    timerList = [];
    nextHandleId = 1;
  }

  function installHooks() {
    if (virtualActive) return;
    virtualActive = true;

    try {
      if (typeof performance !== "undefined") {
        Object.defineProperty(performance, "now", {
          configurable: true,
          writable: true,
          value: function () {
            return virtualActive ? currentVirtualMs : origPerfNow();
          }
        });
      }
    } catch (_) {}

    try {
      Date.now = function () {
        return virtualActive ? Math.round(baseEpochMs + currentVirtualMs) : origDateNow();
      };
    } catch (_) {}
  }

  /**
   * Creates a scoped sandbox window proxy or patches a stage scope so that
   * requestAnimationFrame / setTimeout / setInterval run deterministically when seekToFrame() is called.
   */
  function createVirtualTimerAPI() {
    return {
      requestAnimationFrame(cb) {
        if (typeof cb !== "function") return 0;
        const id = nextHandleId++;
        rafQueue.push({ id, cb });
        return id;
      },
      cancelAnimationFrame(id) {
        rafQueue = rafQueue.filter((item) => item.id !== id);
      },
      setTimeout(cb, delayMs = 0, ...args) {
        if (typeof cb !== "function") return 0;
        const id = nextHandleId++;
        const due = currentVirtualMs + Math.max(0, Number(delayMs) || 0);
        timerList.push({ id, cb, due, interval: 0, args, cancelled: false });
        return id;
      },
      clearTimeout(id) {
        for (let i = 0; i < timerList.length; i++) {
          if (timerList[i].id === id) timerList[i].cancelled = true;
        }
      },
      setInterval(cb, intervalMs = 16, ...args) {
        if (typeof cb !== "function") return 0;
        const id = nextHandleId++;
        const step = Math.max(4, Number(intervalMs) || 16);
        const due = currentVirtualMs + step;
        timerList.push({ id, cb, due, interval: step, args, cancelled: false });
        return id;
      },
      clearInterval(id) {
        for (let i = 0; i < timerList.length; i++) {
          if (timerList[i].id === id) timerList[i].cancelled = true;
        }
      },
      now() {
        return currentVirtualMs;
      }
    };
  }

  /**
   * Seeks virtual time to frame / fps, flushes scheduled rAFs & due timers,
   * seeks all active CSS animations / Web Animations API inside targetRoot,
   * and synchronizes GSAP globalTimeline if present.
   */
  function seekToFrame(frame, fps, targetRoot) {
    installHooks();
    const safeFps = Math.max(1, Number(fps) || 30);
    const safeFrame = Math.max(0, Number(frame) || 0);
    const targetMs = (safeFrame / safeFps) * 1000;
    currentVirtualMs = targetMs;

    // 1. Flush due virtual timers up to targetMs (bounded to prevent infinite loops)
    let safety = 0;
    while (safety++ < 64) {
      let firedAny = false;
      for (let i = 0; i < timerList.length; i++) {
        const t = timerList[i];
        if (!t.cancelled && t.due <= currentVirtualMs + 0.01) {
          firedAny = true;
          try {
            t.cb.apply(null, t.args || []);
          } catch (_) {}
          if (t.interval > 0 && !t.cancelled) {
            t.due += t.interval;
          } else {
            t.cancelled = true;
          }
        }
      }
      if (!firedAny) break;
    }
    timerList = timerList.filter((t) => !t.cancelled);

    // 2. Flush queued requestAnimationFrame callbacks for this frame
    if (rafQueue.length > 0) {
      const batch = rafQueue.slice();
      rafQueue = [];
      for (let i = 0; i < batch.length; i++) {
        try {
          batch[i].cb(currentVirtualMs);
        } catch (_) {}
      }
    }

    // 3. Synchronize Web Animations API / CSS @keyframes inside targetRoot
    const rootEl = targetRoot || (typeof document !== "undefined" ? document.getElementById("dom-stage") : null);
    if (rootEl && typeof rootEl.getAnimations === "function") {
      try {
        const anims = rootEl.getAnimations({ subtree: true });
        for (let i = 0; i < anims.length; i++) {
          const anim = anims[i];
          try {
            anim.pause();
            anim.currentTime = currentVirtualMs;
          } catch (_) {}
        }
      } catch (_) {}
    } else if (typeof document !== "undefined" && typeof document.getAnimations === "function") {
      try {
        const anims = document.getAnimations();
        for (let i = 0; i < anims.length; i++) {
          const anim = anims[i];
          try {
            anim.pause();
            anim.currentTime = currentVirtualMs;
          } catch (_) {}
        }
      } catch (_) {}
    }

    // 4. Synchronize GSAP globalTimeline if GSAP is loaded
    const g = (typeof window !== "undefined" && window.gsap) || (typeof globalThis !== "undefined" && globalThis.gsap);
    if (g && g.globalTimeline && typeof g.globalTimeline.seek === "function") {
      try {
        g.globalTimeline.pause();
        g.globalTimeline.seek(currentVirtualMs / 1000, false);
      } catch (_) {}
    }

    return currentVirtualMs;
  }

  /**
   * Awaits real browser layout & paint settlement (2x native rAF)
   */
  function waitNextNativePaint(frames = 2) {
    return new Promise((resolve) => {
      let left = Math.max(1, frames | 0);
      function step() {
        left--;
        if (left <= 0) resolve();
        else origRAF(step);
      }
      origRAF(step);
    });
  }

  /**
   * Zero-Trust Sandbox Egress Lock (v9.0 — Mitigates V4 & Threat T1 / Invariant I1).
   * Loaded before any user script or library in index.html.
   * Blocks WebSocket, EventSource, WebRTC (RTCPeerConnection), navigator.sendBeacon,
   * window.open, and enforces local-origin-only allowlisting on fetch() and XMLHttpRequest.
   */
  const LOCAL_ASSET_ORIGIN = "https://appassets.androidplatform.net";
  let blockedEgressAttempts = 0;

  function isAllowedSandboxUrl(rawUrl) {
    if (rawUrl === undefined || rawUrl === null) return false;
    const str = String(rawUrl).trim();
    if (!str) return false;
    const lower = str.toLowerCase();
    if (lower.startsWith("data:") || lower.startsWith("blob:")) return true;
    if (lower.startsWith("ws:") || lower.startsWith("wss:") ||
        lower.startsWith("ftp:") || lower.startsWith("file:") ||
        lower.startsWith("content:") || lower.startsWith("intent:") ||
        lower.startsWith("javascript:")) {
      return false;
    }
    if (str.startsWith("//")) return false;
    if (str.startsWith("/") || str.startsWith("./") || str.startsWith("../")) {
      return true;
    }
    if (lower.startsWith("http://") || lower.startsWith("https://")) {
      return lower === LOCAL_ASSET_ORIGIN || lower.startsWith(LOCAL_ASSET_ORIGIN + "/");
    }
    // Relative path without scheme (e.g. "vault/abc.hdr" or "libs/three.min.js")
    return !/^[a-z][a-z0-9+.-]*:/i.test(str);
  }

  function recordBlockedAttempt(apiName, targetUrl) {
    blockedEgressAttempts++;
    if (typeof globalThis !== "undefined") {
      globalThis.__studioBlockedEgressAttempts = blockedEgressAttempts;
    }
    return new Error(
      "ZeroTrustSandboxError: Direct external network call via " +
        apiName +
        " (" +
        String(targetUrl || "").slice(0, 80) +
        ") is blocked by Invariant I1. Use declarative online.* or studio3D.online.* APIs."
    );
  }

  function installZeroTrustEgressLock(scope) {
    if (!scope) return;
    try {
      const origFetch = typeof scope.fetch === "function" ? scope.fetch.bind(scope) : null;
      const lockedFetch = function (input, init) {
        const url = typeof input === "string"
          ? input
          : (input && typeof input.url === "string" ? input.url : String(input || ""));
        if (!isAllowedSandboxUrl(url)) {
          return Promise.reject(recordBlockedAttempt("fetch", url));
        }
        if (!origFetch) {
          return Promise.reject(recordBlockedAttempt("fetch", url));
        }
        return origFetch(input, init);
      };
      Object.defineProperty(scope, "fetch", {
        configurable: false,
        writable: false,
        value: lockedFetch
      });
    } catch (_) {}

    try {
      if (scope.XMLHttpRequest && scope.XMLHttpRequest.prototype) {
        const origOpen = scope.XMLHttpRequest.prototype.open;
        Object.defineProperty(scope.XMLHttpRequest.prototype, "open", {
          configurable: false,
          writable: false,
          value: function (method, url, ...rest) {
            if (!isAllowedSandboxUrl(url)) {
              throw recordBlockedAttempt("XMLHttpRequest", url);
            }
            return origOpen.call(this, method, url, ...rest);
          }
        });
      }
    } catch (_) {}

    const blockedConstructors = [
      "WebSocket",
      "EventSource",
      "RTCPeerConnection",
      "webkitRTCPeerConnection",
      "RTCDataChannel"
    ];
    for (let i = 0; i < blockedConstructors.length; i++) {
      const name = blockedConstructors[i];
      try {
        const BlockedCtor = function (target) {
          throw recordBlockedAttempt(name, target);
        };
        Object.defineProperty(scope, name, {
          configurable: false,
          writable: false,
          value: BlockedCtor
        });
      } catch (_) {}
    }

    try {
      if (scope.navigator) {
        Object.defineProperty(scope.navigator, "sendBeacon", {
          configurable: false,
          writable: false,
          value: function (url) {
            recordBlockedAttempt("navigator.sendBeacon", url);
            return false;
          }
        });
      }
    } catch (_) {}

    try {
      Object.defineProperty(scope, "open", {
        configurable: false,
        writable: false,
        value: function (url) {
          recordBlockedAttempt("window.open", url);
          return null;
        }
      });
    } catch (_) {}
  }

  if (typeof window !== "undefined") installZeroTrustEgressLock(window);
  if (typeof globalThis !== "undefined") installZeroTrustEgressLock(globalThis);

  const TimeVirtualizer = {
    installHooks,
    resetQueues,
    createVirtualTimerAPI,
    seekToFrame,
    waitNextNativePaint,
    isAllowedSandboxUrl,
    getBlockedEgressAttempts() {
      return blockedEgressAttempts;
    },
    getCurrentMs() {
      return currentVirtualMs;
    },
    origRAF,
    origCAF,
    origSetTimeout,
    origClearTimeout,
    origSetInterval,
    origClearInterval,
    origPerfNow
  };

  if (typeof window !== "undefined") window.TimeVirtualizer = TimeVirtualizer;
  if (typeof globalThis !== "undefined") globalThis.TimeVirtualizer = TimeVirtualizer;
})();
