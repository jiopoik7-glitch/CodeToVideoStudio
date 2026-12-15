// ============================================================================
// CODETOVIDEO STUDIO v12.0 — PHASE 3 PRE-FLIGHT VISUAL ANTI-SLOP LINTER
// studio.lint(options) · Geometry/Material · Placement · WCAG HUD · Safe-Zone
// Phase 4 Audio Provider Hook · Performance Telemetry · Safe Reversible AutoFix
// ============================================================================

const V12_LINT_CATEGORIES = Object.freeze([
  "geometry",
  "materials",
  "placement",
  "readability",
  "safeZone",
  "audio",
  "performance"
]);

const V12_LINT_SEVERITIES = Object.freeze({
  ERROR: "ERROR",
  WARNING: "WARNING",
  INFO: "INFO"
});

const V12_SAFE_ZONE_PROFILES = Object.freeze({
  tiktok_9x16: Object.freeze({
    id: "tiktok_9x16",
    label: "TikTok 9:16 Vertical",
    aspectRatio: "9:16",
    safeBounds: Object.freeze({ xMin: 0.06, xMax: 0.84, yMin: 0.11, yMax: 0.79 }),
    textExclusionMargins: Object.freeze({ left: 0.06, right: 0.16, top: 0.11, bottom: 0.21 }),
    reservedAreas: Object.freeze([
      Object.freeze({ id: "top_tabs", x: 0.0, y: 0.0, w: 1.0, h: 0.11 }),
      Object.freeze({ id: "right_actions", x: 0.84, y: 0.42, w: 0.16, h: 0.38 }),
      Object.freeze({ id: "bottom_caption_cta", x: 0.0, y: 0.79, w: 1.0, h: 0.21 })
    ])
  }),
  reels_9x16: Object.freeze({
    id: "reels_9x16",
    label: "Instagram Reels 9:16 Vertical",
    aspectRatio: "9:16",
    safeBounds: Object.freeze({ xMin: 0.06, xMax: 0.85, yMin: 0.12, yMax: 0.78 }),
    textExclusionMargins: Object.freeze({ left: 0.06, right: 0.15, top: 0.12, bottom: 0.22 }),
    reservedAreas: Object.freeze([
      Object.freeze({ id: "top_header", x: 0.0, y: 0.0, w: 1.0, h: 0.12 }),
      Object.freeze({ id: "right_actions", x: 0.85, y: 0.46, w: 0.15, h: 0.34 }),
      Object.freeze({ id: "bottom_meta", x: 0.0, y: 0.78, w: 1.0, h: 0.22 })
    ])
  }),
  shorts_9x16: Object.freeze({
    id: "shorts_9x16",
    label: "YouTube Shorts 9:16 Vertical",
    aspectRatio: "9:16",
    safeBounds: Object.freeze({ xMin: 0.06, xMax: 0.84, yMin: 0.10, yMax: 0.80 }),
    textExclusionMargins: Object.freeze({ left: 0.06, right: 0.16, top: 0.10, bottom: 0.20 }),
    reservedAreas: Object.freeze([
      Object.freeze({ id: "top_bar", x: 0.0, y: 0.0, w: 1.0, h: 0.10 }),
      Object.freeze({ id: "right_actions", x: 0.84, y: 0.44, w: 0.16, h: 0.36 }),
      Object.freeze({ id: "bottom_channel", x: 0.0, y: 0.80, w: 1.0, h: 0.20 })
    ])
  }),
  youtube_16x9: Object.freeze({
    id: "youtube_16x9",
    label: "YouTube / Broadcast 16:9",
    aspectRatio: "16:9",
    safeBounds: Object.freeze({ xMin: 0.05, xMax: 0.95, yMin: 0.06, yMax: 0.88 }),
    textExclusionMargins: Object.freeze({ left: 0.05, right: 0.05, top: 0.06, bottom: 0.12 }),
    reservedAreas: Object.freeze([
      Object.freeze({ id: "bottom_scrubber", x: 0.0, y: 0.88, w: 1.0, h: 0.12 })
    ])
  })
});

