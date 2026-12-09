// =======================================================
// CINEMA ENGINE PRO v3.0 — OPTICAL LIQUID GLASS, POST-FX & CINEMA COLOR GRADING (fx.grade)
// =======================================================
let __fxGlCanvas = null;
let __fxGl = null;
let __fxGlW = 0;
let __fxGlH = 0;
let __fxGlassProg = null;
let __fxPostProg = null;
let __fxGradeProg = null;
let __fxQuadBuf = null;
let __fxSrcTex = null;

const COLOR_GRADE_PRESET_TABLE = Object.freeze({
  none: {
    shadows: [0.0, 0.0, 0.0],
    highlights: [0.0, 0.0, 0.0],
    exposure: 1.0,
    contrast: 1.0,
    saturation: 1.0,
    warmth: 0.0,
    halation: 0.0,
    grain: 0.0,
    vignette: 0.0,
    tintCss: "transparent"
  },
  cinema_teal_orange: {
    shadows: [-0.05, 0.02, 0.07],
    highlights: [0.05, 0.02, -0.04],
    exposure: 0.99,
    contrast: 1.07,
    saturation: 1.08,
    warmth: 0.03,
    halation: 0.10,
    grain: 0.018,
    vignette: 0.22,
    tintCss: "rgba(255, 140, 66, 0.04)"
  },
  kodak_2383: {
    shadows: [-0.02, -0.01, 0.04],
    highlights: [0.05, 0.04, -0.03],
    exposure: 0.98,
    contrast: 1.09,
    saturation: 1.05,
    warmth: 0.04,
    halation: 0.12,
    grain: 0.022,
    vignette: 0.26,
    tintCss: "rgba(255, 195, 120, 0.04)"
  },
  fuji_warm_film: {
    shadows: [0.01, 0.02, 0.01],
    highlights: [0.04, 0.03, -0.02],
    exposure: 1.00,
    contrast: 1.04,
    saturation: 1.04,
    warmth: 0.05,
    halation: 0.09,
    grain: 0.020,
    vignette: 0.18,
    tintCss: "rgba(255, 210, 150, 0.04)"
  },
  pixar_vibrant: {
    shadows: [-0.01, 0.0, 0.03],
    highlights: [0.04, 0.02, 0.0],
    exposure: 1.00,
    contrast: 1.06,
    saturation: 1.12,
    warmth: 0.02,
    halation: 0.06,
    grain: 0.006,
    vignette: 0.14,
    tintCss: "rgba(255, 180, 120, 0.03)"
  },
  kinfolk_editorial: {
    shadows: [0.02, 0.02, 0.01],
    highlights: [0.03, 0.02, 0.01],
    exposure: 0.99,
    contrast: 0.96,
    saturation: 0.88,
    warmth: 0.04,
    halation: 0.06,
    grain: 0.024,
    vignette: 0.20,
    tintCss: "rgba(235, 210, 180, 0.05)"
  },
  apple_clean: {
    shadows: [-0.01, 0.0, 0.01],
    highlights: [0.02, 0.02, 0.03],
    exposure: 1.00,
    contrast: 1.04,
    saturation: 1.03,
    warmth: -0.01,
    halation: 0.03,
    grain: 0.004,
    vignette: 0.12,
    tintCss: "rgba(220, 240, 255, 0.02)"
  },
  moonlight_blue: {
    shadows: [-0.05, -0.01, 0.08],
    highlights: [-0.02, 0.03, 0.07],
    exposure: 0.95,
    contrast: 1.08,
    saturation: 0.94,
    warmth: -0.07,
    halation: 0.08,
    grain: 0.018,
    vignette: 0.28,
    tintCss: "rgba(56, 189, 248, 0.05)"
  },
  botanical_rich: {
    shadows: [-0.02, 0.03, -0.01],
    highlights: [0.03, 0.04, -0.01],
    exposure: 0.98,
    contrast: 1.05,
    saturation: 1.10,
    warmth: 0.02,
    halation: 0.06,
    grain: 0.012,
    vignette: 0.18,
    tintCss: "rgba(20, 83, 45, 0.04)"
  },
  noir_gold: {
    shadows: [-0.03, -0.03, -0.02],
    highlights: [0.07, 0.05, -0.04],
    exposure: 0.99,
    contrast: 1.26,
    saturation: 0.58,
    warmth: 0.08,
    halation: 0.28,
    grain: 0.034,
    vignette: 0.40,
    tintCss: "rgba(251, 191, 36, 0.08)"
  }
});

function compileFxGlShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function createFxGlProgram(gl, vsSrc, fsSrc) {
  const vs = compileFxGlShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileFxGlShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function resetFxGlContext() {
  __fxGl = null; __fxGlCanvas = null; __fxGlW = 0; __fxGlH = 0;
  __fxGlassProg = null; __fxPostProg = null; __fxGradeProg = null;
  __fxQuadBuf = null; __fxSrcTex = null;
}

function ensureFxGl(W, H) {
  try {
    if (__fxGl && typeof __fxGl.isContextLost === "function" && __fxGl.isContextLost()) {
      resetFxGlContext();
    }
    if (!__fxGlCanvas) {
      if (typeof __webglContextArbiter !== "undefined" && __webglContextArbiter) {
        const lease = __webglContextArbiter.acquire("fx_optical", {
          owner: "fx_optical",
          priority: 60,
          onSuspend: () => resetFxGlContext()
        });
        if (!lease.granted) return null;
      }
      __fxGlCanvas = createWorkCanvas(W, H);
      if (typeof __fxGlCanvas.addEventListener === "function") {
        __fxGlCanvas.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          if (typeof __webglContextArbiter !== "undefined" && __webglContextArbiter) {
            __webglContextArbiter.notifyContextLost("fx_optical");
          } else {
            resetFxGlContext();
          }
        }, false);
      }
      const glOpts = { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" };
      __fxGl = __fxGlCanvas.getContext("webgl2", glOpts) || __fxGlCanvas.getContext("webgl", glOpts);
      if (!__fxGl) return null;
      if (typeof __webglContextArbiter !== "undefined" && __webglContextArbiter) {
        __webglContextArbiter.attachContext("fx_optical", __fxGlCanvas, __fxGl);
      }
      const gl = __fxGl;
      detectGpuProfile(gl);
      __fxQuadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, __fxQuadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      __fxSrcTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, __fxSrcTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      const vs = `
        attribute vec2 aPos;
        varying vec2 vUv;
        void main() {
          vUv = aPos * 0.5 + 0.5;
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;

      // Optical Liquid Glass Fragment Shader
      const glassFs = `
        precision highp float;
        uniform sampler2D uTex;
        uniform vec2 uRes;
        uniform vec4 uRect;
        uniform float uRadius;
        uniform float uIor;
        uniform float uChroma;
        uniform float uBlur;
        uniform float uRimGlow;
        uniform float uSweep;
        uniform vec4 uTint;
        varying vec2 vUv;

        float sdRoundedBox(vec2 p, vec2 b, float r) {
          vec2 q = abs(p) - b + vec2(r);
          return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
        }

        vec3 sampleFrosted(vec2 uv, float blurPx) {
          vec2 px = blurPx / uRes;
          vec3 acc = texture2D(uTex, uv).rgb * 0.28;
          acc += texture2D(uTex, uv + vec2(px.x, 0.0)).rgb * 0.12;
          acc += texture2D(uTex, uv - vec2(px.x, 0.0)).rgb * 0.12;
          acc += texture2D(uTex, uv + vec2(0.0, px.y)).rgb * 0.12;
          acc += texture2D(uTex, uv - vec2(0.0, px.y)).rgb * 0.12;
          acc += texture2D(uTex, uv + vec2(px.x, px.y) * 0.85).rgb * 0.06;
          acc += texture2D(uTex, uv + vec2(-px.x, px.y) * 0.85).rgb * 0.06;
          acc += texture2D(uTex, uv + vec2(px.x, -px.y) * 0.85).rgb * 0.06;
          acc += texture2D(uTex, uv + vec2(-px.x, -px.y) * 0.85).rgb * 0.06;
          return acc;
        }

        void main() {
          vec2 fragPx = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
          vec2 center = uRect.xy + uRect.zw * 0.5;
          vec2 halfSize = uRect.zw * 0.5;
          vec2 local = fragPx - center;
          float d = sdRoundedBox(local, halfSize, uRadius);
          if (d > 2.5) discard;

          float edgeAA = smoothstep(1.5, -1.5, d);
          float bevel = clamp(-d / max(12.0, min(halfSize.x, halfSize.y) * 0.42), 0.0, 1.0);
          vec2 n = normalize(local / max(halfSize, vec2(1.0)) + vec2(0.0001));
          float bend = pow(1.0 - bevel, 2.2) * (uIor - 1.0) * 0.085;
          vec2 baseUv = vec2(vUv.x, vUv.y);
          vec2 refrUv = clamp(baseUv - vec2(n.x, -n.y) * bend, vec2(0.002), vec2(0.998));

          float ca = uChroma * (0.4 + (1.0 - bevel) * 1.6);
          float blurPx = uBlur * (2.6 + bevel * 3.8);
          float rCh = sampleFrosted(clamp(refrUv + vec2(ca, 0.0), 0.002, 0.998), blurPx).r;
          float gCh = sampleFrosted(refrUv, blurPx).g;
          float bCh = sampleFrosted(clamp(refrUv - vec2(ca, 0.0), 0.002, 0.998), blurPx).b;
          vec3 glassCol = vec3(rCh, gCh, bCh);

          glassCol = mix(glassCol, uTint.rgb, max(uTint.a, 0.42));
          float topSheen = smoothstep(0.6, -0.8, local.y / max(1.0, halfSize.y)) * 0.05;
          glassCol += vec3(0.92, 0.96, 1.0) * topSheen;

          if (uSweep >= 0.0) {
            float sx = (local.x / max(1.0, halfSize.x) + local.y / max(1.0, halfSize.y) * 0.45);
            float swPos = mix(-1.8, 1.8, fract(uSweep));
            float beam = exp(-pow((sx - swPos) * 3.8, 2.0)) * 0.09;
            glassCol += vec3(0.86, 0.94, 1.0) * beam;
          }

          float rimMask = smoothstep(-4.0, -0.6, d) * edgeAA;
          vec3 rimTint = mix(vec3(0.92), vec3(0.65, 0.85, 1.0), clamp(n.x * 0.5 + 0.5, 0.0, 1.0));
          glassCol += rimTint * rimMask * (0.16 * uRimGlow);

          gl_FragColor = vec4(clamp(glassCol, 0.0, 0.94), edgeAA);
        }
      `;

      // Post-FX Shader
      const postFs = `
        precision highp float;
        uniform sampler2D uTex;
        uniform vec2 uRes;
        uniform float uTime;
        uniform float uBloom;
        uniform float uVignette;
        uniform float uGrain;
        uniform float uRipple;
        uniform vec2 uRippleCenter;
        uniform float uAberration;
        varying vec2 vUv;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        void main() {
          vec2 uv = vUv;
          if (uRipple > 0.001) {
            vec2 dv = uv - uRippleCenter;
            float dist = length(dv);
            float wave = sin(dist * 34.0 - uTime * 8.0) * exp(-dist * 3.2) * uRipple * 0.025;
            uv = clamp(uv + normalize(dv + vec2(0.0001)) * wave, vec2(0.001), vec2(0.999));
          }

          vec3 col;
          if (uAberration > 0.0001) {
            vec2 off = (uv - 0.5) * uAberration;
            col.r = texture2D(uTex, clamp(uv + off, 0.0, 1.0)).r;
            col.g = texture2D(uTex, uv).g;
            col.b = texture2D(uTex, clamp(uv - off, 0.0, 1.0)).b;
          } else {
            col = texture2D(uTex, uv).rgb;
          }

          if (uBloom > 0.005) {
            vec2 px = vec2(5.5) / uRes;
            vec3 b = vec3(0.0);
            b += max(texture2D(uTex, uv + vec2(px.x, 0.0)).rgb - 0.88, 0.0);
            b += max(texture2D(uTex, uv - vec2(px.x, 0.0)).rgb - 0.88, 0.0);
            b += max(texture2D(uTex, uv + vec2(0.0, px.y)).rgb - 0.88, 0.0);
            b += max(texture2D(uTex, uv - vec2(0.0, px.y)).rgb - 0.88, 0.0);
            b += max(texture2D(uTex, uv + vec2(px.x, px.y) * 1.4).rgb - 0.88, 0.0);
            b += max(texture2D(uTex, uv - vec2(px.x, px.y) * 1.4).rgb - 0.88, 0.0);
            col += b * (0.20 * min(uBloom, 0.35));
          }

          if (uVignette > 0.005) {
            float d = length((uv - 0.5) * vec2(1.05, 1.0));
            col *= 1.0 - smoothstep(0.32, 0.92, d) * uVignette;
          }

          if (uGrain > 0.001) {
            float g = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * 2.0;
            col += vec3(g * uGrain);
          }

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `;

      // Cinema Color Grading & Film Finishing Shader (fx.grade)
      const gradeFs = `
        precision highp float;
        uniform sampler2D uTex;
        uniform vec2 uRes;
        uniform float uTime;
        uniform vec3 uShadows;
        uniform vec3 uHighlights;
        uniform float uExposure;
        uniform float uContrast;
        uniform float uSaturation;
        uniform float uWarmth;
        uniform float uHalation;
        uniform float uGrain;
        uniform float uVignette;
        varying vec2 vUv;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        void main() {
          vec2 uv = vUv;
          vec3 col = texture2D(uTex, uv).rgb;

          // 1. Halation (strictly high threshold >= 0.88 so midtones/whites never wash out)
          if (uHalation > 0.005) {
            vec2 px = vec2(6.5) / uRes;
            vec3 hAcc = vec3(0.0);
            hAcc += max(texture2D(uTex, uv + vec2(px.x, 0.0)).rgb - 0.88, 0.0);
            hAcc += max(texture2D(uTex, uv - vec2(px.x, 0.0)).rgb - 0.88, 0.0);
            hAcc += max(texture2D(uTex, uv + vec2(0.0, px.y)).rgb - 0.88, 0.0);
            hAcc += max(texture2D(uTex, uv - vec2(0.0, px.y)).rgb - 0.88, 0.0);
            hAcc += max(texture2D(uTex, uv + px * 1.35).rgb - 0.88, 0.0);
            hAcc += max(texture2D(uTex, uv - px * 1.35).rgb - 0.88, 0.0);
            float hLum = dot(hAcc, vec3(0.299, 0.587, 0.114));
            col += vec3(1.0, 0.45, 0.22) * (hLum * 0.12 * min(uHalation, 0.30));
          }

          // 2. Exposure & Warmth (White Balance shift)
          col *= clamp(uExposure, 0.80, 1.08);
          col.r += uWarmth * 0.14;
          col.g += uWarmth * 0.04;
          col.b -= uWarmth * 0.14;

          // 3. Split-Toning (restrained highlights to prevent clipping)
          float luma = clamp(dot(col, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
          float shadowMask = pow(1.0 - luma, 1.65);
          float highlightMask = pow(luma, 1.85) * (1.0 - smoothstep(0.88, 1.0, luma));
          col += uShadows * shadowMask * 0.35;
          col += uHighlights * highlightMask * 0.22;

          // 4. Filmic S-Curve Contrast
          col = (col - 0.5) * uContrast + 0.5;
          col = clamp(col, 0.0, 1.0);

          // 5. Perceptual Luma-Preserving Saturation
          float newLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(newLuma), col, uSaturation);

          // 6. Soft Cinema Lens Vignette
          if (uVignette > 0.005) {
            float d = length((uv - 0.5) * vec2(1.06, 1.0));
            col *= 1.0 - smoothstep(0.30, 0.94, d) * uVignette;
          }

          // 7. 35mm Organic Film Grain (stronger in midtones)
          if (uGrain > 0.001) {
            float midWeight = 1.0 - abs(newLuma - 0.5) * 1.35;
            float g = (hash12(gl_FragCoord.xy + fract(uTime * 19.7) * 120.0) - 0.5) * 2.0;
            col += vec3(g * uGrain * max(0.3, midWeight));
          }

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `;

      __fxGlassProg = createFxGlProgram(gl, vs, glassFs);
      __fxPostProg = createFxGlProgram(gl, vs, postFs);
      __fxGradeProg = createFxGlProgram(gl, vs, gradeFs);
      __fxGlW = W;
      __fxGlH = H;
    }
    if (__fxGlW !== W || __fxGlH !== H) {
      __fxGlCanvas.width = W;
      __fxGlCanvas.height = H;
      __fxGlW = W;
      __fxGlH = H;
    }
    __fxGl.viewport(0, 0, W, H);
    return __fxGl;
  } catch (_) {
    return null;
  }
}

function parseRgbaTint(str) {
  if (!str) return [0.88, 0.95, 1.0, 0.14];
  const m = String(str).match(/rgba?\s*\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (m) return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255, m[4] !== undefined ? Number(m[4]) : 0.18];
  const rgb = parseHexRGB(str, [220, 238, 255]);
  return [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 0.16];
}

// Phase 4.4: Zero-readback FX validation (eliminates hot-path gl.readPixels GPU pipeline stalls).
// Validates live WebGL context, framebuffer completeness, canvas dimensions, and error state.
function isFxGlOutputValid(gl, W, H) {
  if (!gl || W < 1 || H < 1) return false;
  if (typeof gl.isContextLost === "function" && gl.isContextLost()) return false;
  if (typeof gl.getError === "function" && gl.getError() !== gl.NO_ERROR) return false;
  if (typeof gl.checkFramebufferStatus === "function" && gl.FRAMEBUFFER !== undefined) {
    try {
      const fb = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (fb !== gl.FRAMEBUFFER_COMPLETE) return false;
    } catch (_) {
      return false;
    }
  }
  return !!(__fxGlCanvas && __fxGlCanvas.width >= 1 && __fxGlCanvas.height >= 1);
}

function applyGrade2DSafe(targetCtx, W, H, base, intensity, vignette, warmth, ui) {
  targetCtx.save();
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.globalCompositeOperation = "source-over";
  if (base && base.tintCss && base.tintCss !== "transparent") {
    targetCtx.globalAlpha = clampNum(intensity, 0, 1);
    targetCtx.fillStyle = base.tintCss;
    targetCtx.fillRect(0, 0, W, H);
  }
  if (Math.abs(warmth) > 0.015) {
    targetCtx.globalAlpha = clampNum(Math.abs(warmth) * 0.35, 0, 0.14);
    targetCtx.fillStyle = warmth > 0 ? "#FFAA55" : "#4EA8DE";
    targetCtx.fillRect(0, 0, W, H);
  }
  targetCtx.globalAlpha = 1;
  if (vignette > 0.01 && ui && typeof ui.drawVignette === "function") {
    ui.drawVignette(targetCtx, W, H, clampNum(vignette * 0.85, 0, 0.55), false);
  }
  targetCtx.restore();
}

function makeOpticalShaderApis(W, H, S, t, ui, isExportMode, allowWebGlGrade) {
  const lightPreview = shouldUseLightPreview(!!isExportMode);
  const useWebGlGrading = allowWebGlGrade !== false;
  let gradeAppliedCount = 0;

  const glass = Object.freeze({
    refract(targetCtx, x, y, w, h, radius, opts) {
      const o = opts || {};
      const rad = Math.min(radius !== undefined ? radius : 32 * S, w * 0.5, h * 0.5);
      const gl = useWebGlGrading ? ensureFxGl(W, H) : null;
      if (gl && __fxGlassProg && !(typeof gl.isContextLost === "function" && gl.isContextLost())) {
        try {
          if (o.shadow !== false && !lightPreview) {
            targetCtx.save();
            targetCtx.shadowColor = "rgba(0,0,0,0.36)";
            targetCtx.shadowBlur = 24 * S;
            targetCtx.shadowOffsetY = 10 * S;
            targetCtx.fillStyle = "rgba(255,255,255,0.02)";
            ui.rrect(targetCtx, x, y, w, h, rad);
            targetCtx.fill();
            targetCtx.restore();
          }

          gl.useProgram(__fxGlassProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, __fxQuadBuf);
          const locPos = getGlAttrib(gl, __fxGlassProg, "aPos");
          gl.enableVertexAttribArray(locPos);
          gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, __fxSrcTex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, targetCtx.canvas);

          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.uniform1i(getGlUniform(gl, __fxGlassProg, "uTex"), 0);
          gl.uniform2f(getGlUniform(gl, __fxGlassProg, "uRes"), W, H);
          gl.uniform4f(getGlUniform(gl, __fxGlassProg, "uRect"), x, y, w, h);
          gl.uniform1f(getGlUniform(gl, __fxGlassProg, "uRadius"), rad);
          gl.uniform1f(getGlUniform(gl, __fxGlassProg, "uIor"), o.ior !== undefined ? o.ior : 1.45);
          gl.uniform1f(getGlUniform(gl, __fxGlassProg, "uChroma"), o.chroma !== undefined ? o.chroma : 0.012);
          gl.uniform1f(getGlUniform(gl, __fxGlassProg, "uBlur"), lightPreview ? Math.min(0.4, o.blur !== undefined ? o.blur : 0.4) : (o.blur !== undefined ? o.blur : 1.0));
          gl.uniform1f(getGlUniform(gl, __fxGlassProg, "uRimGlow"), clampNum(o.rimGlow !== undefined ? o.rimGlow : 0.45, 0, 1));
          gl.uniform1f(getGlUniform(gl, __fxGlassProg, "uSweep"), o.sweep !== undefined ? o.sweep : -1.0);
          const tint = parseRgbaTint(o.tint || "rgba(15, 23, 42, 0.62)");
          gl.uniform4f(getGlUniform(gl, __fxGlassProg, "uTint"), tint[0], tint[1], tint[2], Math.max(tint[3], 0.45));

          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          if (gl.getError() === gl.NO_ERROR) {
            targetCtx.save();
            targetCtx.globalCompositeOperation = "source-over";
            targetCtx.drawImage(__fxGlCanvas, 0, 0, W, H);
            targetCtx.restore();
          } else {
            ui.drawLiquidGlass(targetCtx, x, y, w, h, rad, o);
          }
        } catch (_) {
          ui.drawLiquidGlass(targetCtx, x, y, w, h, rad, o);
        }
      } else {
        ui.drawLiquidGlass(targetCtx, x, y, w, h, rad, o);
      }
      if (typeof __studioLayerState !== "undefined") __studioLayerState.markHud();
    },
    lens(targetCtx, cx, cy, r, opts) {
      this.refract(targetCtx, cx - r, cy - r, r * 2, r * 2, r, opts);
    },
    pill(targetCtx, x, y, w, h, label, opts) {
      const o = opts || {};
      this.refract(targetCtx, x, y, w, h, h * 0.5, o);
      if (label) {
        targetCtx.save();
        targetCtx.globalCompositeOperation = "source-over";
        targetCtx.fillStyle = o.textColor || "#F8FAFC";
        targetCtx.font = "700 " + Math.round(o.fontSize || (h * 0.36)) + "px 'Plus Jakarta Sans', 'Inter', sans-serif";
        targetCtx.textAlign = "center";
        targetCtx.textBaseline = "middle";
        targetCtx.fillText(String(label), x + w * 0.5, y + h * 0.52, w - 24 * S);
        targetCtx.restore();
      }
    }
  });

  const shader = Object.freeze({
    postFx(targetCtx, opts) {
      const o = opts || {};
      if (typeof __studioLayerState !== "undefined" && !o.allowAfterHud && !__studioLayerState.assertFxAllowed("fx.shader.postFx")) {
        return;
      }
      if (lightPreview || !useWebGlGrading) {
        if (o.vignette) ui.drawVignette(targetCtx, W, H, o.vignette, false);
        return;
      }
      const gl = ensureFxGl(W, H);
      if (gl && __fxPostProg && !(typeof gl.isContextLost === "function" && gl.isContextLost())) {
        try {
          gl.useProgram(__fxPostProg);
          gl.bindBuffer(gl.ARRAY_BUFFER, __fxQuadBuf);
          const locPos = getGlAttrib(gl, __fxPostProg, "aPos");
          gl.enableVertexAttribArray(locPos);
          gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, __fxSrcTex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, targetCtx.canvas);

          gl.uniform1i(getGlUniform(gl, __fxPostProg, "uTex"), 0);
          gl.uniform2f(getGlUniform(gl, __fxPostProg, "uRes"), W, H);
          gl.uniform1f(getGlUniform(gl, __fxPostProg, "uTime"), t);
          const cappedBloom = clampNum(o.bloom !== undefined ? o.bloom : 0.0, 0, STUDIO3D_CALIBRATION.BLOOM_MAX_STRENGTH);
          gl.uniform1f(getGlUniform(gl, __fxPostProg, "uBloom"), cappedBloom);
          gl.uniform1f(getGlUniform(gl, __fxPostProg, "uVignette"), clampNum(o.vignette !== undefined ? o.vignette : 0.22, 0, 0.65));
          gl.uniform1f(getGlUniform(gl, __fxPostProg, "uGrain"), clampNum(o.grain !== undefined ? o.grain : 0.015, 0, 0.06));
          gl.uniform1f(getGlUniform(gl, __fxPostProg, "uRipple"), o.ripple !== undefined ? o.ripple : 0.0);
          const rc = o.rippleCenter || [0.5, 0.5];
          gl.uniform2f(getGlUniform(gl, __fxPostProg, "uRippleCenter"), rc[0], 1.0 - rc[1]);
          gl.uniform1f(getGlUniform(gl, __fxPostProg, "uAberration"), clampNum(o.aberration !== undefined ? o.aberration : 0.0, 0, 0.012));

          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          if (isFxGlOutputValid(gl, W, H)) {
            targetCtx.save();
            targetCtx.globalCompositeOperation = "copy";
            targetCtx.drawImage(__fxGlCanvas, 0, 0, W, H);
            targetCtx.restore();
            return;
          }
        } catch (_) {}
      }
      if (o.vignette) ui.drawVignette(targetCtx, W, H, o.vignette, false);
    }
  });

  function grade(targetCtx, presetOrOpts, maybeOpts) {
    let presetName = "cinema_teal_orange";
    let o = {};
    if (typeof presetOrOpts === "string") {
      presetName = presetOrOpts.toLowerCase().trim();
      o = maybeOpts || {};
    } else if (presetOrOpts && typeof presetOrOpts === "object") {
      presetName = String(presetOrOpts.preset || "cinema_teal_orange").toLowerCase().trim();
      o = presetOrOpts;
    }
    if (typeof __studioLayerState !== "undefined" && !o.allowAfterHud && !__studioLayerState.assertFxAllowed("fx.grade")) {
      return;
    }
    const base = COLOR_GRADE_PRESET_TABLE[presetName] || COLOR_GRADE_PRESET_TABLE.cinema_teal_orange;
    if (presetName === "none" && !o.exposure && !o.contrast && !o.saturation && !o.warmth && !o.halation && !o.grain && !o.vignette) {
      return;
    }
    gradeAppliedCount++;

    const intensity = clampNum(o.intensity !== undefined ? o.intensity : 1.0, 0, 1.2);
    const sh = o.shadows || base.shadows;
    const hi = o.highlights || base.highlights;
    const exposure = lerpNum(1.0, o.exposure !== undefined ? o.exposure : base.exposure, intensity);
    const contrast = lerpNum(1.0, o.contrast !== undefined ? o.contrast : base.contrast, intensity);
    const saturation = lerpNum(1.0, o.saturation !== undefined ? o.saturation : base.saturation, intensity);
    const warmth = (o.warmth !== undefined ? o.warmth : base.warmth) * intensity;
    const halation = (o.halation !== undefined ? o.halation : base.halation) * intensity;
    const grain = (o.grain !== undefined ? o.grain : base.grain) * intensity;
    const vignette = (o.vignette !== undefined ? o.vignette : base.vignette) * intensity;

    // v5.0 Safe Canvas & 3D Auto-Isolation:
    // For pure 2D scripts (allowWebGlGrade === false) or when WebGL context is unavailable/empty,
    // NEVER blit with destructive globalCompositeOperation="copy" from WebGL. Use crisp 2D grading.
    const gl = useWebGlGrading ? ensureFxGl(W, H) : null;
    if (gl && __fxGradeProg && !(typeof gl.isContextLost === "function" && gl.isContextLost())) {
      try {
        gl.useProgram(__fxGradeProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, __fxQuadBuf);
        const locPos = getGlAttrib(gl, __fxGradeProg, "aPos");
        gl.enableVertexAttribArray(locPos);
        gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, __fxSrcTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, targetCtx.canvas);

        gl.uniform1i(getGlUniform(gl, __fxGradeProg, "uTex"), 0);
        gl.uniform2f(getGlUniform(gl, __fxGradeProg, "uRes"), W, H);
        gl.uniform1f(getGlUniform(gl, __fxGradeProg, "uTime"), t);
        gl.uniform3f(getGlUniform(gl, __fxGradeProg, "uShadows"), sh[0] * intensity, sh[1] * intensity, sh[2] * intensity);
        gl.uniform3f(getGlUniform(gl, __fxGradeProg, "uHighlights"), hi[0] * intensity, hi[1] * intensity, hi[2] * intensity);
        gl.uniform1f(getGlUniform(gl, __fxGradeProg, "uExposure"), exposure);
        gl.uniform1f(getGlUniform(gl, __fxGradeProg, "uContrast"), contrast);
        gl.uniform1f(getGlUniform(gl, __fxGradeProg, "uSaturation"), saturation);
        gl.uniform1f(getGlUniform(gl, __fxGradeProg, "uWarmth"), warmth);
        gl.uniform1f(getGlUniform(gl, __fxGradeProg, "uHalation"), lightPreview ? halation * 0.5 : halation);
        gl.uniform1f(getGlUniform(gl, __fxGradeProg, "uGrain"), lightPreview ? 0.0 : grain);
        gl.uniform1f(getGlUniform(gl, __fxGradeProg, "uVignette"), vignette);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (isFxGlOutputValid(gl, W, H)) {
          targetCtx.save();
          targetCtx.globalCompositeOperation = "copy";
          targetCtx.drawImage(__fxGlCanvas, 0, 0, W, H);
          targetCtx.restore();
          return;
        }
      } catch (_) {}
    }
    applyGrade2DSafe(targetCtx, W, H, base, intensity, vignette, warmth, ui);
  }

  return {
    glass,
    shader,
    grade,
    wasGradeApplied: () => gradeAppliedCount > 0,
    presets: Object.keys(COLOR_GRADE_PRESET_TABLE)
  };
}
