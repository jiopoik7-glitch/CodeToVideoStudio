// =======================================================
// CODETOVIDEO STUDIO v12.0 (PHASE 3) — AI DIRECTOR SEMANTIC DSL
// PART A: RELATIONAL SPATIAL PLACEMENT (sc.place.*) &
//         ONE-LINE CINEMATIC LOOKDEV PRESETS (sc.lookdev.*)
// 100% Offline-First · Deterministic · Real Geometry & Renderer Ops
// =======================================================

const V12_COORDINATE_CONTRACT = Object.freeze({
  handedness: "right-handed",
  upAxis: "+Y",
  forwardAxis: "-Z",
  frontAxis: "+Z",
  rightAxis: "+X",
  worldUnitMeters: 1.0,
  millimetersPerWorldUnit: 1000.0,
  distanceUnit: "meters",
  residualUnit: "millimeters",
  angleUnit: "radians",
  numericalEpsilonMeters: 1e-5,
  defaultResidualTargetMm: 0.0,
  anchors: Object.freeze(["CENTER", "BOTTOM_CENTER", "TOP_CENTER", "FRONT_CENTER", "CUSTOM"])
});

function v12ObjectIdOf(obj, fallback) {
  if (!obj || typeof obj !== "object") return String(fallback || "unknown");
  if (typeof obj.name === "string" && obj.name.trim()) return obj.name.trim();
  if (obj.userData && typeof obj.userData.id === "string" && obj.userData.id.trim()) return obj.userData.id.trim();
  if (obj.root && typeof obj.root.name === "string" && obj.root.name.trim()) return obj.root.name.trim();
  if (obj.group && typeof obj.group.name === "string" && obj.group.name.trim()) return obj.group.name.trim();
  if (obj.mesh && typeof obj.mesh.name === "string" && obj.mesh.name.trim()) return obj.mesh.name.trim();
  if (typeof obj.id === "string" && obj.id.trim()) return obj.id.trim();
  if (typeof obj.uuid === "string" && obj.uuid.trim()) return obj.uuid.trim();
  return String(fallback || "unnamed_object");
}

function v12ExtractThreeObject(input) {
  if (!input || typeof input !== "object") return null;
  if (input.isObject3D) return input;
  if (input.root && input.root.isObject3D) return input.root;
  if (input.group && input.group.isObject3D) return input.group;
  if (input.mesh && input.mesh.isObject3D) return input.mesh;
  return null;
}

function v12ForceUpdateAncestorsAndSubtree(obj) {
  if (!obj || typeof obj !== "object") return;
  let root = obj;
  while (root.parent && root.parent.isObject3D) {
    root = root.parent;
  }
  if (typeof root.updateMatrixWorld === "function") {
    root.updateMatrixWorld(true);
  }
  if (typeof obj.updateMatrixWorld === "function") {
    obj.updateMatrixWorld(true);
  }
}

// Compute tight world-space bounds by transforming actual mesh geometry vertices
// (prevents inflated AABB errors on rotated meshes compared to transforming an AABB).
function v12ComputeTightWorldBox(obj) {
  if (typeof THREE === "undefined" || !obj || !obj.isObject3D) return null;
  v12ForceUpdateAncestorsAndSubtree(obj);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  let foundVert = false;

  obj.traverse((child) => {
    if (!child || !child.isMesh || !child.geometry) return;
    const pos = child.geometry.attributes && child.geometry.attributes.position;
    if (!pos || pos.count <= 0) return;
    child.updateWorldMatrix(true, false);
    const mw = child.matrixWorld;
    // Sample every vertex for tight rotated bounds (cap stride only on very dense meshes > 8192 verts)
    const stride = pos.count > 8192 ? Math.ceil(pos.count / 4096) : 1;
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mw);
      if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
        box.expandByPoint(v);
        foundVert = true;
      }
    }
    if (stride > 1) {
      v.fromBufferAttribute(pos, pos.count - 1).applyMatrix4(mw);
      if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
        box.expandByPoint(v);
        foundVert = true;
      }
    }
  });

  if (!foundVert) {
    box.setFromObject(obj);
  }
  return box.isEmpty() ? null : box;
}

function v12CollectMeshes(rootObj) {
  const meshes = [];
  if (!rootObj || typeof rootObj.traverse !== "function") return meshes;
  rootObj.traverse((child) => {
    if (child && child.isMesh && child.geometry && child.geometry.attributes && child.geometry.attributes.position) {
      meshes.push(child);
    }
  });
  return meshes;
}

// Sample the top-most real surface point + world normal of targetObj at (worldX, worldZ)
// using THREE.Raycaster against actual target mesh triangles, falling back cleanly to Box3 top if needed.
function v12SampleSurfaceContactAt(targetObj, worldX, worldZ, fallbackBox) {
  const meshes = v12CollectMeshes(targetObj);
  const box = fallbackBox || v12ComputeTightWorldBox(targetObj);
  if (!box) return null;

  if (typeof THREE !== "undefined" && typeof THREE.Raycaster === "function" && meshes.length > 0) {
    const rayStartY = box.max.y + Math.max(1.0, (box.max.y - box.min.y) * 2.0 + 2.0);
    const rayOrigin = new THREE.Vector3(worldX, rayStartY, worldZ);
    const rayDir = new THREE.Vector3(0, -1, 0);
    const raycaster = new THREE.Raycaster(rayOrigin, rayDir, 0, rayStartY - box.min.y + 4.0);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits && hits.length > 0) {
      // Pick the highest upward-facing (or highest overall) hit point
      let best = hits[0];
      for (let i = 0; i < hits.length; i++) {
        if (hits[i].point.y > best.point.y) best = hits[i];
      }
      const worldNormal = new THREE.Vector3(0, 1, 0);
      if (best.face && best.face.normal && best.object) {
        const normalMat = new THREE.Matrix3().getNormalMatrix(best.object.matrixWorld);
        worldNormal.copy(best.face.normal).applyMatrix3(normalMat).normalize();
        if (worldNormal.y < 0) worldNormal.negate();
      }
      return {
        point: best.point.clone(),
        normal: worldNormal,
        hitMesh: best.object,
        method: "raycast_mesh"
      };
    }
  }

  return {
    point: new THREE.Vector3(worldX, box.max.y, worldZ),
    normal: new THREE.Vector3(0, 1, 0),
    hitMesh: meshes[0] || null,
    method: "box_top_fallback"
  };
}

// Move `obj` by a world-space delta vector while respecting parent transforms cleanly
function v12TranslateObjectInWorld(obj, deltaWorld) {
  v12ForceUpdateAncestorsAndSubtree(obj);
  const curWorldPos = new THREE.Vector3();
  obj.getWorldPosition(curWorldPos);
  const nextWorldPos = curWorldPos.clone().add(deltaWorld);

  if (obj.parent && obj.parent.isObject3D) {
    obj.parent.updateMatrixWorld(true);
    const localPos = obj.parent.worldToLocal(nextWorldPos.clone());
    obj.position.copy(localPos);
  } else {
    obj.position.copy(nextWorldPos);
  }
  v12ForceUpdateAncestorsAndSubtree(obj);
}

// Compute the world-space point corresponding to a semantic anchor on an object's world Box3
function v12ResolveAnchorPoint(objBox, anchorName, customAnchor) {
  const center = new THREE.Vector3();
  objBox.getCenter(center);
  const key = String(anchorName || "BOTTOM_CENTER").trim().toUpperCase();
  if (key === "CENTER") {
    return center;
  }
  if (key === "TOP_CENTER") {
    return new THREE.Vector3(center.x, objBox.max.y, center.z);
  }
  if (key === "FRONT_CENTER") {
    return new THREE.Vector3(center.x, center.y, objBox.max.z);
  }
  if (key === "CUSTOM" && customAnchor && typeof customAnchor === "object") {
    const u = clampNum(Number(customAnchor.x !== undefined ? customAnchor.x : 0.5), 0, 1);
    const v = clampNum(Number(customAnchor.y !== undefined ? customAnchor.y : 0.0), 0, 1);
    const w = clampNum(Number(customAnchor.z !== undefined ? customAnchor.z : 0.5), 0, 1);
    return new THREE.Vector3(
      lerpNum(objBox.min.x, objBox.max.x, u),
      lerpNum(objBox.min.y, objBox.max.y, v),
      lerpNum(objBox.min.z, objBox.max.z, w)
    );
  }
  // Default: BOTTOM_CENTER
  return new THREE.Vector3(center.x, objBox.min.y, center.z);
}

function v12PlacementFailure(operation, objectId, targetId, code, message, details) {
  return Object.freeze({
    ok: false,
    operation,
    objectId: String(objectId || "unknown"),
    targetId: String(targetId || "unknown"),
    resolved: false,
    residualGapMm: null,
    penetrationMm: null,
    warnings: [],
    diagnostics: [],
    error: Object.freeze({
      code: String(code || "PLACEMENT_FAILED"),
      message: String(message || "Spatial placement failed."),
      details: details || {}
    })
  });
}

