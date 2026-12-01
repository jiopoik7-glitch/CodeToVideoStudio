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

  const TimeVirtualizer = {
    installHooks,
    resetQueues,
    createVirtualTimerAPI,
    seekToFrame,
    waitNextNativePaint,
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
