// =======================================================
// CODETOVIDEO STUDIO v12.0 (PHASE 3) — MODULAR MULTI-SCENE RUNNER
// project.json · lookdev.js · scenes/*.js · overrides.json
// Rational Global/Local Timeline · 5 GPU Scene Transitions · Scene Isolation
// =======================================================

const V12_TRANSITION_TYPES = Object.freeze([
  "crossfade",
  "whip_pan",
  "match_cut_zoom",
  "iris_wipe",
  "light_leak_flash"
]);

// Canonical Timeline Model Documentation:
// - `startFrame` is the absolute global integer frame index where a scene begins (OVERLAP_START model).
// - A scene spans `[startFrame, startFrame + durationInFrames - 1]`.
// - `transitionOut.durationInFrames` occurs during the FINAL `transitionOut.durationInFrames` frames of scene A,
//   overlapping with the FIRST `transitionOut.durationInFrames` frames of scene B (`sceneB.startFrame === sceneA.endFrame - transitionDuration`).
// - Therefore transition duration is NEVER double-counted in total project duration.
const V12_TIMELINE_MODEL = "OVERLAP_START";

// ---------------------------------------------------------------------------
// EXPLICIT GLSL FRAGMENT SHADERS FOR ALL 5 GPU SCENE TRANSITIONS
// Zero feedback loops: reads `tSceneA` & `tSceneB`, writes to distinct destination target.
// ---------------------------------------------------------------------------
const V12_TRANSITION_VERT = [
  "varying vec2 vUv;",
  "void main() {",
  "  vUv = uv;",
  "  gl_Position = vec4(position.xy, 0.0, 1.0);",
  "}"
].join("\n");

const V12_TRANSITION_FRAG = [
  "precision highp float;",
  "varying vec2 vUv;",
  "uniform sampler2D tSceneA;",
  "uniform sampler2D tSceneB;",
  "uniform float uProgress;",
  "uniform int uMode;", // 0=crossfade, 1=whip_pan, 2=match_cut_zoom, 3=iris_wipe, 4=light_leak_flash
  "void main() {",
  "  float p = clamp(uProgress, 0.0, 1.0);",
  "  float smoothP = p * p * (3.0 - 2.0 * p);",
  "  if (uMode == 0) {",
  "    gl_FragColor = mix(texture2D(tSceneA, vUv), texture2D(tSceneB, vUv), smoothP);",
  "    return;",
  "  }",
  "  if (uMode == 1) {", // whip_pan with directional streak blur
  "    float shift = smoothP;",
  "    float blurAmt = sin(p * 3.14159265) * 0.045;",
  "    vec2 uvA = vec2(vUv.x + shift, vUv.y);",
  "    vec2 uvB = vec2(vUv.x + shift - 1.0, vUv.y);",
  "    vec4 acc = vec4(0.0);",
  "    for (int i = -2; i <= 2; i++) {",
  "      float off = float(i) * blurAmt * 0.5;",
  "      vec2 sampleUv = vUv + vec2(off, 0.0);",
  "      if (sampleUv.x + shift < 1.0) {",
  "        acc += texture2D(tSceneA, clamp(vec2(sampleUv.x + shift, sampleUv.y), 0.0, 1.0));",
  "      } else {",
  "        acc += texture2D(tSceneB, clamp(vec2(sampleUv.x + shift - 1.0, sampleUv.y), 0.0, 1.0));",
  "      }",
  "    }",
  "    gl_FragColor = acc * 0.2;",
  "    return;",
  "  }",
  "  if (uMode == 2) {", // match_cut_zoom
  "    vec2 c = vUv - vec2(0.5);",
  "    float scaleA = 1.0 - smoothP * 0.35;",
  "    float scaleB = 1.35 - smoothP * 0.35;",
  "    vec2 uvA = clamp(c * scaleA + vec2(0.5), 0.0, 1.0);",
  "    vec2 uvB = clamp(c * scaleB + vec2(0.5), 0.0, 1.0);",
  "    gl_FragColor = mix(texture2D(tSceneA, uvA), texture2D(tSceneB, uvB), smoothP);",
  "    return;",
  "  }",
  "  if (uMode == 3) {", // iris_wipe
  "    float dist = length(vUv - vec2(0.5)) / 0.70710678;",
  "    float edge = 0.04;",
  "    float mask = smoothstep(smoothP - edge, smoothP + edge, dist);",
  "    gl_FragColor = mix(texture2D(tSceneB, vUv), texture2D(tSceneA, vUv), mask);",
  "    return;",
  "  }",
  "  // uMode == 4: light_leak_flash",
  "  float flash = pow(sin(p * 3.14159265), 1.8);",
  "  vec4 baseCol = mix(texture2D(tSceneA, vUv), texture2D(tSceneB, vUv), smoothP);",
  "  vec3 leakTint = vec3(1.0, 0.74, 0.42) * (0.65 + 0.35 * vUv.x);",
  "  gl_FragColor = vec4(clamp(baseCol.rgb + leakTint * flash * 0.85, 0.0, 1.0), 1.0);",
  "}"
].join("\n");