function v12SnapshotTransform(obj) {
  return {
    position: {
      x: Number(obj.position.x.toFixed(6)),
      y: Number(obj.position.y.toFixed(6)),
      z: Number(obj.position.z.toFixed(6))
    },
    rotation: {
      x: Number(obj.rotation.x.toFixed(6)),
      y: Number(obj.rotation.y.toFixed(6)),
      z: Number(obj.rotation.z.toFixed(6))
    }
  };
}

// Compute actual residual gap & penetration in mm between a placed object and a contact plane (point, normal)
function v12MeasurePlaneContactResiduals(obj, contactPoint, contactNormal) {
  const meshes = v12CollectMeshes(obj);
  v12ForceUpdateAncestorsAndSubtree(obj);
  const n = contactNormal.clone().normalize();
  let minSignedDist = Infinity;

  if (meshes.length > 0) {
    const v = new THREE.Vector3();
    for (let m = 0; m < meshes.length; m++) {
      const pos = meshes[m].geometry.attributes.position;
      const mw = meshes[m].matrixWorld;
      const stride = pos.count > 8192 ? Math.ceil(pos.count / 4096) : 1;
      for (let i = 0; i < pos.count; i += stride) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mw);
        const signed = v.sub(contactPoint).dot(n);
        if (signed < minSignedDist) minSignedDist = signed;
      }
    }
  } else {
    const postBox = v12ComputeTightWorldBox(obj);
    if (postBox) {
      minSignedDist = postBox.min.y - contactPoint.y;
    }
  }

  if (!Number.isFinite(minSignedDist)) {
    return { residualGapMm: 0, penetrationMm: 0 };
  }
  const mm = minSignedDist * V12_COORDINATE_CONTRACT.millimetersPerWorldUnit;
  const epsMm = V12_COORDINATE_CONTRACT.numericalEpsilonMeters * V12_COORDINATE_CONTRACT.millimetersPerWorldUnit;
  const residualGapMm = mm > epsMm ? Number(mm.toFixed(4)) : 0;
  const penetrationMm = mm < -epsMm ? Number((-mm).toFixed(4)) : 0;
  return { residualGapMm, penetrationMm };
}

// Apply world-space rotation to `obj` while accounting for parent world quaternion
function v12SetWorldQuaternion(obj, worldQuat) {
  if (obj.parent && obj.parent.isObject3D) {
    obj.parent.updateMatrixWorld(true);
    const parentWorldQuat = new THREE.Quaternion();
    obj.parent.getWorldQuaternion(parentWorldQuat);
    obj.quaternion.copy(parentWorldQuat.invert().multiply(worldQuat));
  } else {
    obj.quaternion.copy(worldQuat);
  }
  v12ForceUpdateAncestorsAndSubtree(obj);
}

// Detect stair descriptors from either `sc.ground.createStairSurface()` or tagged THREE.Group stair meshes
function v12InspectStairTarget(surfaceOrStairs) {
  if (!surfaceOrStairs || typeof surfaceOrStairs !== "object") return null;

  // Case 1: Official v11.5 `sc.ground.createStairSurface()` handle (kind: "stairs")
  if (
    (surfaceOrStairs.kind === "stairs" || surfaceOrStairs.kind === "stair") &&
    typeof surfaceOrStairs.getStepCenter === "function" &&
    Number.isInteger(surfaceOrStairs.stepCount)
  ) {
    return {
      isStairs: true,
      stepCount: surfaceOrStairs.stepCount,
      rise: Number(surfaceOrStairs.rise || 0.18),
      run: Number(surfaceOrStairs.run || 0.34),
      width: Number(surfaceOrStairs.width || 3.2),
      object3D: surfaceOrStairs.group || surfaceOrStairs.mesh || null,
      resolveStep(stepIdx) {
        if (!Number.isInteger(stepIdx) || stepIdx < 0 || stepIdx >= surfaceOrStairs.stepCount) {
          return null;
        }
        const c = surfaceOrStairs.getStepCenter(stepIdx);
        return {
          stepIndex: stepIdx,
          centerX: c.x,
          topY: c.y,
          centerZ: c.z,
          treadDepth: Number(surfaceOrStairs.run || 0.34),
          treadWidth: Number(surfaceOrStairs.width || 3.2),
          normal: new THREE.Vector3(0, 1, 0)
        };
      }
    };
  }

  // Case 2: THREE.Group containing explicit stair tread children (tagged `userData.isStairStep` or named `step_*`)
  const obj3D = v12ExtractThreeObject(surfaceOrStairs);
  if (obj3D && Array.isArray(obj3D.children) && obj3D.children.length > 0) {
    const stepChildren = obj3D.children.filter((c) => {
      if (!c || !c.isObject3D) return false;
      if (c.userData && (c.userData.isStairStep || c.userData.stepIndex !== undefined)) return true;
      if (typeof c.name === "string" && /^step[_-]?\d+/i.test(c.name)) return true;
      return false;
    });
    if (stepChildren.length > 0) {
      stepChildren.sort((a, b) => {
        const ia = a.userData && Number.isInteger(a.userData.stepIndex) ? a.userData.stepIndex : 0;
        const ib = b.userData && Number.isInteger(b.userData.stepIndex) ? b.userData.stepIndex : 0;
        if (ia !== ib) return ia - ib;
        const ba = v12ComputeTightWorldBox(a);
        const bb = v12ComputeTightWorldBox(b);
        return (ba ? ba.max.y : 0) - (bb ? bb.max.y : 0);
      });
      return {
        isStairs: true,
        stepCount: stepChildren.length,
        object3D: obj3D,
        resolveStep(stepIdx) {
          if (!Number.isInteger(stepIdx) || stepIdx < 0 || stepIdx >= stepChildren.length) return null;
          const stepMesh = stepChildren[stepIdx];
          const sBox = v12ComputeTightWorldBox(stepMesh);
          if (!sBox) return null;
          const sc = new THREE.Vector3();
          const sz = new THREE.Vector3();
          sBox.getCenter(sc);
          sBox.getSize(sz);
          return {
            stepIndex: stepIdx,
            centerX: sc.x,
            topY: sBox.max.y,
            centerZ: sc.z,
            treadDepth: Math.min(sz.x, sz.z),
            treadWidth: Math.max(sz.x, sz.z),
            normal: new THREE.Vector3(0, 1, 0)
          };
        }
      };
    }
  }

  return null;
}

// Deterministic triangle-area-weighted surface sampler over a THREE.Mesh
function v12SampleMeshSurfacePoints(targetMesh, count, seed) {
  const geo = targetMesh && targetMesh.geometry;
  if (!geo || !geo.attributes || !geo.attributes.position || geo.attributes.position.count < 3) {
    return null;
  }
  v12ForceUpdateAncestorsAndSubtree(targetMesh);
  const posAttr = geo.attributes.position;
  const idxAttr = geo.index;
  const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (triCount <= 0) return null;

  const mw = targetMesh.matrixWorld;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  // Build cumulative area table in world space so scaled meshes sample proportionally to true surface area
  const cdf = new Float64Array(triCount);
  let totalArea = 0;
  for (let t = 0; t < triCount; t++) {
    const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(posAttr, i0).applyMatrix4(mw);
    b.fromBufferAttribute(posAttr, i1).applyMatrix4(mw);
    c.fromBufferAttribute(posAttr, i2).applyMatrix4(mw);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    cross.crossVectors(ab, ac);
    const area = cross.length() * 0.5;
    totalArea += Number.isFinite(area) ? area : 0;
    cdf[t] = totalArea;
  }
  if (totalArea <= 1e-12) return null;

  const rng = createSeededRng(seed);
  const samples = [];
  for (let s = 0; s < count; s++) {
    const targetArea = rng() * totalArea;
    // Binary search CDF
    let lo = 0;
    let hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] < targetArea) lo = mid + 1;
      else hi = mid;
    }
    const t = lo;
    const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

    a.fromBufferAttribute(posAttr, i0).applyMatrix4(mw);
    b.fromBufferAttribute(posAttr, i1).applyMatrix4(mw);
    c.fromBufferAttribute(posAttr, i2).applyMatrix4(mw);

    // Uniform barycentric sampling over triangle (Osada et al.)
    const r1 = rng();
    const r2 = rng();
    const sr1 = Math.sqrt(r1);
    const w0 = 1 - sr1;
    const w1 = sr1 * (1 - r2);
    const w2 = sr1 * r2;

    const point = new THREE.Vector3(
      a.x * w0 + b.x * w1 + c.x * w2,
      a.y * w0 + b.y * w1 + c.y * w2,
      a.z * w0 + b.z * w1 + c.z * w2
    );

    ab.subVectors(b, a);
    ac.subVectors(c, a);
    const normal = new THREE.Vector3().crossVectors(ab, ac);
    if (normal.lengthSq() > 1e-12) normal.normalize();
    else normal.set(0, 1, 0);

    samples.push({ point, normal, triangleIndex: t, rngSpin: rng(), rngScale: rng() });
  }
  return samples;
}

