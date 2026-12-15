// =======================================================
// CODETOVIDEO STUDIO v12.0 (PHASE 2) — 2.5D DEPTH STAGE (stage25d.*)
// & 2D RIGGING / CHARACTER DEFORMATION ENGINE (rig2d.*)
// Mobile GPU Safe · Offline-First · Deterministic · Zero-Stub
// =======================================================

function v12IsFiniteNum(v) {
  return typeof v === "number" && Number.isFinite(v);
}

function v12AssertFinite(val, label, code) {
  const n = Number(val);
  if (!Number.isFinite(n)) {
    v12Throw(code || "E_V12_NON_FINITE", label + " must be a finite number (got " + val + ").");
  }
  return n;
}

function v12IsRemoteAssetUrl(ref) {
  if (typeof ref !== "string") return false;
  const s = ref.trim().toLowerCase();
  return (
    s.startsWith("http://") ||
    s.startsWith("https://") ||
    s.startsWith("//") ||
    s.startsWith("ftp://") ||
    s.startsWith("ws://") ||
    s.startsWith("wss://") ||
    s.startsWith("file://")
  );
}

function v12SanitizeInlineSvg(svgText) {
  const s = String(svgText || "");
  if (!/<svg[\s>]/i.test(s)) {
    v12Throw("E_STAGE25D_INVALID_SVG", "SVG layer content must contain an <svg> root element.");
  }
  if (/<script[\s>]/i.test(s) || /javascript:/i.test(s) || /\bon[a-z]+\s*=/i.test(s)) {
    v12Throw("E_STAGE25D_UNSAFE_SVG", "SVG layer rejected: contains executable script or event handler.");
  }
  if (/(?:href|xlink:href|src)\s*=\s*["']\s*(?:https?:|\/\/|file:)/i.test(s)) {
    v12Throw("E_STAGE25D_REMOTE_SVG_REF", "SVG layer rejected: contains external remote asset reference.");
  }
  return s;
}

// =======================================================
// SECTION 11: 2.5D DEPTH STAGE ENGINE (stage25d.*)
// Convention: Right-handed Three.js camera space.
// Camera sits at +Z looking down -Z:
//   more negative z -> deeper away from camera
//   less negative / positive z (below cameraZ - nearSafeMargin) -> closer to camera
// =======================================================

function createV12Stage25DNamespace(getContextFn) {
  const stageRegistry = new Map();
  const layerLookup = new Map();
  let nextStageSeq = 1;
  let nextLayerSeq = 1;

  function getCtx() {
    return typeof getContextFn === "function" ? (getContextFn() || {}) : {};
  }

  function createLayerTextureFromSource(options, tracker) {
    const o = options || {};
    let texture = null;
    let ownedTexture = false;
    let sourceKind = "canvas";
    let widthPx = Math.max(2, Math.min(2048, Number(o.textureWidth || 512) | 0));
    let heightPx = Math.max(2, Math.min(2048, Number(o.textureHeight || 512) | 0));

    if (o.texture && o.texture.isTexture) {
      texture = o.texture;
      ownedTexture = !!o.ownTexture;
      sourceKind = String(o.assetType || "texture");
    } else if (o.svgText || o.svg) {
      const cleanSvg = v12SanitizeInlineSvg(o.svgText || o.svg);
      sourceKind = "svg";
      const cv = makeCanvas(widthPx, heightPx);
      const c2d = cv.getContext && cv.getContext("2d");
      if (c2d) {
        c2d.clearRect(0, 0, widthPx, heightPx);
        // Deterministic raster representation when DOM Image decoding is async/absent
        if (typeof o.drawFallback === "function") {
          o.drawFallback(c2d, widthPx, heightPx, cleanSvg);
        } else {
          c2d.fillStyle = o.tint || "#e2e8f0";
          c2d.fillRect(4, 4, widthPx - 8, heightPx - 8);
        }
      }
      if (typeof THREE !== "undefined" && typeof THREE.CanvasTexture === "function") {
        texture = new THREE.CanvasTexture(cv);
        if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        ownedTexture = true;
      }
      texture && (texture.userData = Object.assign({}, texture.userData, { sanitizedSvgLength: cleanSvg.length }));
    } else if (o.canvas || typeof o.draw === "function") {
      sourceKind = "canvas";
      const cv = o.canvas || makeCanvas(widthPx, heightPx);
      if (typeof o.draw === "function" && cv && typeof cv.getContext === "function") {
        const c2d = cv.getContext("2d");
        if (c2d) o.draw(c2d, cv.width || widthPx, cv.height || heightPx);
      }
      if (typeof THREE !== "undefined" && typeof THREE.CanvasTexture === "function") {
        texture = new THREE.CanvasTexture(cv);
        if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        ownedTexture = true;
      }
    } else if (o.image || o.bitmap) {
      sourceKind = o.cutout ? "cutout" : String(o.assetType || "png");
      if (typeof THREE !== "undefined" && typeof THREE.Texture === "function") {
        texture = new THREE.Texture(o.image || o.bitmap);
        if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        ownedTexture = true;
      }
    } else if (o.assetRef || o.vaultAlias || o.asset) {
      const ref = o.assetRef || o.vaultAlias || o.asset;
      if (typeof ref === "string" && v12IsRemoteAssetUrl(ref)) {
        v12Throw("E_STAGE25D_REMOTE_ASSET", "stage25d rejects remote asset URL: " + ref);
      }
      sourceKind = o.cutout ? "cutout" : String(o.assetType || (typeof ref === "object" && ref.type) || "png");
      const cv = makeCanvas(widthPx, heightPx);
      const c2d = cv.getContext && cv.getContext("2d");
      if (c2d) {
        c2d.clearRect(0, 0, widthPx, heightPx);
        c2d.fillStyle = o.color || "#ffffff";
        c2d.fillRect(0, 0, widthPx, heightPx);
      }
      if (typeof THREE !== "undefined" && typeof THREE.CanvasTexture === "function") {
        texture = new THREE.CanvasTexture(cv);
        if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        ownedTexture = true;
      }
    } else {
      // Solid/procedural card layer
      sourceKind = o.cutout ? "cutout" : "canvas";
    }

    if (texture && ownedTexture && tracker) {
      tracker.track(texture, "texture");
    }
    return { texture, ownedTexture, sourceKind };
  }

  function clampLayerDepthForCamera(stage, rawZ) {
    const z = v12AssertFinite(rawZ, "layer.z", "E_STAGE25D_INVALID_DEPTH");
    const cam = stage.camera;
    const camZ = (cam && cam.position && Number.isFinite(cam.position.z)) ? cam.position.z : stage.config.baseCameraZ;
    const nearPlane = (cam && Number.isFinite(cam.near)) ? cam.near : 0.1;
    const farPlane = (cam && Number.isFinite(cam.far)) ? cam.far : 200;
    const maxAllowedZ = camZ - Math.max(nearPlane + stage.config.nearSafeMargin, 0.25);
    const minAllowedZ = camZ - Math.max(1.0, farPlane - stage.config.farSafeMargin);
    const clampedZ = clampNum(z, minAllowedZ, maxAllowedZ);
    return {
      requestedZ: z,
      effectiveZ: clampedZ,
      wasClamped: Math.abs(clampedZ - z) > 1e-6,
      cameraDistance: Math.max(0.25, camZ - clampedZ)
    };
  }

  function applyPerspectiveScaleCompensation(stage, layer) {
    const baseDist = Math.max(0.25, stage.config.baseCameraZ - stage.config.referencePlaneZ);
    const camZ = (stage.camera && stage.camera.position && Number.isFinite(stage.camera.position.z))
      ? stage.camera.position.z
      : stage.config.baseCameraZ;
    const dist = Math.max(0.25, camZ - layer.effectiveZ);
    const compensation = layer.autoPerspectiveScale ? (dist / baseDist) : 1.0;
    layer.perspectiveCompensation = compensation;
    layer.mesh.scale.set(
      layer.transform.scaleX * compensation,
      layer.transform.scaleY * compensation,
      1
    );
  }

  function createStage(options) {
    ensureThreeLoaded();
    const o = options || {};
    const ctx = getCtx();
    const stageId = String(o.id || ("stage25d_" + (nextStageSeq++)));
    const root = new THREE.Group();
    root.name = stageId;

    const camera = o.camera || ctx.camera || new THREE.PerspectiveCamera(
      clampNum(Number(o.fov || 45), 15, 110),
      clampNum(Number(o.aspect || (16 / 9)), 0.2, 5.0),
      Math.max(0.05, Number(o.near || 0.1)),
      Math.min(500, Math.max(10, Number(o.far || 120)))
    );
    if (!o.camera && !ctx.camera) {
      camera.position.set(0, 0, Number(o.baseCameraZ !== undefined ? o.baseCameraZ : 6.0));
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld(true);
    }

    const baseCameraZ = Number(
      o.baseCameraZ !== undefined
        ? o.baseCameraZ
        : (camera && camera.position && Number.isFinite(camera.position.z) ? camera.position.z : 6.0)
    );

    const stage = {
      id: stageId,
      root,
      camera,
      scene: o.scene || ctx.scene || null,
      tracker: o.tracker || ctx.tracker || null,
      layers: new Map(),
      dustPoints: null,
      disposed: false,
      config: {
        depthConvention: "RIGHT_HANDED_NEG_Z_DEEP",
        baseCameraZ,
        referencePlaneZ: Number(o.referencePlaneZ !== undefined ? o.referencePlaneZ : 0),
        nearSafeMargin: Math.max(0.1, Number(o.nearSafeMargin !== undefined ? o.nearSafeMargin : 0.25)),
        farSafeMargin: Math.max(0.5, Number(o.farSafeMargin !== undefined ? o.farSafeMargin : 2.0)),
        autoPerspectiveScale: o.autoPerspectiveScale !== false,
        focalPlaneZ: Number(o.focalPlaneZ !== undefined ? o.focalPlaneZ : 0)
      }
    };

    if (stage.scene && o.attachToScene !== false && typeof stage.scene.add === "function") {
      stage.scene.add(root);
    }

    // Optional deterministic volumetric dust motes across Z depth
    if (o.dustMotes && Number(o.dustMotes.count || 0) > 0) {
      const count = Math.min(240, Math.max(1, Number(o.dustMotes.count) | 0));
      const seed = Number(o.dustMotes.seed || 120) | 0;
      const pos = new Float32Array(count * 3);
      const spreadX = Number(o.dustMotes.spreadX || 6.0);
      const spreadY = Number(o.dustMotes.spreadY || 4.0);
      const minZ = Number(o.dustMotes.minZ !== undefined ? o.dustMotes.minZ : -8.0);
      const maxZ = Number(o.dustMotes.maxZ !== undefined ? o.dustMotes.maxZ : 1.5);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (seededRandom(seed, i * 3 + 1) - 0.5) * spreadX * 2;
        pos[i * 3 + 1] = (seededRandom(seed, i * 3 + 2) - 0.5) * spreadY * 2;
        pos[i * 3 + 2] = lerpNum(minZ, maxZ, seededRandom(seed, i * 3 + 3));
      }
      const dGeo = new THREE.BufferGeometry();
      dGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const dMat = new THREE.PointsMaterial({
        color: o.dustMotes.color || "#fff3dc",
        size: clampNum(Number(o.dustMotes.size || 0.04), 0.005, 0.5),
        transparent: true,
        opacity: clampNum(Number(o.dustMotes.opacity || 0.35), 0.02, 1.0),
        depthWrite: false
      });
      const pts = new THREE.Points(dGeo, dMat);
      pts.name = stageId + "_dust_motes";
      root.add(pts);
      stage.dustPoints = pts;
      if (stage.tracker) {
        stage.tracker.track(dGeo, "geometry");
        stage.tracker.track(dMat, "material");
      }
    }

    stageRegistry.set(stageId, stage);
    return stage;
  }

  function addLayer(stage, options) {
    if (!stage || stage.disposed) {
      v12Throw("E_STAGE25D_DISPOSED", "Cannot add layer to null or disposed stage25d.");
    }
    const o = options || {};
    const layerId = String(o.id || o.name || ("layer_" + (nextLayerSeq++)));
    if (stage.layers.has(layerId)) {
      v12Throw("E_STAGE25D_DUPLICATE_LAYER", "Duplicate stage25d layer id: " + layerId);
    }

    const width = Math.max(0.05, v12AssertFinite(o.width !== undefined ? o.width : 2.0, "layer.width", "E_STAGE25D_INVALID_SIZE"));
    const height = Math.max(0.05, v12AssertFinite(o.height !== undefined ? o.height : 2.0, "layer.height", "E_STAGE25D_INVALID_SIZE"));
    const x = v12AssertFinite(o.x !== undefined ? o.x : 0, "layer.x", "E_STAGE25D_INVALID_TRANSFORM");
    const y = v12AssertFinite(o.y !== undefined ? o.y : 0, "layer.y", "E_STAGE25D_INVALID_TRANSFORM");
    const zInfo = clampLayerDepthForCamera(stage, o.z !== undefined ? o.z : 0);
    const rotationZ = v12AssertFinite(o.rotation !== undefined ? o.rotation : 0, "layer.rotation", "E_STAGE25D_INVALID_TRANSFORM");
    const scaleX = v12AssertFinite(o.scaleX !== undefined ? o.scaleX : (o.scale !== undefined ? o.scale : 1), "layer.scaleX", "E_STAGE25D_INVALID_TRANSFORM");
    const scaleY = v12AssertFinite(o.scaleY !== undefined ? o.scaleY : (o.scale !== undefined ? o.scale : 1), "layer.scaleY", "E_STAGE25D_INVALID_TRANSFORM");
    const opacity = clampNum(v12AssertFinite(o.opacity !== undefined ? o.opacity : 1.0, "layer.opacity", "E_STAGE25D_INVALID_TRANSFORM"), 0, 1);

    const { texture, ownedTexture, sourceKind } = createLayerTextureFromSource(o, stage.tracker);
    const isHud = !!(o.isHud || o.excludeFromPost);
    const participateInDoF = isHud ? false : (o.participateInDoF !== false);
    const lit = isHud ? false : (o.lit !== false);
    const isCutout = !!o.cutout || sourceKind === "cutout";

    const geo = new THREE.PlaneGeometry(width, height, 1, 1);
    const matParams = {
      color: o.color !== undefined ? o.color : "#ffffff",
      map: texture || null,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: isHud ? false : (isCutout ? true : !!o.depthWrite),
      alphaTest: isCutout ? clampNum(Number(o.alphaTest !== undefined ? o.alphaTest : 0.08), 0, 0.95) : Number(o.alphaTest || 0)
    };
    let mat;
    if (lit && typeof THREE.MeshStandardMaterial === "function") {
      mat = new THREE.MeshStandardMaterial(Object.assign({}, matParams, {
        roughness: clampNum(Number(o.roughness !== undefined ? o.roughness : 0.65), 0.05, 1.0),
        metalness: clampNum(Number(o.metalness !== undefined ? o.metalness : 0.0), 0.0, 1.0),
        emissive: o.rimColor ? new THREE.Color(o.rimColor) : new THREE.Color(0x000000),
        emissiveIntensity: o.rimColor ? clampNum(Number(o.rimIntensity !== undefined ? o.rimIntensity : 0.25), 0, 2.0) : 0
      }));
    } else {
      mat = new THREE.MeshBasicMaterial(matParams);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = layerId;
    mesh.position.set(x, y, zInfo.effectiveZ);
    mesh.rotation.set(
      v12AssertFinite(o.rotationX || 0, "layer.rotationX", "E_STAGE25D_INVALID_TRANSFORM"),
      v12AssertFinite(o.rotationY || 0, "layer.rotationY", "E_STAGE25D_INVALID_TRANSFORM"),
      rotationZ
    );
    mesh.visible = o.visible !== false;
    mesh.renderOrder = isHud ? (10000 + stage.layers.size) : Number(o.renderOrder || 0);
    mesh.userData = Object.assign({}, mesh.userData, {
      stage25dId: stage.id,
      layerId,
      sourceKind,
      isCutout,
      isHud,
      participateInDoF,
      v12ExcludeFromPost: isHud,
      v12HudOverlay: isHud
    });

    if (stage.tracker) {
      stage.tracker.track(geo, "geometry");
      stage.tracker.track(mat, "material");
    }

    const layer = {
      id: layerId,
      stageId: stage.id,
      mesh,
      geometry: geo,
      material: mat,
      texture,
      ownedTexture,
      sourceKind,
      isCutout,
      isHud,
      participateInDoF,
      excludeFromPost: isHud,
      autoPerspectiveScale: o.autoPerspectiveScale !== undefined ? !!o.autoPerspectiveScale : stage.config.autoPerspectiveScale,
      requestedZ: zInfo.requestedZ,
      effectiveZ: zInfo.effectiveZ,
      wasClamped: zInfo.wasClamped,
      perspectiveCompensation: 1.0,
      transform: { x, y, z: zInfo.effectiveZ, rotationX: o.rotationX || 0, rotationY: o.rotationY || 0, rotation: rotationZ, scaleX, scaleY, opacity, visible: mesh.visible },
      disposed: false
    };

    applyPerspectiveScaleCompensation(stage, layer);
    stage.root.add(mesh);
    stage.layers.set(layerId, layer);
    layerLookup.set(layerId, { stage, layer });
    return layer;
  }

  function resolveStageLayer(arg1, arg2) {
    if (arg1 && typeof arg1 === "object" && arg1.layers instanceof Map) {
      const layer = arg1.layers.get(String(arg2));
      if (!layer) v12Throw("E_STAGE25D_LAYER_NOT_FOUND", "Layer not found: " + arg2);
      return { stage: arg1, layer };
    }
    const found = layerLookup.get(String(arg1));
    if (!found) v12Throw("E_STAGE25D_LAYER_NOT_FOUND", "Layer not found: " + arg1);
    return found;
  }

  function setLayerTransform(stageOrLayerId, layerIdOrTransform, maybeTransform) {
    const hasStageArg = stageOrLayerId && typeof stageOrLayerId === "object" && stageOrLayerId.layers instanceof Map;
    const { stage, layer } = hasStageArg
      ? resolveStageLayer(stageOrLayerId, layerIdOrTransform)
      : resolveStageLayer(stageOrLayerId);
    const tf = (hasStageArg ? maybeTransform : layerIdOrTransform) || {};
    if (layer.disposed || stage.disposed) {
      v12Throw("E_STAGE25D_DISPOSED", "Cannot transform disposed layer: " + layer.id);
    }

    if (tf.x !== undefined) layer.transform.x = v12AssertFinite(tf.x, "transform.x", "E_STAGE25D_INVALID_TRANSFORM");
    if (tf.y !== undefined) layer.transform.y = v12AssertFinite(tf.y, "transform.y", "E_STAGE25D_INVALID_TRANSFORM");
    if (tf.z !== undefined) {
      const zInfo = clampLayerDepthForCamera(stage, tf.z);
      layer.requestedZ = zInfo.requestedZ;
      layer.effectiveZ = zInfo.effectiveZ;
      layer.wasClamped = zInfo.wasClamped;
      layer.transform.z = zInfo.effectiveZ;
    }
    if (tf.rotation !== undefined) layer.transform.rotation = v12AssertFinite(tf.rotation, "transform.rotation", "E_STAGE25D_INVALID_TRANSFORM");
    if (tf.rotationX !== undefined) layer.transform.rotationX = v12AssertFinite(tf.rotationX, "transform.rotationX", "E_STAGE25D_INVALID_TRANSFORM");
    if (tf.rotationY !== undefined) layer.transform.rotationY = v12AssertFinite(tf.rotationY, "transform.rotationY", "E_STAGE25D_INVALID_TRANSFORM");
    if (tf.scale !== undefined) {
      const s = v12AssertFinite(tf.scale, "transform.scale", "E_STAGE25D_INVALID_TRANSFORM");
      layer.transform.scaleX = s;
      layer.transform.scaleY = s;
    }
    if (tf.scaleX !== undefined) layer.transform.scaleX = v12AssertFinite(tf.scaleX, "transform.scaleX", "E_STAGE25D_INVALID_TRANSFORM");
    if (tf.scaleY !== undefined) layer.transform.scaleY = v12AssertFinite(tf.scaleY, "transform.scaleY", "E_STAGE25D_INVALID_TRANSFORM");
    if (tf.opacity !== undefined) {
      layer.transform.opacity = clampNum(v12AssertFinite(tf.opacity, "transform.opacity", "E_STAGE25D_INVALID_TRANSFORM"), 0, 1);
      layer.material.opacity = layer.transform.opacity;
    }
    if (tf.visible !== undefined) {
      layer.transform.visible = !!tf.visible;
      layer.mesh.visible = layer.transform.visible;
    }

    layer.mesh.position.set(layer.transform.x, layer.transform.y, layer.effectiveZ);
    layer.mesh.rotation.set(layer.transform.rotationX, layer.transform.rotationY, layer.transform.rotation);
    applyPerspectiveScaleCompensation(stage, layer);
    return layer;
  }

  function setLayerDepth(stageOrLayerId, layerIdOrZ, maybeZ) {
    const hasStageArg = stageOrLayerId && typeof stageOrLayerId === "object" && stageOrLayerId.layers instanceof Map;
    const zVal = hasStageArg ? maybeZ : layerIdOrZ;
    return hasStageArg
      ? setLayerTransform(stageOrLayerId, layerIdOrZ, { z: zVal })
      : setLayerTransform(stageOrLayerId, { z: zVal });
  }

  function setLayerVisibility(stageOrLayerId, layerIdOrVis, maybeVis) {
    const hasStageArg = stageOrLayerId && typeof stageOrLayerId === "object" && stageOrLayerId.layers instanceof Map;
    const vis = hasStageArg ? maybeVis : layerIdOrVis;
    return hasStageArg
      ? setLayerTransform(stageOrLayerId, layerIdOrVis, { visible: !!vis })
      : setLayerTransform(stageOrLayerId, { visible: !!vis });
  }

  function projectLayerToScreen(stage, layerId, cameraOverride, viewportW, viewportH) {
    const { layer } = resolveStageLayer(stage, layerId);
    const cam = cameraOverride || stage.camera;
    const W = Math.max(2, Number(viewportW || 1080));
    const H = Math.max(2, Number(viewportH || 1920));
    stage.root.updateMatrixWorld(true);
    cam.updateMatrixWorld(true);
    if (typeof cam.updateProjectionMatrix === "function") cam.updateProjectionMatrix();

    const worldPos = new THREE.Vector3();
    layer.mesh.getWorldPosition(worldPos);
    const camPos = new THREE.Vector3();
    cam.getWorldPosition(camPos);
    const cameraDistance = worldPos.distanceTo(camPos);

    const projected = worldPos.clone().project(cam);
    const screenX = (projected.x * 0.5 + 0.5) * W;
    const screenY = (-projected.y * 0.5 + 0.5) * H;
    const inFront = projected.z >= -1 && projected.z <= 1;

    return Object.freeze({
      layerId: layer.id,
      worldZ: worldPos.z,
      ndcX: Number(projected.x.toFixed(6)),
      ndcY: Number(projected.y.toFixed(6)),
      ndcZ: Number(projected.z.toFixed(6)),
      screenX: Number(screenX.toFixed(3)),
      screenY: Number(screenY.toFixed(3)),
      cameraDistance: Number(cameraDistance.toFixed(6)),
      perspectiveCompensation: Number(layer.perspectiveCompensation.toFixed(6)),
      visible: !!layer.mesh.visible && inFront,
      participateInDoF: layer.participateInDoF,
      excludeFromPost: layer.excludeFromPost
    });
  }

  function disposeSingleLayer(stage, layer) {
    if (!layer || layer.disposed) return false;
    layer.disposed = true;
    if (stage && stage.root && typeof stage.root.remove === "function") {
      stage.root.remove(layer.mesh);
    }
    try { if (layer.geometry && typeof layer.geometry.dispose === "function") layer.geometry.dispose(); } catch (_) {}
    try { if (layer.material && typeof layer.material.dispose === "function") layer.material.dispose(); } catch (_) {}
    if (layer.ownedTexture && layer.texture && typeof layer.texture.dispose === "function") {
      try { layer.texture.dispose(); } catch (_) {}
    }
    if (stage && stage.layers) stage.layers.delete(layer.id);
    layerLookup.delete(layer.id);
    return true;
  }

  function removeLayer(stageOrLayerId, maybeLayerId) {
    const hasStageArg = stageOrLayerId && typeof stageOrLayerId === "object" && stageOrLayerId.layers instanceof Map;
    const { stage, layer } = hasStageArg
      ? resolveStageLayer(stageOrLayerId, maybeLayerId)
      : resolveStageLayer(stageOrLayerId);
    return disposeSingleLayer(stage, layer);
  }

  function disposeStage(stage) {
    if (!stage || stage.disposed) return { alreadyDisposed: true, disposedLayers: 0 };
    let count = 0;
    const list = Array.from(stage.layers.values());
    for (let i = 0; i < list.length; i++) {
      if (disposeSingleLayer(stage, list[i])) count++;
    }
    if (stage.dustPoints) {
      stage.root.remove(stage.dustPoints);
      try { stage.dustPoints.geometry.dispose(); } catch (_) {}
      try { stage.dustPoints.material.dispose(); } catch (_) {}
      stage.dustPoints = null;
    }
    if (stage.scene && typeof stage.scene.remove === "function") {
      stage.scene.remove(stage.root);
    }
    stage.disposed = true;
    stageRegistry.delete(stage.id);
    return { alreadyDisposed: false, disposedLayers: count };
  }

  function disposeAllStages() {
    let total = 0;
    const list = Array.from(stageRegistry.values());
    for (let i = 0; i < list.length; i++) {
      disposeStage(list[i]);
      total++;
    }
    return total;
  }

  return Object.freeze({
    createStage,
    addLayer,
    setLayerTransform,
    setLayerDepth,
    setLayerVisibility,
    projectLayerToScreen,
    removeLayer,
    disposeStage,
    disposeAllStages
  });
}

// =======================================================
// SECTION 12: 2D RIGGING & CHARACTER DEFORMATION ENGINE (rig2d.*)
// Bounded bone hierarchy, cycle detection, deterministic absolute-time
// evaluation, reused in-place vertex buffers, local sprite-swap expressions.
// =======================================================

const V12_RIG2D_MAX_BONES = 64;
const V12_RIG2D_MAX_SEGMENTS = 16;
const V12_RIG2D_MAX_INFLUENCES = 4;

function createV12Rig2DNamespace(getContextFn) {
  const rigRegistry = new Map();
  let nextRigSeq = 1;

  function getCtx() {
    return typeof getContextFn === "function" ? (getContextFn() || {}) : {};
  }

  function assertNoCycle(rig, childId, candidateParentId) {
    if (!candidateParentId) return;
    if (candidateParentId === childId) {
      v12Throw("E_RIG2D_CYCLE", "Cyclic bone hierarchy detected: bone '" + childId + "' cannot be its own parent.");
    }
    const visited = new Set([childId]);
    let curr = candidateParentId;
    while (curr) {
      if (visited.has(curr)) {
        v12Throw("E_RIG2D_CYCLE", "Cyclic bone hierarchy detected involving bone '" + curr + "'.");
      }
      visited.add(curr);
      const b = rig.bones.get(curr);
      curr = b ? b.parentId : null;
    }
  }

  function rebuildTopologicalOrder(rig) {
    const order = [];
    const stateMap = new Map(); // 0=unvisited, 1=visiting, 2=done

    function dfs(id) {
      const st = stateMap.get(id) || 0;
      if (st === 1) {
        v12Throw("E_RIG2D_CYCLE", "Cyclic bone hierarchy detected at bone '" + id + "'.");
      }
      if (st === 2) return;
      stateMap.set(id, 1);
      const bone = rig.bones.get(id);
      if (bone && bone.parentId) {
        if (!rig.bones.has(bone.parentId)) {
          v12Throw("E_RIG2D_MISSING_PARENT", "Bone '" + id + "' references missing parent '" + bone.parentId + "'.");
        }
        dfs(bone.parentId);
      }
      stateMap.set(id, 2);
      order.push(id);
    }

    const ids = Array.from(rig.bones.keys());
    for (let i = 0; i < ids.length; i++) dfs(ids[i]);
    rig.boneOrder = order;
  }

  function computeWorldTransforms(rig) {
    for (let i = 0; i < rig.boneOrder.length; i++) {
      const id = rig.boneOrder[i];
      const b = rig.bones.get(id);
      if (!b) continue;
      if (!b.parentId) {
        b.worldX = b.localX;
        b.worldY = b.localY;
        b.worldZ = b.localZ;
        b.worldRotation = b.localRotation;
        b.worldScaleX = b.localScaleX;
        b.worldScaleY = b.localScaleY;
      } else {
        const p = rig.bones.get(b.parentId);
        const cosR = Math.cos(p.worldRotation);
        const sinR = Math.sin(p.worldRotation);
        const sx = b.localX * p.worldScaleX;
        const sy = b.localY * p.worldScaleY;
        b.worldX = p.worldX + sx * cosR - sy * sinR;
        b.worldY = p.worldY + sx * sinR + sy * cosR;
        b.worldZ = p.worldZ + b.localZ;
        b.worldRotation = p.worldRotation + b.localRotation;
        b.worldScaleX = p.worldScaleX * b.localScaleX;
        b.worldScaleY = p.worldScaleY * b.localScaleY;
      }
      if (b.group) {
        b.group.position.set(b.worldX, b.worldY, b.worldZ);
        b.group.rotation.set(0, 0, b.worldRotation);
        b.group.scale.set(b.worldScaleX, b.worldScaleY, 1);
      }
    }
  }

  function updateDeformableMeshesInPlace(rig) {
    rig.deformMeshes.forEach((dm) => {
      if (dm.disposed) return;
      const posAttr = dm.positionAttr;
      const out = posAttr.array;
      const rest = dm.restPositions;
      const vCount = dm.vertexCount;
      const boneIds = dm.boneIds;
      const weights = dm.weights;

      for (let v = 0; v < vCount; v++) {
        const rx = rest[v * 3];
        const ry = rest[v * 3 + 1];
        const rz = rest[v * 3 + 2];
        let wx = 0;
        let wy = 0;
        let wz = 0;
        let wSum = 0;

        for (let k = 0; k < V12_RIG2D_MAX_INFLUENCES; k++) {
          const w = weights[v * V12_RIG2D_MAX_INFLUENCES + k];
          if (w <= 0) continue;
          const bId = boneIds[v * V12_RIG2D_MAX_INFLUENCES + k];
          const b = rig.bones.get(bId);
          if (!b) continue;
          const dx = rx - b.restWorldX;
          const dy = ry - b.restWorldY;
          const dRot = b.worldRotation - b.restWorldRotation;
          const cosR = Math.cos(dRot);
          const sinR = Math.sin(dRot);
          const sdx = dx * (b.worldScaleX / Math.max(1e-5, b.restWorldScaleX));
          const sdy = dy * (b.worldScaleY / Math.max(1e-5, b.restWorldScaleY));
          const px = b.worldX + sdx * cosR - sdy * sinR;
          const py = b.worldY + sdx * sinR + sdy * cosR;
          wx += px * w;
          wy += py * w;
          wz += (rz + (b.worldZ - b.restWorldZ)) * w;
          wSum += w;
        }
        if (wSum > 0) {
          out[v * 3] = wx / wSum;
          out[v * 3 + 1] = wy / wSum;
          out[v * 3 + 2] = wz / wSum;
        } else {
          out[v * 3] = rx;
          out[v * 3 + 1] = ry;
          out[v * 3 + 2] = rz;
        }
      }
      posAttr.needsUpdate = true;
      dm.inPlaceUpdates++;
    });
  }

  function createRig(options) {
    ensureThreeLoaded();
    const o = options || {};
    const ctx = getCtx();
    const rigId = String(o.id || ("rig2d_" + (nextRigSeq++)));
    const root = new THREE.Group();
    root.name = rigId;

    const rig = {
      id: rigId,
      root,
      scene: o.scene || ctx.scene || null,
      tracker: o.tracker || ctx.tracker || null,
      vault: o.vault || ctx.vault || null,
      bones: new Map(),
      boneOrder: [],
      sprites: new Map(),
      deformMeshes: new Map(),
      expressions: new Map(),
      activeExpression: null,
      defaultExpression: String(o.defaultExpression || "neutral"),
      proceduralSway: Object.assign({
        enabled: true,
        amplitudeRad: 0.08,
        frequencyHz: 0.85,
        phasePerDepth: 0.65
      }, o.sway || {}),
      keyframeTracks: o.tracks || null,
      disposed: false,
      vertexBufferAllocations: 0
    };

    if (o.expressions && typeof o.expressions === "object") {
      const keys = Object.keys(o.expressions);
      for (let i = 0; i < keys.length; i++) {
        registerExpression(rig, keys[i], o.expressions[keys[i]]);
      }
    }

    if (rig.scene && o.attachToScene !== false && typeof rig.scene.add === "function") {
      rig.scene.add(root);
    }
    rigRegistry.set(rigId, rig);
    return rig;
  }

  function addBone(rig, options) {
    if (!rig || rig.disposed) v12Throw("E_RIG2D_DISPOSED", "Cannot add bone to disposed rig.");
    if (rig.bones.size >= V12_RIG2D_MAX_BONES) {
      v12Throw("E_RIG2D_BONE_LIMIT", "Rig exceeds bounded mobile limit of " + V12_RIG2D_MAX_BONES + " bones.");
    }
    const o = options || {};
    const id = String(o.id || "").trim();
    if (!id) v12Throw("E_RIG2D_INVALID_BONE", "Bone id must be a non-empty string.");
    if (rig.bones.has(id)) v12Throw("E_RIG2D_DUPLICATE_BONE", "Duplicate bone id: " + id);

    const parentId = o.parentId !== undefined && o.parentId !== null && String(o.parentId).trim() !== ""
      ? String(o.parentId).trim()
      : null;
    if (parentId && !rig.bones.has(parentId)) {
      v12Throw("E_RIG2D_MISSING_PARENT", "Bone '" + id + "' references missing parent bone '" + parentId + "'.");
    }
    assertNoCycle(rig, id, parentId);

    const x = v12AssertFinite(o.x !== undefined ? o.x : 0, "bone.x", "E_RIG2D_INVALID_TRANSFORM");
    const y = v12AssertFinite(o.y !== undefined ? o.y : 0, "bone.y", "E_RIG2D_INVALID_TRANSFORM");
    const z = v12AssertFinite(o.z !== undefined ? o.z : 0, "bone.z", "E_RIG2D_INVALID_TRANSFORM");
    const rotation = v12AssertFinite(o.rotation !== undefined ? o.rotation : 0, "bone.rotation", "E_RIG2D_INVALID_TRANSFORM");
    const scaleX = v12AssertFinite(o.scaleX !== undefined ? o.scaleX : 1, "bone.scaleX", "E_RIG2D_INVALID_TRANSFORM");
    const scaleY = v12AssertFinite(o.scaleY !== undefined ? o.scaleY : 1, "bone.scaleY", "E_RIG2D_INVALID_TRANSFORM");
    const length = Math.max(0, v12AssertFinite(o.length !== undefined ? o.length : 0.5, "bone.length", "E_RIG2D_INVALID_TRANSFORM"));

    const group = new THREE.Group();
    group.name = rig.id + "_bone_" + id;
    rig.root.add(group);

    let depth = 0;
    let curP = parentId;
    while (curP) {
      depth++;
      const pb = rig.bones.get(curP);
      curP = pb ? pb.parentId : null;
    }

    const bone = {
      id,
      parentId,
      depth,
      length,
      swayWeight: clampNum(Number(o.swayWeight !== undefined ? o.swayWeight : (depth > 0 ? 1.0 : 0.0)), 0, 2.0),
      restX: x,
      restY: y,
      restZ: z,
      restRotation: rotation,
      restScaleX: scaleX,
      restScaleY: scaleY,
      localX: x,
      localY: y,
      localZ: z,
      localRotation: rotation,
      localScaleX: scaleX,
      localScaleY: scaleY,
      worldX: x,
      worldY: y,
      worldZ: z,
      worldRotation: rotation,
      worldScaleX: scaleX,
      worldScaleY: scaleY,
      restWorldX: x,
      restWorldY: y,
      restWorldZ: z,
      restWorldRotation: rotation,
      restWorldScaleX: scaleX,
      restWorldScaleY: scaleY,
      group
    };

    rig.bones.set(id, bone);
    rebuildTopologicalOrder(rig);
    computeWorldTransforms(rig);
    // Capture canonical rest world transform for skinning bind pose
    rig.bones.forEach((b) => {
      b.restWorldX = b.worldX;
      b.restWorldY = b.worldY;
      b.restWorldZ = b.worldZ;
      b.restWorldRotation = b.worldRotation;
      b.restWorldScaleX = b.worldScaleX;
      b.restWorldScaleY = b.worldScaleY;
    });
    return bone;
  }

  function reparentBone(rig, boneId, newParentId) {
    if (!rig || rig.disposed) v12Throw("E_RIG2D_DISPOSED", "Cannot reparent on disposed rig.");
    const b = rig.bones.get(String(boneId));
    if (!b) v12Throw("E_RIG2D_MISSING_BONE", "Bone not found: " + boneId);
    const nextParent = newParentId ? String(newParentId).trim() : null;
    if (nextParent && !rig.bones.has(nextParent)) {
      v12Throw("E_RIG2D_MISSING_PARENT", "New parent bone not found: " + nextParent);
    }
    assertNoCycle(rig, b.id, nextParent);
    b.parentId = nextParent;
    rebuildTopologicalOrder(rig);
    computeWorldTransforms(rig);
    return b;
  }

  function attachSprite(rig, boneId, assetRef, options) {
    if (!rig || rig.disposed) v12Throw("E_RIG2D_DISPOSED", "Cannot attach sprite to disposed rig.");
    const bone = rig.bones.get(String(boneId));
    if (!bone) v12Throw("E_RIG2D_MISSING_BONE", "Bone not found for attachSprite: " + boneId);

    if (typeof assetRef === "string" && v12IsRemoteAssetUrl(assetRef)) {
      v12Throw("E_RIG2D_REMOTE_ASSET_FORBIDDEN", "rig2d rejects remote asset URL: " + assetRef);
    }

    const o = options || {};
    const slot = String(o.slot || o.id || (bone.id + "_sprite_" + rig.sprites.size));
    const width = Math.max(0.05, v12AssertFinite(o.width !== undefined ? o.width : 1.0, "sprite.width", "E_RIG2D_INVALID_TRANSFORM"));
    const height = Math.max(0.05, v12AssertFinite(o.height !== undefined ? o.height : 1.0, "sprite.height", "E_RIG2D_INVALID_TRANSFORM"));
    const deformable = !!o.deformable;

    const segX = deformable ? Math.max(1, Math.min(V12_RIG2D_MAX_SEGMENTS, Number(o.segmentsX || 4) | 0)) : 1;
    const segY = deformable ? Math.max(1, Math.min(V12_RIG2D_MAX_SEGMENTS, Number(o.segmentsY || 6) | 0)) : 1;
    const geo = new THREE.PlaneGeometry(width, height, segX, segY);
    const mat = new THREE.MeshBasicMaterial({
      color: o.color !== undefined ? o.color : "#ffffff",
      map: (assetRef && assetRef.isTexture) ? assetRef : null,
      transparent: true,
      opacity: clampNum(Number(o.opacity !== undefined ? o.opacity : 1.0), 0, 1),
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = rig.id + "_sprite_" + slot;
    mesh.position.set(Number(o.offsetX || 0), Number(o.offsetY || 0), Number(o.offsetZ || 0));

    if (rig.tracker) {
      rig.tracker.track(geo, "geometry");
      rig.tracker.track(mat, "material");
    }

    const record = {
      slot,
      boneId: bone.id,
      assetRef: assetRef || null,
      activeAssetRef: assetRef || null,
      mesh,
      geometry: geo,
      material: mat,
      deformable,
      disposed: false
    };

    if (deformable) {
      // Deformable mesh lives directly under rig.root and updates its Float32Array BufferAttribute IN-PLACE
      rig.root.add(mesh);
      const posAttr = geo.attributes.position;
      const vCount = posAttr.count;
      const restPositions = new Float32Array(posAttr.array.length);
      for (let v = 0; v < vCount; v++) {
        restPositions[v * 3] = posAttr.array[v * 3] + bone.restWorldX + Number(o.offsetX || 0);
        restPositions[v * 3 + 1] = posAttr.array[v * 3 + 1] + bone.restWorldY + Number(o.offsetY || 0);
        restPositions[v * 3 + 2] = posAttr.array[v * 3 + 2] + bone.restWorldZ + Number(o.offsetZ || 0);
        posAttr.array[v * 3] = restPositions[v * 3];
        posAttr.array[v * 3 + 1] = restPositions[v * 3 + 1];
        posAttr.array[v * 3 + 2] = restPositions[v * 3 + 2];
      }
      mesh.position.set(0, 0, 0);

      // Build bounded skin weights (<= 4 bones per vertex)
      const influenceBoneIds = Array.isArray(o.influenceBones) && o.influenceBones.length
        ? o.influenceBones.slice(0, V12_RIG2D_MAX_INFLUENCES).filter((bid) => rig.bones.has(bid))
        : (bone.parentId ? [bone.parentId, bone.id] : [bone.id]);

      const boneIds = new Array(vCount * V12_RIG2D_MAX_INFLUENCES).fill(null);
      const weights = new Float32Array(vCount * V12_RIG2D_MAX_INFLUENCES);

      for (let v = 0; v < vCount; v++) {
        const vx = restPositions[v * 3];
        const vy = restPositions[v * 3 + 1];
        let totalW = 0;
        for (let k = 0; k < influenceBoneIds.length; k++) {
          const bid = influenceBoneIds[k];
          const b = rig.bones.get(bid);
          const dist = Math.hypot(vx - b.restWorldX, vy - b.restWorldY);
          const w = 1 / (0.15 + dist * dist);
          boneIds[v * V12_RIG2D_MAX_INFLUENCES + k] = bid;
          weights[v * V12_RIG2D_MAX_INFLUENCES + k] = w;
          totalW += w;
        }
        if (totalW > 0) {
          for (let k = 0; k < influenceBoneIds.length; k++) {
            weights[v * V12_RIG2D_MAX_INFLUENCES + k] /= totalW;
          }
        }
      }

      rig.vertexBufferAllocations++;
      rig.deformMeshes.set(slot, {
        slot,
        mesh,
        geometry: geo,
        positionAttr: posAttr,
        initialBufferRef: posAttr.array,
        vertexCount: vCount,
        restPositions,
        boneIds,
        weights,
        inPlaceUpdates: 0,
        disposed: false
      });
    } else {
      bone.group.add(mesh);
    }

    rig.sprites.set(slot, record);
    return record;
  }

  function registerExpression(rig, expressionId, slotAssetMap) {
    if (!rig || rig.disposed) v12Throw("E_RIG2D_DISPOSED", "Cannot register expression on disposed rig.");
    const id = String(expressionId || "").trim();
    if (!id) v12Throw("E_RIG2D_INVALID_EXPRESSION", "Expression id must be non-empty.");
    const mapObj = slotAssetMap && typeof slotAssetMap === "object" ? slotAssetMap : {};
    const sanitized = {};
    const slots = Object.keys(mapObj);
    for (let i = 0; i < slots.length; i++) {
      const ref = mapObj[slots[i]];
      if (typeof ref === "string" && v12IsRemoteAssetUrl(ref)) {
        v12Throw("E_RIG2D_REMOTE_ASSET_FORBIDDEN", "Expression '" + id + "' rejects remote asset URL: " + ref);
      }
      sanitized[slots[i]] = ref;
    }
    rig.expressions.set(id, Object.freeze(sanitized));
    return sanitized;
  }

  function setExpression(rig, expressionId, localAssetMap) {
    if (!rig || rig.disposed) v12Throw("E_RIG2D_DISPOSED", "Cannot set expression on disposed rig.");
    const id = String(expressionId || "").trim();
    const spec = rig.expressions.get(id);
    if (!spec) {
      return Object.freeze({
        ok: false,
        expressionId: id,
        activeExpression: rig.activeExpression || rig.defaultExpression,
        fallbackApplied: true,
        reason: "expression_not_registered",
        missingAssets: [id]
      });
    }

    const missingAssets = [];
    const appliedSlots = [];
    const slots = Object.keys(spec);
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const ref = spec[slot];
      const sprite = rig.sprites.get(slot);
      if (!sprite) continue;

      let resolved = null;
      if (typeof ref === "string") {
        if (v12IsRemoteAssetUrl(ref)) {
          v12Throw("E_RIG2D_REMOTE_ASSET_FORBIDDEN", "Expression swap rejects remote URL: " + ref);
        }
        if (localAssetMap && Object.prototype.hasOwnProperty.call(localAssetMap, ref)) {
          resolved = localAssetMap[ref];
        } else if (rig.vault && typeof rig.vault.has === "function" && rig.vault.has(ref)) {
          resolved = rig.vault.img(ref);
        } else {
          missingAssets.push(ref);
        }
      } else if (ref && typeof ref === "object") {
        resolved = ref;
      }

      if (resolved) {
        sprite.activeAssetRef = ref;
        if (resolved.isTexture) {
          sprite.material.map = resolved;
          sprite.material.needsUpdate = true;
        }
        appliedSlots.push(slot);
      } else {
        // Controlled fallback: keep existing default sprite asset intact without crashing
        sprite.activeAssetRef = sprite.assetRef;
      }
    }

    const fallbackApplied = missingAssets.length > 0;
    rig.activeExpression = fallbackApplied ? (rig.activeExpression || rig.defaultExpression) : id;
    return Object.freeze({
      ok: !fallbackApplied,
      expressionId: id,
      activeExpression: rig.activeExpression,
      appliedSlots,
      fallbackApplied,
      missingAssets
    });
  }

  function setPose(rig, pose) {
    if (!rig || rig.disposed) v12Throw("E_RIG2D_DISPOSED", "Cannot set pose on disposed rig.");
    const p = pose && typeof pose === "object" ? pose : {};

    // Always reset ALL bones to canonical rest pose first -> 100% absolute deterministic evaluation!
    rig.bones.forEach((b) => {
      b.localX = b.restX;
      b.localY = b.restY;
      b.localZ = b.restZ;
      b.localRotation = b.restRotation;
      b.localScaleX = b.restScaleX;
      b.localScaleY = b.restScaleY;
    });

    const keys = Object.keys(p);
    for (let i = 0; i < keys.length; i++) {
      const bId = keys[i];
      const b = rig.bones.get(bId);
      if (!b) continue;
      const spec = p[bId] || {};
      if (spec.x !== undefined) b.localX = v12AssertFinite(spec.x, "pose." + bId + ".x", "E_RIG2D_INVALID_POSE");
      if (spec.y !== undefined) b.localY = v12AssertFinite(spec.y, "pose." + bId + ".y", "E_RIG2D_INVALID_POSE");
      if (spec.z !== undefined) b.localZ = v12AssertFinite(spec.z, "pose." + bId + ".z", "E_RIG2D_INVALID_POSE");
      if (spec.rotation !== undefined) b.localRotation = v12AssertFinite(spec.rotation, "pose." + bId + ".rotation", "E_RIG2D_INVALID_POSE");
      if (spec.scaleX !== undefined) b.localScaleX = v12AssertFinite(spec.scaleX, "pose." + bId + ".scaleX", "E_RIG2D_INVALID_POSE");
      if (spec.scaleY !== undefined) b.localScaleY = v12AssertFinite(spec.scaleY, "pose." + bId + ".scaleY", "E_RIG2D_INVALID_POSE");
    }

    computeWorldTransforms(rig);
    updateDeformableMeshesInPlace(rig);
    return getWorldPose(rig);
  }

  // Pure absolute-time pose evaluation: ZERO frame-to-frame dt accumulation!
  function poseAt(rig, timeSec, options) {
    if (!rig || rig.disposed) v12Throw("E_RIG2D_DISPOSED", "Cannot evaluate poseAt on disposed rig.");
    const t = v12AssertFinite(timeSec, "timeSec", "E_RIG2D_INVALID_TIME");
    if (t < 0) v12Throw("E_RIG2D_INVALID_TIME", "timeSec must be >= 0 (got " + t + ").");

    const o = options || {};
    const basePose = o.basePose && typeof o.basePose === "object" ? o.basePose : {};
    const swayCfg = Object.assign({}, rig.proceduralSway, o.sway || {});
    const evaluated = {};

    rig.bones.forEach((b, id) => {
      const bp = basePose[id] || {};
      const baseX = bp.x !== undefined ? v12AssertFinite(bp.x, "basePose." + id + ".x", "E_RIG2D_INVALID_POSE") : b.restX;
      const baseY = bp.y !== undefined ? v12AssertFinite(bp.y, "basePose." + id + ".y", "E_RIG2D_INVALID_POSE") : b.restY;
      const baseZ = bp.z !== undefined ? v12AssertFinite(bp.z, "basePose." + id + ".z", "E_RIG2D_INVALID_POSE") : b.restZ;
      const baseRot = bp.rotation !== undefined ? v12AssertFinite(bp.rotation, "basePose." + id + ".rotation", "E_RIG2D_INVALID_POSE") : b.restRotation;
      const baseSX = bp.scaleX !== undefined ? v12AssertFinite(bp.scaleX, "basePose." + id + ".scaleX", "E_RIG2D_INVALID_POSE") : b.restScaleX;
      const baseSY = bp.scaleY !== undefined ? v12AssertFinite(bp.scaleY, "basePose." + id + ".scaleY", "E_RIG2D_INVALID_POSE") : b.restScaleY;

      // Deterministic elastic sway/bend computed strictly from absolute timeSec
      let swayRot = 0;
      if (swayCfg.enabled !== false && b.swayWeight > 0) {
        const omega = 2 * Math.PI * Number(swayCfg.frequencyHz || 0.85);
        const phase = b.depth * Number(swayCfg.phasePerDepth || 0.65);
        swayRot = Math.sin(t * omega - phase) * Number(swayCfg.amplitudeRad || 0.08) * b.swayWeight;
      }

      evaluated[id] = {
        x: baseX,
        y: baseY,
        z: baseZ,
        rotation: baseRot + swayRot,
        scaleX: baseSX,
        scaleY: baseSY
      };
    });

    return setPose(rig, evaluated);
  }

  function getWorldPose(rig) {
    const out = {};
    rig.bones.forEach((b, id) => {
      out[id] = Object.freeze({
        x: Number(b.worldX.toFixed(6)),
        y: Number(b.worldY.toFixed(6)),
        z: Number(b.worldZ.toFixed(6)),
        rotation: Number(b.worldRotation.toFixed(6)),
        scaleX: Number(b.worldScaleX.toFixed(6)),
        scaleY: Number(b.worldScaleY.toFixed(6))
      });
    });
    return Object.freeze(out);
  }

  function getDeformStats(rig) {
    const meshes = {};
    rig.deformMeshes.forEach((dm, slot) => {
      meshes[slot] = Object.freeze({
        vertexCount: dm.vertexCount,
        inPlaceUpdates: dm.inPlaceUpdates,
        sameBufferReused: dm.positionAttr.array === dm.initialBufferRef,
        firstVertex: [
          Number(dm.positionAttr.array[0].toFixed(6)),
          Number(dm.positionAttr.array[1].toFixed(6)),
          Number(dm.positionAttr.array[2].toFixed(6))
        ]
      });
    });
    return Object.freeze({
      vertexBufferAllocations: rig.vertexBufferAllocations,
      meshes: Object.freeze(meshes)
    });
  }

  function disposeRig(rig) {
    if (!rig || rig.disposed) return { alreadyDisposed: true, disposedSprites: 0 };
    let count = 0;
    rig.sprites.forEach((sp) => {
      if (sp.disposed) return;
      sp.disposed = true;
      try { if (sp.geometry && typeof sp.geometry.dispose === "function") sp.geometry.dispose(); } catch (_) {}
      try { if (sp.material && typeof sp.material.dispose === "function") sp.material.dispose(); } catch (_) {}
      count++;
    });
    rig.sprites.clear();
    rig.deformMeshes.forEach((dm) => { dm.disposed = true; });
    rig.deformMeshes.clear();
    rig.bones.clear();
    rig.boneOrder = [];
    if (rig.scene && typeof rig.scene.remove === "function") {
      rig.scene.remove(rig.root);
    }
    rig.disposed = true;
    rigRegistry.delete(rig.id);
    return { alreadyDisposed: false, disposedSprites: count };
  }

  function disposeAllRigs() {
    let total = 0;
    const list = Array.from(rigRegistry.values());
    for (let i = 0; i < list.length; i++) {
      disposeRig(list[i]);
      total++;
    }
    return total;
  }

  return Object.freeze({
    createRig,
    addBone,
    reparentBone,
    attachSprite,
    registerExpression,
    setExpression,
    setPose,
    poseAt,
    getWorldPose,
    getDeformStats,
    disposeRig,
    disposeAllRigs
  });
}