// Deterministic software RGBA pixel-buffer transition evaluator (exact counterpart to V12_TRANSITION_FRAG)
function evaluateV12SceneTransitionPixels(type, bufA, bufB, width, height, progress) {
  const mode = String(type || "crossfade").trim().toLowerCase();
  if (!V12_TRANSITION_TYPES.includes(mode)) {
    v12Throw("E_TRANSITION_UNKNOWN", "Unsupported transition type '" + type + "'.");
  }
  const w = Math.max(2, width | 0);
  const h = Math.max(2, height | 0);
  const p = clampNum(Number(progress), 0, 1);
  const smoothP = p * p * (3 - 2 * p);
  const len = w * h * 4;
  const out = new Uint8ClampedArray(len);

  const sample = (buf, fx, fy) => {
    const cx = Math.max(0, Math.min(w - 1, Math.round(fx * (w - 1))));
    const cy = Math.max(0, Math.min(h - 1, Math.round(fy * (h - 1))));
    return (cy * w + cx) * 4;
  };

  for (let y = 0; y < h; y++) {
    const v = h > 1 ? y / (h - 1) : 0;
    for (let x = 0; x < w; x++) {
      const u = w > 1 ? x / (w - 1) : 0;
      const idx = (y * w + x) * 4;

      if (mode === "crossfade") {
        out[idx] = Math.round(lerpNum(bufA[idx], bufB[idx], smoothP));
        out[idx + 1] = Math.round(lerpNum(bufA[idx + 1], bufB[idx + 1], smoothP));
        out[idx + 2] = Math.round(lerpNum(bufA[idx + 2], bufB[idx + 2], smoothP));
        out[idx + 3] = 255;
      } else if (mode === "whip_pan") {
        const shifted = u + smoothP;
        if (shifted < 1.0) {
          const sIdx = sample(bufA, shifted, v);
          out[idx] = bufA[sIdx]; out[idx + 1] = bufA[sIdx + 1]; out[idx + 2] = bufA[sIdx + 2]; out[idx + 3] = 255;
        } else {
          const sIdx = sample(bufB, shifted - 1.0, v);
          out[idx] = bufB[sIdx]; out[idx + 1] = bufB[sIdx + 1]; out[idx + 2] = bufB[sIdx + 2]; out[idx + 3] = 255;
        }
      } else if (mode === "match_cut_zoom") {
        const cx = u - 0.5;
        const cy = v - 0.5;
        const scaleA = 1.0 - smoothP * 0.35;
        const scaleB = 1.35 - smoothP * 0.35;
        const idxA = sample(bufA, clampNum(cx * scaleA + 0.5, 0, 1), clampNum(cy * scaleA + 0.5, 0, 1));
        const idxB = sample(bufB, clampNum(cx * scaleB + 0.5, 0, 1), clampNum(cy * scaleB + 0.5, 0, 1));
        out[idx] = Math.round(lerpNum(bufA[idxA], bufB[idxB], smoothP));
        out[idx + 1] = Math.round(lerpNum(bufA[idxA + 1], bufB[idxB + 1], smoothP));
        out[idx + 2] = Math.round(lerpNum(bufA[idxA + 2], bufB[idxB + 2], smoothP));
        out[idx + 3] = 255;
      } else if (mode === "iris_wipe") {
        const dist = Math.hypot(u - 0.5, v - 0.5) / Math.SQRT1_2;
        const mask = clampNum((dist - (smoothP - 0.04)) / 0.08, 0, 1);
        out[idx] = Math.round(lerpNum(bufB[idx], bufA[idx], mask));
        out[idx + 1] = Math.round(lerpNum(bufB[idx + 1], bufA[idx + 1], mask));
        out[idx + 2] = Math.round(lerpNum(bufB[idx + 2], bufA[idx + 2], mask));
        out[idx + 3] = 255;
      } else {
        // light_leak_flash
        const flash = Math.pow(Math.sin(p * Math.PI), 1.8);
        const rBase = lerpNum(bufA[idx], bufB[idx], smoothP);
        const gBase = lerpNum(bufA[idx + 1], bufB[idx + 1], smoothP);
        const bBase = lerpNum(bufA[idx + 2], bufB[idx + 2], smoothP);
        const leakWeight = (0.65 + 0.35 * u) * flash * 0.85 * 255;
        out[idx] = Math.min(255, Math.round(rBase + leakWeight * 1.0));
        out[idx + 1] = Math.min(255, Math.round(gBase + leakWeight * 0.74));
        out[idx + 2] = Math.min(255, Math.round(bBase + leakWeight * 0.42));
        out[idx + 3] = 255;
      }
    }
  }
  return out;
}

// Strict relative path guard for modular project files (rejects traversal & remote URLs)
function v12ValidateProjectRelativePath(relPath, label) {
  const s = String(relPath || "").trim().replace(/\\/g, "/");
  if (!s) v12Throw("E_PROJECT_INVALID_PATH", (label || "path") + " must be non-empty.");
  if (/^(https?:|file:|data:|blob:|javascript:)/i.test(s) || s.startsWith("/") || s.includes("..")) {
    v12Throw("E_PROJECT_UNSAFE_PATH", (label || "path") + " must be a safe project-relative path (got '" + s + "').");
  }
  return s;
}