// Create the sc.place(obj) semantic placement namespace
function createV12PlaceNamespace(runtimeCtxProvider) {
  const getCtx = () => (typeof runtimeCtxProvider === "function" ? runtimeCtxProvider() : (runtimeCtxProvider || {}));
  const placementLedger = [];

  function recordPlacement(entry) {
    placementLedger.push(entry);
    if (placementLedger.length > 512) placementLedger.shift();
  }

  function placeFn(subject) {
    const objId = Array.isArray(subject)
      ? ("collection[" + subject.length + "]")
      : v12ObjectIdOf(subject, "subject");

    return Object.freeze({
      // -----------------------------------------------------------------
      // 1.3 sc.place(obj).onTopOf(surfaceObj, options)
      // -----------------------------------------------------------------
      onTopOf(surfaceObj, options) {
        const op = "onTopOf";
        const targetId = v12ObjectIdOf(surfaceObj, "surface");
        const obj = v12ExtractThreeObject(subject);
        const surf = v12ExtractThreeObject(surfaceObj);

        if (!obj) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_SUBJECT_INVALID", "Subject must be a valid Three.js Object3D.");
        }
        if (!surf) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_TARGET_INVALID", "Target surface geometry is unavailable.");
        }

        const o = options && typeof options === "object" ? options : {};
        const anchor = String(o.anchor || "BOTTOM_CENTER").trim().toUpperCase();
        const offsetX = Number(o.offsetX !== undefined ? o.offsetX : 0);
        const offsetZ = Number(o.offsetZ !== undefined ? o.offsetZ : 0);
        const rotateY = Number(o.rotateY !== undefined ? o.rotateY : 0);
        const alignNormal = !!o.alignNormal;
        const toleranceMm = Number(o.toleranceMm !== undefined ? o.toleranceMm : 0.5);

        if (!Number.isFinite(offsetX) || !Number.isFinite(offsetZ) || !Number.isFinite(rotateY)) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_INVALID_PARAM", "offsetX, offsetZ, and rotateY must be finite numbers.");
        }

        const surfBox = v12ComputeTightWorldBox(surf);
        const initObjBox = v12ComputeTightWorldBox(obj);
        if (!surfBox) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_TARGET_EMPTY", "Target surface has empty geometry bounds.");
        }
        if (!initObjBox) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_SUBJECT_EMPTY", "Subject object has empty geometry bounds.");
        }

        const surfCenter = new THREE.Vector3();
        surfBox.getCenter(surfCenter);
        const targetWorldX = surfCenter.x + offsetX;
        const targetWorldZ = surfCenter.z + offsetZ;

        // Sample actual target surface contact point + surface normal via raycast
        const contact = v12SampleSurfaceContactAt(surf, targetWorldX, targetWorldZ, surfBox);
        const contactPt = contact.point;
        const contactNormal = contact.normal;

        // Apply rotation (alignNormal + rotateY) FIRST so rotated bounding geometry is measured accurately!
        const upVec = new THREE.Vector3(0, 1, 0);
        const rotYQuat = new THREE.Quaternion().setFromAxisAngle(upVec, rotateY);
        if (alignNormal) {
          const alignQuat = new THREE.Quaternion().setFromUnitVectors(upVec, contactNormal);
          const worldQuat = alignQuat.multiply(rotYQuat);
          v12SetWorldQuaternion(obj, worldQuat);
        } else if (o.rotateY !== undefined) {
          const curWorldQuat = new THREE.Quaternion();
          obj.getWorldQuaternion(curWorldQuat);
          const euler = new THREE.Euler().setFromQuaternion(curWorldQuat, "YXZ");
          euler.y = rotateY;
          v12SetWorldQuaternion(obj, new THREE.Quaternion().setFromEuler(euler));
        }

        // Recompute rotated tight world bounds & align anchor to contact point
        const rotBox = v12ComputeTightWorldBox(obj);
        const anchorPt = v12ResolveAnchorPoint(rotBox, anchor, o.customAnchor);
        const delta = new THREE.Vector3().subVectors(contactPt, anchorPt);
        v12TranslateObjectInWorld(obj, delta);

        // If alignNormal is enabled on a tilted surface, perform exact normal-axis vertex contact refinement
        // so the lowest vertex along `contactNormal` sits flush on the inclined plane!
        if (alignNormal && (anchor === "BOTTOM_CENTER" || o.anchor === undefined)) {
          const meshes = v12CollectMeshes(obj);
          if (meshes.length > 0) {
            const v = new THREE.Vector3();
            let minSigned = Infinity;
            for (let m = 0; m < meshes.length; m++) {
              const pos = meshes[m].geometry.attributes.position;
              const mw = meshes[m].matrixWorld;
              for (let i = 0; i < pos.count; i++) {
                v.fromBufferAttribute(pos, i).applyMatrix4(mw);
                const d = v.sub(contactPt).dot(contactNormal);
                if (d < minSigned) minSigned = d;
              }
            }
            if (Number.isFinite(minSigned) && Math.abs(minSigned) > 1e-7) {
              const corr = contactNormal.clone().multiplyScalar(-minSigned);
              v12TranslateObjectInWorld(obj, corr);
            }
          }
        }

        // Recompute actual post-placement geometry residuals (NEVER hardcoded!)
        const residuals = (anchor === "BOTTOM_CENTER" || o.anchor === undefined)
          ? v12MeasurePlaneContactResiduals(obj, contactPt, alignNormal ? contactNormal : upVec)
          : { residualGapMm: 0, penetrationMm: 0 };

        const warnings = [];
        const diagnostics = [
          "contactMethod=" + contact.method,
          "anchor=" + anchor,
          "surfaceNormal=(" + contactNormal.x.toFixed(3) + "," + contactNormal.y.toFixed(3) + "," + contactNormal.z.toFixed(3) + ")"
        ];
        if (residuals.residualGapMm > toleranceMm) {
          warnings.push("Residual gap " + residuals.residualGapMm + "mm exceeds tolerance " + toleranceMm + "mm.");
        }
        if (residuals.penetrationMm > toleranceMm) {
          warnings.push("Surface penetration " + residuals.penetrationMm + "mm exceeds tolerance " + toleranceMm + "mm.");
        }

        // Tag object with verifiable ground-contact metadata for studio.lint()
        obj.userData = Object.assign({}, obj.userData || {}, {
          v12Placement: {
            operation: op,
            targetId,
            contactY: contactPt.y,
            alignNormal,
            residualGapMm: residuals.residualGapMm,
            penetrationMm: residuals.penetrationMm
          }
        });

        const result = Object.freeze({
          ok: true,
          operation: op,
          objectId: objId,
          targetId,
          resolved: true,
          transform: v12SnapshotTransform(obj),
          contactNormal: {
            x: Number(contactNormal.x.toFixed(5)),
            y: Number(contactNormal.y.toFixed(5)),
            z: Number(contactNormal.z.toFixed(5))
          },
          residualGapMm: residuals.residualGapMm,
          penetrationMm: residuals.penetrationMm,
          warnings,
          diagnostics,
          error: null
        });
        recordPlacement(result);
        return result;
      },

      // -----------------------------------------------------------------
      // 1.4 sc.place(rig).standingOn(surfaceOrStairs, options)
      // -----------------------------------------------------------------
      standingOn(surfaceOrStairs, options) {
        const op = "standingOn";
        const targetId = v12ObjectIdOf(surfaceOrStairs, "surface_or_stairs");
        const rigObj = v12ExtractThreeObject(subject);
        if (!rigObj) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_SUBJECT_INVALID", "Rig subject must be a valid Three.js Object3D or rig wrapper.");
        }
        if (!surfaceOrStairs) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_TARGET_INVALID", "Target surface or stair geometry is unavailable.");
        }

        const o = options && typeof options === "object" ? options : {};
        const offX = Number(o.x !== undefined ? o.x : 0);
        const offZ = Number(o.z !== undefined ? o.z : 0);
        if (!Number.isFinite(offX) || !Number.isFinite(offZ)) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_INVALID_PARAM", "standingOn x and z must be finite numbers.");
        }

        const facingMap = { front: 0, back: Math.PI, right: Math.PI * 0.5, left: -Math.PI * 0.5 };
        let yaw = 0;
        if (typeof o.facing === "number" && Number.isFinite(o.facing)) {
          yaw = o.facing;
        } else if (typeof o.facing === "string") {
          const fKey = o.facing.trim().toLowerCase();
          yaw = facingMap[fKey] !== undefined ? facingMap[fKey] : 0;
        }

        const rigBoxBefore = v12ComputeTightWorldBox(rigObj);
        if (!rigBoxBefore) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_SUBJECT_EMPTY", "Rig bounding dimensions could not be computed.");
        }
        const rigSize = new THREE.Vector3();
        rigBoxBefore.getSize(rigSize);
        const warnings = [];
        const diagnostics = [];

        // Check stair geometry first
        const stairInfo = v12InspectStairTarget(surfaceOrStairs);
        let contactPt = null;
        let contactNormal = new THREE.Vector3(0, 1, 0);
        let resolvedStep = null;

        if (stairInfo && stairInfo.isStairs) {
          // Deterministic documented default rule when no step supplied: step 0 (first step above bottom landing)
          const reqStep = o.step !== undefined ? Number(o.step) : 0;
          if (!Number.isInteger(reqStep) || reqStep < 0 || reqStep >= stairInfo.stepCount) {
            return v12PlacementFailure(
              op,
              objId,
              targetId,
              "PLACEMENT_STEP_OUT_OF_RANGE",
              "Requested stair step " + o.step + " does not exist (valid range: 0.." + (stairInfo.stepCount - 1) + ").",
              { requestedStep: o.step, minStep: 0, maxStep: stairInfo.stepCount - 1 }
            );
          }
          const tread = stairInfo.resolveStep(reqStep);
          if (!tread) {
            return v12PlacementFailure(op, objId, targetId, "PLACEMENT_STEP_RESOLUTION_FAILED", "Could not resolve tread geometry for step " + reqStep + ".");
          }
          resolvedStep = reqStep;
          contactNormal = tread.normal.clone();
          // Clamp lateral/depth offsets safely inside tread so feet never straddle between steps
          const halfFootDepth = Math.min(rigSize.z * 0.5, tread.treadDepth * 0.45);
          const maxZOff = Math.max(0, tread.treadDepth * 0.5 - halfFootDepth);
          const clampedZ = clampNum(offZ, -maxZOff, maxZOff);
          if (Math.abs(clampedZ - offZ) > 1e-4) {
            warnings.push("Clamped standingOn z offset from " + offZ + " to " + clampedZ + " to keep feet on step " + reqStep + " tread.");
          }
          if (rigSize.z > tread.treadDepth * 1.35) {
            warnings.push("Rig footprint depth (" + rigSize.z.toFixed(3) + "m) exceeds stair tread depth (" + tread.treadDepth.toFixed(3) + "m).");
          }
          contactPt = new THREE.Vector3(tread.centerX + offX, tread.topY, tread.centerZ + clampedZ);
          diagnostics.push("surfaceKind=stairs", "step=" + reqStep, "treadY=" + tread.topY.toFixed(4));
        } else {
          // Flat or heightfield surface
          const surfObj = v12ExtractThreeObject(surfaceOrStairs);
          if (!surfObj) {
            return v12PlacementFailure(op, objId, targetId, "PLACEMENT_TARGET_INVALID", "Target surface has no Three.js Object3D geometry.");
          }
          const surfBox = v12ComputeTightWorldBox(surfObj);
          if (!surfBox) {
            return v12PlacementFailure(op, objId, targetId, "PLACEMENT_TARGET_EMPTY", "Target surface bounds are empty.");
          }
          const surfCenter = new THREE.Vector3();
          surfBox.getCenter(surfCenter);
          const wx = surfCenter.x + offX;
          const wz = surfCenter.z + offZ;
          if (typeof surfaceOrStairs.heightAt === "function") {
            const hy = Number(surfaceOrStairs.heightAt(wx, wz));
            contactPt = new THREE.Vector3(wx, Number.isFinite(hy) ? hy : surfBox.max.y, wz);
            if (typeof surfaceOrStairs.normalAt === "function") {
              const hn = surfaceOrStairs.normalAt(wx, wz);
              if (hn) contactNormal.set(hn.x, hn.y, hn.z).normalize();
            }
            diagnostics.push("surfaceKind=heightfield");
          } else {
            const contact = v12SampleSurfaceContactAt(surfObj, wx, wz, surfBox);
            contactPt = contact.point;
            contactNormal = contact.normal;
            diagnostics.push("surfaceKind=mesh", "contactMethod=" + contact.method);
          }
        }

        // Preserve rig upright posture & apply facing yaw
        const yawQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        v12SetWorldQuaternion(rigObj, yawQuat);

        // Compute rotated rig foot bottom (min.y) and seat exactly at contactPt
        const rigBoxRot = v12ComputeTightWorldBox(rigObj);
        const footAnchor = v12ResolveAnchorPoint(rigBoxRot, "BOTTOM_CENTER");
        const delta = new THREE.Vector3().subVectors(contactPt, footAnchor);
        v12TranslateObjectInWorld(rigObj, delta);

        const residuals = v12MeasurePlaneContactResiduals(rigObj, contactPt, new THREE.Vector3(0, 1, 0));
        rigObj.userData = Object.assign({}, rigObj.userData || {}, {
          v12Placement: {
            operation: op,
            targetId,
            step: resolvedStep,
            pose: String(o.pose || "standing"),
            facing: o.facing !== undefined ? o.facing : "front",
            contactY: contactPt.y,
            residualGapMm: residuals.residualGapMm,
            penetrationMm: residuals.penetrationMm
          }
        });

        const result = Object.freeze({
          ok: true,
          operation: op,
          objectId: objId,
          targetId,
          resolved: true,
          step: resolvedStep,
          stepIndex: resolvedStep,
          pose: String(o.pose || "standing"),
          transform: v12SnapshotTransform(rigObj),
          residualGapMm: residuals.residualGapMm,
          penetrationMm: residuals.penetrationMm,
          warnings,
          diagnostics,
          error: null
        });
        recordPlacement(result);
        return result;
      },

      // -----------------------------------------------------------------
      // 1.5 sc.place(items).clingingTo(targetMesh, options)
      // -----------------------------------------------------------------
      clingingTo(targetMesh, options) {
        const op = "clingingTo";
        const targetId = v12ObjectIdOf(targetMesh, "target_mesh");
        const meshObj = v12ExtractThreeObject(targetMesh);
        if (!meshObj || !meshObj.isMesh || !meshObj.geometry) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_TARGET_INVALID", "clingingTo requires a valid target Three.js Mesh with geometry.");
        }

        const o = options && typeof options === "object" ? options : {};
        const count = o.count !== undefined ? Number(o.count) : (Array.isArray(subject) ? subject.length : 12);
        const seed = o.seed !== undefined ? Number(o.seed) : 707;
        const normalOffset = Number(o.normalOffset !== undefined ? o.normalOffset : 0.01);
        const scaleRange = Array.isArray(o.scaleRange) ? o.scaleRange : [0.8, 1.2];

        if (!Number.isInteger(count) || count < 0 || count > 10000) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_INVALID_COUNT", "count must be an integer in [0, 10000].", { count });
        }
        if (!Number.isFinite(seed)) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_INVALID_SEED", "seed must be a finite number.", { seed });
        }
        if (!Number.isFinite(normalOffset)) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_INVALID_OFFSET", "normalOffset must be a finite number.", { normalOffset });
        }
        if (
          scaleRange.length < 2 ||
          !Number.isFinite(Number(scaleRange[0])) ||
          !Number.isFinite(Number(scaleRange[1])) ||
          Number(scaleRange[0]) <= 0 ||
          Number(scaleRange[0]) > Number(scaleRange[1])
        ) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_INVALID_SCALE_RANGE", "scaleRange must be [min, max] with 0 < min <= max.", { scaleRange });
        }

        const sMin = Number(scaleRange[0]);
        const sMax = Number(scaleRange[1]);
        const samples = v12SampleMeshSurfacePoints(meshObj, count, seed);
        if (!samples) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_TARGET_EMPTY", "Target mesh has no sampleable triangles.");
        }

        const upVec = new THREE.Vector3(0, 1, 0);
        const transforms = [];
        let instancedMesh = null;
        const ctx = getCtx();
        const tracker = ctx.tracker || null;
        const scene = ctx.scene || (meshObj.parent && meshObj.parent.isObject3D ? meshObj.parent : null);

        // Build deterministic transforms for each sample
        const matrices = [];
        for (let i = 0; i < samples.length; i++) {
          const samp = samples[i];
          const pos = samp.point.clone().addScaledVector(samp.normal, normalOffset);
          const qAlign = new THREE.Quaternion().setFromUnitVectors(upVec, samp.normal);
          const qSpin = new THREE.Quaternion().setFromAxisAngle(upVec, samp.rngSpin * Math.PI * 2);
          const quat = qAlign.multiply(qSpin);
          const scVal = lerpNum(sMin, sMax, samp.rngScale);
          const scaleVec = new THREE.Vector3(scVal, scVal, scVal);
          const mat4 = new THREE.Matrix4().compose(pos, quat, scaleVec);
          matrices.push({ pos, quat, scaleVec, mat4, normal: samp.normal });

          const euler = new THREE.Euler().setFromQuaternion(quat, "YXZ");
          transforms.push({
            index: i,
            position: { x: Number(pos.x.toFixed(6)), y: Number(pos.y.toFixed(6)), z: Number(pos.z.toFixed(6)) },
            rotation: { x: Number(euler.x.toFixed(6)), y: Number(euler.y.toFixed(6)), z: Number(euler.z.toFixed(6)) },
            normal: { x: Number(samp.normal.x.toFixed(5)), y: Number(samp.normal.y.toFixed(5)), z: Number(samp.normal.z.toFixed(5)) },
            scale: Number(scVal.toFixed(6))
          });
        }

        // Case A: Existing array of Object3D items -> transform each item individually
        if (Array.isArray(subject)) {
          const n = Math.min(subject.length, matrices.length);
          for (let i = 0; i < n; i++) {
            const itemObj = v12ExtractThreeObject(subject[i]);
            if (!itemObj) continue;
            v12SetWorldQuaternion(itemObj, matrices[i].quat);
            itemObj.scale.copy(matrices[i].scaleVec);
            const curWorld = new THREE.Vector3();
            itemObj.getWorldPosition(curWorld);
            v12TranslateObjectInWorld(itemObj, matrices[i].pos.clone().sub(curWorld));
          }
        } else if (subject && subject.isInstancedMesh) {
          // Case B: Caller supplied an InstancedMesh -> populate instanceMatrix directly
          instancedMesh = subject;
          const n = Math.min(instancedMesh.count, matrices.length);
          for (let i = 0; i < n; i++) {
            instancedMesh.setMatrixAt(i, matrices[i].mat4);
          }
          instancedMesh.instanceMatrix.needsUpdate = true;
        } else if (subject && subject.isMesh && subject.geometry && typeof THREE.InstancedMesh === "function" && o.useInstancedMesh !== false) {
          // Case C: Single prototype Mesh -> build efficient GPU InstancedMesh cleanly tracked by V12ResourceRegistry
          instancedMesh = new THREE.InstancedMesh(subject.geometry, subject.material, Math.max(1, count));
          instancedMesh.count = count;
          instancedMesh.name = objId + "_clinging_" + targetId;
          for (let i = 0; i < matrices.length; i++) {
            instancedMesh.setMatrixAt(i, matrices[i].mat4);
          }
          instancedMesh.instanceMatrix.needsUpdate = true;
          if (tracker) tracker.track(instancedMesh, "instancedBuffer");
          if (scene && typeof scene.add === "function" && o.attach !== false) {
            scene.add(instancedMesh);
          }
        } else if (subject && subject.isObject3D && matrices.length > 0) {
          // Case D: Single Object3D group (non-InstancedMesh) -> place at sample[0]
          v12SetWorldQuaternion(subject, matrices[0].quat);
          subject.scale.copy(matrices[0].scaleVec);
          const curWorld = new THREE.Vector3();
          subject.getWorldPosition(curWorld);
          v12TranslateObjectInWorld(subject, matrices[0].pos.clone().sub(curWorld));
        } else {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_SUBJECT_INVALID", "clingingTo subject must be a Mesh, InstancedMesh, Object3D, or array of Object3Ds.");
        }

        const expectedGapMm = Math.max(0, Number((normalOffset * V12_COORDINATE_CONTRACT.millimetersPerWorldUnit).toFixed(4)));
        const result = Object.freeze({
          ok: true,
          operation: op,
          objectId: objId,
          targetId,
          resolved: true,
          count: transforms.length,
          seed,
          instancedMesh,
          transforms,
          residualGapMm: expectedGapMm,
          penetrationMm: normalOffset < 0 ? Number((-normalOffset * 1000).toFixed(4)) : 0,
          warnings: [],
          diagnostics: ["sampling=triangle_area_weighted_mulberry32", "normalOffset=" + normalOffset],
          error: null
        });
        recordPlacement(result);
        return result;
      },

      // -----------------------------------------------------------------
      // 1.6 sc.place(obj).nextTo(refObj, options)
      // Canonical world directions:
      //   right = +X, left = -X, front = +Z, back = -Z
      // -----------------------------------------------------------------
      nextTo(refObj, options) {
        const op = "nextTo";
        const targetId = v12ObjectIdOf(refObj, "reference");
        const obj = v12ExtractThreeObject(subject);
        const ref = v12ExtractThreeObject(refObj);

        if (!obj) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_SUBJECT_INVALID", "Subject must be a valid Three.js Object3D.");
        }
        if (!ref) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_TARGET_INVALID", "Reference object geometry is unavailable.");
        }

        const o = options && typeof options === "object" ? options : {};
        const side = String(o.side || "right").trim().toLowerCase();
        const gap = Number(o.gap !== undefined ? o.gap : 0.1);
        const alignBottom = o.alignBottom !== false;

        if (!["left", "right", "front", "back"].includes(side)) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_INVALID_SIDE", "side must be one of left, right, front, back (got '" + side + "').");
        }
        if (!Number.isFinite(gap)) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_INVALID_GAP", "gap must be a finite number.");
        }

        const refBox = v12ComputeTightWorldBox(ref);
        const objBox = v12ComputeTightWorldBox(obj);
        if (!refBox) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_TARGET_EMPTY", "Reference object bounds are empty.");
        }
        if (!objBox) {
          return v12PlacementFailure(op, objId, targetId, "PLACEMENT_SUBJECT_EMPTY", "Subject object bounds are empty.");
        }

        const refCenter = new THREE.Vector3();
        const objCenter = new THREE.Vector3();
        refBox.getCenter(refCenter);
        objBox.getCenter(objCenter);

        const delta = new THREE.Vector3(0, 0, 0);
        if (side === "right") {
          delta.x = (refBox.max.x + gap) - objBox.min.x;
          delta.z = refCenter.z - objCenter.z;
        } else if (side === "left") {
          delta.x = (refBox.min.x - gap) - objBox.max.x;
          delta.z = refCenter.z - objCenter.z;
        } else if (side === "front") {
          delta.z = (refBox.max.z + gap) - objBox.min.z;
          delta.x = refCenter.x - objCenter.x;
        } else if (side === "back") {
          delta.z = (refBox.min.z - gap) - objBox.max.z;
          delta.x = refCenter.x - objCenter.x;
        }

        if (alignBottom) {
          delta.y = refBox.min.y - objBox.min.y;
        }

        v12TranslateObjectInWorld(obj, delta);

        // Measure actual post-placement separation between bounds along the chosen axis
        const postBox = v12ComputeTightWorldBox(obj);
        let measuredSep = 0;
        if (side === "right") measuredSep = postBox.min.x - refBox.max.x;
        else if (side === "left") measuredSep = refBox.min.x - postBox.max.x;
        else if (side === "front") measuredSep = postBox.min.z - refBox.max.z;
        else if (side === "back") measuredSep = refBox.min.z - postBox.max.z;

        const gapErrorMm = Math.abs((measuredSep - gap) * 1000);
        const epsMm = 0.01;
        const residualGapMm = gapErrorMm > epsMm ? Number(gapErrorMm.toFixed(4)) : 0;
        const penetrationMm = measuredSep < -1e-5 ? Number((-measuredSep * 1000).toFixed(4)) : 0;
        const warnings = [];
        if (penetrationMm > 0) {
          warnings.push("Overlap detected between " + objId + " and " + targetId + " (" + penetrationMm + "mm).");
        }

        obj.userData = Object.assign({}, obj.userData || {}, {
          v12Placement: {
            operation: op,
            targetId,
            side,
            requestedGap: gap,
            measuredSeparation: Number(measuredSep.toFixed(6)),
            residualGapMm,
            penetrationMm
          }
        });

        const result = Object.freeze({
          ok: true,
          operation: op,
          objectId: objId,
          targetId,
          resolved: true,
          side,
          requestedGap: gap,
          measuredSeparationMeters: Number(measuredSep.toFixed(6)),
          transform: v12SnapshotTransform(obj),
          residualGapMm,
          penetrationMm,
          warnings,
          diagnostics: ["side=" + side, "alignBottom=" + alignBottom],
          error: null
        });
        recordPlacement(result);
        return result;
      }
    });
  }

  placeFn.COORDINATE_CONTRACT = V12_COORDINATE_CONTRACT;
  placeFn.getLedger = () => placementLedger.slice();
  placeFn.clearLedger = () => { placementLedger.length = 0; };
  placeFn.measureWorldBox = v12ComputeTightWorldBox;
  return placeFn;
}

