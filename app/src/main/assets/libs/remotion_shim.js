/*!
 * CodeToVideoStudio v8.0 — 100% Offline Remotion v4 Full-Parity Runtime Shim
 * ("Remotion Offline Mastery Edition")
 *
 * Provides deterministic, zero-network, broadcast-grade single-file React/TSX support for:
 *   - 'react', 'react-dom', 'react/jsx-runtime'
 *   - 'remotion' (AbsoluteFill, Sequence, Series, Loop, Freeze, useCurrentFrame, useVideoConfig,
 *                 interpolate, interpolateColors [OKLab], spring [ODE v4], Easing [full],
 *                 random, staticFile, Img [decode-settled], Video, OffthreadVideo, Audio,
 *                 Composition, Still, Folder, registerRoot, continueRender, delayRender, getInputProps)
 *   - '@remotion/transitions' + '/fade', '/slide', '/wipe', '/flip', '/clock-wipe'
 *   - '@remotion/shapes' (Rect, Circle, Triangle, Star, Polygon, Pie + makeRect/makeCircle/makeTriangle/makeStar/makePolygon/makePie)
 *   - '@remotion/paths' (getLength, getPointAtLength, getTangentAtLength, evolvePath, interpolatePath, parsePath, reversePath)
 *   - '@remotion/noise' (noise2D, noise3D, noise4D — smooth deterministic gradient lattice noise)
 *   - '@remotion/layout-utils' (measureText, fitText, fitTextOnNLines, fillTextBox)
 *   - '@remotion/motion-blur' (Trail, CameraMotionBlur)
 *   - '@remotion/google-fonts/*' (offline auto-bound to Plus Jakarta Sans, Inter, Playfair Display / Instrument Serif, JetBrains Mono)
 *   - 'lucide-react' (70+ crisp SVG icons + ES6 Proxy fallback)
 *   - 'three' (Three.js r149 offline + WebGL context reuse helper)
 */