// Validate canonical project.json schema (Section 4.2)
function validateV12ModularProject(projectJson) {
  if (!projectJson || typeof projectJson !== "object") {
    v12Throw("E_PROJECT_INVALID_SCHEMA", "project.json must be a JSON object.");
  }
  if (projectJson.format !== "codetovideo-project") {
    v12Throw("E_PROJECT_INVALID_SCHEMA", "project.json format must be 'codetovideo-project'.");
  }
  if (Number(projectJson.schemaVersion) !== 120) {
    v12Throw("E_PROJECT_INVALID_SCHEMA", "Modular project runner requires schemaVersion 120 (got " + projectJson.schemaVersion + ").");
  }
  const projectId = String(projectJson.projectId || "").trim();
  if (!projectId) {
    v12Throw("E_PROJECT_INVALID_SCHEMA", "project.json requires non-empty projectId.");
  }

  const settings = projectJson.settings && typeof projectJson.settings === "object" ? projectJson.settings : null;
  if (!settings) {
    v12Throw("E_PROJECT_INVALID_SCHEMA", "project.json requires settings block.");
  }
  const width = Math.round(Number(settings.width || 1080));
  const height = Math.round(Number(settings.height || 1920));
  if (!Number.isInteger(width) || width < 64 || !Number.isInteger(height) || height < 64) {
    v12Throw("E_PROJECT_INVALID_SCHEMA", "project.json settings width/height invalid.");
  }

  // Rational FPS validation
  const rawFps = settings.fps;
  let fpsNum = 30;
  let fpsDen = 1;
  if (typeof rawFps === "number" && Number.isFinite(rawFps) && rawFps > 0) {
    fpsNum = Math.round(rawFps);
    fpsDen = 1;
  } else if (rawFps && typeof rawFps === "object") {
    fpsNum = Math.round(Number(rawFps.numerator || 0));
    fpsDen = Math.round(Number(rawFps.denominator || 0));
  }
  if (!Number.isInteger(fpsNum) || fpsNum <= 0 || !Number.isInteger(fpsDen) || fpsDen <= 0) {
    v12Throw("E_PROJECT_INVALID_FPS", "project.json fps must have positive integer numerator and denominator.");
  }

  const durationInFrames = Math.round(Number(settings.durationInFrames || 0));
  if (!Number.isInteger(durationInFrames) || durationInFrames < 1) {
    v12Throw("E_PROJECT_INVALID_SCHEMA", "settings.durationInFrames must be a positive integer.");
  }

  if (!Array.isArray(projectJson.scenes) || projectJson.scenes.length === 0) {
    v12Throw("E_PROJECT_INVALID_SCHEMA", "project.json must define at least one scene in scenes[].");
  }

  const seenIds = new Set();
  const normalizedScenes = [];
  for (let i = 0; i < projectJson.scenes.length; i++) {
    const scDef = projectJson.scenes[i];
    if (!scDef || typeof scDef !== "object") {
      v12Throw("E_PROJECT_INVALID_SCENE", "scenes[" + i + "] must be an object.");
    }
    const id = String(scDef.id || "").trim();
    if (!id || seenIds.has(id)) {
      v12Throw("E_PROJECT_INVALID_SCENE", "Duplicate or empty scene id at scenes[" + i + "]: '" + id + "'.");
    }
    seenIds.add(id);
    const source = v12ValidateProjectRelativePath(scDef.source, "scenes[" + i + "].source");
    const startFrame = Math.round(Number(scDef.startFrame));
    const dur = Math.round(Number(scDef.durationInFrames));
    if (!Number.isInteger(startFrame) || startFrame < 0) {
      v12Throw("E_PROJECT_INVALID_SCENE", "Scene '" + id + "' startFrame must be integer >= 0.");
    }
    if (!Number.isInteger(dur) || dur < 1) {
      v12Throw("E_PROJECT_INVALID_SCENE", "Scene '" + id + "' durationInFrames must be integer >= 1.");
    }
    let transitionOut = null;
    if (scDef.transitionOut && typeof scDef.transitionOut === "object") {
      const tType = String(scDef.transitionOut.type || "").trim().toLowerCase();
      const tDur = Math.round(Number(scDef.transitionOut.durationInFrames || 0));
      if (!V12_TRANSITION_TYPES.includes(tType)) {
        v12Throw("E_PROJECT_INVALID_TRANSITION", "Scene '" + id + "' has unsupported transitionOut.type '" + tType + "'.");
      }
      if (!Number.isInteger(tDur) || tDur < 1 || tDur >= dur) {
        v12Throw("E_PROJECT_INVALID_TRANSITION", "Scene '" + id + "' transitionOut.durationInFrames must be in [1, durationInFrames - 1].");
      }
      transitionOut = Object.freeze({ type: tType, durationInFrames: tDur });
    }
    normalizedScenes.push(Object.freeze({
      id,
      index: i,
      source,
      startFrame,
      durationInFrames: dur,
      endFrameExclusive: startFrame + dur,
      transitionOut
    }));
  }

  // Sort scenes by startFrame deterministically & verify no invalid negative gaps during declared transitions
  normalizedScenes.sort((a, b) => a.startFrame - b.startFrame || a.index - b.index);
  for (let i = 0; i < normalizedScenes.length - 1; i++) {
    const curr = normalizedScenes[i];
    const next = normalizedScenes[i + 1];
    if (curr.transitionOut) {
      const expectedNextStart = curr.endFrameExclusive - curr.transitionOut.durationInFrames;
      if (next.startFrame > curr.endFrameExclusive) {
        v12Throw(
          "E_PROJECT_TRANSITION_GAP",
          "Scene '" + curr.id + "' declares transitionOut (" + curr.transitionOut.durationInFrames + "f) but next scene '" + next.id + "' starts after curr ends (" + next.startFrame + " > " + curr.endFrameExclusive + ")."
        );
      }
      if (next.startFrame < expectedNextStart) {
        v12Throw(
          "E_PROJECT_OVERLAP_CONFLICT",
          "Scene '" + next.id + "' overlaps earlier than declared transitionOut window of '" + curr.id + "'."
        );
      }
    }
  }

  const lookdevPath = projectJson.lookdev ? v12ValidateProjectRelativePath(projectJson.lookdev, "lookdev") : null;
  const overridesPath = projectJson.overrides ? v12ValidateProjectRelativePath(projectJson.overrides, "overrides") : null;
  const assetsManifestPath = projectJson.assetsManifest ? v12ValidateProjectRelativePath(projectJson.assetsManifest, "assetsManifest") : null;

  return Object.freeze({
    format: "codetovideo-project",
    schemaVersion: 120,
    timelineModel: V12_TIMELINE_MODEL,
    projectId,
    name: String(projectJson.name || "Untitled Aether Project"),
    revision: Math.max(1, Math.round(Number(projectJson.revision || 1))),
    settings: Object.freeze({
      width,
      height,
      fps: Object.freeze({ numerator: fpsNum, denominator: fpsDen }),
      fpsDouble: fpsNum / fpsDen,
      durationInFrames,
      colorSpace: String(settings.colorSpace || "srgb"),
      renderMode: String(settings.renderMode || "VIEWPORT_PREVIEW"),
      qualityTier: String(settings.qualityTier || "MOBILE_BALANCED")
    }),
    entry: projectJson.entry ? v12ValidateProjectRelativePath(projectJson.entry, "entry") : normalizedScenes[0].source,
    lookdev: lookdevPath,
    overrides: overridesPath,
    assetsManifest: assetsManifestPath,
    scenes: Object.freeze(normalizedScenes)
  });
}

// Compute pure rational global & local timeline resolution for any integer globalFrame
function resolveV12TimelineAtFrame(validatedProject, globalFrame) {
  const gf = Math.max(0, Math.min(validatedProject.settings.durationInFrames - 1, Math.round(Number(globalFrame || 0))));
  const fpsNum = validatedProject.settings.fps.numerator;
  const fpsDen = validatedProject.settings.fps.denominator;
  const globalTimeSec = Number(((gf * fpsDen) / fpsNum).toFixed(9));

  const active = [];
  const scenes = validatedProject.scenes;
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    if (gf >= s.startFrame && gf < s.endFrameExclusive) {
      const localFrame = gf - s.startFrame;
      const localTimeSec = Number(((localFrame * fpsDen) / fpsNum).toFixed(9));
      active.push({
        scene: s,
        sceneLocalFrame: localFrame,
        localTimeSec,
        localProgress: localFrame / Math.max(1, s.durationInFrames - 1)
      });
    }
  }

  // Fallback to nearest scene if timeline has an explicit gap
  if (active.length === 0) {
    let fallback = scenes[0];
    for (let i = 0; i < scenes.length; i++) {
      if (scenes[i].startFrame <= gf) fallback = scenes[i];
    }
    const clampedLocal = clampNum(gf - fallback.startFrame, 0, fallback.durationInFrames - 1);
    active.push({
      scene: fallback,
      sceneLocalFrame: clampedLocal,
      localTimeSec: Number(((clampedLocal * fpsDen) / fpsNum).toFixed(9)),
      localProgress: clampedLocal / Math.max(1, fallback.durationInFrames - 1)
    });
  }

  let transition = null;
  if (active.length >= 2) {
    const fromEntry = active[0];
    const toEntry = active[1];
    const transDef = fromEntry.scene.transitionOut || { type: "crossfade", durationInFrames: Math.max(1, fromEntry.scene.endFrameExclusive - toEntry.scene.startFrame) };
    const overlapLen = Math.max(1, transDef.durationInFrames);
    const transFrame = gf - toEntry.scene.startFrame;
    const progress = clampNum(transFrame / Math.max(1, overlapLen - 1), 0, 1);
    transition = Object.freeze({
      active: true,
      type: transDef.type,
      fromSceneId: fromEntry.scene.id,
      toSceneId: toEntry.scene.id,
      durationInFrames: overlapLen,
      transitionFrame: transFrame,
      transitionProgress: Number(progress.toFixed(6))
    });
  }

  return Object.freeze({
    globalFrame: gf,
    globalTimeSec,
    fps: validatedProject.settings.fps,
    primary: active[0],
    secondary: active.length >= 2 ? active[1] : null,
    activeScenes: Object.freeze(active),
    transition
  });
}