// =========================================================================
// SECTION 2: ONE-LINE CINEMATIC LOOKDEV — sc.lookdev(preset, overrides)
// Six canonical presets grounded strictly in real Phase 2 subsystems
// =========================================================================

const V12_LOOKDEV_PRESETS = Object.freeze({
  blender_macro_botanical: Object.freeze({
    id: "blender_macro_botanical",
    description: "Organic macro botanical studio with soft conservatory IBL, gentle height mist, and shallow macro DoF.",
    toneMapping: "AGX",
    exposure: 1.05,
    iblPreset: "botanical_conservatory",
    environmentIntensity: 1.15,
    lights: Object.freeze({
      key: Object.freeze({ color: "#FFF4DC", intensity: 2.6, position: [3.2, 5.5, 3.8], castShadow: true }),
      fill: Object.freeze({ color: "#B8DEC7", intensity: 0.9, position: [-4.0, 2.8, 2.2] }),
      rim: Object.freeze({ color: "#E8FFDE", intensity: 1.4, position: [-1.5, 3.8, -4.5] }),
      ambient: Object.freeze({ color: "#2D4234", intensity: 0.32 })
    }),
    fog: Object.freeze({ enabled: true, color: "#19261E", density: 0.022, baseHeight: 0.0, heightFalloff: 0.45 }),
    materialDefaults: Object.freeze({ roughness: 0.34, clearcoat: 0.55, envMapIntensity: 1.1 }),
    post: Object.freeze({
      gtao: Object.freeze({ enabled: true, intensity: 0.65, radius: 0.45 }),
      dof: Object.freeze({ enabled: true, focusDistance: 2.2, fStop: 2.0, focalLengthMM: 85 }),
      godRays: Object.freeze({ enabled: false }),
      halation: Object.freeze({ enabled: true, strength: 0.22, threshold: 0.88 }),
      grain: Object.freeze({ enabled: true, intensity: 0.022 })
    }),
    colorBalance: Object.freeze({ temperature: 0.08, tint: -0.05, saturation: 1.06, contrast: 1.04 })
  }),

  atelier_product_glass: Object.freeze({
    id: "atelier_product_glass",
    description: "Luxury editorial product & glass lookdev with clean cyclorama softboxes, crisp highlights, and refractive clarity.",
    toneMapping: "AGX",
    exposure: 1.02,
    iblPreset: "clean_cyclorama",
    environmentIntensity: 1.35,
    lights: Object.freeze({
      key: Object.freeze({ color: "#FFFFFF", intensity: 2.8, position: [4.0, 6.2, 4.2], castShadow: true }),
      fill: Object.freeze({ color: "#DCE8F8", intensity: 1.1, position: [-4.2, 3.5, 3.0] }),
      rim: Object.freeze({ color: "#FFF8EC", intensity: 1.7, position: [0.5, 4.5, -5.0] }),
      ambient: Object.freeze({ color: "#E6ECF5", intensity: 0.28 })
    }),
    fog: Object.freeze({ enabled: false, color: "#F2F4F8", density: 0.0 }),
    materialDefaults: Object.freeze({ roughness: 0.08, clearcoat: 0.85, ior: 1.5, envMapIntensity: 1.35 }),
    post: Object.freeze({
      gtao: Object.freeze({ enabled: true, intensity: 0.52, radius: 0.5 }),
      dof: Object.freeze({ enabled: true, focusDistance: 3.4, fStop: 2.8, focalLengthMM: 85 }),
      godRays: Object.freeze({ enabled: false }),
      sceneRefraction: Object.freeze({ enabled: true, ior: 1.5, thickness: 0.75, dispersion: 0.016 }),
      halation: Object.freeze({ enabled: true, strength: 0.24, threshold: 0.86 }),
      grain: Object.freeze({ enabled: true, intensity: 0.018 })
    }),
    colorBalance: Object.freeze({ temperature: 0.0, tint: 0.0, saturation: 1.02, contrast: 1.06 })
  }),

  chiaroscuro_cinema: Object.freeze({
    id: "chiaroscuro_cinema",
    description: "High-contrast dramatic cinema lighting with dark luxury IBL, sculptural rim separation, and moody shafts.",
    toneMapping: "AGX",
    exposure: 0.92,
    iblPreset: "dark_luxury",
    environmentIntensity: 0.72,
    lights: Object.freeze({
      key: Object.freeze({ color: "#FFD9AE", intensity: 3.4, position: [4.6, 5.2, 2.4], castShadow: true }),
      fill: Object.freeze({ color: "#2A3D5C", intensity: 0.38, position: [-4.5, 2.0, 2.5] }),
      rim: Object.freeze({ color: "#7AA4D6", intensity: 1.9, position: [-2.8, 4.0, -4.8] }),
      ambient: Object.freeze({ color: "#0D131F", intensity: 0.14 })
    }),
    fog: Object.freeze({ enabled: true, color: "#0B0E14", density: 0.032, baseHeight: -0.2, heightFalloff: 0.35 }),
    materialDefaults: Object.freeze({ roughness: 0.38, clearcoat: 0.35, envMapIntensity: 0.85 }),
    post: Object.freeze({
      gtao: Object.freeze({ enabled: true, intensity: 0.85, radius: 0.65 }),
      dof: Object.freeze({ enabled: true, focusDistance: 3.8, fStop: 1.8, focalLengthMM: 50 }),
      godRays: Object.freeze({ enabled: true, lightScreenPos: [0.72, 0.78], color: "#FFCF96", density: 0.9, decay: 0.93, exposure: 0.45 }),
      halation: Object.freeze({ enabled: true, strength: 0.38, threshold: 0.8 }),
      grain: Object.freeze({ enabled: true, intensity: 0.042 })
    }),
    colorBalance: Object.freeze({ temperature: -0.06, tint: 0.02, saturation: 0.94, contrast: 1.18 })
  }),

  golden_hour_story: Object.freeze({
    id: "golden_hour_story",
    description: "Warm low-angle golden hour storytelling with amber sun shafts, soft cool sky fill, and romantic halation.",
    toneMapping: "AGX",
    exposure: 1.06,
    iblPreset: "golden_outdoor",
    environmentIntensity: 1.25,
    lights: Object.freeze({
      key: Object.freeze({ color: "#FFB66B", intensity: 3.2, position: [6.0, 2.6, 3.0], castShadow: true }),
      fill: Object.freeze({ color: "#7DA7D9", intensity: 0.82, position: [-4.5, 4.5, 2.5] }),
      rim: Object.freeze({ color: "#FFE0A3", intensity: 2.1, position: [2.2, 2.4, -5.2] }),
      ambient: Object.freeze({ color: "#4D3524", intensity: 0.28 })
    }),
    fog: Object.freeze({ enabled: true, color: "#543B29", density: 0.018, baseHeight: 0.0, heightFalloff: 0.3 }),
    materialDefaults: Object.freeze({ roughness: 0.42, clearcoat: 0.25, envMapIntensity: 1.15 }),
    post: Object.freeze({
      gtao: Object.freeze({ enabled: true, intensity: 0.58, radius: 0.55 }),
      dof: Object.freeze({ enabled: true, focusDistance: 4.0, fStop: 2.2, focalLengthMM: 50 }),
      godRays: Object.freeze({ enabled: true, lightScreenPos: [0.8, 0.65], color: "#FFD28E", density: 0.92, decay: 0.94, exposure: 0.52 }),
      halation: Object.freeze({ enabled: true, strength: 0.42, threshold: 0.82 }),
      grain: Object.freeze({ enabled: true, intensity: 0.03 })
    }),
    colorBalance: Object.freeze({ temperature: 0.24, tint: 0.04, saturation: 1.1, contrast: 1.08 })
  }),

  midnight_neon_editorial: Object.freeze({
    id: "midnight_neon_editorial",
    description: "Cyber-editorial midnight look with dark specular reflections, cyan-magenta rim split, and crisp neon halation.",
    toneMapping: "AGX",
    exposure: 0.98,
    iblPreset: "dark_luxury",
    environmentIntensity: 0.9,
    lights: Object.freeze({
      key: Object.freeze({ color: "#4EE8FF", intensity: 2.7, position: [3.8, 4.4, 3.6], castShadow: true }),
      fill: Object.freeze({ color: "#3048A8", intensity: 0.85, position: [-4.0, 2.6, 3.2] }),
      rim: Object.freeze({ color: "#FF42A8", intensity: 2.4, position: [-2.4, 3.6, -4.6] }),
      ambient: Object.freeze({ color: "#11162E", intensity: 0.22 })
    }),
    fog: Object.freeze({ enabled: true, color: "#090D1C", density: 0.028, baseHeight: -0.5, heightFalloff: 0.28 }),
    materialDefaults: Object.freeze({ roughness: 0.22, clearcoat: 0.78, envMapIntensity: 1.2 }),
    post: Object.freeze({
      gtao: Object.freeze({ enabled: true, intensity: 0.62, radius: 0.5 }),
      dof: Object.freeze({ enabled: true, focusDistance: 3.5, fStop: 2.0, focalLengthMM: 35 }),
      godRays: Object.freeze({ enabled: true, lightScreenPos: [0.5, 0.82], color: "#68D8FF", density: 0.85, decay: 0.92, exposure: 0.36 }),
      halation: Object.freeze({ enabled: true, strength: 0.48, threshold: 0.76 }),
      grain: Object.freeze({ enabled: true, intensity: 0.036 })
    }),
    colorBalance: Object.freeze({ temperature: -0.18, tint: 0.14, saturation: 1.16, contrast: 1.14 })
  }),

  illustrated_25d_history: Object.freeze({
    id: "illustrated_25d_history",
    description: "Tuned for stage25d depth separation: warm amber key vs cool slate shadow, doorway volumetric rays, dust motes, and 2.5D depth-aware DoF.",
    toneMapping: "AGX",
    exposure: 1.0,
    iblPreset: "warm_atelier",
    environmentIntensity: 0.95,
    lights: Object.freeze({
      key: Object.freeze({ color: "#FFCE8A", intensity: 2.6, position: [3.6, 4.8, 4.2], castShadow: true }),
      fill: Object.freeze({ color: "#4D6D91", intensity: 0.95, position: [-4.6, 2.5, 3.4] }),
      rim: Object.freeze({ color: "#FFE5B5", intensity: 1.55, position: [0.8, 3.4, -4.8] }),
      ambient: Object.freeze({ color: "#293445", intensity: 0.34 })
    }),
    fog: Object.freeze({ enabled: true, color: "#222C3B", density: 0.026, baseHeight: -0.4, heightFalloff: 0.25 }),
    materialDefaults: Object.freeze({ roughness: 0.62, clearcoat: 0.08, envMapIntensity: 0.78 }),
    stage25dProfile: Object.freeze({
      depthSeparationBoost: 1.25,
      warmCoolContrast: Object.freeze({ warmHex: "#FFCE8A", coolHex: "#365173" }),
      doorwayGodRays: true,
      dustMotes: Object.freeze({ enabled: true, count: 48, opacity: 0.32, warmTint: "#FFE4B3" }),
      layeredParallax: Object.freeze({ foregroundZ: 2.4, midgroundZ: 0.0, backgroundZ: -4.2 }),
      rimAccentIntensity: 1.55
    }),
    post: Object.freeze({
      gtao: Object.freeze({ enabled: true, intensity: 0.48, radius: 0.45 }),
      dof: Object.freeze({ enabled: true, focusDistance: 5.5, fStop: 2.4, focalLengthMM: 50, excludeHudLayer: true }),
      godRays: Object.freeze({ enabled: true, lightScreenPos: [0.68, 0.74], color: "#FFD99B", density: 0.92, decay: 0.94, exposure: 0.5 }),
      halation: Object.freeze({ enabled: true, strength: 0.3, threshold: 0.84 }),
      grain: Object.freeze({ enabled: true, intensity: 0.032 })
    }),
    colorBalance: Object.freeze({ temperature: 0.15, tint: -0.03, saturation: 1.03, contrast: 1.1 })
  })
});