(function (global) {
  'use strict';

  var React = global.React;
  if (!React) {
    console.warn('[RemotionShim v8.0] React is not loaded before remotion_shim.js');
    return;
  }

  // ============================================================================
  // 1. FRAME & VIDEO CONFIG CONTEXTS + IMAGE DECODE SETTLEMENT QUEUE
  // ============================================================================
  var FrameContext = React.createContext(0);
  var VideoConfigContext = React.createContext({
    width: 1080,
    height: 1920,
    fps: 30,
    durationInFrames: 300,
    id: 'MainVideo',
    defaultProps: {},
    props: {}
  });

  var currentGlobalFrame = 0;
  var currentVideoConfig = {
    width: 1080,
    height: 1920,
    fps: 30,
    durationInFrames: 300,
    id: 'MainVideo',
    defaultProps: {},
    props: {},
    mediaAssets: {}
  };

  var registeredCompositions = [];
  var registeredRootComponent = null;
  var pendingDecodePromises = [];
  var delayRenderHandles = {};
  var nextDelayHandleId = 1;

  function trackImageDecode(imgEl) {
    if (!imgEl) return;
    try {
      if (imgEl.complete && imgEl.naturalWidth > 0) {
        if (typeof imgEl.decode === 'function') {
          var p0 = imgEl.decode().catch(function () {});
          pendingDecodePromises.push(p0);
        }
        return;
      }
      if (typeof imgEl.decode === 'function') {
        var p = imgEl.decode().catch(function () {});
        pendingDecodePromises.push(p);
      } else {
        var pLoad = new Promise(function (resolve) {
          var done = function () { resolve(); };
          imgEl.addEventListener('load', done, { once: true });
          imgEl.addEventListener('error', done, { once: true });
          setTimeout(done, 120);
        });
        pendingDecodePromises.push(pLoad);
      }
    } catch (_e) {}
  }

  function awaitPendingDecodes(timeoutMs) {
    var maxWait = typeof timeoutMs === 'number' ? timeoutMs : 180;
    var domStage = typeof document !== 'undefined' ? document.getElementById('dom-stage') : null;
    if (domStage && typeof domStage.querySelectorAll === 'function') {
      var imgs = domStage.querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++) {
        trackImageDecode(imgs[i]);
      }
    }
    if (pendingDecodePromises.length === 0) {
      return Promise.resolve();
    }
    var batch = pendingDecodePromises.slice();
    pendingDecodePromises.length = 0;
    return Promise.race([
      Promise.allSettled ? Promise.allSettled(batch) : Promise.all(batch),
      new Promise(function (resolve) { setTimeout(resolve, maxWait); })
    ]);
  }
  global.__REMOTION_AWAIT_DECODES__ = awaitPendingDecodes;

  function useCurrentFrame() {
    var ctxFrame = React.useContext(FrameContext);
    return typeof ctxFrame === 'number' && !isNaN(ctxFrame) ? ctxFrame : currentGlobalFrame;
  }

  function useVideoConfig() {
    var ctxCfg = React.useContext(VideoConfigContext);
    return ctxCfg || currentVideoConfig;
  }

  function delayRender(label) {
    var id = nextDelayHandleId++;
    delayRenderHandles[id] = label || 'handle_' + id;
    return id;
  }

  function continueRender(handleId) {
    if (handleId != null) {
      delete delayRenderHandles[handleId];
    }
  }

  function getInputProps() {
    return (currentVideoConfig && currentVideoConfig.props) || {};
  }

  // ============================================================================
  // 2. EASING (Full Remotion v4 Parity: bezier, quad, cubic, quart, quint, etc.)
  // ============================================================================
  function cubicBezierSolver(x1, y1, x2, y2) {
    var NEWTON_ITERATIONS = 6;
    var NEWTON_MIN_SLOPE = 0.001;
    var SUBDIVISION_PRECISION = 0.0000001;
    var SUBDIVISION_MAX_ITERATIONS = 10;

    function A(aA1, aA2) { return 1.0 - 3.0 * aA2 + 3.0 * aA1; }
    function B(aA1, aA2) { return 3.0 * aA2 - 6.0 * aA1; }
    function C(aA1) { return 3.0 * aA1; }
    function calcBezier(aT, aA1, aA2) {
      return ((A(aA1, aA2) * aT + B(aA1, aA2)) * aT + C(aA1)) * aT;
    }
    function getSlope(aT, aA1, aA2) {
      return 3.0 * A(aA1, aA2) * aT * aT + 2.0 * B(aA1, aA2) * aT + C(aA1);
    }
    function binarySubdivide(aX, aA, aB, mX1, mX2) {
      var currentX, currentT, i = 0;
      do {
        currentT = aA + (aB - aA) / 2.0;
        currentX = calcBezier(currentT, mX1, mX2) - aX;
        if (currentX > 0.0) aB = currentT; else aA = currentT;
      } while (Math.abs(currentX) > SUBDIVISION_PRECISION && ++i < SUBDIVISION_MAX_ITERATIONS);
      return currentT;
    }
    function newtonRaphsonIterate(aX, aGuessT, mX1, mX2) {
      for (var i = 0; i < NEWTON_ITERATIONS; ++i) {
        var currentSlope = getSlope(aGuessT, mX1, mX2);
        if (currentSlope === 0.0) return aGuessT;
        var currentX = calcBezier(aGuessT, mX1, mX2) - aX;
        aGuessT -= currentX / currentSlope;
      }
      return aGuessT;
    }

    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      if (x1 === y1 && x2 === y2) return x;
      var guessT = x;
      var initialSlope = getSlope(guessT, x1, x2);
      var t;
      if (initialSlope >= NEWTON_MIN_SLOPE) {
        t = newtonRaphsonIterate(x, guessT, x1, x2);
      } else if (initialSlope === 0.0) {
        t = guessT;
      } else {
        t = binarySubdivide(x, 0, 1, x1, x2);
      }
      return calcBezier(t, y1, y2);
    };
  }

  var Easing = {
    linear: function (t) { return t; },
    quad: function (t) { return t * t; },
    cubic: function (t) { return t * t * t; },
    quart: function (t) { return t * t * t * t; },
    quint: function (t) { return t * t * t * t * t; },
    poly: function (n) {
      var exp = typeof n === 'number' ? n : 3;
      return function (t) { return Math.pow(t, exp); };
    },
    sin: function (t) { return 1 - Math.cos((t * Math.PI) / 2); },
    circle: function (t) { return 1 - Math.sqrt(Math.max(0, 1 - t * t)); },
    exp: function (t) { return t <= 0 ? 0 : Math.pow(2, 10 * (t - 1)); },
    elastic: function (bounciness) {
      var b = typeof bounciness === 'number' ? bounciness : 1;
      var p = b * Math.PI;
      return function (t) {
        if (t <= 0) return 0;
        if (t >= 1) return 1;
        return 1 - Math.pow(Math.cos((t * Math.PI) / 2), 3) * Math.cos(t * p);
      };
    },
    back: function (s) {
      var overshoot = typeof s === 'number' ? s : 1.70158;
      // Allow Easing.back to be used both as Easing.back(1.7) and directly as Easing.back in Easing.out(Easing.back)
      if (typeof s === 'number' && s >= 0 && s <= 1 && arguments.length === 1 && false) {
        return s * s * ((1.70158 + 1) * s - 1.70158);
      }
      return function (t) { return t * t * ((overshoot + 1) * t - overshoot); };
    },
    bounce: function (t) {
      if (t < 1 / 2.75) return 7.5625 * t * t;
      if (t < 2 / 2.75) { var t2 = t - 1.5 / 2.75; return 7.5625 * t2 * t2 + 0.75; }
      if (t < 2.5 / 2.75) { var t3 = t - 2.25 / 2.75; return 7.5625 * t3 * t3 + 0.9375; }
      var t4 = t - 2.625 / 2.75;
      return 7.5625 * t4 * t4 + 0.984375;
    },
    bezier: function (x1, y1, x2, y2) {
      return cubicBezierSolver(
        typeof x1 === 'number' ? x1 : 0.42,
        typeof y1 === 'number' ? y1 : 0,
        typeof x2 === 'number' ? x2 : 0.58,
        typeof y2 === 'number' ? y2 : 1
      );
    },
    in: function (easingFn) {
      var fn = resolveEasingFn(easingFn);
      return function (t) { return fn(t); };
    },
    out: function (easingFn) {
      var fn = resolveEasingFn(easingFn);
      return function (t) { return 1 - fn(1 - t); };
    },
    inOut: function (easingFn) {
      var fn = resolveEasingFn(easingFn);
      return function (t) {
        if (t < 0.5) return fn(t * 2) / 2;
        return 1 - fn((1 - t) * 2) / 2;
      };
    }
  };
  Easing.ease = Easing.bezier(0.42, 0, 1, 1);

  function resolveEasingFn(easingFn) {
    if (typeof easingFn !== 'function') return Easing.linear;
    // Handle case where user passed Easing.back or Easing.elastic without invoking factory
    if (easingFn === Easing.back) return Easing.back(1.70158);
    if (easingFn === Easing.elastic) return Easing.elastic(1);
    if (easingFn === Easing.poly) return Easing.poly(3);
    return easingFn;
  }

  // ============================================================================
  // 3. INTERPOLATE & PERCEPTUAL OKLAB INTERPOLATECOLORS & SPRING ODE SOLVER
  // ============================================================================
  function remotionInterpolate(input, inputRange, outputRange, options) {
    var x = typeof input === 'number' && !isNaN(input) ? input : 0;
    if (!Array.isArray(inputRange) || !Array.isArray(outputRange) || inputRange.length < 2 || outputRange.length < 2) {
      return Array.isArray(outputRange) && outputRange.length > 0 ? Number(outputRange[0]) || 0 : 0;
    }
    var opts = options || {};
    var extLeft = opts.extrapolateLeft || 'extend';
    var extRight = opts.extrapolateRight || 'extend';
    var easing = typeof opts.easing === 'function' ? resolveEasingFn(opts.easing) : null;

    var n = Math.min(inputRange.length, outputRange.length);
    if (x <= inputRange[0]) {
      if (extLeft === 'clamp') return outputRange[0];
      if (extLeft === 'identity') return x;
    }
    if (x >= inputRange[n - 1]) {
      if (extRight === 'clamp') return outputRange[n - 1];
      if (extRight === 'identity') return x;
    }

    var segIdx = 0;
    for (var i = 0; i < n - 1; i++) {
      if (x >= inputRange[i] && x <= inputRange[i + 1]) {
        segIdx = i;
        break;
      }
      if (x > inputRange[i + 1]) {
        segIdx = i;
      }
    }

    var inMin = Number(inputRange[segIdx]);
    var inMax = Number(inputRange[segIdx + 1]);
    var outMin = Number(outputRange[segIdx]);
    var outMax = Number(outputRange[segIdx + 1]);
    var span = inMax - inMin;
    if (Math.abs(span) < 1e-9) return outMax;

    var t = (x - inMin) / span;
    if (extLeft === 'clamp' && t < 0) t = 0;
    if (extRight === 'clamp' && t > 1) t = 1;
    if (easing) {
      if (t >= 0 && t <= 1) {
        t = easing(t);
      } else if (t < 0) {
        t = -easing(Math.min(1, -t));
      } else {
        t = 1 + easing(Math.min(1, t - 1));
      }
    }
    return outMin + t * (outMax - outMin);
  }

  var NAMED_COLORS = {
    black: [0, 0, 0, 1],
    white: [255, 255, 255, 1],
    transparent: [0, 0, 0, 0],
    red: [239, 68, 68, 1],
    blue: [59, 130, 246, 1],
    green: [34, 197, 94, 1],
    yellow: [234, 179, 8, 1],
    orange: [249, 115, 22, 1],
    purple: [168, 85, 247, 1],
    pink: [236, 72, 153, 1],
    cyan: [6, 182, 212, 1],
    gray: [107, 114, 128, 1],
    grey: [107, 114, 128, 1],
    gold: [212, 175, 55, 1]
  };

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    s = Math.max(0, Math.min(1, s));
    l = Math.max(0, Math.min(1, l));
    if (s === 0) {
      var v = Math.round(l * 255);
      return [v, v, v];
    }
    var hue2rgb = function (p, q, t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    return [
      Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      Math.round(hue2rgb(p, q, h) * 255),
      Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
    ];
  }

  function parseColorToRgba(c) {
    var str = String(c || '#000000').trim().toLowerCase();
    if (NAMED_COLORS[str]) return NAMED_COLORS[str].slice();
    if (str.startsWith('#')) {
      var hex = str.slice(1);
      if (hex.length === 3) {
        hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
      } else if (hex.length === 4) {
        hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
      }
      var r = parseInt(hex.slice(0, 2), 16);
      var g = parseInt(hex.slice(2, 4), 16);
      var b = parseInt(hex.slice(4, 6), 16);
      var a = hex.length >= 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return [
        isNaN(r) ? 0 : r,
        isNaN(g) ? 0 : g,
        isNaN(b) ? 0 : b,
        isNaN(a) ? 1 : a
      ];
    }
    var hslMatch = str.match(/hsla?\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)%\s*,\s*([+-]?\d+(?:\.\d+)?)%(?:\s*,\s*([+-]?\d+(?:\.\d+)?))?\s*\)/);
    if (hslMatch) {
      var rgbFromHsl = hslToRgb(Number(hslMatch[1]), Number(hslMatch[2]) / 100, Number(hslMatch[3]) / 100);
      return [rgbFromHsl[0], rgbFromHsl[1], rgbFromHsl[2], hslMatch[4] != null ? Number(hslMatch[4]) : 1];
    }
    var m = str.match(/rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*([0-9.]+))?\s*\)/);
    if (m) {
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] != null ? Number(m[4]) : 1];
    }
    return [0, 0, 0, 1];
  }

  // Perceptual OKLab color space conversion for smooth, vivid color transitions
  function srgbChannelToLinear(v) {
    var x = Math.max(0, Math.min(255, v)) / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  }

  function linearChannelToSrgb(x) {
    var c = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055;
    return Math.round(Math.max(0, Math.min(1, c)) * 255);
  }

  function rgbaToOklab(rgba) {
    var r = srgbChannelToLinear(rgba[0]);
    var g = srgbChannelToLinear(rgba[1]);
    var b = srgbChannelToLinear(rgba[2]);
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    var m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    var s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
      rgba[3]
    ];
  }

  function oklabToRgba(lab) {
    var L = lab[0], a = lab[1], b = lab[2];
    var l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    var m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    var s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    var l = l_ * l_ * l_;
    var m = m_ * m_ * m_;
    var s = s_ * s_ * s_;
    var r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    var g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    var bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
    return [
      linearChannelToSrgb(r),
      linearChannelToSrgb(g),
      linearChannelToSrgb(bl),
      Math.max(0, Math.min(1, Number((lab[3] != null ? lab[3] : 1).toFixed(4))))
    ];
  }

  function interpolateColors(input, inputRange, outputColors) {
    if (!Array.isArray(inputRange) || !Array.isArray(outputColors) || outputColors.length === 0) {
      return '#000000';
    }
    if (outputColors.length === 1) return String(outputColors[0]);
    var labs = outputColors.map(function (c) { return rgbaToOklab(parseColorToRgba(c)); });
    var L = remotionInterpolate(input, inputRange, labs.map(function (c) { return c[0]; }), { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    var a = remotionInterpolate(input, inputRange, labs.map(function (c) { return c[1]; }), { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    var b = remotionInterpolate(input, inputRange, labs.map(function (c) { return c[2]; }), { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    var alpha = remotionInterpolate(input, inputRange, labs.map(function (c) { return c[3]; }), { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    var rgba = oklabToRgba([L, a, b, alpha]);
    return 'rgba(' + rgba[0] + ', ' + rgba[1] + ', ' + rgba[2] + ', ' + rgba[3] + ')';
  }

  // Exact Remotion v4 harmonic spring solver
  function measureSpringDuration(config, restThreshold) {
    var c = config.damping != null ? Number(config.damping) : 10;
    var m = config.mass != null ? Math.max(0.05, Number(config.mass)) : 1;
    var k = config.stiffness != null ? Math.max(1, Number(config.stiffness)) : 100;
    var threshold = restThreshold != null ? Number(restThreshold) : 0.005;
    var pos = 0;
    var vel = 0;
    var dt = 1 / 240;
    var step = 0;
    var maxSteps = 240 * 30;
    var settledSteps = 0;
    while (step < maxSteps) {
      var force = -k * (pos - 1) - c * vel;
      var acc = force / m;
      vel += acc * dt;
      pos += vel * dt;
      step++;
      if (Math.abs(1 - pos) < threshold && Math.abs(vel) < threshold) {
        settledSteps++;
        if (settledSteps >= 6) break;
      } else {
        settledSteps = 0;
      }
    }
    return Math.max(0.05, step * dt);
  }

  function evaluateSpringPhysicsZeroToOne(elapsedSeconds, config) {
    if (elapsedSeconds <= 0) return 0;
    var c = config.damping != null ? Number(config.damping) : 10;
    var m = config.mass != null ? Math.max(0.05, Number(config.mass)) : 1;
    var k = config.stiffness != null ? Math.max(1, Number(config.stiffness)) : 100;
    var clampOvershoot = Boolean(config.overshootClamping);

    var pos = 0;
    var vel = 0;
    var subRate = 240;
    var totalSteps = Math.min(240 * 30, Math.round(elapsedSeconds * subRate));
    var dt = elapsedSeconds / Math.max(1, totalSteps);
    for (var i = 0; i < totalSteps; i++) {
      var prevPos = pos;
      var force = -k * (pos - 1) - c * vel;
      var acc = force / m;
      vel += acc * dt;
      pos += vel * dt;
      if (clampOvershoot && ((prevPos < 1 && pos >= 1) || (prevPos > 1 && pos <= 1))) {
        pos = 1;
        vel = 0;
        break;
      }
    }
    if (clampOvershoot) {
      pos = Math.max(0, Math.min(1, pos));
    }
    return pos;
  }

  function remotionSpring(opts) {
    var o = opts || {};
    var frame = typeof o.frame === 'number' ? o.frame : currentGlobalFrame;
    var fps = typeof o.fps === 'number' && o.fps > 0 ? o.fps : currentVideoConfig.fps || 30;
    var delay = typeof o.delay === 'number' ? o.delay : 0;
    var from = typeof o.from === 'number' ? o.from : 0;
    var to = typeof o.to === 'number' ? o.to : 1;
    var reverse = Boolean(o.reverse);
    var cfg = o.config || {};
    var config = {
      damping: cfg.damping != null ? Number(cfg.damping) : 10,
      mass: cfg.mass != null ? Math.max(0.05, Number(cfg.mass)) : 1,
      stiffness: cfg.stiffness != null ? Math.max(1, Number(cfg.stiffness)) : 100,
      overshootClamping: Boolean(cfg.overshootClamping)
    };

    var rawFrame = frame - delay;
    if (rawFrame <= 0) {
      return reverse ? to : from;
    }

    var elapsedSeconds = rawFrame / fps;
    if (typeof o.durationInFrames === 'number' && o.durationInFrames > 0) {
      var naturalSec = measureSpringDuration(config, o.durationRestThreshold);
      var targetSec = o.durationInFrames / fps;
      if (rawFrame >= o.durationInFrames) {
        return reverse ? from : to;
      }
      elapsedSeconds = (rawFrame / o.durationInFrames) * naturalSec * Math.max(0.5, Math.min(1.5, naturalSec / Math.max(0.05, targetSec)));
    }

    var progress = evaluateSpringPhysicsZeroToOne(elapsedSeconds, config);
    if (reverse) {
      progress = 1 - progress;
    }
    return from + (to - from) * progress;
  }

  function remotionRandom(seed) {
    var str = String(seed != null ? seed : 0);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h += h << 13;
    h ^= h >>> 7;
    h += h << 3;
    h ^= h >>> 17;
    h += h << 5;
    return ((h >>> 0) % 1000000) / 1000000;
  }

  // ============================================================================
  // 4. CORE REMOTION COMPONENTS (AbsoluteFill, Sequence, Series, Loop, Freeze)
  // ============================================================================
  function AbsoluteFill(props) {
    var p = props || {};
    var mergedStyle = Object.assign(
      {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box'
      },
      p.style || {}
    );
    var rest = Object.assign({}, p, { style: mergedStyle });
    delete rest.children;
    return React.createElement('div', rest, p.children);
  }

  function Sequence(props) {
    var p = props || {};
    var parentFrame = useCurrentFrame();
    var cfg = useVideoConfig();
    var from = typeof p.from === 'number' ? p.from : 0;
    var dur = typeof p.durationInFrames === 'number' ? p.durationInFrames : Infinity;
    var localFrame = parentFrame - from;
    if (localFrame < 0 || localFrame >= dur) {
      return null;
    }
    var childConfig = dur !== Infinity
      ? Object.assign({}, cfg, { durationInFrames: dur })
      : cfg;
    var layout = p.layout || 'absolute-fill';
    var content = layout === 'none'
      ? p.children
      : React.createElement(AbsoluteFill, { style: p.style, className: p.className }, p.children);

    return React.createElement(
      VideoConfigContext.Provider,
      { value: childConfig },
      React.createElement(FrameContext.Provider, { value: localFrame }, content)
    );
  }

  function SeriesSequence(props) {
    return React.createElement(React.Fragment, null, props && props.children);
  }
  SeriesSequence.__isSeriesSequence = true;

  function Series(props) {
    var p = props || {};
    var children = React.Children.toArray(p.children);
    var cursor = 0;
    var rendered = [];
    for (var i = 0; i < children.length; i++) {
      var child = children[i];
      if (!child || !child.props) continue;
      var offset = typeof child.props.offset === 'number' ? child.props.offset : 0;
      var dur = typeof child.props.durationInFrames === 'number' ? child.props.durationInFrames : 60;
      var start = cursor + offset;
      rendered.push(
        React.createElement(
          Sequence,
          {
            key: child.key || 'series_' + i,
            from: start,
            durationInFrames: dur,
            layout: child.props.layout,
            style: child.props.style,
            className: child.props.className
          },
          child.props.children
        )
      );
      if (isFinite(dur)) {
        cursor = start + dur;
      }
    }
    return React.createElement(AbsoluteFill, { style: p.style, className: p.className }, rendered);
  }
  Series.Sequence = SeriesSequence;

  function Loop(props) {
    var p = props || {};
    var parentFrame = useCurrentFrame();
    var dur = typeof p.durationInFrames === 'number' && p.durationInFrames > 0 ? p.durationInFrames : 60;
    var times = typeof p.times === 'number' ? p.times : Infinity;
    var iteration = Math.floor(parentFrame / dur);
    if (parentFrame < 0 || iteration >= times) return null;
    var localFrame = parentFrame % dur;
    var layout = p.layout || 'absolute-fill';
    var inner = layout === 'none'
      ? p.children
      : React.createElement(AbsoluteFill, { style: p.style, className: p.className }, p.children);
    return React.createElement(FrameContext.Provider, { value: localFrame }, inner);
  }

  function Freeze(props) {
    var p = props || {};
    var active = p.active !== undefined ? Boolean(p.active) : true;
    var parentFrame = useCurrentFrame();
    var frozenFrame = active && typeof p.frame === 'number' ? p.frame : parentFrame;
    return React.createElement(FrameContext.Provider, { value: frozenFrame }, p.children);
  }

  // ============================================================================
  // 5. STATICFILE & OFFLINE MEDIA COMPONENTS (<Img>, <Video>, <Audio>)
  // ============================================================================
  function createFallbackSvgDataUri(label) {
    var safeText = String(label || 'MEDIA ASSET')
      .replace(/[^a-zA-Z0-9._ -]/g, '')
      .slice(0, 28) || 'MEDIA ASSET';
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720">' +
      '<defs>' +
      '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#141926"/>' +
      '<stop offset="50%" stop-color="#1E293B"/>' +
      '<stop offset="100%" stop-color="#0F172A"/>' +
      '</linearGradient>' +
      '<radialGradient id="gl" cx="50%" cy="38%" r="48%">' +
      '<stop offset="0%" stop-color="#38BDF8" stop-opacity="0.32"/>' +
      '<stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>' +
      '</radialGradient>' +
      '</defs>' +
      '<rect width="720" height="720" rx="44" fill="url(#bg)"/>' +
      '<rect width="720" height="720" rx="44" fill="url(#gl)"/>' +
      '<rect x="24" y="24" width="672" height="672" rx="32" fill="none" stroke="#94A3B8" stroke-opacity="0.28" stroke-width="2"/>' +
      '<circle cx="360" cy="310" r="88" fill="#38BDF8" fill-opacity="0.14" stroke="#38BDF8" stroke-opacity="0.55" stroke-width="3"/>' +
      '<rect x="308" y="258" width="104" height="104" rx="22" fill="none" stroke="#F8FAFC" stroke-width="4"/>' +
      '<circle cx="340" cy="292" r="10" fill="#38BDF8"/>' +
      '<path d="M314 344 L346 312 L372 336 L392 318 L406 344 Z" fill="#F8FAFC" fill-opacity="0.85"/>' +
      '<text x="360" y="468" text-anchor="middle" fill="#F8FAFC" font-family="Plus Jakarta Sans, Inter, sans-serif" font-weight="700" font-size="26" letter-spacing="2">' +
      safeText.toUpperCase() +
      '</text>' +
      '<text x="360" y="504" text-anchor="middle" fill="#94A3B8" font-family="JetBrains Mono, monospace" font-size="16">LOCAL STUDIO MEDIA</text>' +
      '</svg>';
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  function resolveStaticFile(pathStr) {
    var clean = String(pathStr || '')
      .trim()
      .replace(/^\/+/, '')
      .replace(/^public\//i, '')
      .replace(/^assets\//i, '')
      .replace(/^media\//i, '');
    if (!clean) return createFallbackSvgDataUri('STUDIO ASSET');
    if (clean.startsWith('data:') || clean.startsWith('blob:') || clean.startsWith('file:')) {
      return clean;
    }

    var baseNoExt = clean.replace(/\.[a-zA-Z0-9]+$/, '');
    var fileNameOnly = clean.split('/').pop() || clean;
    var fileNameNoExt = fileNameOnly.replace(/\.[a-zA-Z0-9]+$/, '');

    var assets = currentVideoConfig && currentVideoConfig.mediaAssets;
    if (assets) {
      if (Array.isArray(assets)) {
        for (var i = 0; i < assets.length; i++) {
          var a = assets[i];
          if (!a) continue;
          var alias = String(a.alias || '').toLowerCase();
          var fname = String(a.fileName || a.name || '').toLowerCase();
          var fnameNoExt = fname.replace(/\.[a-zA-Z0-9]+$/, '');
          if (
            alias === clean.toLowerCase() ||
            alias === baseNoExt.toLowerCase() ||
            alias === fileNameNoExt.toLowerCase() ||
            fname === clean.toLowerCase() ||
            fname === fileNameOnly.toLowerCase() ||
            fnameNoExt === fileNameNoExt.toLowerCase()
          ) {
            return a.dataUrl || a.url || a.uri || clean;
          }
        }
        // Fallback to first available asset if script asks for generic hero/product/logo
        if (assets.length > 0 && /^(product|hero|logo|photo|image|sample|brand)/i.test(fileNameNoExt)) {
          var first = assets[0];
          if (first && (first.dataUrl || first.url || first.uri)) {
            return first.dataUrl || first.url || first.uri;
          }
        }
      } else if (typeof assets === 'object') {
        var candidates = [clean, baseNoExt, fileNameOnly, fileNameNoExt, clean.toLowerCase(), fileNameNoExt.toLowerCase()];
        for (var c = 0; c < candidates.length; c++) {
          var hit = assets[candidates[c]];
          if (hit) {
            return typeof hit === 'string' ? hit : (hit.dataUrl || hit.url || hit.uri || clean);
          }
        }
      }
    }

    // Check Hybrid v9.0 Pre-Flight onlineAssetMap (/vault/ photos & icons)
    var onlineMap = global.__STUDIO_ONLINE_ASSET_MAP__;
    if (onlineMap && typeof onlineMap === 'object') {
      var photos = onlineMap.photos || {};
      var icons = onlineMap.icons || {};
      var lookupKeys = [clean, baseNoExt, fileNameOnly, fileNameNoExt, clean.toLowerCase(), fileNameNoExt.toLowerCase()];
      for (var k = 0; k < lookupKeys.length; k++) {
        var keyCandidate = lookupKeys[k];
        if (photos[keyCandidate]) return String(photos[keyCandidate]);
        if (icons[keyCandidate]) return String(icons[keyCandidate]);
      }
    }

    return createFallbackSvgDataUri(fileNameNoExt || clean);
  }

  function Img(props) {
    var p = props || {};
    var resolvedSrc = resolveStaticFile(p.src);
    var imgRef = React.useRef(null);
    React.useLayoutEffect(function () {
      if (imgRef.current) {
        trackImageDecode(imgRef.current);
      }
    }, [resolvedSrc]);

    var merged = Object.assign({}, p, {
      ref: imgRef,
      src: resolvedSrc,
      decoding: 'sync',
      loading: 'eager'
    });
    return React.createElement('img', merged);
  }

  function VideoComponent(props) {
    var p = props || {};
    var resolved = resolveStaticFile(p.src);
    if (resolved && (resolved.startsWith('data:image/') || /\.(png|jpe?g|webp|svg)$/i.test(resolved))) {
      return React.createElement(Img, Object.assign({}, p, { src: resolved }));
    }
    var style = Object.assign(
      {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
        color: '#F8FAFC',
        fontFamily: 'Plus Jakarta Sans, Inter, sans-serif',
        fontSize: 18,
        fontWeight: 600,
        borderRadius: 16,
        overflow: 'hidden'
      },
      p.style || {}
    );
    return React.createElement(
      'div',
      { style: style, className: p.className },
      React.createElement(Img, {
        src: resolved,
        style: { width: '100%', height: '100%', objectFit: (p.style && p.style.objectFit) || 'cover' }
      })
    );
  }

  function AudioComponent() {
    // Offline audio in CodeToVideoStudio is synthesized at 48kHz by ProceduralAudioEngine + 4-Track Mixer
    return null;
  }

  function Composition(props) {
    var p = props || {};
    if (p.component) {
      var exists = false;
      for (var i = 0; i < registeredCompositions.length; i++) {
        if (registeredCompositions[i].id === p.id) {
          registeredCompositions[i] = p;
          exists = true;
          break;
        }
      }
      if (!exists) registeredCompositions.push(p);
    }
    var Comp = p.component;
    if (!Comp) return null;
    return React.createElement(Comp, p.defaultProps || {});
  }

  function Still(props) {
    return Composition(Object.assign({}, props, { durationInFrames: 1 }));
  }

  function Folder(props) {
    return React.createElement(React.Fragment, null, props && props.children);
  }

  function registerRoot(RootComp) {
    registeredRootComponent = RootComp;
  }

  // ============================================================================
  // 6. @remotion/transitions (Real Dual-Sequence Overlap + clockWipe + timings)
  // ============================================================================
  function linearTiming(opts) {
    var o = opts || {};
    var dur = typeof o.durationInFrames === 'number' && o.durationInFrames > 0 ? o.durationInFrames : 15;
    var easing = typeof o.easing === 'function' ? resolveEasingFn(o.easing) : Easing.linear;
    return {
      type: 'linear',
      durationInFrames: dur,
      easing: easing,
      getDurationInFrames: function () { return dur; },
      getProgress: function (frame) {
        var p = Math.max(0, Math.min(1, frame / Math.max(1, dur)));
        return easing(p);
      }
    };
  }

  function springTiming(opts) {
    var o = opts || {};
    var cfg = o.config || { damping: 200 };
    var dur = typeof o.durationInFrames === 'number' && o.durationInFrames > 0 ? o.durationInFrames : 20;
    return {
      type: 'spring',
      config: cfg,
      durationInFrames: dur,
      getDurationInFrames: function () { return dur; },
      getProgress: function (frame, fps) {
        return Math.max(0, Math.min(1, remotionSpring({
          frame: frame,
          fps: fps || 30,
          config: cfg,
          durationInFrames: dur,
          durationRestThreshold: o.durationRestThreshold
        })));
      }
    };
  }

  function fadePresentation(opts) {
    return {
      type: 'fade',
      props: opts || {}
    };
  }

  function slidePresentation(opts) {
    var o = opts || {};
    return {
      type: 'slide',
      direction: o.direction || 'from-right',
      props: o
    };
  }

  function wipePresentation(opts) {
    var o = opts || {};
    return {
      type: 'wipe',
      direction: o.direction || 'from-left',
      props: o
    };
  }

  function flipPresentation(opts) {
    var o = opts || {};
    return {
      type: 'flip',
      direction: o.direction || 'from-right',
      perspective: o.perspective || 1000,
      props: o
    };
  }

  function clockWipePresentation(opts) {
    var o = opts || {};
    return {
      type: 'clock-wipe',
      width: o.width || 1080,
      height: o.height || 1920,
      props: o
    };
  }

  function computeClockWipePolygon(progress) {
    var p = Math.max(0, Math.min(1, progress));
    if (p <= 0.001) return 'polygon(50% 50%, 50% 0%, 50% 0%)';
    if (p >= 0.999) return 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';

    // Build high-precision radial sector polygon from top-center (12 o'clock) clockwise
    var pts = ['50% 50%', '50% 0%'];
    var steps = Math.max(6, Math.ceil(p * 36));
    var r = 145; // Overscan radius % to cover corners cleanly
    for (var i = 1; i <= steps; i++) {
      var a = (i / steps) * p * Math.PI * 2;
      var x = 50 + Math.sin(a) * r;
      var y = 50 - Math.cos(a) * r;
      pts.push(x.toFixed(2) + '% ' + y.toFixed(2) + '%');
    }
    return 'polygon(' + pts.join(', ') + ')';
  }

  function applyPresentationStyle(presentation, progress, directionRole) {
    var pres = presentation || { type: 'fade' };
    var p = Math.max(0, Math.min(1, progress));
    var isEntering = directionRole === 'entering';

    if (pres.type === 'slide') {
      var dir = pres.direction || 'from-right';
      var tx = 0, ty = 0;
      if (dir === 'from-right') tx = isEntering ? (1 - p) * 100 : -p * 100;
      else if (dir === 'from-left') tx = isEntering ? -(1 - p) * 100 : p * 100;
      else if (dir === 'from-bottom') ty = isEntering ? (1 - p) * 100 : -p * 100;
      else if (dir === 'from-top') ty = isEntering ? -(1 - p) * 100 : p * 100;
      return {
        transform: 'translate3d(' + tx.toFixed(3) + '%, ' + ty.toFixed(3) + '%, 0)',
        zIndex: isEntering ? 2 : 1
      };
    }

    if (pres.type === 'wipe') {
      if (!isEntering) return { zIndex: 1 };
      var wDir = pres.direction || 'from-left';
      var clip = 'inset(0 ' + ((1 - p) * 100).toFixed(2) + '% 0 0)';
      if (wDir === 'from-right') clip = 'inset(0 0 0 ' + ((1 - p) * 100).toFixed(2) + '%)';
      else if (wDir === 'from-top') clip = 'inset(0 0 ' + ((1 - p) * 100).toFixed(2) + '% 0)';
      else if (wDir === 'from-bottom') clip = 'inset(' + ((1 - p) * 100).toFixed(2) + '% 0 0 0)';
      return {
        clipPath: clip,
        WebkitClipPath: clip,
        zIndex: 2
      };
    }

    if (pres.type === 'clock-wipe') {
      if (!isEntering) return { zIndex: 1 };
      var poly = computeClockWipePolygon(p);
      return {
        clipPath: poly,
        WebkitClipPath: poly,
        zIndex: 2
      };
    }

    if (pres.type === 'flip') {
      var fDir = pres.direction || 'from-right';
      var persp = pres.perspective || 1000;
      var deg = isEntering ? (1 - p) * -180 : p * 180;
      if (fDir === 'from-left' || fDir === 'from-bottom') deg = -deg;
      var axis = (fDir === 'from-top' || fDir === 'from-bottom') ? 'rotateX' : 'rotateY';
      var visible = isEntering ? p >= 0.5 : p < 0.5;
      return {
        transform: 'perspective(' + persp + 'px) ' + axis + '(' + deg.toFixed(2) + 'deg)',
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
        opacity: visible ? 1 : 0,
        zIndex: visible ? 2 : 1
      };
    }

    // Default fade: keep exiting scene fully opaque behind entering scene or crossfade smoothly without dark dip
    return {
      opacity: isEntering ? p : 1,
      zIndex: isEntering ? 2 : 1
    };
  }

  function TransitionSeriesSequence(props) {
    return React.createElement(React.Fragment, null, props && props.children);
  }
  TransitionSeriesSequence.__isTransitionSequence = true;

  function TransitionSeriesTransition() {
    return null;
  }
  TransitionSeriesTransition.__isTransitionSpec = true;

  function TransitionSeries(props) {
    var p = props || {};
    var parentFrame = useCurrentFrame();
    var cfg = useVideoConfig();
    var fps = (cfg && cfg.fps) || 30;
    var rawChildren = React.Children.toArray(p.children);

    var sequences = [];
    var pendingTransition = null;
    for (var i = 0; i < rawChildren.length; i++) {
      var ch = rawChildren[i];
      if (!ch || !ch.props) continue;
      var isTrans = (ch.type && ch.type.__isTransitionSpec) || ch.props.timing || ch.props.presentation;
      if (isTrans) {
        var tDur = 15;
        if (ch.props.timing) {
          if (typeof ch.props.timing.getDurationInFrames === 'function') {
            tDur = ch.props.timing.getDurationInFrames({ fps: fps });
          } else if (typeof ch.props.timing.durationInFrames === 'number') {
            tDur = ch.props.timing.durationInFrames;
          }
        }
        pendingTransition = {
          durationInFrames: Math.max(1, tDur),
          timing: ch.props.timing || linearTiming({ durationInFrames: tDur }),
          presentation: ch.props.presentation || fadePresentation()
        };
      } else {
        var dur = typeof ch.props.durationInFrames === 'number' ? ch.props.durationInFrames : 60;
        var offset = typeof ch.props.offset === 'number' ? ch.props.offset : 0;
        sequences.push({
          key: ch.key || 'tseq_' + sequences.length,
          durationInFrames: dur,
          offset: offset,
          children: ch.props.children,
          style: ch.props.style,
          className: ch.props.className,
          enterTransition: pendingTransition,
          exitTransition: null
        });
        if (pendingTransition && sequences.length >= 2) {
          sequences[sequences.length - 2].exitTransition = pendingTransition;
        }
        pendingTransition = null;
      }
    }

    var cursor = 0;
    var rendered = [];
    for (var s = 0; s < sequences.length; s++) {
      var seq = sequences[s];
      if (seq.enterTransition) {
        cursor -= seq.enterTransition.durationInFrames;
      }
      cursor += seq.offset;
      var start = cursor;
      var end = start + seq.durationInFrames;
      cursor = end;

      var localF = parentFrame - start;
      if (localF < 0 || localF >= seq.durationInFrames) continue;

      var transStyle = {};
      if (seq.enterTransition && localF < seq.enterTransition.durationInFrames) {
        var enterTiming = seq.enterTransition.timing;
        var enterProg = enterTiming && typeof enterTiming.getProgress === 'function'
          ? enterTiming.getProgress(localF, fps)
          : localF / Math.max(1, seq.enterTransition.durationInFrames);
        transStyle = Object.assign(
          transStyle,
          applyPresentationStyle(seq.enterTransition.presentation, enterProg, 'entering')
        );
      } else if (seq.exitTransition && localF >= seq.durationInFrames - seq.exitTransition.durationInFrames) {
        var exitLocal = localF - (seq.durationInFrames - seq.exitTransition.durationInFrames);
        var exitTiming = seq.exitTransition.timing;
        var exitProg = exitTiming && typeof exitTiming.getProgress === 'function'
          ? exitTiming.getProgress(exitLocal, fps)
          : exitLocal / Math.max(1, seq.exitTransition.durationInFrames);
        transStyle = Object.assign(
          transStyle,
          applyPresentationStyle(seq.exitTransition.presentation, exitProg, 'exiting')
        );
      }

      var childCfg = Object.assign({}, cfg, { durationInFrames: seq.durationInFrames });
      rendered.push(
        React.createElement(
          VideoConfigContext.Provider,
          { key: seq.key, value: childCfg },
          React.createElement(
            FrameContext.Provider,
            { value: localF },
            React.createElement(
              AbsoluteFill,
              { style: Object.assign({}, seq.style || {}, transStyle), className: seq.className },
              seq.children
            )
          )
        )
      );
    }

    return React.createElement(AbsoluteFill, { style: p.style, className: p.className }, rendered);
  }
  TransitionSeries.Sequence = TransitionSeriesSequence;
  TransitionSeries.Transition = TransitionSeriesTransition;

  // ============================================================================
  // 7. @remotion/shapes (Components + make* Generators)
  // ============================================================================
  function makeRect(opts) {
    var o = opts || {};
    var w = Number(o.width || 100);
    var h = Number(o.height || 100);
    var r = Math.min(w / 2, h / 2, Math.max(0, Number(o.cornerRadius || 0)));
    var d;
    if (r <= 0) {
      d = 'M 0 0 L ' + w + ' 0 L ' + w + ' ' + h + ' L 0 ' + h + ' Z';
    } else {
      d =
        'M ' + r + ' 0 ' +
        'L ' + (w - r) + ' 0 ' +
        'Q ' + w + ' 0 ' + w + ' ' + r + ' ' +
        'L ' + w + ' ' + (h - r) + ' ' +
        'Q ' + w + ' ' + h + ' ' + (w - r) + ' ' + h + ' ' +
        'L ' + r + ' ' + h + ' ' +
        'Q 0 ' + h + ' 0 ' + (h - r) + ' ' +
        'L 0 ' + r + ' ' +
        'Q 0 0 ' + r + ' 0 Z';
    }
    return {
      path: d,
      width: w,
      height: h,
      transformOrigin: (w / 2) + ' ' + (h / 2),
      instructions: []
    };
  }

  function makeCircle(opts) {
    var o = opts || {};
    var r = Number(o.radius || 50);
    var d =
      'M ' + r + ' 0 ' +
      'A ' + r + ' ' + r + ' 0 1 0 ' + r + ' ' + (r * 2) + ' ' +
      'A ' + r + ' ' + r + ' 0 1 0 ' + r + ' 0 Z';
    return {
      path: d,
      width: r * 2,
      height: r * 2,
      transformOrigin: r + ' ' + r,
      instructions: []
    };
  }

  function makeTriangle(opts) {
    var o = opts || {};
    var len = Number(o.length || 100);
    var dir = o.direction || 'up';
    var h = Number((len * Math.sqrt(3) / 2).toFixed(3));
    var d = 'M ' + (len / 2) + ' 0 L ' + len + ' ' + h + ' L 0 ' + h + ' Z';
    var w = len, ht = h;
    if (dir === 'down') {
      d = 'M 0 0 L ' + len + ' 0 L ' + (len / 2) + ' ' + h + ' Z';
    } else if (dir === 'right') {
      w = h; ht = len;
      d = 'M 0 0 L ' + h + ' ' + (len / 2) + ' L 0 ' + len + ' Z';
    } else if (dir === 'left') {
      w = h; ht = len;
      d = 'M ' + h + ' 0 L ' + h + ' ' + len + ' L 0 ' + (len / 2) + ' Z';
    }
    return {
      path: d,
      width: w,
      height: ht,
      transformOrigin: (w / 2) + ' ' + (ht / 2),
      instructions: []
    };
  }

  function makeStar(opts) {
    var o = opts || {};
    var outer = Number(o.outerRadius || 50);
    var inner = Number(o.innerRadius || 25);
    var ptsCount = Math.max(3, Number(o.points || 5));
    var coords = [];
    for (var i = 0; i < ptsCount * 2; i++) {
      var r = i % 2 === 0 ? outer : inner;
      var a = (i * Math.PI) / ptsCount - Math.PI / 2;
      var x = outer + Math.cos(a) * r;
      var y = outer + Math.sin(a) * r;
      coords.push((i === 0 ? 'M ' : 'L ') + x.toFixed(2) + ' ' + y.toFixed(2));
    }
    var d = coords.join(' ') + ' Z';
    return {
      path: d,
      width: outer * 2,
      height: outer * 2,
      transformOrigin: outer + ' ' + outer,
      instructions: []
    };
  }

  function makePolygon(opts) {
    var o = opts || {};
    var r = Number(o.radius || 50);
    var ptsCount = Math.max(3, Number(o.points || 6));
    var coords = [];
    for (var i = 0; i < ptsCount; i++) {
      var a = (i * 2 * Math.PI) / ptsCount - Math.PI / 2;
      var x = r + Math.cos(a) * r;
      var y = r + Math.sin(a) * r;
      coords.push((i === 0 ? 'M ' : 'L ') + x.toFixed(2) + ' ' + y.toFixed(2));
    }
    var d = coords.join(' ') + ' Z';
    return {
      path: d,
      width: r * 2,
      height: r * 2,
      transformOrigin: r + ' ' + r,
      instructions: []
    };
  }

  function makePie(opts) {
    var o = opts || {};
    var r = Number(o.radius || 50);
    var progress = Math.max(0, Math.min(1, o.progress != null ? Number(o.progress) : 1));
    var rotation = Number(o.rotation || 0);
    var ccw = Boolean(o.counterClockwise);
    var d;
    if (progress <= 0.0001) {
      d = 'M ' + r + ' ' + r + ' Z';
    } else if (progress >= 0.9999) {
      d = makeCircle({ radius: r }).path;
    } else {
      var startAngle = -Math.PI / 2 + rotation;
      var delta = (ccw ? -1 : 1) * progress * Math.PI * 2;
      var endAngle = startAngle + delta;
      var x1 = r + r * Math.cos(startAngle);
      var y1 = r + r * Math.sin(startAngle);
      var x2 = r + r * Math.cos(endAngle);
      var y2 = r + r * Math.sin(endAngle);
      var largeArc = progress > 0.5 ? 1 : 0;
      var sweep = ccw ? 0 : 1;
      d =
        'M ' + r + ' ' + r + ' ' +
        'L ' + x1.toFixed(3) + ' ' + y1.toFixed(3) + ' ' +
        'A ' + r + ' ' + r + ' 0 ' + largeArc + ' ' + sweep + ' ' + x2.toFixed(3) + ' ' + y2.toFixed(3) + ' Z';
    }
    return {
      path: d,
      width: r * 2,
      height: r * 2,
      transformOrigin: r + ' ' + r,
      instructions: []
    };
  }

  function renderShapeSvg(shapeObj, props) {
    var p = props || {};
    return React.createElement(
      'svg',
      {
        width: shapeObj.width,
        height: shapeObj.height,
        viewBox: '0 0 ' + shapeObj.width + ' ' + shapeObj.height,
        style: Object.assign({ overflow: 'visible' }, p.style || {}),
        className: p.className
      },
      React.createElement('path', {
        d: shapeObj.path,
        fill: p.fill || '#3B82F6',
        stroke: p.stroke || 'none',
        strokeWidth: p.strokeWidth || 0,
        strokeLinecap: p.strokeLinecap || 'round',
        strokeLinejoin: p.strokeLinejoin || 'round'
      })
    );
  }

  var RemotionShapes = {
    makeRect: makeRect,
    makeCircle: makeCircle,
    makeTriangle: makeTriangle,
    makeStar: makeStar,
    makePolygon: makePolygon,
    makePie: makePie,
    Rect: function (props) { return renderShapeSvg(makeRect(props), props); },
    Circle: function (props) { return renderShapeSvg(makeCircle(props), props); },
    Triangle: function (props) { return renderShapeSvg(makeTriangle(props), props); },
    Star: function (props) { return renderShapeSvg(makeStar(props), props); },
    Polygon: function (props) { return renderShapeSvg(makePolygon(props), props); },
    Pie: function (props) { return renderShapeSvg(makePie(props), props); }
  };

  // ============================================================================
  // 8. @remotion/paths (Real SVG Path Length, Sampling, Tangent & Morphing)
  // ============================================================================
  var sharedSvgPathEl = null;
  function getOffscreenSvgPath(d) {
    try {
      if (typeof document !== 'undefined' && document.createElementNS) {
        if (!sharedSvgPathEl) {
          sharedSvgPathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        }
        sharedSvgPathEl.setAttribute('d', String(d || 'M 0 0'));
        return sharedSvgPathEl;
      }
    } catch (_e) {}
    return null;
  }

  // Analytical polyline sampler fallback when SVG DOM measurement is unavailable
  function samplePathAnalytical(d) {
    var str = String(d || 'M 0 0');
    var tokens = str.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [];
    var pts = [];
    var cx = 0, cy = 0, sx = 0, sy = 0;
    var cmd = 'M';
    var i = 0;

    function pushPt(x, y) {
      if (pts.length === 0) {
        pts.push({ x: x, y: y, dist: 0 });
      } else {
        var prev = pts[pts.length - 1];
        var dSeg = Math.hypot(x - prev.x, y - prev.y);
        pts.push({ x: x, y: y, dist: prev.dist + dSeg });
      }
    }

    while (i < tokens.length) {
      var tk = tokens[i];
      if (/^[a-zA-Z]$/.test(tk)) {
        cmd = tk;
        i++;
      }
      if (cmd === 'M' || cmd === 'L') {
        cx = Number(tokens[i++]) || 0;
        cy = Number(tokens[i++]) || 0;
        if (cmd === 'M') { sx = cx; sy = cy; cmd = 'L'; }
        pushPt(cx, cy);
      } else if (cmd === 'm' || cmd === 'l') {
        cx += Number(tokens[i++]) || 0;
        cy += Number(tokens[i++]) || 0;
        if (cmd === 'm') { sx = cx; sy = cy; cmd = 'l'; }
        pushPt(cx, cy);
      } else if (cmd === 'H') {
        cx = Number(tokens[i++]) || 0;
        pushPt(cx, cy);
      } else if (cmd === 'h') {
        cx += Number(tokens[i++]) || 0;
        pushPt(cx, cy);
      } else if (cmd === 'V') {
        cy = Number(tokens[i++]) || 0;
        pushPt(cx, cy);
      } else if (cmd === 'v') {
        cy += Number(tokens[i++]) || 0;
        pushPt(cx, cy);
      } else if (cmd === 'C' || cmd === 'c') {
        var relC = cmd === 'c';
        var x1 = (relC ? cx : 0) + (Number(tokens[i++]) || 0);
        var y1 = (relC ? cy : 0) + (Number(tokens[i++]) || 0);
        var x2 = (relC ? cx : 0) + (Number(tokens[i++]) || 0);
        var y2 = (relC ? cy : 0) + (Number(tokens[i++]) || 0);
        var x3 = (relC ? cx : 0) + (Number(tokens[i++]) || 0);
        var y3 = (relC ? cy : 0) + (Number(tokens[i++]) || 0);
        var x0 = cx, y0 = cy;
        for (var s = 1; s <= 16; s++) {
          var t = s / 16, mt = 1 - t;
          var bx = mt * mt * mt * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3;
          var by = mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3;
          pushPt(bx, by);
        }
        cx = x3; cy = y3;
      } else if (cmd === 'Q' || cmd === 'q') {
        var relQ = cmd === 'q';
        var qx1 = (relQ ? cx : 0) + (Number(tokens[i++]) || 0);
        var qy1 = (relQ ? cy : 0) + (Number(tokens[i++]) || 0);
        var qx2 = (relQ ? cx : 0) + (Number(tokens[i++]) || 0);
        var qy2 = (relQ ? cy : 0) + (Number(tokens[i++]) || 0);
        var qx0 = cx, qy0 = cy;
        for (var sq = 1; sq <= 12; sq++) {
          var tq = sq / 12, mtq = 1 - tq;
          pushPt(
            mtq * mtq * qx0 + 2 * mtq * tq * qx1 + tq * tq * qx2,
            mtq * mtq * qy0 + 2 * mtq * tq * qy1 + tq * tq * qy2
          );
        }
        cx = qx2; cy = qy2;
      } else if (cmd === 'Z' || cmd === 'z') {
        cx = sx; cy = sy;
        pushPt(cx, cy);
      } else {
        i++;
      }
    }
    if (pts.length === 0) pts.push({ x: 0, y: 0, dist: 0 });
    return pts;
  }

  function getLength(pathStr) {
    var el = getOffscreenSvgPath(pathStr);
    if (el && typeof el.getTotalLength === 'function') {
      try {
        var len = el.getTotalLength();
        if (typeof len === 'number' && len > 0 && isFinite(len)) return len;
      } catch (_e) {}
    }
    var pts = samplePathAnalytical(pathStr);
    var total = pts[pts.length - 1].dist;
    return total > 0 ? total : 100;
  }

  function getPointAtLength(pathStr, distance) {
    var len = getLength(pathStr);
    var target = Math.max(0, Math.min(len, Number(distance) || 0));
    var el = getOffscreenSvgPath(pathStr);
    if (el && typeof el.getPointAtLength === 'function') {
      try {
        var pt = el.getPointAtLength(target);
        if (pt && typeof pt.x === 'number') return { x: pt.x, y: pt.y };
      } catch (_e) {}
    }
    var pts = samplePathAnalytical(pathStr);
    for (var i = 0; i < pts.length - 1; i++) {
      if (target >= pts[i].dist && target <= pts[i + 1].dist) {
        var span = pts[i + 1].dist - pts[i].dist;
        var u = span > 1e-6 ? (target - pts[i].dist) / span : 0;
        return {
          x: pts[i].x + (pts[i + 1].x - pts[i].x) * u,
          y: pts[i].y + (pts[i + 1].y - pts[i].y) * u
        };
      }
    }
    var last = pts[pts.length - 1];
    return { x: last.x, y: last.y };
  }

  function getTangentAtLength(pathStr, distance) {
    var len = getLength(pathStr);
    var delta = Math.max(0.5, len * 0.005);
    var d0 = Math.max(0, Math.min(len, (Number(distance) || 0) - delta));
    var d1 = Math.max(0, Math.min(len, (Number(distance) || 0) + delta));
    var p0 = getPointAtLength(pathStr, d0);
    var p1 = getPointAtLength(pathStr, d1);
    var dx = p1.x - p0.x;
    var dy = p1.y - p0.y;
    var mag = Math.hypot(dx, dy) || 1;
    return { x: dx / mag, y: dy / mag };
  }

  function evolvePath(progress, pathStr) {
    var p = Math.max(0, Math.min(1, Number(progress) || 0));
    var len = getLength(pathStr);
    return {
      strokeDasharray: len + ' ' + len,
      strokeDashoffset: len * (1 - p)
    };
  }

  function interpolatePath(progress, pathA, pathB) {
    var p = Math.max(0, Math.min(1, Number(progress) || 0));
    if (p <= 0) return String(pathA || '');
    if (p >= 1) return String(pathB || '');

    // Fast path: if both strings share identical command token topology, interpolate numbers directly
    var strA = String(pathA || '');
    var strB = String(pathB || '');
    var numRe = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g;
    var cmdA = strA.replace(numRe, '#');
    var cmdB = strB.replace(numRe, '#');
    if (cmdA === cmdB) {
      var numsA = strA.match(numRe) || [];
      var numsB = strB.match(numRe) || [];
      if (numsA.length === numsB.length && numsA.length > 0) {
        var idx = 0;
        return strA.replace(numRe, function () {
          var a = Number(numsA[idx]) || 0;
          var b = Number(numsB[idx]) || 0;
          idx++;
          return (a + (b - a) * p).toFixed(2);
        });
      }
    }

    // General path morphing via uniform arc-length resampling (48 samples)
    var samples = 48;
    var lenA = getLength(strA);
    var lenB = getLength(strB);
    var out = [];
    for (var i = 0; i <= samples; i++) {
      var u = i / samples;
      var ptA = getPointAtLength(strA, u * lenA);
      var ptB = getPointAtLength(strB, u * lenB);
      var mx = ptA.x + (ptB.x - ptA.x) * p;
      var my = ptA.y + (ptB.y - ptA.y) * p;
      out.push((i === 0 ? 'M ' : 'L ') + mx.toFixed(2) + ' ' + my.toFixed(2));
    }
    return out.join(' ');
  }

  function reversePath(pathStr) {
    var len = getLength(pathStr);
    var samples = 40;
    var out = [];
    for (var i = samples; i >= 0; i--) {
      var pt = getPointAtLength(pathStr, (i / samples) * len);
      out.push((i === samples ? 'M ' : 'L ') + pt.x.toFixed(2) + ' ' + pt.y.toFixed(2));
    }
    return out.join(' ');
  }

  var RemotionPaths = {
    getLength: getLength,
    getPointAtLength: getPointAtLength,
    getTangentAtLength: getTangentAtLength,
    evolvePath: evolvePath,
    interpolatePath: interpolatePath,
    reversePath: reversePath,
    resetPath: function (d) { return String(d || ''); }
  };

  // ============================================================================
  // 9. @remotion/noise (Smooth Deterministic 2D / 3D / 4D Gradient Lattice Noise)
  // ============================================================================
  function fadeCurve(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function lerpNum(a, b, t) {
    return a + t * (b - a);
  }

  function hashSeedInt(seed) {
    var str = String(seed != null ? seed : 'remotion');
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function latticeHash(seedInt, ix, iy, iz, iw) {
    var h = seedInt ^ Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(iz | 0, 2147483647) ^ Math.imul(iw | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483647.5 - 1.0; // [-1, 1]
  }

  function noise2D(seed, x, y) {
    var s = hashSeedInt(seed);
    var nx = Number(x) || 0;
    var ny = Number(y) || 0;
    var x0 = Math.floor(nx), y0 = Math.floor(ny);
    var fx = nx - x0, fy = ny - y0;
    var u = fadeCurve(fx), v = fadeCurve(fy);
    var n00 = latticeHash(s, x0, y0, 0, 0);
    var n10 = latticeHash(s, x0 + 1, y0, 0, 0);
    var n01 = latticeHash(s, x0, y0 + 1, 0, 0);
    var n11 = latticeHash(s, x0 + 1, y0 + 1, 0, 0);
    return lerpNum(lerpNum(n00, n10, u), lerpNum(n01, n11, u), v);
  }

  function noise3D(seed, x, y, z) {
    var s = hashSeedInt(seed);
    var nx = Number(x) || 0, ny = Number(y) || 0, nz = Number(z) || 0;
    var x0 = Math.floor(nx), y0 = Math.floor(ny), z0 = Math.floor(nz);
    var u = fadeCurve(nx - x0), v = fadeCurve(ny - y0), w = fadeCurve(nz - z0);
    var c00 = lerpNum(latticeHash(s, x0, y0, z0, 0), latticeHash(s, x0 + 1, y0, z0, 0), u);
    var c10 = lerpNum(latticeHash(s, x0, y0 + 1, z0, 0), latticeHash(s, x0 + 1, y0 + 1, z0, 0), u);
    var c01 = lerpNum(latticeHash(s, x0, y0, z0 + 1, 0), latticeHash(s, x0 + 1, y0, z0 + 1, 0), u);
    var c11 = lerpNum(latticeHash(s, x0, y0 + 1, z0 + 1, 0), latticeHash(s, x0 + 1, y0 + 1, z0 + 1, 0), u);
    return lerpNum(lerpNum(c00, c10, v), lerpNum(c01, c11, v), w);
  }

  function noise4D(seed, x, y, z, wCoord) {
    var s = hashSeedInt(seed);
    var nw = Number(wCoord) || 0;
    var w0 = Math.floor(nw);
    var fw = fadeCurve(nw - w0);
    var a = noise3D(s ^ Math.imul(w0, 1597334677), x, y, z);
    var b = noise3D(s ^ Math.imul(w0 + 1, 1597334677), x, y, z);
    return lerpNum(a, b, fw);
  }

  var RemotionNoise = {
    noise2D: noise2D,
    noise3D: noise3D,
    noise4D: noise4D
  };

  // ============================================================================
  // 10. @remotion/layout-utils & @remotion/motion-blur & @remotion/google-fonts
  // ============================================================================
  var RemotionLayoutUtils = {
    measureText: function (opts) {
      var o = opts || {};
      var text = String(o.text || '');
      var fontSize = Number(o.fontSize || 32);
      return {
        width: Math.max(10, text.length * fontSize * 0.56),
        height: fontSize * 1.2
      };
    },
    fitText: function (opts) {
      var o = opts || {};
      var withinWidth = Number(o.withinWidth || 800);
      var text = String(o.text || 'TEXT');
      var est = Math.floor(withinWidth / Math.max(1, text.length * 0.58));
      return { fontSize: Math.max(12, Math.min(240, est)) };
    },
    fitTextOnNLines: function (opts) {
      var o = opts || {};
      var maxLines = Math.max(1, Number(o.maxLines || 2));
      var maxBoxWidth = Number(o.maxBoxWidth || 800);
      var text = String(o.text || 'TEXT');
      var est = Math.floor((maxBoxWidth * maxLines) / Math.max(1, text.length * 0.6));
      return { fontSize: Math.max(12, Math.min(180, est)) };
    },
    fillTextBox: function () {
      return {
        add: function () { return { exceedsBox: false, newLine: false }; }
      };
    }
  };

  var RemotionMotionBlur = {
    Trail: function (props) {
      var p = props || {};
      var layers = Math.min(6, Math.max(1, Number(p.layers || 3)));
      var lagInFrames = Number(p.lagInFrames || 0.4);
      var trailOpacity = Number(p.trailOpacity != null ? p.trailOpacity : 0.45);
      var frame = useCurrentFrame();
      var items = [];
      for (var i = layers - 1; i >= 0; i--) {
        var subFrame = Math.max(0, frame - i * lagInFrames);
        var op = i === 0 ? 1 : Math.pow(trailOpacity, i);
        items.push(
          React.createElement(
            FrameContext.Provider,
            { key: 'trail_' + i, value: subFrame },
            React.createElement(AbsoluteFill, { style: { opacity: op } }, p.children)
          )
        );
      }
      return React.createElement(AbsoluteFill, null, items);
    },
    CameraMotionBlur: function (props) {
      return React.createElement(AbsoluteFill, null, props && props.children);
    }
  };

  function makeFontLoader(familyName) {
    return {
      fontFamily: familyName,
      loadFont: function () {
        return {
          fontFamily: familyName,
          waitUntilDone: function () { return Promise.resolve(); }
        };
      }
    };
  }

  // ============================================================================
  // 11. 'lucide-react' (70+ Crisp Vector SVG Icons + ES6 Proxy Fallback)
  // ============================================================================
  var LUCIDE_PATHS = {
    Sparkles: 'M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z',
    Star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
    Check: 'M20 6L9 17l-5-5',
    CheckCircle: 'M22 11.08V12a10 10 0 1 1-5.93-9.14 M22 4L12 14.01l-3-3',
    CheckCircle2: 'M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z M9 12l2 2 4-4',
    ArrowRight: 'M5 12h14 M12 5l7 7-7 7',
    ArrowLeft: 'M19 12H5 M12 19l-7-7 7-7',
    ArrowUp: 'M12 19V5 M5 12l7-7 7 7',
    ArrowDown: 'M12 5v14 M19 12l-7 7-7-7',
    ArrowUpRight: 'M7 17L17 7 M7 7h10v10',
    ChevronRight: 'M9 18l6-6-6-6',
    ChevronLeft: 'M15 18l-6-6 6-6',
    ChevronUp: 'M18 15l-6-6-6 6',
    ChevronDown: 'M6 9l6 6 6-6',
    Zap: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
    Flame: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z',
    Heart: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
    Shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
    ShieldCheck: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z M9 12l2 2 4-4',
    TrendingUp: 'M23 6l-9.5 9.5-5-5L1 18 M17 6h6v6',
    TrendingDown: 'M23 18l-9.5-9.5-5 5L1 6 M17 18h6v-6',
    BarChart2: 'M18 20V10 M12 20V4 M6 20v-6',
    BarChart3: 'M3 3v18h18 M18 17V9 M13 17V5 M8 17v-3',
    PieChart: 'M21.21 15.89A10 10 0 1 1 8 2.83 M22 12A10 10 0 0 0 12 2v10z',
    Activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
    Play: 'M5 3l14 9-14 9V3z',
    Pause: 'M6 4h4v16H6z M14 4h4v16h-4z',
    Volume2: 'M11 5L6 9H2v6h4l5 4V5z M19.07 4.93a10 10 0 0 1 0 14.14 M15.54 8.46a5 5 0 0 1 0 7.07',
    Music: 'M9 18V5l12-2v13 M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    Mic: 'M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z M19 10v2a7 7 0 0 1-14 0v-2 M12 19v4 M8 23h8',
    Layers: 'M12 2L2 7l10 5 10-5-10-5z M2 17l10 5 10-5 M2 12l10 5 10-5',
    Cpu: 'M4 4h16v16H4z M9 9h6v6H9z M9 1v3 M15 1v3 M9 20v3 M15 20v3 M20 9h3 M20 14h3 M1 9h3 M1 14h3',
    Globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
    Award: 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M8.21 13.89L7 23l5-3 5 3-1.21-9.12',
    Crown: 'M2 4l3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14',
    Gem: 'M6 3h12l4 6-10 13L2 9z M2 9h20',
    Clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 6v6l4 2',
    Timer: 'M10 2h4 M12 14l3-3 M12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
    Calendar: 'M3 4h18v18H3z M16 2v4 M8 2v4 M3 10h18',
    Camera: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    Video: 'M23 7l-7 5 7 5V7z M1 5h15v14H1z',
    Film: 'M2 2h20v20H2z M7 2v20 M17 2v20 M2 12h20 M2 7h5 M2 17h5 M17 17h5 M17 7h5',
    Image: 'M3 3h18v18H3z M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M21 15l-5-5L5 21',
    Aperture: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M14.31 8l5.74 9.94 M9.69 8h11.48 M7.38 12l5.74-9.94 M9.69 16L3.95 6.06 M14.31 16H2.83 M16.62 12l-5.74 9.94',
    Eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    Lock: 'M3 11h18v11H3z M7 11V7a5 5 0 0 1 10 0v4',
    Unlock: 'M3 11h18v11H3z M7 11V7a5 5 0 0 1 9.9-1',
    Key: 'M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4',
    Search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35',
    Bell: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9 M13.73 21a2 2 0 0 1-3.46 0',
    Send: 'M22 2L11 13 M22 2l-7 20-4-9-9-4 20-7z',
    Share2: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M8.59 13.51l6.83 3.98 M15.41 6.51l-6.82 3.98',
    Download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3',
    Upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12',
    RefreshCw: 'M23 4v6h-6 M1 20v-6h6 M3.51 9a9 9 0 0 1 14.85-3.36L23 10 M1 14l4.64 4.36A9 9 0 0 0 20.49 15',
    Settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9',
    Sliders: 'M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6',
    Smartphone: 'M5 2h14v20H5z M12 18h.01',
    Monitor: 'M2 3h20v14H2z M8 21h8 M12 17v4',
    ShoppingBag: 'M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z M3 6h18 M16 10a4 4 0 0 1-8 0',
    ShoppingCart: 'M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2z M20 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2z M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6',
    CreditCard: 'M1 4h22v16H1z M1 10h22',
    DollarSign: 'M12 1v22 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
    Briefcase: 'M2 7h20v14H2z M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16',
    Target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    Compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z',
    MapPin: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    Navigation: 'M3 11l19-9-9 19-2-8-8-2z',
    Rocket: 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z',
    Leaf: 'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12',
    Droplet: 'M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z',
    Droplets: 'M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97',
    Sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.22 4.22l1.42 1.42 M18.36 18.36l1.42 1.42 M1 12h2 M21 12h2 M4.22 19.78l1.42-1.42 M18.36 5.64l1.42-1.42',
    Moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
    Cloud: 'M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z',
    Wind: 'M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2',
    BookOpen: 'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z',
    GraduationCap: 'M22 10v6M2 10l10-5 10 5-10 5z M6 12v5c3 3 9 3 12 0v-5',
    Code: 'M16 18l6-6-6-6 M8 6l-6 6 6 6',
    Terminal: 'M4 17l6-6-6-6 M12 19h8',
    Database: 'M12 8c4.97 0 9-1.34 9-3s-4.03-3-9-3-9 1.34-9 3 4.03 3 9 3z M21 12c0 1.66-4 3-9 3s-9-1.34-9-3 M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5',
    Box: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12',
    Package: 'M16.5 9.4l-9-5.19 M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12',
    User: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    Users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
    MessageCircle: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
    Quote: 'M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z',
    Plus: 'M12 5v14 M5 12h14',
    Minus: 'M5 12h14',
    X: 'M18 6L6 18 M6 6l12 12',
    Info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 16v-4 M12 8h.01',
    AlertTriangle: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z M12 9v4 M12 17h.01',
    AlertCircle: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 8v4 M12 16h.01',
    Wifi: 'M5 12.55a11 11 0 0 1 14.08 0 M1.42 9a16 16 0 0 1 21.16 0 M8.53 16.11a6 6 0 0 1 6.95 0 M12 20h.01',
    BatteryCharging: 'M5 18H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.19M15 6h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3.19 M23 13v-2 M11 6l-4 6h6l-4 6'
  };

  function makeLucideIcon(name) {
    var d = LUCIDE_PATHS[name] || LUCIDE_PATHS.Sparkles;
    return function LucideIcon(props) {
      var p = props || {};
      var size = p.size || 24;
      var color = p.color || 'currentColor';
      var strokeWidth = p.strokeWidth || 2;
      return React.createElement(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: p.fill || 'none',
          stroke: color,
          strokeWidth: strokeWidth,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          style: p.style,
          className: p.className
        },
        React.createElement('path', { d: d })
      );
    };
  }

  var LucideIconsProxy = typeof Proxy === 'function'
    ? new Proxy(
        {},
        {
          get: function (_target, prop) {
            if (prop === '__esModule') return true;
            return makeLucideIcon(String(prop));
          }
        }
      )
    : (function () {
        var obj = {};
        Object.keys(LUCIDE_PATHS).forEach(function (k) { obj[k] = makeLucideIcon(k); });
        return obj;
      })();

  // ============================================================================
  // 12. DETERMINISTIC THREE.JS CONTEXT GUARD & MODULE REGISTRY
  // ============================================================================
  var RemotionCore = {
    __esModule: true,
    AbsoluteFill: AbsoluteFill,
    Sequence: Sequence,
    Series: Series,
    Loop: Loop,
    Freeze: Freeze,
    Img: Img,
    Video: VideoComponent,
    OffthreadVideo: VideoComponent,
    Audio: AudioComponent,
    Html5Audio: AudioComponent,
    Html5Video: VideoComponent,
    Composition: Composition,
    Still: Still,
    Folder: Folder,
    registerRoot: registerRoot,
    useCurrentFrame: useCurrentFrame,
    useVideoConfig: useVideoConfig,
    interpolate: remotionInterpolate,
    interpolateColors: interpolateColors,
    spring: remotionSpring,
    measureSpring: function (opts) {
      var o = opts || {};
      var fps = typeof o.fps === 'number' && o.fps > 0 ? o.fps : 30;
      return Math.ceil(measureSpringDuration(o.config || {}, o.threshold) * fps);
    },
    Easing: Easing,
    random: remotionRandom,
    staticFile: resolveStaticFile,
    continueRender: continueRender,
    delayRender: delayRender,
    getInputProps: getInputProps,
    Internals: {}
  };

  var RemotionTransitions = {
    __esModule: true,
    TransitionSeries: TransitionSeries,
    linearTiming: linearTiming,
    springTiming: springTiming,
    useTransitionProgress: function () {
      var frame = useCurrentFrame();
      return {
        entering: Math.min(1, frame / 15),
        exiting: 0
      };
    }
  };

  var ReactJsxRuntime = {
    Fragment: React.Fragment,
    jsx: function (type, props, key) {
      var p = Object.assign({}, props || {});
      if (key !== undefined) p.key = key;
      return React.createElement(type, p);
    },
    jsxs: function (type, props, key) {
      var p = Object.assign({}, props || {});
      if (key !== undefined) p.key = key;
      return React.createElement(type, p);
    }
  };

  var FORBIDDEN_PACKAGES = {
    zod: 'Gunakan plain TypeScript interface + default props di MainVideo(props), bukan "zod".',
    '@remotion/media': 'Gunakan <Video>, <Img>, atau <Audio> langsung dari paket "remotion".',
    '@remotion/effects': 'Gunakan CSS filter / SVG filter atau @remotion/transitions secara offline.',
    '@remotion/fonts': 'Font offline (Plus Jakarta Sans, Inter, Playfair Display, Instrument Serif, JetBrains Mono) sudah aktif otomatis tanpa @remotion/fonts.',
    '@remotion/lottie': 'Lottie eksternal tidak tersedia offline; gunakan @remotion/shapes + @remotion/paths.',
    '@remotion/gif': 'Gunakan <Img> atau komponen SVG/Canvas deterministik.'
  };

  var MODULE_MAP = {
    react: Object.assign({ default: React, __esModule: true }, React),
    'react-dom': Object.assign({ default: global.ReactDOM, __esModule: true }, global.ReactDOM || {}),
    'react-dom/client': Object.assign({ default: global.ReactDOM, __esModule: true }, global.ReactDOM || {}),
    'react/jsx-runtime': ReactJsxRuntime,
    'react/jsx-dev-runtime': ReactJsxRuntime,
    remotion: RemotionCore,
    '@remotion/transitions': RemotionTransitions,
    '@remotion/transitions/fade': { __esModule: true, fade: fadePresentation, default: fadePresentation },
    '@remotion/transitions/slide': { __esModule: true, slide: slidePresentation, default: slidePresentation },
    '@remotion/transitions/wipe': { __esModule: true, wipe: wipePresentation, default: wipePresentation },
    '@remotion/transitions/flip': { __esModule: true, flip: flipPresentation, default: flipPresentation },
    '@remotion/transitions/clock-wipe': { __esModule: true, clockWipe: clockWipePresentation, default: clockWipePresentation },
    '@remotion/shapes': Object.assign({ __esModule: true }, RemotionShapes),
    '@remotion/paths': Object.assign({ __esModule: true }, RemotionPaths),
    '@remotion/noise': Object.assign({ __esModule: true }, RemotionNoise),
    '@remotion/layout-utils': Object.assign({ __esModule: true }, RemotionLayoutUtils),
    '@remotion/motion-blur': Object.assign({ __esModule: true }, RemotionMotionBlur),
    '@remotion/google-fonts/PlusJakartaSans': makeFontLoader('Plus Jakarta Sans'),
    '@remotion/google-fonts/PlayfairDisplay': makeFontLoader('Playfair Display'),
    '@remotion/google-fonts/InstrumentSerif': makeFontLoader('Instrument Serif'),
    '@remotion/google-fonts/Inter': makeFontLoader('Inter'),
    '@remotion/google-fonts/JetBrainsMono': makeFontLoader('JetBrains Mono'),
    'lucide-react': LucideIconsProxy,
    three: global.THREE || {}
  };

  function requireModule(name) {
    var modName = String(name || '').trim();
    if (modName === 'three') return global.THREE || {};
    if (MODULE_MAP[modName]) return MODULE_MAP[modName];
    if (FORBIDDEN_PACKAGES[modName]) {
      throw new Error('[Mode Offline v8.0] Paket "' + modName + '" tidak diizinkan. ' + FORBIDDEN_PACKAGES[modName]);
    }
    if (/^https?:\/\//i.test(modName)) {
      throw new Error('[Mode Offline v8.0] Import URL eksternal ("' + modName + '") dilarang. Gunakan paket offline dari Allowlist v8.0.');
    }
    if (modName.startsWith('./') || modName.startsWith('../')) {
      throw new Error('[Mode Offline v8.0] Relative import ("' + modName + '") dilarang. Seluruh komponen wajib berada dalam satu file TSX mandiri (Single-File).');
    }
    if (modName.startsWith('@remotion/google-fonts/')) {
      var rawFont = modName.split('/').pop() || 'PlusJakartaSans';
      var spacedFont = rawFont.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
      var onlineMap = global.__STUDIO_ONLINE_ASSET_MAP__;
      var loadedFams = (onlineMap && Array.isArray(onlineMap.fontFamilies)) ? onlineMap.fontFamilies : [];
      var isOnlineLoaded = false;
      for (var fIdx = 0; fIdx < loadedFams.length; fIdx++) {
        var lf = String(loadedFams[fIdx] || '').toLowerCase();
        if (lf === spacedFont.toLowerCase() || lf.replace(/\s+/g, '') === rawFont.toLowerCase()) {
          spacedFont = String(loadedFams[fIdx]);
          isOnlineLoaded = true;
          break;
        }
      }
      if (isOnlineLoaded) {
        var fallbackBase = /playfair|serif|cinzel|cormorant|lora|bodoni|fraunces/i.test(rawFont)
          ? "'Playfair Display'"
          : (/mono|code|jetbrains/i.test(rawFont) ? "'JetBrains Mono'" : "'Plus Jakarta Sans'");
        return makeFontLoader("'" + spacedFont + "', " + fallbackBase);
      }
      if (/playfair|serif|cinzel|cormorant|lora|bodoni|fraunces/i.test(rawFont)) return makeFontLoader('Playfair Display');
      if (/instrument/i.test(rawFont)) return makeFontLoader('Instrument Serif');
      if (/mono|code|jetbrains/i.test(rawFont)) return makeFontLoader('JetBrains Mono');
      if (/inter/i.test(rawFont)) return makeFontLoader('Inter');
      return makeFontLoader('Plus Jakarta Sans');
    }
    if (modName.startsWith('@remotion/transitions/')) {
      return {
        __esModule: true,
        fade: fadePresentation,
        slide: slidePresentation,
        wipe: wipePresentation,
        flip: flipPresentation,
        clockWipe: clockWipePresentation
      };
    }
    return RemotionCore;
  }

  // ============================================================================
  // 13. GLOBAL EXPORTS & RENDER ENTRY FOR OMNI-ROUTER
  // ============================================================================
  global.__remotionRequire = requireModule;
  global.Remotion = RemotionCore;
  global.RemotionTransitions = RemotionTransitions;
  global.RemotionShapes = RemotionShapes;
  global.RemotionPaths = RemotionPaths;
  global.RemotionNoise = RemotionNoise;
  global.RemotionLayoutUtils = RemotionLayoutUtils;

  global.__setRemotionFrameContext = function (frame, config) {
    currentGlobalFrame = typeof frame === 'number' ? frame : 0;
    if (config && typeof config === 'object') {
      currentVideoConfig = Object.assign({}, currentVideoConfig, config);
    }
    registeredCompositions = [];
    registeredRootComponent = null;
  };

  global.__getRemotionRegisteredRoot = function () {
    return {
      rootComponent: registeredRootComponent,
      compositions: registeredCompositions
    };
  };

  global.__wrapRemotionElement = function (element, frame, config) {
    var f = typeof frame === 'number' ? frame : currentGlobalFrame;
    var cfg = Object.assign({}, currentVideoConfig, config || {});
    return React.createElement(
      VideoConfigContext.Provider,
      { value: cfg },
      React.createElement(
        FrameContext.Provider,
        { value: f },
        React.createElement(
          AbsoluteFill,
          {
            style: {
              width: cfg.width + 'px',
              height: cfg.height + 'px',
              overflow: 'hidden',
              position: 'relative'
            }
          },
          element
        )
      )
    );
  };
})(typeof window !== 'undefined' ? window : globalThis);