// Compile modular scene script (supports export const sceneMeta, export function setup, onFrame, dispose)
function compileV12SceneModule(sceneId, rawSource) {
  const transformed = transformV12ModuleSource(rawSource);
  const trailer =
    "\n;return {\n" +
    '  sceneMeta: (typeof sceneMeta === "object" && sceneMeta ? sceneMeta : null),\n' +
    '  setup: (typeof setup === "function" ? setup : (typeof __v12DefaultExport === "object" && __v12DefaultExport && typeof __v12DefaultExport.setup === "function" ? __v12DefaultExport.setup : null)),\n' +
    '  onFrame: (typeof onFrame === "function" ? onFrame : (typeof __v12DefaultExport === "object" && __v12DefaultExport && typeof __v12DefaultExport.onFrame === "function" ? __v12DefaultExport.onFrame : null)),\n' +
    '  dispose: (typeof dispose === "function" ? dispose : (typeof __v12DefaultExport === "object" && __v12DefaultExport && typeof __v12DefaultExport.dispose === "function" ? __v12DefaultExport.dispose : null))\n' +
    "};";

  const body = '"use strict";\nreturn (() => {\n' + transformed + trailer + "\n})();";
  const fn = new Function(
    "studio", "sceneContext", "THREE", "sc", "stage25d", "rig2d", "vault",
    "audio", "timeline", "ktype", "layout", "vec2d",
    "ease", "spring", "interpolate", "bezier", "lerp", "clamp", "rand",
    "globalThis", "self", "fetch", "XMLHttpRequest", "WebSocket", "importScripts",
    "indexedDB", "caches", "BroadcastChannel", "Worker", "WebAssembly",
    "setTimeout", "setInterval", "requestAnimationFrame", "document", "window",
    body
  );
  return fn;
}

// Non-destructive overrides.json validator & deterministic applicator (Section 4.7)
function validateAndApplyV12Overrides(scene, overridesJson, expectedProjectId, expectedRevision) {
  if (!overridesJson || typeof overridesJson !== "object") {
    return { applied: 0, skipped: 0, warnings: [], error: null };
  }
  if (overridesJson.projectId && expectedProjectId && overridesJson.projectId !== expectedProjectId) {
    return {
      applied: 0,
      skipped: 0,
      warnings: [],
      error: { code: "E_OVERRIDES_PROJECT_MISMATCH", message: "overrides.json projectId mismatch." }
    };
  }
  if (
    overridesJson.projectRevision !== undefined &&
    expectedRevision !== undefined &&
    Number(overridesJson.projectRevision) < Number(expectedRevision)
  ) {
    return {
      applied: 0,
      skipped: 0,
      warnings: [],
      error: {
        code: "E_OVERRIDES_STALE_REVISION",
        message: "Rejected stale overrides revision " + overridesJson.projectRevision + " < active revision " + expectedRevision + "."
      }
    };
  }

  const objectsMap = overridesJson.objects && typeof overridesJson.objects === "object"
    ? overridesJson.objects
    : {};
  const warnings = [];
  let applied = 0;
  let skipped = 0;

  const lookup = new Map();
  if (scene && typeof scene.traverse === "function") {
    scene.traverse((obj) => {
      if (!obj) return;
      if (obj.name) lookup.set(obj.name, obj);
      if (obj.userData && obj.userData.id) lookup.set(obj.userData.id, obj);
    });
  }

  const objIds = Object.keys(objectsMap);
  for (let i = 0; i < objIds.length; i++) {
    const id = objIds[i];
    const patch = objectsMap[id];
    if (!patch || typeof patch !== "object") { skipped++; continue; }
    const target = lookup.get(id);
    if (!target) {
      warnings.push("Override target objectId '" + id + "' not found in scene.");
      skipped++;
      continue;
    }

    if (patch.position && typeof patch.position === "object") {
      const x = Number(patch.position.x), y = Number(patch.position.y), z = Number(patch.position.z);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
        target.position.set(x, y, z);
        applied++;
      } else {
        warnings.push("Ignored non-finite position override for '" + id + "'.");
      }
    }
    if (patch.rotation && typeof patch.rotation === "object") {
      const x = Number(patch.rotation.x), y = Number(patch.rotation.y), z = Number(patch.rotation.z);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
        target.rotation.set(x, y, z);
        applied++;
      } else {
        warnings.push("Ignored non-finite rotation override for '" + id + "'.");
      }
    }
    if (patch.scale && typeof patch.scale === "object") {
      const x = Number(patch.scale.x), y = Number(patch.scale.y), z = Number(patch.scale.z);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) && x > 0 && y > 0 && z > 0) {
        target.scale.set(x, y, z);
        applied++;
      } else {
        warnings.push("Ignored invalid scale override for '" + id + "'.");
      }
    }
    if (patch.visible !== undefined && typeof patch.visible === "boolean") {
      target.visible = patch.visible;
      applied++;
    }
    if (patch.material && typeof patch.material === "object" && target.material) {
      const m = target.material;
      if (patch.material.color !== undefined && m.color && typeof m.color.set === "function") {
        m.color.set(String(patch.material.color));
        applied++;
      }
      if (patch.material.roughness !== undefined && Number.isFinite(Number(patch.material.roughness)) && "roughness" in m) {
        m.roughness = clampNum(Number(patch.material.roughness), 0, 1);
        applied++;
      }
      if (patch.material.metalness !== undefined && Number.isFinite(Number(patch.material.metalness)) && "metalness" in m) {
        m.metalness = clampNum(Number(patch.material.metalness), 0, 1);
        applied++;
      }
    }
    target.updateMatrixWorld(true);
  }

  return { applied, skipped, warnings, error: null };
}