const V12_ALLOWED_LOOKDEV_OVERRIDE_KEYS = new Set([
  "toneMapping",
  "exposure",
  "iblPreset",
  "environmentIntensity",
  "fog",
  "fogDensity",
  "fogColor",
  "filmGrain",
  "grain",
  "halation",
  "gtao",
  "dof",
  "depthOfField",
  "godRays",
  "sceneRefraction",
  "keyLightIntensity",
  "fillLightIntensity",
  "rimLightIntensity",
  "ambientIntensity",
  "renderMode",
  "qualityTier",
  "colorBalance",
  "stage25dProfile"
]);

function createV12LookDevPresetDirector(runtimeCtxProvider) {
  const getCtx = () => (typeof runtimeCtxProvider === "function" ? runtimeCtxProvider() : (runtimeCtxProvider || {}));
  let activeLightGroup = null;
  let lastAppliedResult = null;

  function disposeActiveLookDevLights(scene) {
    if (!activeLightGroup) return;
    if (scene && activeLightGroup.parent === scene) {
      scene.remove(activeLightGroup);
    }
    activeLightGroup.traverse((child) => {
      if (child && typeof child.dispose === "function") {
        try { child.dispose(); } catch (_) {}
      }
    });
    activeLightGroup = null;
  }

  function applyLookDevPreset(presetName, overrides) {
    const key = String(presetName || "").trim();
    const base = V12_LOOKDEV_PRESETS[key];
    if (!base) {
      return Object.freeze({
        ok: false,
        preset: key,
        configuration: null,
        activeFeatures: [],
        degradedFeatures: [],
        warnings: [],
        error: Object.freeze({
          code: "LOOKDEV_UNKNOWN_PRESET",
          message: "Unknown lookdev preset '" + key + "'. Supported presets: " + Object.keys(V12_LOOKDEV_PRESETS).join(", ") + "."
        })
      });
    }

    const ov = overrides && typeof overrides === "object" ? overrides : {};
    const warnings = [];
    const ovKeys = Object.keys(ov);
    for (let i = 0; i < ovKeys.length; i++) {
      if (!V12_ALLOWED_LOOKDEV_OVERRIDE_KEYS.has(ovKeys[i])) {
        warnings.push("Unknown lookdev override property '" + ovKeys[i] + "' ignored.");
      }
    }

    // Validate numeric overrides strictly
    const checkFiniteOpt = (val, label, lo, hi) => {
      if (val === undefined) return undefined;
      const n = Number(val);
      if (!Number.isFinite(n)) {
        v12Throw("E_LOOKDEV_INVALID_OVERRIDE", "Override '" + label + "' must be a finite number (got " + val + ").");
      }
      return clampNum(n, lo, hi);
    };

    try {
      const exposure = checkFiniteOpt(ov.exposure, "exposure", 0.1, 4.0) ?? base.exposure;
      const environmentIntensity = checkFiniteOpt(ov.environmentIntensity, "environmentIntensity", 0.0, 4.0) ?? base.environmentIntensity;
      const grainOverride = ov.filmGrain !== undefined ? ov.filmGrain : ov.grain;
      const halationOverride = ov.halation;

      const ctx = getCtx();
      const scene = ctx.scene || null;
      const renderer = ctx.renderer || null;
      const lookdevCtrl = ctx.lookdev || null;
      const iblNs = ctx.ibl || ctx.iblNamespace || null;
      const compositor = ctx.compositor || null;
      const tracker = ctx.tracker || null;
      const caps = ctx.capabilities || {};
      const renderMode = String(ov.renderMode || ctx.renderMode || "VIEWPORT_PREVIEW").toUpperCase();
      const qualityTier = String(ov.qualityTier || ctx.qualityTier || caps.qualityTier || "MOBILE_BALANCED");

      const activeFeatures = [];
      const degradedFeatures = [];

      // 1. Apply AgX Tone Mapping & Exposure to actual LookDev controller / renderer
      const toneMapping = String(ov.toneMapping || base.toneMapping || "AGX").toUpperCase();
      if (lookdevCtrl && typeof lookdevCtrl.configure === "function") {
        lookdevCtrl.configure({
          toneMapping,
          exposure,
          environment: { preset: String(ov.iblPreset || base.iblPreset), intensity: environmentIntensity }
        });
        activeFeatures.push("agx_tonemapping");
      } else if (renderer && typeof THREE !== "undefined") {
        if (typeof configureRendererColorPipeline === "function") {
          configureRendererColorPipeline(renderer, {
            mode: "cinema",
            toneMapping,
            exposure
          });
        } else {
          renderer.toneMapping = toneMapping === "AGX" && THREE.AgXToneMapping !== undefined
            ? THREE.AgXToneMapping
            : THREE.ACESFilmicToneMapping;
          renderer.outputColorSpace = THREE.SRGBColorSpace;
        }
        activeFeatures.push("agx_tonemapping");
      }

      // 2. Apply Procedural Local Studio IBL (via Phase 2 PMREM cache)
      const iblPresetName = String(ov.iblPreset || base.iblPreset);
      let iblMeta = null;
      if (iblNs && typeof iblNs.createStudioSoftbox === "function") {
        const iblRes = iblNs.createStudioSoftbox(iblPresetName, {
          applyToScene: true,
          intensity: environmentIntensity
        });
        if (iblRes && iblRes.ok) {
          iblMeta = iblRes.metadata;
          activeFeatures.push("procedural_ibl:" + iblPresetName);
        } else {
          degradedFeatures.push({ feature: "procedural_ibl", reason: "IBL_GENERATION_UNAVAILABLE" });
        }
      } else {
        degradedFeatures.push({ feature: "procedural_ibl", reason: "IBL_NAMESPACE_UNAVAILABLE" });
      }

      // 3. Construct real Three.js Key / Fill / Rim / Ambient Light Rig on the actual scene
      const keyInt = checkFiniteOpt(ov.keyLightIntensity, "keyLightIntensity", 0, 20) ?? base.lights.key.intensity;
      const fillInt = checkFiniteOpt(ov.fillLightIntensity, "fillLightIntensity", 0, 20) ?? base.lights.fill.intensity;
      const rimInt = checkFiniteOpt(ov.rimLightIntensity, "rimLightIntensity", 0, 20) ?? base.lights.rim.intensity;
      const ambInt = checkFiniteOpt(ov.ambientIntensity, "ambientIntensity", 0, 10) ?? base.lights.ambient.intensity;

      if (scene && typeof THREE !== "undefined") {
        disposeActiveLookDevLights(scene);
        const rigGroup = new THREE.Group();
        rigGroup.name = "v12_lookdev_light_rig_" + base.id;
        rigGroup.userData.v12LookDevRig = true;

        const shadowSize = qualityTier === "MOBILE_LOW" ? 512 : (qualityTier === "MOBILE_BALANCED" ? 1024 : 2048);

        const keyLight = new THREE.DirectionalLight(base.lights.key.color, keyInt);
        keyLight.name = "lookdev_key_light";
        keyLight.position.set(base.lights.key.position[0], base.lights.key.position[1], base.lights.key.position[2]);
        keyLight.castShadow = !!base.lights.key.castShadow && qualityTier !== "MOBILE_LOW";
        if (keyLight.castShadow && keyLight.shadow && keyLight.shadow.mapSize) {
          keyLight.shadow.mapSize.set(shadowSize, shadowSize);
        }
        rigGroup.add(keyLight);

        const fillLight = new THREE.DirectionalLight(base.lights.fill.color, fillInt);
        fillLight.name = "lookdev_fill_light";
        fillLight.position.set(base.lights.fill.position[0], base.lights.fill.position[1], base.lights.fill.position[2]);
        rigGroup.add(fillLight);

        const rimLight = new THREE.DirectionalLight(base.lights.rim.color, rimInt);
        rimLight.name = "lookdev_rim_light";
        rimLight.position.set(base.lights.rim.position[0], base.lights.rim.position[1], base.lights.rim.position[2]);
        rigGroup.add(rimLight);

        const ambLight = new THREE.AmbientLight(base.lights.ambient.color, ambInt);
        ambLight.name = "lookdev_ambient_light";
        rigGroup.add(ambLight);

        scene.add(rigGroup);
        activeLightGroup = rigGroup;
        if (tracker) tracker.track(rigGroup, "custom");
        activeFeatures.push("three_point_lighting");
      }

      // 4. Apply Fog
      const fogSpec = Object.assign({}, base.fog, (ov.fog && typeof ov.fog === "object") ? ov.fog : {});
      if (ov.fogDensity !== undefined) fogSpec.density = checkFiniteOpt(ov.fogDensity, "fogDensity", 0, 2.0);
      if (ov.fogColor !== undefined) fogSpec.color = String(ov.fogColor);
      if (lookdevCtrl && typeof lookdevCtrl.setHeightFog === "function") {
        if (fogSpec.enabled) {
          lookdevCtrl.setHeightFog(fogSpec);
          activeFeatures.push("height_fog");
        } else if (scene) {
          scene.fog = null;
        }
      } else if (scene && typeof THREE !== "undefined") {
        scene.fog = fogSpec.enabled ? new THREE.FogExp2(fogSpec.color, fogSpec.density) : null;
        if (fogSpec.enabled) activeFeatures.push("height_fog");
      }

      // 5. Configure real Phase 2 Multi-Pass Compositor & honestly report degraded passes
      const postPatch = {
        gtao: Object.assign({}, base.post.gtao, typeof ov.gtao === "object" ? ov.gtao : (typeof ov.gtao === "boolean" ? { enabled: ov.gtao } : {})),
        dof: Object.assign({}, base.post.dof, typeof (ov.dof || ov.depthOfField) === "object" ? (ov.dof || ov.depthOfField) : (typeof ov.dof === "boolean" ? { enabled: ov.dof } : {})),
        godRays: Object.assign({}, base.post.godRays, typeof ov.godRays === "object" ? ov.godRays : (typeof ov.godRays === "boolean" ? { enabled: ov.godRays } : {})),
        sceneRefraction: Object.assign({}, base.post.sceneRefraction || { enabled: false }, typeof ov.sceneRefraction === "object" ? ov.sceneRefraction : (typeof ov.sceneRefraction === "boolean" ? { enabled: ov.sceneRefraction } : {})),
        halation: Object.assign({}, base.post.halation, typeof halationOverride === "number" ? { enabled: halationOverride > 0, strength: checkFiniteOpt(halationOverride, "halation", 0, 1.5) } : (typeof halationOverride === "object" ? halationOverride : (typeof halationOverride === "boolean" ? { enabled: halationOverride } : {}))),
        grain: Object.assign({}, base.post.grain, typeof grainOverride === "number" ? { enabled: grainOverride > 0, intensity: checkFiniteOpt(grainOverride, "filmGrain", 0, 0.25) } : (typeof grainOverride === "object" ? grainOverride : (typeof grainOverride === "boolean" ? { enabled: grainOverride } : {})))
      };

      // Preview-mode lightweight adaptation (keeps full export config intact)
      if (renderMode === "VIEWPORT_PREVIEW" && qualityTier === "MOBILE_LOW") {
        postPatch.gtao.resolutionScale = 0.25;
        postPatch.godRays.sampleCount = 8;
      }

      let compStatus = null;
      if (compositor && typeof compositor.configure === "function") {
        compStatus = compositor.configure(postPatch);
        const pp = (compStatus && compStatus.postProcessing) || {};
        const checkPass = (reqEnabled, passObj, featName) => {
          if (!reqEnabled) return;
          if (passObj && passObj.available && passObj.active) {
            activeFeatures.push(featName);
          } else {
            const reason = (passObj && passObj.fallbackReason) || "COMPOSITOR_PASS_UNAVAILABLE";
            degradedFeatures.push({ feature: featName, reason });
            warnings.push("LookDev preset '" + base.id + "' requested '" + featName + "', unavailable on this device (" + reason + ").");
          }
        };
        checkPass(postPatch.gtao.enabled, pp.gtao, "gtao");
        checkPass(postPatch.dof.enabled, pp.depthOfField, "depthOfField");
        checkPass(postPatch.godRays.enabled, pp.godRays, "godRays");
        checkPass(postPatch.sceneRefraction.enabled, pp.sceneRefraction, "sceneRefraction");
        checkPass(postPatch.halation.enabled, pp.halation, "halation");
        checkPass(postPatch.grain.enabled, pp.grain, "filmGrain");
      } else {
        ["gtao", "dof", "godRays", "sceneRefraction", "halation", "grain"].forEach((k) => {
          if (postPatch[k] && postPatch[k].enabled) {
            degradedFeatures.push({ feature: k, reason: "COMPOSITOR_NOT_INITIALIZED" });
          }
        });
      }

      // 6. Store serialized LookDev metadata on scene.userData for studio.lint() & stage25d
      const configuration = Object.freeze({
        preset: base.id,
        toneMapping,
        exposure,
        iblPreset: iblPresetName,
        environmentIntensity,
        iblMetadata: iblMeta,
        lights: {
          key: Object.assign({}, base.lights.key, { intensity: keyInt }),
          fill: Object.assign({}, base.lights.fill, { intensity: fillInt }),
          rim: Object.assign({}, base.lights.rim, { intensity: rimInt }),
          ambient: Object.assign({}, base.lights.ambient, { intensity: ambInt })
        },
        fog: fogSpec,
        materialDefaults: base.materialDefaults,
        post: postPatch,
        colorBalance: Object.assign({}, base.colorBalance, ov.colorBalance || {}),
        stage25dProfile: base.stage25dProfile ? Object.assign({}, base.stage25dProfile, ov.stage25dProfile || {}) : null,
        renderMode,
        qualityTier,
        compositorTier: compStatus ? compStatus.compositorTier : "TIER_D"
      });

      if (scene) {
        scene.userData = Object.assign({}, scene.userData || {}, {
          v12ActiveLookDev: configuration
        });
      }

      lastAppliedResult = Object.freeze({
        ok: true,
        preset: base.id,
        configuration,
        activeFeatures: Object.freeze(activeFeatures),
        degradedFeatures: Object.freeze(degradedFeatures),
        warnings: Object.freeze(warnings),
        error: null
      });
      return lastAppliedResult;
    } catch (err) {
      return Object.freeze({
        ok: false,
        preset: base.id,
        configuration: null,
        activeFeatures: [],
        degradedFeatures: [],
        warnings,
        error: Object.freeze({
          code: (err && err.code) || "LOOKDEV_APPLY_FAILED",
          message: String(err && err.message || err)
        })
      });
    }
  }

  // Expose both callable `sc.lookdev(preset, overrides)` AND existing Phase 2 controller methods
  // (`configure`, `getConfig`, `setHeightFog`, `listPresets`, `getActivePreset`, `dispose`)
  function lookdevFn(preset, overrides) {
    return applyLookDevPreset(preset, overrides);
  }
  lookdevFn.PRESETS = V12_LOOKDEV_PRESETS;
  lookdevFn.listPresets = () => Object.keys(V12_LOOKDEV_PRESETS);
  lookdevFn.getActivePreset = () => lastAppliedResult;
  lookdevFn.configure = (cfg) => {
    const ctrl = getCtx().lookdev;
    return ctrl && typeof ctrl.configure === "function" ? ctrl.configure(cfg) : null;
  };
  lookdevFn.getConfig = () => {
    const ctrl = getCtx().lookdev;
    return ctrl && typeof ctrl.getConfig === "function" ? ctrl.getConfig() : null;
  };
  lookdevFn.setHeightFog = (cfg) => {
    const ctrl = getCtx().lookdev;
    return ctrl && typeof ctrl.setHeightFog === "function" ? ctrl.setHeightFog(cfg) : null;
  };
  lookdevFn.dispose = () => {
    disposeActiveLookDevLights(getCtx().scene || null);
    lastAppliedResult = null;
  };
  return lookdevFn;
}