function v12ParseColorToRgb255(input) {
  if (input === null || input === undefined) return null;
  if (Array.isArray(input) && input.length >= 3) {
    const r = Number(input[0]);
    const g = Number(input[1]);
    const b = Number(input[2]);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
    if (r <= 1 && g <= 1 && b <= 1 && (r !== 0 || g !== 0 || b !== 0)) {
      return [Math.round(clampNum(r, 0, 1) * 255), Math.round(clampNum(g, 0, 1) * 255), Math.round(clampNum(b, 0, 1) * 255)];
    }
    return [Math.round(clampNum(r, 0, 255)), Math.round(clampNum(g, 0, 255)), Math.round(clampNum(b, 0, 255))];
  }
  if (typeof input === "number" && Number.isFinite(input)) {
    const n = Math.floor(input) & 0xffffff;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  if (typeof input === "string") {
    const s = input.trim();
    if (!s || s === "transparent" || s === "none") return null;
    const hexMatch = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(s);
    if (hexMatch) {
      const h = hexMatch[1];
      if (h.length === 3) {
        return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
      }
      if (h.length === 8) {
        const a = parseInt(h.slice(6, 8), 16) / 255;
        if (a < 0.05) return null;
      }
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(s);
    if (rgbMatch) {
      const alpha = rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1;
      if (Number.isFinite(alpha) && alpha < 0.05) return null;
      return [
        Math.round(clampNum(Number(rgbMatch[1]), 0, 255)),
        Math.round(clampNum(Number(rgbMatch[2]), 0, 255)),
        Math.round(clampNum(Number(rgbMatch[3]), 0, 255))
      ];
    }
  }
  return null;
}

function v12ComputeRelativeLuminance(rgb255) {
  const toLin = (c) => {
    const s = clampNum(c / 255, 0, 1);
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(rgb255[0]) + 0.7152 * toLin(rgb255[1]) + 0.0722 * toLin(rgb255[2]);
}

function v12ComputeWcagContrastRatio(fgColor, bgColor) {
  const fg = v12ParseColorToRgb255(fgColor);
  const bg = v12ParseColorToRgb255(bgColor);
  if (!fg || !bg) return null;
  const l1 = v12ComputeRelativeLuminance(fg);
  const l2 = v12ComputeRelativeLuminance(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(3));
}

function v12ResolveSafeZoneProfile(profileInput) {
  if (!profileInput) return V12_SAFE_ZONE_PROFILES.tiktok_9x16;
  if (typeof profileInput === "string") {
    const key = profileInput.trim();
    if (V12_SAFE_ZONE_PROFILES[key]) return V12_SAFE_ZONE_PROFILES[key];
    return V12_SAFE_ZONE_PROFILES.tiktok_9x16;
  }
  if (typeof profileInput === "object") {
    const sb = profileInput.safeBounds || {};
    const xMin = clampNum(Number(sb.xMin !== undefined ? sb.xMin : 0.06), 0, 0.45);
    const xMax = clampNum(Number(sb.xMax !== undefined ? sb.xMax : 0.94), 0.55, 1.0);
    const yMin = clampNum(Number(sb.yMin !== undefined ? sb.yMin : 0.08), 0, 0.45);
    const yMax = clampNum(Number(sb.yMax !== undefined ? sb.yMax : 0.88), 0.55, 1.0);
    return Object.freeze({
      id: String(profileInput.id || "custom_safe_zone"),
      label: String(profileInput.label || "Custom Safe Zone"),
      aspectRatio: String(profileInput.aspectRatio || "9:16"),
      safeBounds: Object.freeze({ xMin, xMax, yMin, yMax }),
      textExclusionMargins: Object.freeze({
        left: xMin,
        right: Number((1 - xMax).toFixed(4)),
        top: yMin,
        bottom: Number((1 - yMax).toFixed(4))
      }),
      reservedAreas: Array.isArray(profileInput.reservedAreas) ? profileInput.reservedAreas.slice() : [],
      customRectangles: Array.isArray(profileInput.customRectangles) ? profileInput.customRectangles.slice() : []
    });
  }
  return V12_SAFE_ZONE_PROFILES.tiktok_9x16;
}

function v12GetObjectStableId(obj, fallbackIndex) {
  if (!obj) return "unknown_" + String(fallbackIndex || 0);
  if (obj.userData && typeof obj.userData.v12ObjectId === "string" && obj.userData.v12ObjectId.trim()) {
    return obj.userData.v12ObjectId.trim();
  }
  if (typeof obj.name === "string" && obj.name.trim()) {
    return obj.name.trim();
  }
  return (obj.type || "Object3D") + "_" + String(fallbackIndex || 0);
}

function v12IsLintExempt(obj) {
  if (!obj) return true;
  const ud = obj.userData || {};
  return !!(ud.v12LintExempt || ud.lintExempt || ud.v12Helper || ud.v12Decorative);
}

function v12NormalizeHudBox(item, viewportW, viewportH) {
  const vw = Math.max(1, Number(viewportW || 1080));
  const vh = Math.max(1, Number(viewportH || 1920));
  const isNorm = item.normalized === true || (
    Number(item.x) >= -0.5 && Number(item.x) <= 1.5 &&
    Number(item.y) >= -0.5 && Number(item.y) <= 1.5 &&
    Number(item.w) > 0 && Number(item.w) <= 1.5 &&
    Number(item.h) > 0 && Number(item.h) <= 1.5
  );
  const x = isNorm ? Number(item.x || 0) : Number(item.x || 0) / vw;
  const y = isNorm ? Number(item.y || 0) : Number(item.y || 0) / vh;
  const w = isNorm ? Number(item.w || 0) : Number(item.w || 0) / vw;
  const h = isNorm ? Number(item.h || 0) : Number(item.h || 0) / vh;
  return {
    x: Number(x.toFixed(6)),
    y: Number(y.toFixed(6)),
    w: Number(w.toFixed(6)),
    h: Number(h.toFixed(6)),
    x2: Number((x + w).toFixed(6)),
    y2: Number((y + h).toFixed(6)),
    isNorm
  };
}

function createV12StudioLinter(runtimeCtxProvider, onLintCompleted) {
  let audioLintProvider = null;
  let internalRevision = 1;
  const appliedFixRegistry = new Map();

  function getCtx() {
    return typeof runtimeCtxProvider === "function" ? (runtimeCtxProvider() || {}) : {};
  }

  function registerAudioProvider(providerFn) {
    if (providerFn !== null && typeof providerFn !== "function") {
      return {
        ok: false,
        error: { code: "LINT_INVALID_AUDIO_PROVIDER", message: "Audio lint provider must be a function or null." }
      };
    }
    audioLintProvider = providerFn;
    return { ok: true, providerRegistered: typeof audioLintProvider === "function" };
  }

  function lint(options) {
    const o = (options && typeof options === "object") ? options : {};
    const ctx = getCtx();
    const projectId = String(o.projectId || ctx.projectId || "v12_default_project");
    let revision = Number.isInteger(ctx.projectRevision) && ctx.projectRevision >= 1
      ? ctx.projectRevision
      : (Number.isInteger(o.revision) && o.revision >= 1 ? o.revision : internalRevision);

    const autoFix = o.autoFix === true;
    const requestedCategories = Array.isArray(o.categories) && o.categories.length > 0
      ? o.categories.map((c) => String(c))
      : V12_LINT_CATEGORIES.slice();
    const catSet = new Set(requestedCategories);

    const scene = o.scene || ctx.scene || null;
    const camera = o.camera || ctx.camera || null;
    const renderer = o.renderer || ctx.renderer || null;
    const tracker = o.tracker || ctx.tracker || null;
    const compositor = o.compositor || ctx.compositor || null;
    const lookdevConfig = o.lookdevConfig || (ctx.lookdev && typeof ctx.lookdev.getConfig === "function" ? ctx.lookdev.getConfig() : null);
    const vaultManifest = o.vaultManifest || (ctx.vault && typeof ctx.vault.list === "function" ? ctx.vault.list() : null);
    const capabilities = o.capabilities || ctx.capabilities || null;

    const groundY = Number.isFinite(Number(o.groundY)) ? Number(o.groundY) : 0.0;
    const gapThresholdMm = Number.isFinite(Number(o.gapThresholdMm)) ? Math.max(0.01, Number(o.gapThresholdMm)) : 2.0;
    const penetrationThresholdMm = Number.isFinite(Number(o.penetrationThresholdMm)) ? Math.max(0.01, Number(o.penetrationThresholdMm)) : 2.0;
    const viewportW = Number.isFinite(Number(o.viewportWidth)) ? Number(o.viewportWidth) : 1080;
    const viewportH = Number.isFinite(Number(o.viewportHeight)) ? Number(o.viewportHeight) : 1920;
    const minFontSizePx = Number.isFinite(Number(o.minFontSizePx)) ? Number(o.minFontSizePx) : 24;
    const safeProfile = v12ResolveSafeZoneProfile(o.safeZoneProfile);

    const issues = [];
    const autoFixes = [];
    let nextIssueNum = 1;
    let nextFixNum = 1;

    function pushIssue(spec) {
      const id = "issue-" + String(nextIssueNum++).padStart(3, "0");
      const entry = {
        id,
        severity: spec.severity || V12_LINT_SEVERITIES.WARNING,
        category: spec.category,
        code: String(spec.code),
        objectId: spec.objectId !== undefined ? spec.objectId : null,
        message: String(spec.message || ""),
        evidence: spec.evidence && typeof spec.evidence === "object" ? spec.evidence : {},
        suggestion: String(spec.suggestion || ""),
        autoFixAvailable: !!spec.autoFixAvailable
      };
      issues.push(entry);
      return entry;
    }

    function recordAutoFix(issueId, objectId, property, beforeState, afterState, revertAction) {
      const fixId = "fix-" + String(nextFixNum++).padStart(3, "0");
      const fixRecord = {
        fixId,
        issueId,
        objectId,
        property,
        beforeState,
        afterState,
        reversible: true
      };
      autoFixes.push(fixRecord);
      appliedFixRegistry.set(fixId, { fixRecord, revertAction });
      return fixRecord;
    }

    // Collect scene meshes & lights deterministically
    const meshes = [];
    const lights = [];
    const allObjects = [];
    if (scene && typeof scene.traverse === "function") {
      if (typeof scene.updateMatrixWorld === "function") scene.updateMatrixWorld(true);
      let idx = 0;
      scene.traverse((obj) => {
        if (!obj || obj === scene) return;
        const stableId = v12GetObjectStableId(obj, idx++);
        allObjects.push({ obj, id: stableId });
        if (obj.isMesh || obj.isInstancedMesh) {
          meshes.push({ obj, id: stableId });
        } else if (obj.isLight) {
          lights.push({ obj, id: stableId });
        }
      });
    }

    const lookdevActive = !!(lookdevConfig && (lookdevConfig.toneMapping || lookdevConfig.preset));

    // =========================================================================
    // 5.2 GEOMETRY & MATERIAL AUDIT
    // =========================================================================
    if (catSet.has("geometry") || catSet.has("materials")) {
      const materialFingerprints = new Map();

      for (let i = 0; i < meshes.length; i++) {
        const { obj, id } = meshes[i];
        const ud = obj.userData || {};
        const exempt = v12IsLintExempt(obj);
        const role = String(ud.v12Role || ud.role || "").toLowerCase();
        const isGroundOrBackdrop = role === "ground" || role === "floor" || role === "backdrop" || role === "sky" || role === "helper" || ud.v12ExcludeFromPost === true;

        if (catSet.has("geometry") && !exempt && obj.geometry) {
          const geo = obj.geometry;
          const geoType = String(geo.type || "");
          const isGenericPrimitive = geoType === "BoxGeometry" || geoType === "CylinderGeometry" || geoType === "SphereGeometry" || geoType === "ConeGeometry";
          const hasBevel = !!(ud.v12Beveled || (geo.userData && geo.userData.v12Beveled) || geoType === "ExtrudeGeometry");
          const box = typeof v12ComputeTightWorldBox === "function" ? v12ComputeTightWorldBox(obj) : null;
          const size = box && !box.isEmpty() ? box.getSize(new THREE.Vector3()) : null;
          const maxDim = size ? Math.max(size.x, size.y, size.z) : 0;
          const isProminentHero = role === "hero" || (!isGroundOrBackdrop && maxDim >= 0.25 && (geoType === "BoxGeometry" || geoType === "CylinderGeometry"));

          if (isGenericPrimitive && !hasBevel && isProminentHero && !isGroundOrBackdrop) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.WARNING,
              category: "geometry",
              code: "UNBEVELED_PRIMITIVE",
              objectId: id,
              message: "Prominent hero primitive (" + geoType + ") has no visible edge bevel.",
              evidence: {
                geometryType: geoType,
                role: role || "prominent_mesh",
                maxDimensionMeters: Number(maxDim.toFixed(4)),
                beveled: false
              },
              suggestion: "Use sc.geo.roundedBox(), sc.geo.chamferedCylinder(), or sc.geo.beveledExtrude() for realistic specular edge highlights.",
              autoFixAvailable: false
            });
          }

          // Excessive segment / vertex counts
          const posAttr = geo.attributes && geo.attributes.position ? geo.attributes.position : null;
          const vertexCount = posAttr ? posAttr.count : 0;
          const params = geo.parameters || {};
          const maxParamSeg = Math.max(
            Number(params.widthSegments || 0),
            Number(params.heightSegments || 0),
            Number(params.depthSegments || 0),
            Number(params.radialSegments || 0),
            Number(params.tubularSegments || 0)
          );
          if (vertexCount > 65000 || maxParamSeg > 96) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.WARNING,
              category: "geometry",
              code: "EXCESSIVE_GEOMETRY_SEGMENTS",
              objectId: id,
              message: "Geometry has excessive vertex/segment density for mobile Adreno/Mali GPUs.",
              evidence: { vertexCount, maxSegmentParam: maxParamSeg, recommendedMaxVertices: 65000 },
              suggestion: "Reduce subdivision segments to stay within mobile GPU vertex budgets.",
              autoFixAvailable: false
            });
          }

          // Missing geometry disposal ownership tracking
          if (tracker && typeof tracker.isTracked === "function" && !tracker.isTracked(geo)) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.INFO,
              category: "geometry",
              code: "UNTRACKED_GEOMETRY_OWNERSHIP",
              objectId: id,
              message: "Geometry is not registered in the active V12ResourceRegistry.",
              evidence: { geometryType: geoType, tracked: false },
              suggestion: "Create geometries via sc.geo.* or register manually with studio.track(geometry, 'geometry').",
              autoFixAvailable: false
            });
          }
        }

        if (catSet.has("materials") && !exempt && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (let mi = 0; mi < mats.length; mi++) {
            const mat = mats[mi];
            if (!mat) continue;
            const matType = String(mat.type || "");
            const matId = id + (mats.length > 1 ? "[" + mi + "]" : "");

            // Unintended MeshBasicMaterial in an active LookDev scene
            if (lookdevActive && matType === "MeshBasicMaterial" && !ud.v12UnlitIntentional && !ud.v12ExcludeFromPost && role !== "backdrop" && role !== "sky" && role !== "ui") {
              pushIssue({
                severity: V12_LINT_SEVERITIES.WARNING,
                category: "materials",
                code: "UNLIT_MATERIAL_IN_LOOKDEV_SCENE",
                objectId: matId,
                message: "Mesh uses unlit MeshBasicMaterial inside an active LookDev cinema scene.",
                evidence: { materialType: matType, lookdevPreset: lookdevConfig ? lookdevConfig.preset || "active" : "active" },
                suggestion: "Use sc.mat.physical() or sc.mat.standard(), or mark userData.v12UnlitIntentional = true if unlit shading is intended.",
                autoFixAvailable: false
              });
            }

            // Missing required physical parameters / invalid numeric ranges
            const numericChecks = [
              { prop: "roughness", min: 0, max: 1, defaultVal: 0.5, requiredOn: ["MeshStandardMaterial", "MeshPhysicalMaterial"] },
              { prop: "metalness", min: 0, max: 1, defaultVal: 0.0, requiredOn: ["MeshStandardMaterial", "MeshPhysicalMaterial"] },
              { prop: "opacity", min: 0, max: 1, defaultVal: 1.0, requiredOn: [] },
              { prop: "ior", min: 1.0, max: 2.5, defaultVal: 1.5, requiredOn: ["MeshPhysicalMaterial"] },
              { prop: "transmission", min: 0, max: 1, defaultVal: 0.0, requiredOn: [] },
              { prop: "clearcoat", min: 0, max: 1, defaultVal: 0.0, requiredOn: [] }
            ];

            for (let ci = 0; ci < numericChecks.length; ci++) {
              const chk = numericChecks[ci];
              const isRequired = chk.requiredOn.indexOf(matType) >= 0;
              const hasProp = mat[chk.prop] !== undefined;
              if (!hasProp && !isRequired) continue;
              const rawVal = mat[chk.prop];
              const numVal = Number(rawVal);
              const isInvalid = !Number.isFinite(numVal) || numVal < chk.min || numVal > chk.max;
              if (isInvalid) {
                const fixedVal = Number.isFinite(numVal) ? clampNum(numVal, chk.min, chk.max) : chk.defaultVal;
                const issue = pushIssue({
                  severity: V12_LINT_SEVERITIES.ERROR,
                  category: "materials",
                  code: "INVALID_MATERIAL_PARAMETER",
                  objectId: matId,
                  message: "Material property '" + chk.prop + "' has invalid value (" + String(rawVal) + "); expected finite value in [" + chk.min + ", " + chk.max + "].",
                  evidence: {
                    materialType: matType,
                    property: chk.prop,
                    actualValue: Number.isFinite(numVal) ? numVal : String(rawVal),
                    validRange: [chk.min, chk.max],
                    autoFixPreview: { property: "material." + chk.prop, before: Number.isFinite(numVal) ? numVal : String(rawVal), after: fixedVal }
                  },
                  suggestion: "Clamp material." + chk.prop + " to [" + chk.min + ", " + chk.max + "].",
                  autoFixAvailable: true
                });

                if (autoFix) {
                  const beforeVal = mat[chk.prop];
                  mat[chk.prop] = fixedVal;
                  if (typeof mat.needsUpdate === "boolean") mat.needsUpdate = true;
                  recordAutoFix(
                    issue.id,
                    matId,
                    "material." + chk.prop,
                    { value: Number.isFinite(Number(beforeVal)) ? Number(beforeVal) : String(beforeVal) },
                    { value: fixedVal },
                    () => {
                      mat[chk.prop] = beforeVal;
                      if (typeof mat.needsUpdate === "boolean") mat.needsUpdate = true;
                    }
                  );
                }
              }
            }

            // Duplicate material fingerprint tracking
            const colorHex = mat.color && typeof mat.color.getHexString === "function" ? mat.color.getHexString() : "none";
            const fp = matType + "|" + colorHex + "|" + String(mat.roughness) + "|" + String(mat.metalness) + "|" + String(!!mat.transparent);
            if (!materialFingerprints.has(fp)) {
              materialFingerprints.set(fp, { uuids: new Set(), count: 0, sampleObjectId: matId, matType });
            }
            const fpEntry = materialFingerprints.get(fp);
            const matUuid = mat.uuid || ("mat_" + i + "_" + mi);
            if (!fpEntry.uuids.has(matUuid)) {
              fpEntry.uuids.add(matUuid);
              fpEntry.count++;
            }
          }
        }
      }

      if (catSet.has("materials")) {
        materialFingerprints.forEach((fpEntry, fpKey) => {
          if (fpEntry.count > 6) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.WARNING,
              category: "materials",
              code: "DUPLICATE_MATERIAL_INSTANCES",
              objectId: fpEntry.sampleObjectId,
              message: "Detected " + fpEntry.count + " duplicate " + fpEntry.matType + " instances with identical parameters.",
              evidence: { duplicateCount: fpEntry.count, fingerprint: fpKey },
              suggestion: "Share a single material instance across meshes with identical surface properties to reduce shader state switches.",
              autoFixAvailable: false
            });
          }
        });
      }
    }

    // =========================================================================
    // 5.3 BOUNDING BOX & PLACEMENT AUDIT
    // =========================================================================
    if (catSet.has("placement")) {
      const gapThresholdM = gapThresholdMm / 1000.0;
      const penThresholdM = penetrationThresholdMm / 1000.0;
      const meshBoxes = [];

      // Compute actual transformed world bounds for all meshes
      for (let i = 0; i < meshes.length; i++) {
        const { obj, id } = meshes[i];
        const ud = obj.userData || {};
        const geo = obj.geometry;
        const hasPositions = !!(geo && geo.attributes && geo.attributes.position && geo.attributes.position.count > 0);
        const irregular = !!(ud.v12CustomVertexDisplacement || ud.v12IrregularGeometry || !hasPositions);
        if (irregular && !v12IsLintExempt(obj)) {
          pushIssue({
            severity: V12_LINT_SEVERITIES.INFO,
            category: "placement",
            code: "PLACEMENT_UNCERTAIN",
            objectId: id,
            message: "Geometry uses custom vertex displacement or lacks standard position attributes; exact contact bounds cannot be certified.",
            evidence: {
              hasPositions,
              customVertexDisplacement: !!ud.v12CustomVertexDisplacement,
              status: "UNCERTAIN"
            },
            suggestion: "Verify surface contact visually or provide a proxy bounding mesh for deterministic placement.",
            autoFixAvailable: false
          });
          continue;
        }
        const box = typeof v12ComputeTightWorldBox === "function" ? v12ComputeTightWorldBox(obj) : new THREE.Box3().setFromObject(obj);
        if (!box || box.isEmpty()) continue;
        meshBoxes.push({ obj, id, box, ud, role: String(ud.v12Role || ud.role || "").toLowerCase() });
      }

      // Build camera frustum if camera exists
      let frustum = null;
      if (camera && typeof THREE !== "undefined" && typeof THREE.Frustum === "function") {
        try {
          if (typeof camera.updateMatrixWorld === "function") camera.updateMatrixWorld(true);
          if (typeof camera.updateProjectionMatrix === "function") camera.updateProjectionMatrix();
          const projScreen = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
          frustum = new THREE.Frustum().setFromProjectionMatrix(projScreen);
        } catch (_) {
          frustum = null;
        }
      }

      for (let i = 0; i < meshBoxes.length; i++) {
        const item = meshBoxes[i];
        if (v12IsLintExempt(item.obj)) continue;
        const isGround = item.role === "ground" || item.role === "floor" || item.role === "backdrop" || item.role === "sky" || item.role === "stair" || item.ud.v12IsGround === true;
        const isFloatingAllowed = item.role === "floating" || item.role === "airborne" || item.role === "particle" || item.ud.v12AllowFloating === true;

        // Check if supported by another mesh directly underneath (so onTopOf stacked meshes are not falsely flagged as floating)
        let supportedByOther = false;
        let nearestSupportY = groundY;
        for (let j = 0; j < meshBoxes.length; j++) {
          if (i === j) continue;
          const other = meshBoxes[j];
          const overlapX = item.box.min.x <= other.box.max.x + 1e-4 && item.box.max.x >= other.box.min.x - 1e-4;
          const overlapZ = item.box.min.z <= other.box.max.z + 1e-4 && item.box.max.z >= other.box.min.z - 1e-4;
          if (!overlapX || !overlapZ) continue;
          const gapToOther = item.box.min.y - other.box.max.y;
          if (Math.abs(gapToOther) <= gapThresholdM + 1e-4) {
            supportedByOther = true;
            nearestSupportY = other.box.max.y;
            break;
          }
        }

        if (!isGround && !isFloatingAllowed && !supportedByOther) {
          const minY = item.box.min.y;
          const gapMeters = minY - groundY;
          const gapMm = Number((gapMeters * 1000).toFixed(4));

          if (gapMeters > gapThresholdM) {
            const deltaY = -gapMeters;
            const issue = pushIssue({
              severity: V12_LINT_SEVERITIES.WARNING,
              category: "placement",
              code: "FLOATING_OBJECT",
              objectId: item.id,
              message: "Object bottom floats " + gapMm.toFixed(2) + " mm above ground (threshold " + gapThresholdMm + " mm).",
              evidence: {
                measuredBottomY: Number(minY.toFixed(6)),
                groundY,
                residualGapMm: gapMm,
                thresholdMm: gapThresholdMm,
                autoFixPreview: { property: "position.y", deltaWorldY: Number(deltaY.toFixed(6)) }
              },
              suggestion: "Use sc.place(obj).onTopOf(ground) or sc.place(obj).standingOn(ground) to snap contact.",
              autoFixAvailable: true
            });

            if (autoFix && typeof v12TranslateObjectInWorld === "function") {
              const beforeLocal = [item.obj.position.x, item.obj.position.y, item.obj.position.z];
              v12TranslateObjectInWorld(item.obj, new THREE.Vector3(0, deltaY, 0));
              const afterLocal = [item.obj.position.x, item.obj.position.y, item.obj.position.z];
              recordAutoFix(
                issue.id,
                item.id,
                "position",
                { localPosition: beforeLocal },
                { localPosition: afterLocal },
                () => {
                  item.obj.position.set(beforeLocal[0], beforeLocal[1], beforeLocal[2]);
                  item.obj.updateMatrixWorld(true);
                }
              );
            }
          } else if (gapMeters < -penThresholdM) {
            const penMm = Number(((-gapMeters) * 1000).toFixed(4));
            const deltaY = -gapMeters;
            const issue = pushIssue({
              severity: V12_LINT_SEVERITIES.ERROR,
              category: "placement",
              code: "FLOOR_PENETRATION",
              objectId: item.id,
              message: "Object penetrates ground plane by " + penMm.toFixed(2) + " mm (threshold " + penetrationThresholdMm + " mm).",
              evidence: {
                measuredBottomY: Number(minY.toFixed(6)),
                groundY,
                penetrationMm: penMm,
                thresholdMm: penetrationThresholdMm,
                autoFixPreview: { property: "position.y", deltaWorldY: Number(deltaY.toFixed(6)) }
              },
              suggestion: "Lift object bottom flush with groundY using sc.place(obj).onTopOf(ground).",
              autoFixAvailable: true
            });

            if (autoFix && typeof v12TranslateObjectInWorld === "function") {
              const beforeLocal = [item.obj.position.x, item.obj.position.y, item.obj.position.z];
              v12TranslateObjectInWorld(item.obj, new THREE.Vector3(0, deltaY, 0));
              const afterLocal = [item.obj.position.x, item.obj.position.y, item.obj.position.z];
              recordAutoFix(
                issue.id,
                item.id,
                "position",
                { localPosition: beforeLocal },
                { localPosition: afterLocal },
                () => {
                  item.obj.position.set(beforeLocal[0], beforeLocal[1], beforeLocal[2]);
                  item.obj.updateMatrixWorld(true);
                }
              );
            }
          }
        }

        // Camera frustum visibility check for hero objects
        if (frustum && item.role === "hero" && !frustum.intersectsBox(item.box)) {
          pushIssue({
            severity: V12_LINT_SEVERITIES.WARNING,
            category: "placement",
            code: "HERO_OUTSIDE_CAMERA_FRAME",
            objectId: item.id,
            message: "Hero object bounding box lies completely outside the active camera frustum.",
            evidence: {
              boxMin: [Number(item.box.min.x.toFixed(4)), Number(item.box.min.y.toFixed(4)), Number(item.box.min.z.toFixed(4))],
              boxMax: [Number(item.box.max.x.toFixed(4)), Number(item.box.max.y.toFixed(4)), Number(item.box.max.z.toFixed(4))]
            },
            suggestion: "Adjust camera framing via sc.cam.direct() or reposition the hero object inside the frame.",
            autoFixAvailable: false
          });
        }
      }

      // Hero-vs-Hero overlap detection
      const heroBoxes = meshBoxes.filter((m) => m.role === "hero" && !v12IsLintExempt(m.obj));
      for (let a = 0; a < heroBoxes.length; a++) {
        for (let b = a + 1; b < heroBoxes.length; b++) {
          const ha = heroBoxes[a];
          const hb = heroBoxes[b];
          const ix = Math.min(ha.box.max.x, hb.box.max.x) - Math.max(ha.box.min.x, hb.box.min.x);
          const iy = Math.min(ha.box.max.y, hb.box.max.y) - Math.max(ha.box.min.y, hb.box.min.y);
          const iz = Math.min(ha.box.max.z, hb.box.max.z) - Math.max(ha.box.min.z, hb.box.min.z);
          if (ix > 0.005 && iy > 0.005 && iz > 0.005) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.WARNING,
              category: "placement",
              code: "OVERLAPPING_HERO_OBJECTS",
              objectId: ha.id,
              message: "Hero object '" + ha.id + "' overlaps hero object '" + hb.id + "' in world space.",
              evidence: {
                otherObjectId: hb.id,
                overlapMeters: { x: Number(ix.toFixed(4)), y: Number(iy.toFixed(4)), z: Number(iz.toFixed(4)) }
              },
              suggestion: "Separate objects with sc.place(objB).nextTo(objA, { side: 'right', gap: 0.15 }).",
              autoFixAvailable: false
            });
          }
        }
      }
    }

    // =========================================================================
    // 5.4 HUD LEGIBILITY & 5.5 SAFE-ZONE AUDIT
    // =========================================================================
    const hudElements = Array.isArray(o.hudElements)
      ? o.hudElements
      : (scene && scene.userData && Array.isArray(scene.userData.v12HudElements) ? scene.userData.v12HudElements : []);

    const normalizedHuds = hudElements.map((item, idx) => ({
      item,
      id: String(item && item.id ? item.id : ("hud_" + idx)),
      box: v12NormalizeHudBox(item || {}, viewportW, viewportH)
    }));

    if (catSet.has("readability")) {
      for (let i = 0; i < normalizedHuds.length; i++) {
        const { item, id, box } = normalizedHuds[i];
        if (!item || item.lintExempt === true) continue;

        // Font size check
        if (item.fontSizePx !== undefined) {
          const fs = Number(item.fontSizePx);
          if (Number.isFinite(fs) && fs < minFontSizePx) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.WARNING,
              category: "readability",
              code: "HUD_FONT_TOO_SMALL",
              objectId: id,
              message: "HUD font size " + fs + "px is below recommended mobile readability threshold (" + minFontSizePx + "px).",
              evidence: { fontSizePx: fs, minFontSizePx },
              suggestion: "Increase font size to at least " + minFontSizePx + "px for handheld readability.",
              autoFixAvailable: false
            });
          }
        }

        // Contrast check (WCAG 2.1) — NEVER fabricate contrast for scene-dependent backgrounds
        const isDynamicBg = item.backgroundMode === "scene_dependent" || item.backgroundMode === "dynamic" || item.bgColor === undefined || item.bgColor === null;
        if (isDynamicBg && !item.sampledBgColor) {
          pushIssue({
            severity: V12_LINT_SEVERITIES.INFO,
            category: "readability",
            code: "HUD_CONTRAST_REQUIRES_VISUAL_REVIEW",
            objectId: id,
            message: "HUD element renders over a scene-dependent background without a known backing color; contrast cannot be computed statically.",
            evidence: {
              contrastStatus: "REQUIRES_VISUAL_REVIEW",
              contrastRatio: null,
              fgColor: item.fgColor || null,
              bgColor: null
            },
            suggestion: "Add an opaque/tinted scrim or provide sampledBgColor to verify WCAG 2.1 contrast.",
            autoFixAvailable: false
          });
        } else {
          const effectiveBg = item.sampledBgColor || item.bgColor;
          const ratio = v12ComputeWcagContrastRatio(item.fgColor, effectiveBg);
          const fs = Number(item.fontSizePx || 24);
          const isLarge = fs >= 24 || (!!item.bold && fs >= 18.66);
          const requiredRatio = isLarge ? 3.0 : 4.5;
          if (ratio === null) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.INFO,
              category: "readability",
              code: "HUD_CONTRAST_UNKNOWN",
              objectId: id,
              message: "HUD foreground/background color could not be parsed for contrast computation.",
              evidence: { contrastStatus: "UNKNOWN", fgColor: item.fgColor || null, bgColor: effectiveBg || null },
              suggestion: "Specify valid #RRGGBB or rgb() colors.",
              autoFixAvailable: false
            });
          } else if (ratio < requiredRatio) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.ERROR,
              category: "readability",
              code: "HUD_LOW_CONTRAST",
              objectId: id,
              message: "HUD text contrast ratio " + ratio.toFixed(2) + ":1 is below WCAG AA minimum (" + requiredRatio.toFixed(1) + ":1).",
              evidence: {
                contrastStatus: "FAIL",
                contrastRatio: ratio,
                requiredRatio,
                isLargeText: isLarge,
                fgColor: item.fgColor,
                bgColor: effectiveBg
              },
              suggestion: "Increase foreground/background luminance separation or add a darker glass card backing.",
              autoFixAvailable: false
            });
          }
        }

        // Text clipping check when contentWidthPx & box width are provided
        if (Number.isFinite(Number(item.contentWidthPx)) && box.w > 0) {
          const boxPxW = box.w * viewportW;
          if (Number(item.contentWidthPx) > boxPxW + 2) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.WARNING,
              category: "readability",
              code: "HUD_TEXT_CLIPPING",
              objectId: id,
              message: "HUD text width (" + item.contentWidthPx + "px) exceeds container width (" + Math.round(boxPxW) + "px).",
              evidence: { contentWidthPx: Number(item.contentWidthPx), containerWidthPx: Number(boxPxW.toFixed(2)) },
              suggestion: "Wrap text onto multiple lines or widen the HUD container within safe-zone bounds.",
              autoFixAvailable: false
            });
          }
        }
      }

      // Overlapping HUD elements
      for (let a = 0; a < normalizedHuds.length; a++) {
        for (let b = a + 1; b < normalizedHuds.length; b++) {
          const ha = normalizedHuds[a];
          const hb = normalizedHuds[b];
          const ox = Math.min(ha.box.x2, hb.box.x2) - Math.max(ha.box.x, hb.box.x);
          const oy = Math.min(ha.box.y2, hb.box.y2) - Math.max(ha.box.y, hb.box.y);
          if (ox > 0.005 && oy > 0.005) {
            pushIssue({
              severity: V12_LINT_SEVERITIES.WARNING,
              category: "readability",
              code: "HUD_OVERLAPPING_ELEMENTS",
              objectId: ha.id,
              message: "HUD element '" + ha.id + "' overlaps HUD element '" + hb.id + "'.",
              evidence: {
                otherObjectId: hb.id,
                overlapNormalized: { w: Number(ox.toFixed(4)), h: Number(oy.toFixed(4)) }
              },
              suggestion: "Separate HUD layout slots so text and badges never collide.",
              autoFixAvailable: false
            });
          }
        }
      }
    }

    if (catSet.has("safeZone")) {
      const sb = safeProfile.safeBounds;
      const safeW = sb.xMax - sb.xMin;
      const safeH = sb.yMax - sb.yMin;
      for (let i = 0; i < normalizedHuds.length; i++) {
        const { item, id, box } = normalizedHuds[i];
        if (!item || item.lintExempt === true) continue;

        const overLeft = Math.max(0, sb.xMin - box.x);
        const overRight = Math.max(0, box.x2 - sb.xMax);
        const overTop = Math.max(0, sb.yMin - box.y);
        const overBottom = Math.max(0, box.y2 - sb.yMax);
        const maxOver = Math.max(overLeft, overRight, overTop, overBottom);

        if (maxOver > 1e-4) {
          const fitsInSafe = box.w <= safeW + 1e-4 && box.h <= safeH + 1e-4;
          const clampedX = fitsInSafe ? clampNum(box.x, sb.xMin, sb.xMax - box.w) : sb.xMin;
          const clampedY = fitsInSafe ? clampNum(box.y, sb.yMin, sb.yMax - box.h) : sb.yMin;
          const suggestedRegion = {
            x: Number(clampedX.toFixed(6)),
            y: Number(clampedY.toFixed(6)),
            w: Number(Math.min(box.w, safeW).toFixed(6)),
            h: Number(Math.min(box.h, safeH).toFixed(6))
          };
          const issue = pushIssue({
            severity: maxOver > 0.05 ? V12_LINT_SEVERITIES.ERROR : V12_LINT_SEVERITIES.WARNING,
            category: "safeZone",
            code: "SAFE_ZONE_OVERFLOW",
            objectId: id,
            message: "HUD element '" + id + "' overflows '" + safeProfile.id + "' safe zone by " + (maxOver * 100).toFixed(1) + "%.",
            evidence: {
              profileId: safeProfile.id,
              aspectRatio: safeProfile.aspectRatio,
              boundingRegion: { x: box.x, y: box.y, w: box.w, h: box.h },
              safeRegion: { xMin: sb.xMin, xMax: sb.xMax, yMin: sb.yMin, yMax: sb.yMax },
              overflowAmount: {
                left: Number(overLeft.toFixed(6)),
                right: Number(overRight.toFixed(6)),
                top: Number(overTop.toFixed(6)),
                bottom: Number(overBottom.toFixed(6)),
                max: Number(maxOver.toFixed(6))
              },
              suggestedRegion,
              unambiguousFix: fitsInSafe
            },
            suggestion: "Move HUD element inside safe region (" + safeProfile.id + ").",
            autoFixAvailable: fitsInSafe
          });

          if (autoFix && fitsInSafe) {
            const beforeX = item.x;
            const beforeY = item.y;
            const newX = box.isNorm ? suggestedRegion.x : Number((suggestedRegion.x * viewportW).toFixed(2));
            const newY = box.isNorm ? suggestedRegion.y : Number((suggestedRegion.y * viewportH).toFixed(2));
            item.x = newX;
            item.y = newY;
            recordAutoFix(
              issue.id,
              id,
              "hud.position",
              { x: beforeX, y: beforeY },
              { x: newX, y: newY },
              () => {
                item.x = beforeX;
                item.y = beforeY;
              }
            );
          }
        }
      }
    }

    // =========================================================================
    // 5.6 AUDIO COMPLIANCE AUDIT (PHASE 4 PROVIDER HOOK — ZERO FABRICATION)
    // =========================================================================
    const audioCapability = {
      providerRegistered: typeof audioLintProvider === "function",
      integratedLoudness: "NOT_AVAILABLE",
      truePeak: "NOT_AVAILABLE",
      duckingMeasured: false,
      voBgmOverlapMeasured: false
    };

    if (catSet.has("audio")) {
      if (typeof audioLintProvider === "function") {
        try {
          const audioReport = audioLintProvider({ projectId, revision, options: o }) || {};
          audioCapability.integratedLoudness = audioReport.integratedLoudnessLufs !== undefined ? audioReport.integratedLoudnessLufs : "NOT_AVAILABLE";
          audioCapability.truePeak = audioReport.truePeakDbtp !== undefined ? audioReport.truePeakDbtp : "NOT_AVAILABLE";
          audioCapability.duckingMeasured = !!audioReport.duckingMeasured;
          audioCapability.voBgmOverlapMeasured = !!audioReport.voBgmOverlapMeasured;
          if (Array.isArray(audioReport.issues)) {
            for (let ai = 0; ai < audioReport.issues.length; ai++) {
              const aIss = audioReport.issues[ai];
              if (!aIss) continue;
              pushIssue({
                severity: aIss.severity || V12_LINT_SEVERITIES.WARNING,
                category: "audio",
                code: aIss.code || "AUDIO_COMPLIANCE_ISSUE",
                objectId: aIss.objectId || null,
                message: aIss.message || "Audio compliance issue reported by registered audio provider.",
                evidence: aIss.evidence || {},
                suggestion: aIss.suggestion || "",
                autoFixAvailable: false
              });
            }
          }
        } catch (audioErr) {
          pushIssue({
            severity: V12_LINT_SEVERITIES.WARNING,
            category: "audio",
            code: "AUDIO_PROVIDER_FAILED",
            objectId: null,
            message: "Registered audio lint provider threw an error: " + String(audioErr && audioErr.message || audioErr),
            evidence: { providerRegistered: true },
            suggestion: "Verify Phase 4 audio state before running lint.",
            autoFixAvailable: false
          });
        }
      } else {
        pushIssue({
          severity: V12_LINT_SEVERITIES.INFO,
          category: "audio",
          code: "AUDIO_MEASUREMENT_NOT_AVAILABLE",
          objectId: null,
          message: "Phase 4 audio loudness and ducking measurement provider is not registered; audio compliance metrics are NOT_AVAILABLE.",
          evidence: {
            integratedLoudness: "NOT_AVAILABLE",
            truePeak: "NOT_AVAILABLE",
            duckingMeasured: false,
            voBgmOverlapMeasured: false
          },
          suggestion: "Register the Phase 4 Audio-First Director lint provider via studio.registerAudioLintProvider(fn) once Phase 4 is active.",
          autoFixAvailable: false
        });
      }
    }

    // =========================================================================
    // 5.7 PERFORMANCE AUDIT (MEASURABLE vs ESTIMATED RISK)
    // =========================================================================
    const perfCapability = {
      drawCallsMeasured: null,
      geometriesMeasured: null,
      texturesMeasured: null,
      transparentMeshCount: 0,
      refractiveMeshCount: 0,
      shadowLightCount: 0
    };

    if (catSet.has("performance")) {
      const rInfo = renderer && renderer.info ? renderer.info : null;
      const drawCalls = rInfo && rInfo.render && typeof rInfo.render.calls === "number" ? rInfo.render.calls : null;
      const geoCount = rInfo && rInfo.memory && typeof rInfo.memory.geometries === "number" ? rInfo.memory.geometries : meshes.length;
      const texCount = rInfo && rInfo.memory && typeof rInfo.memory.textures === "number" ? rInfo.memory.textures : null;

      perfCapability.drawCallsMeasured = drawCalls;
      perfCapability.geometriesMeasured = geoCount;
      perfCapability.texturesMeasured = texCount;

      if (drawCalls !== null && drawCalls > 150) {
        pushIssue({
          severity: V12_LINT_SEVERITIES.WARNING,
          category: "performance",
          code: "EXCESSIVE_DRAW_CALLS",
          objectId: null,
          message: "Measured draw calls (" + drawCalls + ") exceed mobile budget (150).",
          evidence: { basis: "MEASURABLE", drawCalls, budget: 150 },
          suggestion: "Batch repeated objects using THREE.InstancedMesh or sc.place().clingingTo() instancing.",
          autoFixAvailable: false
        });
      }

      if (geoCount > 200) {
        pushIssue({
          severity: V12_LINT_SEVERITIES.WARNING,
          category: "performance",
          code: "EXCESSIVE_GEOMETRY_COUNT",
          objectId: null,
          message: "Scene geometry count (" + geoCount + ") exceeds recommended mobile threshold (200).",
          evidence: { basis: "MEASURABLE", geometryCount: geoCount, budget: 200 },
          suggestion: "Share geometries across instanced props.",
          autoFixAvailable: false
        });
      }

      let transparentCount = 0;
      let refractiveCount = 0;
      for (let i = 0; i < meshes.length; i++) {
        const { obj, id } = meshes[i];
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let mi = 0; mi < mats.length; mi++) {
          const mat = mats[mi];
          if (!mat) continue;
          if (mat.transparent) transparentCount++;
          if (Number(mat.transmission || 0) > 0.05) refractiveCount++;
          // Check texture dimensions if present
          const texKeys = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap"];
          for (let tk = 0; tk < texKeys.length; tk++) {
            const tex = mat[texKeys[tk]];
            if (tex && tex.image) {
              const tw = Number(tex.image.width || 0);
              const th = Number(tex.image.height || 0);
              if (tw > 2048 || th > 2048) {
                pushIssue({
                  severity: V12_LINT_SEVERITIES.WARNING,
                  category: "performance",
                  code: "EXCESSIVE_TEXTURE_DIMENSIONS",
                  objectId: id,
                  message: "Texture '" + texKeys[tk] + "' (" + tw + "x" + th + ") exceeds mobile 2048px guideline.",
                  evidence: { basis: "MEASURABLE", textureSlot: texKeys[tk], width: tw, height: th, maxRecommended: 2048 },
                  suggestion: "Downscale textures to <= 2048x2048 for Adreno/Mali bandwidth efficiency.",
                  autoFixAvailable: false
                });
              }
            }
          }
        }
      }
      perfCapability.transparentMeshCount = transparentCount;
      perfCapability.refractiveMeshCount = refractiveCount;

      if (transparentCount > 12) {
        pushIssue({
          severity: V12_LINT_SEVERITIES.WARNING,
          category: "performance",
          code: "EXCESSIVE_TRANSPARENT_LAYERS",
          objectId: null,
          message: "Scene contains " + transparentCount + " transparent materials, creating mobile overdraw risk.",
          evidence: { basis: "ESTIMATED_RISK", transparentCount, recommendedMax: 12 },
          suggestion: "Minimize overlapping alpha-blended layers on mobile GPUs.",
          autoFixAvailable: false
        });
      }

      if (refractiveCount > 4) {
        pushIssue({
          severity: V12_LINT_SEVERITIES.WARNING,
          category: "performance",
          code: "EXCESSIVE_REFRACTIVE_OBJECTS",
          objectId: null,
          message: "Scene contains " + refractiveCount + " simultaneous refractive/transmission objects (mobile GPU limit: 4).",
          evidence: { basis: "ESTIMATED_RISK", refractiveCount, recommendedMax: 4 },
          suggestion: "Limit physical transmission meshes or approximate secondary glass with Fresnel specular.",
          autoFixAvailable: false
        });
      }

      // Shadow light settings
      let shadowLights = 0;
      for (let li = 0; li < lights.length; li++) {
        const { obj, id } = lights[li];
        if (!obj.castShadow) continue;
        shadowLights++;
        const smW = obj.shadow && obj.shadow.mapSize ? Number(obj.shadow.mapSize.x || 0) : 0;
        const smH = obj.shadow && obj.shadow.mapSize ? Number(obj.shadow.mapSize.y || 0) : 0;
        if (smW > 2048 || smH > 2048) {
          pushIssue({
            severity: V12_LINT_SEVERITIES.WARNING,
            category: "performance",
            code: "EXPENSIVE_SHADOW_MAP",
            objectId: id,
            message: "Shadow map size (" + smW + "x" + smH + ") exceeds mobile 2048px limit.",
            evidence: { basis: "MEASURABLE", width: smW, height: smH, maxRecommended: 2048 },
            suggestion: "Use 1024x1024 or 2048x2048 shadow maps.",
            autoFixAvailable: false
          });
        }
      }
      perfCapability.shadowLightCount = shadowLights;
      if (shadowLights > 2) {
        pushIssue({
          severity: V12_LINT_SEVERITIES.WARNING,
          category: "performance",
          code: "EXCESSIVE_SHADOW_LIGHTS",
          objectId: null,
          message: "Scene has " + shadowLights + " shadow-casting lights (recommended max 2 on mobile).",
          evidence: { basis: "ESTIMATED_RISK", shadowLightCount: shadowLights, recommendedMax: 2 },
          suggestion: "Keep shadows on the primary key light and disable castShadow on fill/rim lights.",
          autoFixAvailable: false
        });
      }

      // Compositor / unsupported post-pass check
      if (compositor && typeof compositor.getStatus === "function") {
        const compStatus = compositor.getStatus();
        if (compStatus && Array.isArray(compStatus.degradedPasses) && compStatus.degradedPasses.length > 0) {
          const canDisable = o.allowAutoDisableUnsupported === true && typeof compositor.configure === "function";
          const issue = pushIssue({
            severity: V12_LINT_SEVERITIES.INFO,
            category: "performance",
            code: "UNSUPPORTED_POST_PASS_DEGRADED",
            objectId: "compositor",
            message: "Some requested post-processing passes are degraded on current GPU tier: " + compStatus.degradedPasses.join(", "),
            evidence: {
              basis: "MEASURABLE",
              degradedPasses: compStatus.degradedPasses.slice(),
              qualityTier: compStatus.qualityTier || null
            },
            suggestion: "Disable unsupported passes for clean deterministic parity or rely on automatic fallback.",
            autoFixAvailable: canDisable
          });
          if (autoFix && canDisable) {
            const beforeCfg = typeof compositor.getConfig === "function" ? JSON.parse(JSON.stringify(compositor.getConfig())) : {};
            const disablePatch = {};
            for (let dp = 0; dp < compStatus.degradedPasses.length; dp++) {
              const pName = String(compStatus.degradedPasses[dp]);
              if (pName === "dof" || pName === "ssao" || pName === "bloom" || pName === "godRays") {
                disablePatch[pName] = { enabled: false };
              }
            }
            if (Object.keys(disablePatch).length > 0) {
              compositor.configure(disablePatch);
              const afterCfg = typeof compositor.getConfig === "function" ? JSON.parse(JSON.stringify(compositor.getConfig())) : {};
              recordAutoFix(
                issue.id,
                "compositor",
                "postProcessing.unsupportedPasses",
                beforeCfg,
                afterCfg,
                () => compositor.configure(beforeCfg)
              );
            }
          }
        }
      }

      // Vault oversized assets check
      const vaultAssets = Array.isArray(vaultManifest) ? vaultManifest : (vaultManifest && Array.isArray(vaultManifest.assets) ? vaultManifest.assets : []);
      for (let vi = 0; vi < vaultAssets.length; vi++) {
        const asset = vaultAssets[vi];
        if (!asset) continue;
        const sizeBytes = Number(asset.sizeBytes || 0);
        if (sizeBytes > 12 * 1024 * 1024) {
          pushIssue({
            severity: V12_LINT_SEVERITIES.WARNING,
            category: "performance",
            code: "OVERSIZED_VAULT_ASSET",
            objectId: String(asset.alias || asset.id || ("asset_" + vi)),
            message: "Local vault asset exceeds 12 MB mobile streaming guideline (" + (sizeBytes / (1024 * 1024)).toFixed(2) + " MB).",
            evidence: { basis: "MEASURABLE", sizeBytes, limitBytes: 12 * 1024 * 1024 },
            suggestion: "Compress textures or decimate GLB geometry before importing.",
            autoFixAvailable: false
          });
        }
      }
    }

    // Increment revision ONLY when autoFix mutated state
    if (autoFix && autoFixes.length > 0) {
      revision = revision + 1;
      internalRevision = revision;
      if (typeof ctx.setProjectRevision === "function") {
        try { ctx.setProjectRevision(revision); } catch (_) {}
      }
    }

    let errorCount = 0;
    let warningCount = 0;
    let infoCount = 0;
    for (let i = 0; i < issues.length; i++) {
      if (issues[i].severity === V12_LINT_SEVERITIES.ERROR) errorCount++;
      else if (issues[i].severity === V12_LINT_SEVERITIES.WARNING) warningCount++;
      else infoCount++;
    }

    const result = {
      ok: true,
      projectId,
      revision,
      summary: {
        errorCount,
        warningCount,
        infoCount,
        autoFixCount: autoFixes.length
      },
      issues,
      autoFixes,
      capabilities: {
        sceneInspected: !!scene,
        cameraFrustumInspected: !!camera,
        rendererTelemetryAvailable: !!(renderer && renderer.info),
        safeZoneProfile: safeProfile.id,
        audio: audioCapability,
        performance: perfCapability,
        gpuTier: capabilities ? capabilities.qualityTier : null
      },
      error: null
    };

    if (typeof onLintCompleted === "function") {
      try {
        onLintCompleted({
          protocolVersion: 120,
          type: "studio.lint.completed",
          projectId,
          projectRevision: revision,
          payload: result,
          error: null
        });
      } catch (_) {}
    }

    return result;
  }

  function revertFixes(fixesToRevert) {
    const list = Array.isArray(fixesToRevert) ? fixesToRevert : [];
    const revertedIds = [];
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      const fixId = typeof f === "string" ? f : (f && f.fixId);
      if (!fixId || !appliedFixRegistry.has(fixId)) continue;
      const entry = appliedFixRegistry.get(fixId);
      if (entry && typeof entry.revertAction === "function") {
        entry.revertAction();
        revertedIds.push(fixId);
        appliedFixRegistry.delete(fixId);
      }
    }
    if (revertedIds.length > 0) {
      const ctx = getCtx();
      const nextRev = (Number.isInteger(ctx.projectRevision) ? ctx.projectRevision : internalRevision) + 1;
      internalRevision = nextRev;
      if (typeof ctx.setProjectRevision === "function") {
        try { ctx.setProjectRevision(nextRev); } catch (_) {}
      }
    }
    return { ok: true, revertedCount: revertedIds.length, revertedIds };
  }

  return Object.freeze({
    lint,
    revertFixes,
    registerAudioProvider,
    SAFE_ZONE_PROFILES: V12_SAFE_ZONE_PROFILES,
    CATEGORIES: V12_LINT_CATEGORIES
  });
}