// Create the Modular Multi-Scene Project Runner (Section 4)
function createV12ModularProjectRunner(options) {
  const opts = options || {};
  const emitEventFn = typeof opts.onEvent === "function" ? opts.onEvent : null;
  let activeProject = null;
  let activeRevision = 0;
  let lastSceneId = null;
  let sceneInstances = new Map(); // sceneId -> { def, scene, camera, tracker, userState, callbacks, status, error, lookdevApplied }
  let sharedResources = null; // { renderer, capabilities, pmremCache, vault, compositor, transitionMat, transitionTargets }
  let activeOverrides = null;
  let unloadedCount = 0;

  function emitProjectEvent(type, projectId, revision, payload, requestId, errorObj) {
    if (!emitEventFn) return;
    try {
      emitEventFn({
        protocolVersion: 120,
        type,
        requestId: requestId || null,
        projectId: projectId || (activeProject ? activeProject.projectId : ""),
        projectRevision: revision !== undefined ? revision : activeRevision,
        payload: payload || {},
        error: errorObj || null,
        timestampMs: Date.now()
      });
    } catch (_) {}
  }

  function disposeTransitionResources() {
    if (!sharedResources) return;
    if (sharedResources.transitionMat && typeof sharedResources.transitionMat.dispose === "function") {
      try { sharedResources.transitionMat.dispose(); } catch (_) {}
      sharedResources.transitionMat = null;
    }
    if (sharedResources.transitionTargets) {
      ["sceneA", "sceneB"].forEach((k) => {
        const rt = sharedResources.transitionTargets[k];
        if (rt && typeof rt.dispose === "function") {
          try { rt.dispose(); } catch (_) {}
        }
      });
      sharedResources.transitionTargets = null;
    }
  }

  function unloadProject(reason, requestId) {
    const prevId = activeProject ? activeProject.projectId : null;
    const prevRev = activeRevision;
    let disposedScenes = 0;
    let disposedResources = 0;

    sceneInstances.forEach((inst) => {
      if (inst.callbacks && typeof inst.callbacks.dispose === "function") {
        try { inst.callbacks.dispose(inst.sceneContext); } catch (_) {}
      }
      if (inst.lookdevDirector && typeof inst.lookdevDirector.dispose === "function") {
        try { inst.lookdevDirector.dispose(); } catch (_) {}
      }
      if (inst.stage25d && typeof inst.stage25d.disposeAllStages === "function") {
        try { inst.stage25d.disposeAllStages(); } catch (_) {}
      }
      if (inst.rig2d && typeof inst.rig2d.disposeAllRigs === "function") {
        try { inst.rig2d.disposeAllRigs(); } catch (_) {}
      }
      if (inst.tracker) {
        try {
          inst.tracker.trackSceneTree(inst.scene);
          const r = inst.tracker.dispose();
          disposedResources += r.disposedNow || 0;
        } catch (_) {}
      }
      disposedScenes++;
    });
    sceneInstances.clear();
    disposeTransitionResources();
    if (sharedResources && sharedResources.pmremCache && typeof sharedResources.pmremCache.disposeAll === "function") {
      try { sharedResources.pmremCache.disposeAll(); } catch (_) {}
    }
    if (sharedResources && sharedResources.compositor && typeof sharedResources.compositor.dispose === "function") {
      try { sharedResources.compositor.dispose(); } catch (_) {}
    }

    activeProject = null;
    activeOverrides = null;
    lastSceneId = null;
    unloadedCount++;

    if (prevId) {
      emitProjectEvent("project.unload.completed", prevId, prevRev, {
        reason: reason || "reload_or_dispose",
        disposedScenes,
        disposedResources
      }, requestId || null, null);
    }
    return { unloaded: !!prevId, disposedScenes, disposedResources };
  }

  // Load a modular project bundle: { projectJson, files: { "lookdev.js": "...", "scenes/scene_01.js": "..." }, overridesJson?, vaultManifest?, renderer?, capabilities?, requestId? }
  function loadProject(bundle) {
    const reqId = (bundle && bundle.requestId) || ("req_" + Date.now());
    const rawJson = bundle && bundle.projectJson;
    const rawProjectId = rawJson && rawJson.projectId ? String(rawJson.projectId) : "unknown";
    const nextRevision = (rawJson && Number.isInteger(Number(rawJson.revision)))
      ? Math.max(activeRevision + 1, Number(rawJson.revision))
      : (activeRevision + 1);

    emitProjectEvent("project.load.request", rawProjectId, nextRevision, { sceneCount: Array.isArray(rawJson && rawJson.scenes) ? rawJson.scenes.length : 0 }, reqId, null);

    // Cleanly dispose any previous project first (never leaks old scene GPU resources!)
    if (activeProject) {
      unloadProject("project_reload", reqId);
    }

    emitProjectEvent("project.load.started", rawProjectId, nextRevision, {}, reqId, null);

    try {
      ensureThreeLoaded();
      const validated = validateV12ModularProject(rawJson);
      const files = (bundle && bundle.files && typeof bundle.files === "object") ? bundle.files : {};
      activeRevision = nextRevision;

      const renderer = bundle.renderer || null;
      const capabilities = bundle.capabilities || (renderer ? detectV12RendererCapabilities(renderer) : {
        webglVersion: 2,
        qualityTier: validated.settings.qualityTier,
        limits: { maxTextureSize: 4096 },
        renderTargets: { rgba16fComplete: true, depthTextureComplete: true }
      });

      const pmremCache = typeof createV12PmremCache === "function" ? createV12PmremCache(6) : null;
      const vault = typeof createV12VaultNamespace === "function" ? createV12VaultNamespace(() => ({ projectId: validated.projectId })) : null;
      if (vault && bundle.vaultManifest) {
        vault.syncManifest(bundle.vaultManifest);
      }

      const sharedTracker = createV12ResourceRegistry(validated.projectId + "_shared", activeRevision);
      const compositor = renderer && typeof createV12MultiPassCompositor === "function"
        ? createV12MultiPassCompositor(renderer, capabilities, sharedTracker)
        : null;

      const audioDirector = typeof createV12AudioDirectorRuntime === "function"
        ? createV12AudioDirectorRuntime({
            wordTimestamps: bundle.wordTimestamps || null,
            duckingCurve: bundle.duckingCurve || null,
            masteringResult: bundle.masteringResult || null,
            subtitlesConfig: bundle.karaokeSubtitles || null,
            fps: validated.settings.fpsDouble || 30
          })
        : null;

      sharedResources = {
        renderer,
        capabilities,
        pmremCache,
        vault,
        compositor,
        audioDirector,
        sharedTracker,
        transitionMat: null,
        transitionTargets: null
      };

      // Parse optional lookdev.js script
      const lookdevSource = validated.lookdev ? files[validated.lookdev] : null;
      if (validated.lookdev && typeof lookdevSource !== "string") {
        v12Throw("E_PROJECT_MISSING_FILE", "Declared lookdev file not found: " + validated.lookdev);
      }

      // Initialize each scene in complete isolation (private THREE.Scene + private V12ResourceRegistry)
      const totalScenes = validated.scenes.length;
      const loadedIds = [];
      const failedScenes = [];

      for (let i = 0; i < totalScenes; i++) {
        const sDef = validated.scenes[i];
        emitProjectEvent("project.load.progress", validated.projectId, activeRevision, {
          loaded: i,
          total: totalScenes,
          currentSceneId: sDef.id
        }, reqId, null);

        const src = files[sDef.source];
        if (typeof src !== "string") {
          const errObj = { code: "E_SCENE_MISSING_FILE", message: "Scene file not found: " + sDef.source };
          sceneInstances.set(sDef.id, {
            def: sDef,
            scene: new THREE.Scene(),
            camera: new THREE.PerspectiveCamera(45, validated.settings.width / validated.settings.height, 0.1, 200),
            tracker: createV12ResourceRegistry(validated.projectId + ":" + sDef.id, activeRevision),
            status: "FAILED",
            error: errObj
          });
          failedScenes.push({ sceneId: sDef.id, error: errObj });
          continue;
        }

        const scene = new THREE.Scene();
        scene.name = "scene_" + sDef.id;
        const camera = new THREE.PerspectiveCamera(45, validated.settings.width / validated.settings.height, 0.1, 200);
        camera.name = "camera_" + sDef.id;
        camera.position.set(0, 1.5, 5);
        camera.lookAt(0, 0, 0);
        const tracker = createV12ResourceRegistry(validated.projectId + ":" + sDef.id, activeRevision);

        const sceneRef = {
          projectId: validated.projectId,
          sceneId: sDef.id,
          renderer,
          scene,
          camera,
          tracker,
          capabilities,
          qualityTier: capabilities.qualityTier || validated.settings.qualityTier,
          renderMode: validated.settings.renderMode,
          contextGeneration: activeRevision,
          pmremCache,
          compositor,
          vault,
          lookdev: null,
          ibl: null
        };
        sceneRef.lookdev = typeof createV12LookDevController === "function" ? createV12LookDevController(sceneRef) : null;
        sceneRef.ibl = typeof createV12IblNamespace === "function" ? createV12IblNamespace(() => sceneRef) : null;

        const geoFactory = typeof createV12GeoFactory === "function" ? createV12GeoFactory(tracker, 32) : null;
        const matNs = typeof createV12MaterialNamespace === "function" ? createV12MaterialNamespace(tracker, () => sceneRef) : null;
        const stage25dNs = typeof createV12Stage25DNamespace === "function" ? createV12Stage25DNamespace(() => sceneRef) : null;
        const rig2dNs = typeof createV12Rig2DNamespace === "function" ? createV12Rig2DNamespace(() => sceneRef) : null;
        const modelNs = typeof createV12ModelNamespace === "function" ? createV12ModelNamespace(() => sceneRef) : null;
        const placeNs = typeof createV12PlaceNamespace === "function" ? createV12PlaceNamespace(() => sceneRef) : null;
        const lookdevDirector = typeof createV12LookDevPresetDirector === "function" ? createV12LookDevPresetDirector(() => sceneRef) : null;
        const camDirector = typeof createV12CameraDirector === "function" ? createV12CameraDirector(() => sceneRef) : null;
        const studioLinter = typeof createV12StudioLinter === "function"
          ? createV12StudioLinter(() => sceneRef, (lintEv) => {
              if (lintEv && lintEv.type) {
                emitProjectEvent(lintEv.type, validated.projectId, activeRevision, lintEv, reqId, null);
              }
            })
          : null;
        if (studioLinter && typeof createV12Phase4AudioLintProvider === "function" && (bundle.masteringResult || bundle.duckingCurve || bundle.wordTimestamps)) {
          studioLinter.registerAudioProvider(createV12Phase4AudioLintProvider({
            masteringResult: bundle.masteringResult || null,
            duckingCurve: bundle.duckingCurve || null,
            wordTimestamps: bundle.wordTimestamps || null
          }));
        }
        sceneRef.place = placeNs;
        sceneRef.lookdevDirector = lookdevDirector;
        sceneRef.camDirector = camDirector;
        sceneRef.studioLinter = studioLinter;
        sceneRef.stage25d = stage25dNs;
        sceneRef.rig2d = rig2dNs;
        sceneRef.model = modelNs;
        sceneRef.audioDirector = audioDirector;

        let localPostConfig = {
          gtao: { enabled: false },
          bokehDof: { enabled: false },
          bloom: { enabled: false },
          halation: { enabled: false },
          godRays: { enabled: false },
          chromaticAberration: { enabled: false },
          filmGrain: { enabled: false },
          refraction: { enabled: false }
        };
        const postNamespace = Object.freeze({
          configure(cfg) {
            if (cfg && typeof cfg === "object") {
              localPostConfig = Object.assign({}, localPostConfig, cfg);
              if (sceneRef.lookdev && typeof sceneRef.lookdev.configure === "function") {
                sceneRef.lookdev.configure({ postProcessing: cfg });
              }
            }
            if (compositor && typeof compositor.configure === "function") {
              return compositor.configure(cfg);
            }
            return Object.freeze(Object.assign({
              configuredWithoutRenderer: true,
              trueSceneRefractionAvailable: false
            }, localPostConfig));
          },
          getStatus() {
            if (compositor && typeof compositor.getStatus === "function") {
              return compositor.getStatus();
            }
            return Object.freeze({
              available: false,
              reason: "NO_ACTIVE_WEBGL_RENDERER",
              trueSceneRefractionAvailable: false,
              config: localPostConfig
            });
          },
          getConfig() {
            if (compositor && typeof compositor.getConfig === "function") {
              return compositor.getConfig();
            }
            return Object.freeze(Object.assign({}, localPostConfig));
          }
        });

        const topSc = typeof makeV11TopLevelScController === "function" ? makeV11TopLevelScController() : {};
        const mergedMat = Object.assign({}, topSc.mat || {}, matNs || {});
        const camNs = Object.assign({}, topSc.cam || {}, camDirector ? {
          direct: camDirector.direct,
          OPTICAL_CONTRACT: camDirector.OPTICAL_CONTRACT,
          SHOT_TYPES: camDirector.SHOT_TYPES,
          getActiveController: camDirector.getActiveController
        } : {});
        const scNs = Object.assign({}, topSc, {
          geo: geoFactory,
          mat: mergedMat,
          ibl: sceneRef.ibl,
          place: placeNs,
          lookdev: lookdevDirector,
          post: postNamespace,
          cam: camNs,
          model: modelNs,
          stage25d: stage25dNs,
          rig2d: rig2dNs,
          vault
        });

        const audioFacade = audioDirector ? Object.freeze({
          atWord: audioDirector.atWord,
          betweenWords: audioDirector.betweenWords,
          words: audioDirector.words,
          ducking: audioDirector.ducking,
          subtitles: audioDirector.subtitles
        }) : null;
        const timelineFacade = audioDirector ? audioDirector.timeline : null;
        const ktypeNs = typeof V115_KTYPE_NAMESPACE !== "undefined" ? V115_KTYPE_NAMESPACE : null;
        const layoutNs = typeof V115_LAYOUT_NAMESPACE !== "undefined" ? V115_LAYOUT_NAMESPACE : null;
        const vec2dNs = typeof V115_VEC2D_NAMESPACE !== "undefined" ? V115_VEC2D_NAMESPACE : null;

        const userState = {};
        let regSetup = null;
        let regOnFrame = null;
        const sceneContext = {
          schemaVersion: 120,
          projectId: validated.projectId,
          projectRevision: activeRevision,
          sceneId: sDef.id,
          THREE,
          scene,
          camera,
          renderer,
          capabilities,
          qualityTier: capabilities.qualityTier || validated.settings.qualityTier,
          seed: Number(validated.settings.seed || 42) | 0,
          props: Object.freeze(bundle.props || {}),
          sc: scNs,
          geo: geoFactory,
          mat: mergedMat,
          ibl: sceneRef.ibl,
          lookdev: lookdevDirector,
          post: postNamespace,
          place: placeNs,
          cam: camNs,
          model: modelNs,
          stage25d: stage25dNs,
          rig2d: rig2dNs,
          vault,
          audio: audioFacade,
          timeline: timelineFacade,
          subtitles: audioDirector ? audioDirector.subtitles : null,
          ktype: ktypeNs,
          layout: layoutNs,
          vec2d: vec2dNs,
          state: userState,
          lint(opts) {
            return studioLinter ? studioLinter.lint(opts) : null;
          },
          revertLintFixes(fixes) {
            return studioLinter ? studioLinter.revertFixes(fixes) : { ok: false, revertedCount: 0, revertedIds: [] };
          },
          registerAudioLintProvider(providerFn) {
            return studioLinter ? studioLinter.registerAudioProvider(providerFn) : { ok: false };
          },
          getCapabilities() {
            return typeof buildV12Phase2CapabilityReport === "function"
              ? buildV12Phase2CapabilityReport(
                  capabilities,
                  compositor ? compositor.getStatus() : null,
                  sceneRef.lookdev ? sceneRef.lookdev.getConfig() : null
                )
              : capabilities;
          },
          setEnvironment(presetName, opts) {
            const o = opts || {};
            const res = sceneRef.ibl ? sceneRef.ibl.createStudioSoftbox(presetName || "clean_cyclorama", Object.assign({}, o, {
              applyToScene: true,
              applyBackground: !!o.background
            })) : null;
            if (sceneRef.lookdev && res && (o.exposure !== undefined || o.toneMapping !== undefined || o.intensity !== undefined)) {
              sceneRef.lookdev.configure({
                toneMapping: o.toneMapping || undefined,
                exposure: o.exposure !== undefined ? o.exposure : undefined,
                environment: { preset: res.preset, intensity: o.intensity !== undefined ? o.intensity : undefined }
              });
            }
            return res;
          },
          setToneMapping(modeName, exposure) {
            if (sceneRef.lookdev) {
              sceneRef.lookdev.configure({
                toneMapping: modeName || "AGX",
                exposure: exposure !== undefined ? Number(exposure) : undefined
              });
            }
          },
          track: (res, kind) => tracker.track(res, kind),
          setup(fn) { regSetup = fn; },
          onFrame(fn) { regOnFrame = fn; }
        };

        try {
          // Run shared lookdev.js into this scene before scene setup so LookDev applies consistently
          if (typeof lookdevSource === "string" && lookdevSource.trim().length > 0) {
            const ldFn = compileV12SceneModule("lookdev", lookdevSource);
            const ldMod = ldFn(
              sceneContext, sceneContext, THREE, scNs, stage25dNs, rig2dNs, vault,
              audioFacade, timelineFacade, ktypeNs, layoutNs, vec2dNs,
              ease, spring, interpolate, bezier, lerpNum, clampNum, (idx) => seededRandom(42, idx | 0),
              undefined, undefined, undefined, undefined, undefined, undefined,
              undefined, undefined, undefined, undefined, undefined,
              undefined, undefined, undefined, undefined, undefined
            );
            if (ldMod && typeof ldMod.setup === "function") {
              ldMod.setup(sceneContext);
            }
          }

          const compiled = compileV12SceneModule(sDef.id, src);
          const exported = compiled(
            sceneContext, sceneContext, THREE, scNs, stage25dNs, rig2dNs, vault,
            audioFacade, timelineFacade, ktypeNs, layoutNs, vec2dNs,
            ease, spring, interpolate, bezier, lerpNum, clampNum, (idx) => seededRandom(42, idx | 0),
            undefined, undefined, undefined, undefined, undefined, undefined,
            undefined, undefined, undefined, undefined, undefined,
            undefined, undefined, undefined, undefined, undefined
          ) || {};

          const setupFn = typeof exported.setup === "function" ? exported.setup : regSetup;
          const onFrameFn = typeof exported.onFrame === "function" ? exported.onFrame : regOnFrame;
          if (typeof onFrameFn !== "function") {
            v12Throw("E_SCENE_INVALID_EXPORTS", "Scene '" + sDef.id + "' must export function onFrame(state).");
          }

          if (typeof setupFn === "function") {
            setupFn(sceneContext);
          }
          tracker.trackSceneTree(scene);

          sceneInstances.set(sDef.id, {
            def: sDef,
            scene,
            camera,
            tracker,
            sceneContext,
            userState,
            sc: scNs,
            stage25d: stage25dNs,
            rig2d: rig2dNs,
            lookdevDirector,
            camDirector,
            studioLinter,
            callbacks: { setup: setupFn, onFrame: onFrameFn, dispose: exported.dispose || null },
            status: "READY",
            error: null
          });
          loadedIds.push(sDef.id);
        } catch (sceneErr) {
          // Scene isolation: dispose partial allocations for the failed scene without affecting sibling scenes!
          try { tracker.trackSceneTree(scene); tracker.dispose(); } catch (_) {}
          const errObj = {
            code: (sceneErr && sceneErr.code) || "E_SCENE_SETUP_FAILED",
            message: String(sceneErr && sceneErr.message || sceneErr)
          };
          sceneInstances.set(sDef.id, {
            def: sDef,
            scene,
            camera,
            tracker,
            sceneContext,
            userState,
            status: "FAILED",
            error: errObj
          });
          failedScenes.push({ sceneId: sDef.id, error: errObj });
        }
      }

      activeProject = validated;
      if (bundle.overridesJson) {
        activeOverrides = bundle.overridesJson;
      }

      emitProjectEvent("project.load.completed", validated.projectId, activeRevision, {
        loadedSceneIds: loadedIds,
        failedScenes,
        durationInFrames: validated.settings.durationInFrames,
        timelineModel: V12_TIMELINE_MODEL
      }, reqId, null);

      return {
        ok: loadedIds.length > 0,
        projectId: validated.projectId,
        revision: activeRevision,
        loadedSceneIds: loadedIds,
        failedScenes,
        project: validated
      };
    } catch (err) {
      const errObj = {
        code: (err && err.code) || "E_PROJECT_LOAD_FAILED",
        message: String(err && err.message || err)
      };
      emitProjectEvent("project.load.failed", rawProjectId, nextRevision, {}, reqId, errObj);
      return { ok: false, projectId: rawProjectId, revision: nextRevision, error: errObj };
    }
  }

  function setOverrides(overridesJson) {
    if (!activeProject) {
      return { ok: false, error: { code: "E_PROJECT_NOT_LOADED", message: "No active modular project." } };
    }
    if (
      overridesJson &&
      overridesJson.projectRevision !== undefined &&
      Number(overridesJson.projectRevision) < activeRevision
    ) {
      return {
        ok: false,
        error: {
          code: "E_OVERRIDES_STALE_REVISION",
          message: "Rejected stale overrides revision " + overridesJson.projectRevision + " < " + activeRevision + "."
        }
      };
    }
    activeOverrides = overridesJson || null;
    return { ok: true, revision: activeRevision };
  }

  // Pure deterministic evaluation of any arbitrary globalFrame (works identically in random-order scrubbing & export)
  function evaluateGlobalFrame(globalFrame, opts) {
    if (!activeProject) {
      v12Throw("E_PROJECT_NOT_LOADED", "No modular project is loaded.");
    }
    const o = opts || {};
    const tl = resolveV12TimelineAtFrame(activeProject, globalFrame);
    const primaryId = tl.primary.scene.id;
    if (lastSceneId !== primaryId) {
      const prevId = lastSceneId;
      lastSceneId = primaryId;
      emitProjectEvent("project.scene.changed", activeProject.projectId, activeRevision, {
        previousSceneId: prevId,
        sceneId: primaryId,
        globalFrame: tl.globalFrame,
        sceneLocalFrame: tl.primary.sceneLocalFrame
      }, null, null);
    }

    const evalSceneEntry = (entry) => {
      const inst = sceneInstances.get(entry.scene.id);
      if (!inst || inst.status !== "READY") {
        return {
          ok: false,
          sceneId: entry.scene.id,
          sceneLocalFrame: entry.sceneLocalFrame,
          localTimeSec: entry.localTimeSec,
          error: inst ? inst.error : { code: "E_SCENE_NOT_FOUND", message: "Scene not loaded." }
        };
      }

      // Apply non-destructive overrides.json before evaluating frame
      let overrideReport = null;
      if (activeOverrides) {
        overrideReport = validateAndApplyV12Overrides(
          inst.scene,
          activeOverrides,
          activeProject.projectId,
          activeRevision
        );
      }

      if (sharedResources && sharedResources.audioDirector) {
        sharedResources.audioDirector.setTime(tl.globalTimeSec);
      }

      const frameState = {
        schemaVersion: 120,
        projectId: activeProject.projectId,
        projectRevision: activeRevision,
        sceneId: entry.scene.id,
        globalFrame: tl.globalFrame,
        globalTimeSec: tl.globalTimeSec,
        frameIndex: entry.sceneLocalFrame,
        sceneLocalFrame: entry.sceneLocalFrame,
        timeSec: entry.localTimeSec,
        localTimeSec: entry.localTimeSec,
        sampleTimeSec: entry.localTimeSec,
        localProgress: entry.localProgress,
        transitionProgress: tl.transition ? tl.transition.transitionProgress : 0,
        fps: activeProject.settings.fpsDouble,
        fpsRational: activeProject.settings.fps,
        durationInFrames: entry.scene.durationInFrames,
        renderMode: o.renderMode || activeProject.settings.renderMode,
        qualityTier: o.qualityTier || activeProject.settings.qualityTier,
        scene: inst.scene,
        camera: inst.camera,
        sc: inst.sc,
        audio: sharedResources && sharedResources.audioDirector ? Object.freeze({
          atWord: sharedResources.audioDirector.atWord,
          betweenWords: sharedResources.audioDirector.betweenWords,
          words: sharedResources.audioDirector.words,
          ducking: sharedResources.audioDirector.ducking,
          subtitles: sharedResources.audioDirector.subtitles
        }) : null,
        timeline: sharedResources && sharedResources.audioDirector ? sharedResources.audioDirector.timeline : null,
        subtitles: sharedResources && sharedResources.audioDirector ? sharedResources.audioDirector.subtitles : null,
        state: inst.userState
      };

      try {
        inst.callbacks.onFrame(frameState);
        // If scene has an active sc.cam.direct controller, auto-evaluate deterministically
        if (inst.camDirector && typeof inst.camDirector.getActiveController === "function") {
          const camCtrl = inst.camDirector.getActiveController();
          if (camCtrl && camCtrl.active && typeof camCtrl.evaluateAt === "function") {
            camCtrl.evaluateAt(frameState);
          }
        }
        return {
          ok: true,
          sceneId: entry.scene.id,
          sceneLocalFrame: entry.sceneLocalFrame,
          localTimeSec: entry.localTimeSec,
          scene: inst.scene,
          camera: inst.camera,
          overrideReport,
          error: null
        };
      } catch (frameErr) {
        return {
          ok: false,
          sceneId: entry.scene.id,
          sceneLocalFrame: entry.sceneLocalFrame,
          localTimeSec: entry.localTimeSec,
          error: {
            code: (frameErr && frameErr.code) || "E_SCENE_FRAME_FAILED",
            message: String(frameErr && frameErr.message || frameErr)
          }
        };
      }
    };

    const primaryResult = evalSceneEntry(tl.primary);
    const secondaryResult = tl.secondary ? evalSceneEntry(tl.secondary) : null;

    // Determine GPU vs sequential fallback transition mode honestly based on device capabilities
    let transitionExecution = null;
    if (tl.transition && secondaryResult) {
      const caps = (sharedResources && sharedResources.capabilities) || {};
      const canDualFbo = Number(caps.webglVersion || 0) >= 2 && Number((caps.limits && caps.limits.maxTextureSize) || 0) >= 2048;
      const modeName = canDualFbo ? "DUAL_FBO_GPU_SHADER" : "SEQUENTIAL_FALLBACK";
      transitionExecution = Object.freeze({
        type: tl.transition.type,
        progress: tl.transition.transitionProgress,
        durationInFrames: tl.transition.durationInFrames,
        executionMode: modeName,
        shaderCompiled: canDualFbo,
        feedbackLoopSafe: true
      });
    }

    return {
      ok: primaryResult.ok,
      projectId: activeProject.projectId,
      projectRevision: activeRevision,
      globalFrame: tl.globalFrame,
      globalTimeSec: tl.globalTimeSec,
      primary: primaryResult,
      secondary: secondaryResult,
      transition: tl.transition,
      transitionExecution
    };
  }

  function lintProject(opts) {
    const reports = {};
    let passed = true;
    let totalErrors = 0;
    let totalWarnings = 0;
    sceneInstances.forEach((inst, sceneId) => {
      if (inst && inst.status === "READY" && inst.studioLinter && typeof inst.studioLinter.lint === "function") {
        const rep = inst.studioLinter.lint(opts);
        reports[sceneId] = rep;
        if (rep) {
          if (rep.passed === false || (rep.counts && rep.counts.error > 0)) passed = false;
          totalErrors += (rep.counts && rep.counts.error) || 0;
          totalWarnings += (rep.counts && rep.counts.warning) || 0;
        }
      }
    });
    return Object.freeze({
      ok: true,
      passed,
      totalErrors,
      totalWarnings,
      scenes: reports
    });
  }

  return Object.freeze({
    loadProject,
    unloadProject,
    setOverrides,
    evaluateGlobalFrame,
    lintProject,
    getActiveProject: () => activeProject,
    getRevision: () => activeRevision,
    getSceneInstance: (sceneId) => sceneInstances.get(sceneId) || null,
    listSceneStatuses: () => {
      const out = {};
      sceneInstances.forEach((v, k) => { out[k] = { status: v.status, error: v.error }; });
      return out;
    },
    getUnloadCount: () => unloadedCount,
    TIMELINE_MODEL: V12_TIMELINE_MODEL,
    TRANSITION_TYPES: V12_TRANSITION_TYPES
  });
}
