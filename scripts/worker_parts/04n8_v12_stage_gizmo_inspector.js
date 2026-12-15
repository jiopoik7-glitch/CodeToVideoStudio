// ============================================================================
// PHASE 5 (v12.0) — STAGE RAYCASTING, TAP-TO-GIZMO, 2-FINGER CAMERA & INSPECTOR
// ============================================================================

function v12CloneVec3(v, defVal) {
  var d = (typeof defVal === "number") ? defVal : 0;
  return {
    x: (v && typeof v.x === "number" && Number.isFinite(v.x)) ? v.x : d,
    y: (v && typeof v.y === "number" && Number.isFinite(v.y)) ? v.y : d,
    z: (v && typeof v.z === "number" && Number.isFinite(v.z)) ? v.z : d
  };
}

function v12ReadTargetTransform(entry) {
  if (!entry || !entry.target) {
    return {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 }
    };
  }
  var t = entry.target;
  return {
    position: v12CloneVec3(t.position, 0),
    rotation: v12CloneVec3(t.rotation, 0),
    scale: v12CloneVec3(t.scale, 1)
  };
}

function v12ApplyTargetTransform(entry, transform) {
  if (!entry || !entry.target || !transform) return;
  var t = entry.target;
  if (t.position && transform.position) {
    if (typeof t.position.set === "function") {
      t.position.set(transform.position.x, transform.position.y, transform.position.z);
    } else {
      t.position.x = transform.position.x;
      t.position.y = transform.position.y;
      t.position.z = transform.position.z;
    }
  }
  if (t.rotation && transform.rotation) {
    if (typeof t.rotation.set === "function") {
      t.rotation.set(transform.rotation.x, transform.rotation.y, transform.rotation.z);
    } else {
      t.rotation.x = transform.rotation.x;
      t.rotation.y = transform.rotation.y;
      t.rotation.z = transform.rotation.z;
    }
  }
  if (t.scale && transform.scale) {
    if (typeof t.scale.set === "function") {
      t.scale.set(transform.scale.x, transform.scale.y, transform.scale.z);
    } else {
      t.scale.x = transform.scale.x;
      t.scale.y = transform.scale.y;
      t.scale.z = transform.scale.z;
    }
  }
}

function createV12StageInteractionRuntime(opts) {
  var options = opts || {};
  var selectables = new Map(); // id -> { id, type, target, boundsFn }
  var activeGizmoSession = null; // { requestId, objectId, baseRevision, preDragTransform, previewTransform }
  var committedOverrides = {
    projectId: options.projectId || "",
    projectRevision: 1,
    objects: {},
    lookdev: {},
    audio: {}
  };
  var cameraOverride = {
    zoomFactor: 1.0,
    orbitYawRad: 0.0,
    orbitPitchRad: 0.0,
    panX: 0.0,
    panY: 0.0
  };
  var baseLookdevConfig = {
    palette: "aether_obsidian",
    lensMm: 50.0,
    fStop: 2.8,
    exposure: 0.0,
    bloom: 28.0,
    halation: 14.0,
    duckAmountDb: 9.0
  };
  var sceneRef = options.scene || null;
  var cameraRef = options.camera || null;

  function setSceneContext(scene, camera) {
    sceneRef = scene || null;
    cameraRef = camera || null;
  }

  function registerSelectable(id, objectType, target, boundsFn) {
    if (!id || typeof id !== "string") return false;
    selectables.set(id, {
      id: id,
      type: String(objectType || "MESH").toUpperCase(),
      target: target || null,
      boundsFn: (typeof boundsFn === "function") ? boundsFn : null
    });
    return true;
  }

  function clearSelectables() {
    selectables.clear();
  }

  function hitTest2DBounds(nx, ny, allowedTypes) {
    var matched = null;
    selectables.forEach(function (entry) {
      if (allowedTypes.indexOf(entry.type) === -1) return;
      if (typeof entry.boundsFn !== "function") return;
      var b = entry.boundsFn();
      if (!b) return;
      var x0 = Number(b.x0 != null ? b.x0 : b.left);
      var y0 = Number(b.y0 != null ? b.y0 : b.top);
      var x1 = Number(b.x1 != null ? b.x1 : b.right);
      var y1 = Number(b.y1 != null ? b.y1 : b.bottom);
      if (Number.isFinite(x0) && Number.isFinite(y0) && Number.isFinite(x1) && Number.isFinite(y1)) {
        if (nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1) {
          matched = entry;
        }
      }
    });
    return matched;
  }

  function hitTest3DMeshes(nx, ny) {
    var THREE_NS = (typeof globalThis !== "undefined" && globalThis.THREE) ? globalThis.THREE : null;
    if (THREE_NS && typeof THREE_NS.Raycaster === "function" && sceneRef && cameraRef) {
      try {
        var raycaster = new THREE_NS.Raycaster();
        var ndc = { x: nx * 2.0 - 1.0, y: 1.0 - ny * 2.0 };
        raycaster.setFromCamera(ndc, cameraRef);
        var meshTargets = [];
        var meshToEntry = new Map();
        selectables.forEach(function (entry) {
          if (entry.type === "MESH" && entry.target) {
            meshTargets.push(entry.target);
            meshToEntry.set(entry.target, entry);
          }
        });
        if (meshTargets.length > 0) {
          var hits = raycaster.intersectObjects(meshTargets, true);
          if (hits && hits.length > 0) {
            var cur = hits[0].object;
            while (cur) {
              if (meshToEntry.has(cur)) return meshToEntry.get(cur);
              cur = cur.parent;
            }
          }
        }
      } catch (_) {
        // Fall through to deterministic screen-projected bounds fallback for headless tests
      }
    }
    return hitTest2DBounds(nx, ny, ["MESH"]);
  }

  function selectAtNormalized(requestEnvelope) {
    var req = requestEnvelope || {};
    var payload = req.payload || req;
    var nx = Math.max(0, Math.min(1, Number(payload.normalizedX != null ? payload.normalizedX : 0.5)));
    var ny = Math.max(0, Math.min(1, Number(payload.normalizedY != null ? payload.normalizedY : 0.5)));

    // Priority: HUD_TEXT -> RIG2D_ACTOR / STAGE25D_LAYER -> 3D MESH raycast
    var hit = hitTest2DBounds(nx, ny, ["HUD_TEXT"]) ||
      hitTest2DBounds(nx, ny, ["RIG2D_ACTOR", "STAGE25D_LAYER"]) ||
      hitTest3DMeshes(nx, ny);

    if (!hit) {
      return {
        protocolVersion: 120,
        type: "stage.select.result",
        requestId: String(req.requestId || ""),
        projectId: String(req.projectId || committedOverrides.projectId || ""),
        ok: true,
        payload: {
          selected: false,
          objectId: null,
          objectType: null,
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 }
        },
        error: null
      };
    }

    var tr = v12ReadTargetTransform(hit);
    return {
      protocolVersion: 120,
      type: "stage.select.result",
      requestId: String(req.requestId || ""),
      projectId: String(req.projectId || committedOverrides.projectId || ""),
      ok: true,
      payload: {
        selected: true,
        objectId: hit.id,
        objectType: hit.type,
        position: tr.position,
        rotation: tr.rotation,
        scale: tr.scale
      },
      error: null
    };
  }

  function handleGizmoEvent(envelope) {
    var env = envelope || {};
    var type = String(env.type || "");
    var payload = env.payload || {};
    var objectId = String(payload.objectId || "");
    var entry = selectables.get(objectId) || null;

    if (type === "gizmo.interaction.started") {
      var baseTr = entry
        ? v12ReadTargetTransform(entry)
        : { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } };
      activeGizmoSession = {
        requestId: String(env.requestId || ""),
        objectId: objectId,
        baseRevision: Number(env.baseRevision || committedOverrides.projectRevision),
        preDragTransform: {
          position: v12CloneVec3(baseTr.position, 0),
          rotation: v12CloneVec3(baseTr.rotation, 0),
          scale: v12CloneVec3(baseTr.scale, 1)
        },
        previewTransform: null
      };
      return { ok: true, state: "STARTED", objectId: objectId, baseTransform: activeGizmoSession.preDragTransform };
    }

    if (type === "gizmo.interaction.updated") {
      if (!activeGizmoSession || activeGizmoSession.objectId !== objectId) {
        return { ok: false, error: "No active gizmo session for objectId '" + objectId + "'." };
      }
      var nextTr = {
        position: v12CloneVec3(payload.position, 0),
        rotation: v12CloneVec3(payload.rotation, 0),
        scale: v12CloneVec3(payload.scale, 1)
      };
      activeGizmoSession.previewTransform = nextTr;
      if (entry) v12ApplyTargetTransform(entry, nextTr);
      return { ok: true, state: "UPDATED", objectId: objectId, previewTransform: nextTr };
    }

    if (type === "gizmo.interaction.committed") {
      if (!activeGizmoSession || activeGizmoSession.objectId !== objectId) {
        return { ok: false, error: "No active gizmo session to commit for '" + objectId + "'." };
      }
      var finalTr = {
        position: v12CloneVec3(payload.position || (activeGizmoSession.previewTransform && activeGizmoSession.previewTransform.position), 0),
        rotation: v12CloneVec3(payload.rotation || (activeGizmoSession.previewTransform && activeGizmoSession.previewTransform.rotation), 0),
        scale: v12CloneVec3(payload.scale || (activeGizmoSession.previewTransform && activeGizmoSession.previewTransform.scale), 1)
      };
      if (entry) v12ApplyTargetTransform(entry, finalTr);
      committedOverrides.objects[objectId] = {
        position: finalTr.position,
        rotation: finalTr.rotation,
        scale: finalTr.scale
      };
      committedOverrides.projectRevision = Math.max(
        committedOverrides.projectRevision + 1,
        Number(payload.newRevision || (committedOverrides.projectRevision + 1))
      );
      var committedSession = activeGizmoSession;
      activeGizmoSession = null;
      return {
        ok: true,
        state: "COMMITTED",
        objectId: objectId,
        newRevision: committedOverrides.projectRevision,
        previousTransform: committedSession.preDragTransform,
        committedTransform: finalTr
      };
    }

    if (type === "gizmo.interaction.cancelled") {
      if (activeGizmoSession && activeGizmoSession.objectId === objectId) {
        var restore = activeGizmoSession.preDragTransform;
        if (entry) v12ApplyTargetTransform(entry, restore);
        activeGizmoSession = null;
        return { ok: true, state: "CANCELLED", objectId: objectId, restoredTransform: restore };
      }
      return { ok: true, state: "CANCELLED_NOOP", objectId: objectId };
    }

    return { ok: false, error: "Unknown gizmo event type: " + type };
  }

  function applyCameraGesture(payload) {
    var p = payload || {};
    if (p.reset) {
      cameraOverride = { zoomFactor: 1.0, orbitYawRad: 0.0, orbitPitchRad: 0.0, panX: 0.0, panY: 0.0 };
      return { ok: true, cameraOverride: Object.assign({}, cameraOverride) };
    }
    var zoomDelta = Number(p.zoomDelta || 0);
    var orbitX = Number(p.orbitDeltaX || 0);
    var orbitY = Number(p.orbitDeltaY || 0);
    var panX = Number(p.panDeltaX || 0);
    var panY = Number(p.panDeltaY || 0);
    if (Number.isFinite(zoomDelta)) {
      cameraOverride.zoomFactor = Math.max(0.25, Math.min(4.0, cameraOverride.zoomFactor * (1.0 + zoomDelta)));
    }
    if (Number.isFinite(orbitX)) {
      cameraOverride.orbitYawRad = Math.max(-Math.PI, Math.min(Math.PI, cameraOverride.orbitYawRad + orbitX));
    }
    if (Number.isFinite(orbitY)) {
      cameraOverride.orbitPitchRad = Math.max(-1.2, Math.min(1.2, cameraOverride.orbitPitchRad + orbitY));
    }
    if (Number.isFinite(panX)) cameraOverride.panX = Math.max(-10, Math.min(10, cameraOverride.panX + panX));
    if (Number.isFinite(panY)) cameraOverride.panY = Math.max(-10, Math.min(10, cameraOverride.panY + panY));
    return { ok: true, cameraOverride: Object.assign({}, cameraOverride) };
  }

  function syncInspectorOverrides(payload) {
    var p = payload || {};
    var incomingRev = Number(p.baseRevision || 0);
    if (incomingRev > 0 && incomingRev < committedOverrides.projectRevision) {
      return {
        ok: false,
        errorCode: "E_STALE_INSPECTOR_REVISION",
        liveRevision: committedOverrides.projectRevision
      };
    }
    var ov = p.overrides || {};
    committedOverrides = {
      projectId: String(p.projectId || ov.projectId || committedOverrides.projectId || ""),
      projectRevision: Number(ov.projectRevision || incomingRev || committedOverrides.projectRevision),
      objects: Object.assign({}, ov.objects || committedOverrides.objects),
      lookdev: Object.assign({}, ov.lookdev || {}),
      audio: Object.assign({}, ov.audio || {})
    };
    return { ok: true, projectRevision: committedOverrides.projectRevision, effective: getEffectiveInspectorValues() };
  }

  function setBaseLookdev(base) {
    baseLookdevConfig = Object.assign({}, baseLookdevConfig, base || {});
  }

  function getEffectiveInspectorValues() {
    var ld = committedOverrides.lookdev || {};
    var au = committedOverrides.audio || {};
    return {
      base: Object.assign({}, baseLookdevConfig),
      overrides: { lookdev: Object.assign({}, ld), audio: Object.assign({}, au) },
      effective: {
        palette: ld.palette != null ? ld.palette : baseLookdevConfig.palette,
        lensMm: ld.lensMm != null ? ld.lensMm : baseLookdevConfig.lensMm,
        fStop: ld.fStop != null ? ld.fStop : baseLookdevConfig.fStop,
        exposure: ld.exposure != null ? ld.exposure : baseLookdevConfig.exposure,
        bloom: ld.bloom != null ? ld.bloom : baseLookdevConfig.bloom,
        halation: ld.halation != null ? ld.halation : baseLookdevConfig.halation,
        duckAmountDb: au.duckAmountDb != null ? au.duckAmountDb : baseLookdevConfig.duckAmountDb
      }
    };
  }

  return {
    setSceneContext: setSceneContext,
    registerSelectable: registerSelectable,
    clearSelectables: clearSelectables,
    selectAtNormalized: selectAtNormalized,
    handleGizmoEvent: handleGizmoEvent,
    applyCameraGesture: applyCameraGesture,
    syncInspectorOverrides: syncInspectorOverrides,
    setBaseLookdev: setBaseLookdev,
    getEffectiveInspectorValues: getEffectiveInspectorValues,
    getCameraOverride: function () { return Object.assign({}, cameraOverride); },
    getCommittedOverrides: function () { return JSON.parse(JSON.stringify(committedOverrides)); }
  };
}

var _v12GlobalStageInteraction = createV12StageInteractionRuntime();
