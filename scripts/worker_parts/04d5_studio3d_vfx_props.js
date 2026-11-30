// ---------------------------------------------------------------------------
// 04d5_studio3d_vfx_props.js — Cinema 3D VFX, Weather & Smart Props Kit v4.0
// Provides:
//   - studio3D.weather / sc.weather (setTimeOfDay 0..24 + rain, snow, underwater, sunbeams, falling_leaves, fireflies)
//   - studio3D.kit v4.0 extensions (addDeviceMockup, addAnimatedBook, addChart3D, addRoomStage, addSoilCrossSection)
//   - fx.cinema.drawPhotoParallax (2.5D Photo Parallax with tilt, depthShadow, and lightSweep)
//   - applyStudio3DDepthOfFieldPost (True 3D Bokeh / Rack Focus isolated to 3D Canvas layer)
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, Number(v) || 0));
}

function makeStudio3DWeatherApi(scene, renderer, hemi, sun, rim, W, H, t, rand, isExportMode) {
  const THREE = globalThis.THREE;
  let activeTimeOfDay = 14;

  function setTimeOfDay(hour0to24 = 14, opts = {}) {
    if (!THREE || !scene) return;
    const h = ((Number(hour0to24) % 24) + 24) % 24;
    activeTimeOfDay = h;

    // Keyframes across 24-hour cycle:
    // 0..4.5: Starry Night
    // 5..7.5: Dawn / Sunrise
    // 8..16: Bright Daylight / Noon
    // 16.5..19: Golden Hour / Sunset
    // 19.5..24: Dusk / Starry Night
    let skyHex = 0x1e293b;
    let groundHex = 0x0f172a;
    let sunHex = 0xfffbeb;
    let sunIntensity = 1.65;
    let hemiIntensity = 0.85;
    let fogHex = 0x1e293b;

    if (h >= 5 && h < 8) {
      // Dawn
      const u = (h - 5) / 3;
      skyHex = lerpHexColor(0x0f172a, 0xfdba74, u);
      groundHex = lerpHexColor(0x090d16, 0x431407, u);
      sunHex = lerpHexColor(0xf97316, 0xfef08a, u);
      sunIntensity = 0.7 + u * 0.95;
      hemiIntensity = 0.45 + u * 0.4;
      fogHex = skyHex;
    } else if (h >= 8 && h < 16.5) {
      // Daylight / Noon
      const noonBias = 1 - Math.abs(h - 12.25) / 4.25;
      skyHex = lerpHexColor(0x38bdf8, 0x7dd3fc, clamp(noonBias, 0, 1));
      groundHex = 0x1e293b;
      sunHex = 0xfffbeb;
      sunIntensity = 1.55 + noonBias * 0.25;
      hemiIntensity = 0.85 + noonBias * 0.1;
      fogHex = skyHex;
    } else if (h >= 16.5 && h < 19.5) {
      // Golden Hour -> Sunset
      const u = (h - 16.5) / 3;
      skyHex = lerpHexColor(0xf59e0b, 0x311042, u);
      groundHex = lerpHexColor(0x27170a, 0x0f071e, u);
      sunHex = lerpHexColor(0xfb923c, 0xf43f5e, u);
      sunIntensity = 1.55 * (1 - u * 0.65);
      hemiIntensity = 0.78 * (1 - u * 0.45);
      fogHex = skyHex;
    } else {
      // Night (19.5..24 and 0..5)
      skyHex = 0x070b19;
      groundHex = 0x030712;
      sunHex = 0x93c5fd; // Cool moonlight
      sunIntensity = 0.55;
      hemiIntensity = 0.38;
      fogHex = 0x070b19;
    }

    // Sun / Moon orbital angle
    const dayAngle = ((h - 6) / 12) * Math.PI;
    const sx = Math.cos(dayAngle) * 7.5;
    const sy = Math.max(1.2, Math.sin(dayAngle) * 9.0);
    const sz = 4.5 + Math.sin(dayAngle * 0.5) * 2.0;

    if (sun) {
      sun.color.setHex(sunHex);
      sun.intensity = clamp(Number(opts.sunIntensity ?? sunIntensity), 0, 2.5);
      sun.position.set(sx, sy, sz);
    }
    if (hemi) {
      hemi.color.setHex(skyHex);
      hemi.groundColor.setHex(groundHex);
      hemi.intensity = clamp(Number(opts.hemiIntensity ?? hemiIntensity), 0, 1.5);
    }
    if (opts.applyBackground !== false) {
      scene.background = new THREE.Color(opts.skyColor ?? skyHex);
    }
    if (opts.fog !== false) {
      const density = Number(opts.fogDensity ?? 0.032);
      scene.fog = new THREE.FogExp2(opts.fogColor ?? fogHex, density);
    }

    return { hour: h, skyHex, sunHex, sunPos: { x: sx, y: sy, z: sz } };
  }

  function rain(opts = {}) {
    if (!THREE || !scene) return null;
    const count = Math.min(isExportMode ? 220 : 110, Math.max(30, Number(opts.count ?? 140)));
    const area = Number(opts.area ?? 9);
    const height = Number(opts.height ?? 7);
    const speed = Number(opts.speed ?? 11);
    const windX = Number(opts.windX ?? -0.8);
    const group = new THREE.Group();

    const positions = new Float32Array(count * 6);
    const dropLen = Number(opts.dropLength ?? 0.42);
    for (let i = 0; i < count; i++) {
      const rx = (rand() - 0.5) * area;
      const ry = ((rand() * height - t * speed) % height + height) % height;
      const rz = (rand() - 0.5) * area;
      const idx = i * 6;
      positions[idx] = rx;
      positions[idx + 1] = ry;
      positions[idx + 2] = rz;
      positions[idx + 3] = rx + windX * 0.08;
      positions[idx + 4] = ry - dropLen;
      positions[idx + 5] = rz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: opts.color ?? 0xbae6fd,
      transparent: true,
      opacity: Number(opts.opacity ?? 0.52),
    });
    const lines = new THREE.LineSegments(geo, mat);
    group.add(lines);

    // Floor splash ripples
    if (opts.ripples !== false) {
      const rippleCount = Math.min(28, Math.round(count * 0.18));
      const floorY = Number(opts.floorY ?? 0.01);
      for (let i = 0; i < rippleCount; i++) {
        const phase = (t * 2.4 + i * 0.37) % 1;
        const rx = (rand() - 0.5) * (area * 0.75);
        const rz = (rand() - 0.5) * (area * 0.75);
        const rGeo = new THREE.RingGeometry(0.03 + phase * 0.16, 0.05 + phase * 0.18, 16);
        const rMat = new THREE.MeshBasicMaterial({
          color: opts.color ?? 0xe0f2fe,
          transparent: true,
          opacity: (1 - phase) * 0.45,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(rGeo, rMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(rx, floorY, rz);
        group.add(ring);
      }
    }

    // Optional lightning flash
    if (opts.lightning && sun) {
      const flashCycle = Math.sin(t * 7.3) * Math.sin(t * 19.1);
      if (flashCycle > 0.86) {
        sun.intensity = Math.min(2.6, sun.intensity + 0.9);
      }
    }

    scene.add(group);
    return group;
  }

  function snow(opts = {}) {
    if (!THREE || !scene) return null;
    const count = Math.min(isExportMode ? 180 : 90, Math.max(25, Number(opts.count ?? 110)));
    const area = Number(opts.area ?? 9);
    const height = Number(opts.height ?? 6.5);
    const speed = Number(opts.speed ?? 1.4);
    const group = new THREE.Group();
    const flakeGeo = new THREE.SphereGeometry(Number(opts.size ?? 0.035), 6, 6);
    const flakeMat = new THREE.MeshBasicMaterial({
      color: opts.color ?? 0xf8fafc,
      transparent: true,
      opacity: Number(opts.opacity ?? 0.82),
    });

    for (let i = 0; i < count; i++) {
      const seedPhase = i * 1.37;
      const rx = (rand() - 0.5) * area + Math.sin(t * 1.2 + seedPhase) * 0.25;
      const ry = ((rand() * height - t * speed) % height + height) % height;
      const rz = (rand() - 0.5) * area + Math.cos(t * 1.1 + seedPhase) * 0.25;
      const m = new THREE.Mesh(flakeGeo, flakeMat);
      m.position.set(rx, ry, rz);
      group.add(m);
    }
    scene.add(group);
    return group;
  }

  function underwater(opts = {}) {
    if (!THREE || !scene) return null;
    const group = new THREE.Group();
    const fogColor = opts.fogColor ?? 0x042f49;
    scene.fog = new THREE.FogExp2(fogColor, Number(opts.fogDensity ?? 0.065));
    if (opts.applyBackground !== false) {
      scene.background = new THREE.Color(fogColor);
    }
    if (hemi) {
      hemi.color.setHex(0x38bdf8);
      hemi.groundColor.setHex(0x021726);
    }

    // Rising bubbles
    const bubbleCount = Math.min(isExportMode ? 70 : 40, Number(opts.bubbles ?? 50));
    const area = Number(opts.area ?? 7.5);
    const height = Number(opts.height ?? 6);
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.55,
    });

    for (let i = 0; i < bubbleCount; i++) {
      const r = 0.02 + (i % 5) * 0.012;
      const bGeo = new THREE.SphereGeometry(r, 8, 8);
      const bx = (rand() - 0.5) * area + Math.sin(t * 2.2 + i) * 0.14;
      const by = ((rand() * height + t * (0.9 + (i % 4) * 0.25)) % height);
      const bz = (rand() - 0.5) * area;
      const m = new THREE.Mesh(bGeo, bubbleMat);
      m.position.set(bx, by, bz);
      group.add(m);
    }

    // Animated caustic light shafts
    const rayCount = Number(opts.causticRays ?? 6);
    for (let i = 0; i < rayCount; i++) {
      const rGeo = new THREE.CylinderGeometry(0.18, 0.75, height * 1.1, 10, 1, true);
      const pulse = 0.07 + 0.05 * Math.sin(t * 1.8 + i * 1.1);
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: pulse,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shaft = new THREE.Mesh(rGeo, rMat);
      shaft.position.set((i - (rayCount - 1) * 0.5) * 1.35, height * 0.5, -1.5 - (i % 2));
      shaft.rotation.z = 0.22 + Math.sin(t * 0.7 + i) * 0.04;
      group.add(shaft);
    }

    scene.add(group);
    return group;
  }

  function sunbeams(opts = {}) {
    if (!THREE || !scene) return null;
    const group = new THREE.Group();
    const count = Math.min(12, Math.max(2, Number(opts.count ?? 5)));
    const color = opts.color ?? 0xfef08a;
    const baseOpacity = Number(opts.opacity ?? 0.11);
    const height = Number(opts.height ?? 6.5);

    for (let i = 0; i < count; i++) {
      const topR = Number(opts.topRadius ?? 0.22);
      const botR = Number(opts.bottomRadius ?? 1.05);
      const geo = new THREE.CylinderGeometry(topR, botR, height, 14, 1, true);
      const shimmer = baseOpacity * (0.82 + 0.18 * Math.sin(t * 1.5 + i * 1.3));
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: shimmer,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(geo, mat);
      const x = Number(opts.x ?? -1.8) + i * Number(opts.spread ?? 0.95);
      const y = Number(opts.y ?? height * 0.45);
      const z = Number(opts.z ?? -1.2);
      beam.position.set(x, y, z);
      beam.rotation.z = Number(opts.angle ?? -0.36);
      group.add(beam);
    }
    scene.add(group);
    return group;
  }

  function fallingLeaves(opts = {}) {
    if (!THREE || !scene) return null;
    const count = Math.min(isExportMode ? 80 : 45, Math.max(12, Number(opts.count ?? 45)));
    const area = Number(opts.area ?? 8);
    const height = Number(opts.height ?? 5.5);
    const speed = Number(opts.speed ?? 0.85);
    const palette = opts.colors || [0xf59e0b, 0xea580c, 0x84cc16, 0xd97706];
    const group = new THREE.Group();
    const leafGeo = new THREE.PlaneGeometry(0.14, 0.08);

    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.6,
        side: THREE.DoubleSide,
      });
      const leaf = new THREE.Mesh(leafGeo, mat);
      const phase = i * 1.71;
      const lx = (rand() - 0.5) * area + Math.sin(t * 1.4 + phase) * 0.45;
      const ly = ((rand() * height - t * speed) % height + height) % height;
      const lz = (rand() - 0.5) * area + Math.cos(t * 1.1 + phase) * 0.35;
      leaf.position.set(lx, ly, lz);
      leaf.rotation.set(t * 1.8 + phase, t * 1.3 + phase, Math.sin(t * 2 + phase) * 0.8);
      group.add(leaf);
    }
    scene.add(group);
    return group;
  }

  function fireflies(opts = {}) {
    if (!THREE || !scene) return null;
    const count = Math.min(isExportMode ? 75 : 45, Math.max(10, Number(opts.count ?? 40)));
    const area = Number(opts.area ?? 7);
    const height = Number(opts.height ?? 3.8);
    const color = opts.color ?? 0xbef264;
    const group = new THREE.Group();
    const geo = new THREE.SphereGeometry(Number(opts.size ?? 0.035), 8, 8);

    for (let i = 0; i < count; i++) {
      const phase = i * 2.13;
      const glow = 0.35 + 0.65 * Math.max(0, Math.sin(t * 3.2 + phase));
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: glow,
      });
      const orb = new THREE.Mesh(geo, mat);
      const fx = (rand() - 0.5) * area + Math.sin(t * 0.9 + phase) * 0.4;
      const fy = 0.25 + (rand() * height) + Math.sin(t * 1.5 + phase) * 0.22;
      const fz = (rand() - 0.5) * area + Math.cos(t * 0.8 + phase) * 0.4;
      orb.position.set(fx, fy, fz);
      group.add(orb);
    }
    scene.add(group);
    return group;
  }

  return {
    setTimeOfDay,
    rain,
    snow,
    underwater,
    sunbeams,
    falling_leaves: fallingLeaves,
    fallingLeaves,
    fireflies,
    enable(name, opts = {}) {
      return this.preset(name, opts);
    },
    preset(name, opts = {}) {
      const key = String(name || '').toLowerCase();
      if (key === 'rain') return rain(opts);
      if (key === 'snow') return snow(opts);
      if (key === 'underwater') return underwater(opts);
      if (key === 'sunbeams' || key === 'godrays') return sunbeams(opts);
      if (key === 'falling_leaves' || key === 'leaves') return fallingLeaves(opts);
      if (key === 'fireflies') return fireflies(opts);
      return null;
    },
    get timeOfDay() {
      return activeTimeOfDay;
    },
  };
}

// ---------------------------------------------------------------------------
// 2. 3D SMART PROPS LIBRARY EXTENSIONS (`studio3D.kit` v4.0)
// ---------------------------------------------------------------------------
function enhanceStudio3DKitV40(baseKitApi, scene, enableShadows, W, H, t, isExportMode) {
  const THREE = globalThis.THREE;
  if (!THREE || !baseKitApi) return baseKitApi;
  const kitApi = Object.assign({}, baseKitApi);

  function applyPosRotScale(group, opts = {}) {
    const pos = opts.pos || opts.position || [0, 0, 0];
    const rot = opts.rot || opts.rotation || [0, 0, 0];
    const sc = opts.scale ?? 1;
    group.position.set(Number(pos.x ?? pos[0] ?? 0), Number(pos.y ?? pos[1] ?? 0), Number(pos.z ?? pos[2] ?? 0));
    group.rotation.set(Number(rot.x ?? rot[0] ?? 0), Number(rot.y ?? rot[1] ?? 0), Number(rot.z ?? rot[2] ?? 0));
    if (typeof sc === 'number') {
      group.scale.setScalar(sc);
      group.__baseUniformScale = sc;
    } else if (Array.isArray(sc)) {
      group.scale.set(Number(sc[0] ?? 1), Number(sc[1] ?? 1), Number(sc[2] ?? 1));
    }
  }

  function resolveScreenTexture(screenSource) {
    if (!screenSource) return null;
    try {
      if (typeof screenSource === 'string' && typeof getLoadedMediaAsset === 'function') {
        const asset = getLoadedMediaAsset(screenSource);
        if (asset && (asset.bitmap || asset.canvas || asset.img)) {
          const tex = new THREE.CanvasTexture(asset.bitmap || asset.canvas || asset.img);
          tex.needsUpdate = true;
          return tex;
        }
      }
      if (typeof screenSource === 'object' && (screenSource.getContext || screenSource.width)) {
        const tex = new THREE.CanvasTexture(screenSource);
        tex.needsUpdate = true;
        return tex;
      }
    } catch (_) {}
    return null;
  }

  kitApi.addDeviceMockup = function addDeviceMockup(type = 'phone', opts = {}) {
    const kind = String(type || 'phone').toLowerCase();
    const group = new THREE.Group();
    const bodyColor = opts.bodyColor ?? 0x1e293b;
    const screenColor = opts.screenColor ?? 0x0f172a;
    const accentColor = opts.accentColor ?? 0x38bdf8;
    const screenTex = resolveScreenTexture(opts.screenCanvasOrAsset || opts.screen || opts.asset);

    if (kind === 'laptop') {
      const baseW = Number(opts.width ?? 1.9);
      const baseD = Number(opts.depth ?? 1.25);
      const baseH = 0.07;

      const baseMat = new THREE.MeshStandardMaterial({
        color: bodyColor,
        roughness: 0.32,
        metalness: 0.72,
      });
      const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, baseD), baseMat);
      baseMesh.castShadow = enableShadows;
      baseMesh.receiveShadow = enableShadows;
      group.add(baseMesh);

      // Keyboard deck
      const kbMesh = new THREE.Mesh(
        new THREE.BoxGeometry(baseW * 0.84, 0.015, baseD * 0.54),
        new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.6 })
      );
      kbMesh.position.set(0, baseH * 0.55, -baseD * 0.06);
      group.add(kbMesh);

      // Hinged display lid
      const lidGroup = new THREE.Group();
      lidGroup.position.set(0, baseH * 0.5, -baseD * 0.48);
      const openAngle = Number(opts.openAngle ?? -0.22); // slightly tilted back
      lidGroup.rotation.x = openAngle;

      const lidH = Number(opts.screenHeight ?? 1.18);
      const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(baseW, lidH, 0.05), baseMat);
      lidMesh.position.set(0, lidH * 0.5, 0);
      lidMesh.castShadow = enableShadows;
      lidGroup.add(lidMesh);

      const scrMat = new THREE.MeshStandardMaterial({
        color: screenTex ? 0xffffff : screenColor,
        map: screenTex || null,
        emissive: new THREE.Color(opts.glowColor ?? accentColor),
        emissiveIntensity: screenTex ? 0.15 : 0.35,
        roughness: 0.18,
      });
      const scrMesh = new THREE.Mesh(new THREE.PlaneGeometry(baseW * 0.91, lidH * 0.88), scrMat);
      scrMesh.position.set(0, lidH * 0.5, 0.028);
      lidGroup.add(scrMesh);

      group.add(lidGroup);
      group.userData.lid = lidGroup;
      group.userData.screen = scrMesh;
    } else {
      // Sleek Smartphone Mockup
      const phoneW = Number(opts.width ?? 0.88);
      const phoneH = Number(opts.height ?? 1.82);
      const phoneD = Number(opts.thickness ?? 0.09);

      const chassisMat = new THREE.MeshStandardMaterial({
        color: bodyColor,
        roughness: 0.25,
        metalness: 0.75,
      });
      const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(phoneW, phoneH, phoneD), chassisMat);
      bodyMesh.castShadow = enableShadows;
      bodyMesh.receiveShadow = enableShadows;
      group.add(bodyMesh);

      // Metallic rim highlight
      const rimMat = new THREE.MeshStandardMaterial({
        color: accentColor,
        roughness: 0.2,
        metalness: 0.85,
      });
      const rimMesh = new THREE.Mesh(new THREE.BoxGeometry(phoneW * 1.015, phoneH * 1.01, phoneD * 0.72), rimMat);
      group.add(rimMesh);

      // Front glass display
      const scrMat = new THREE.MeshStandardMaterial({
        color: screenTex ? 0xffffff : screenColor,
        map: screenTex || null,
        emissive: new THREE.Color(opts.glowColor ?? accentColor),
        emissiveIntensity: screenTex ? 0.18 : 0.42,
        roughness: 0.14,
      });
      const scrMesh = new THREE.Mesh(new THREE.PlaneGeometry(phoneW * 0.91, phoneH * 0.93), scrMat);
      scrMesh.position.set(0, 0, phoneD * 0.51);
      group.add(scrMesh);

      // Dynamic Island / camera pill
      const pillMesh = new THREE.Mesh(
        new THREE.BoxGeometry(phoneW * 0.26, phoneH * 0.032, 0.01),
        new THREE.MeshBasicMaterial({ color: 0x020617 })
      );
      pillMesh.position.set(0, phoneH * 0.41, phoneD * 0.52);
      group.add(pillMesh);
      group.userData.screen = scrMesh;
    }

    applyPosRotScale(group, opts);
    scene.add(group);
    return group;
  };

  kitApi.addAnimatedBook = function addAnimatedBook(opts = {}) {
    const group = new THREE.Group();
    const pageW = Number(opts.width ?? 0.95);
    const pageH = Number(opts.height ?? 1.32);
    const coverThick = 0.045;
    const coverColor = opts.coverColor ?? 0x1e3a8a;
    const pageColor = opts.pageColor ?? 0xfefce8;
    const flipProgress = clamp(Number(opts.flipProgress ?? 0.5), 0, 1);
    const openProgress = clamp(Number(opts.openProgress ?? 1.0), 0, 1);

    const coverMat = new THREE.MeshStandardMaterial({ color: coverColor, roughness: 0.55 });
    const pageMat = new THREE.MeshStandardMaterial({ color: pageColor, roughness: 0.75, side: THREE.DoubleSide });

    // Left & Right covers
    const leftPivot = new THREE.Group();
    const rightPivot = new THREE.Group();

    const leftCover = new THREE.Mesh(new THREE.BoxGeometry(pageW, pageH, coverThick), coverMat);
    leftCover.position.set(-pageW * 0.5, 0, 0);
    leftCover.castShadow = enableShadows;
    leftPivot.add(leftCover);

    const leftBlock = new THREE.Mesh(new THREE.BoxGeometry(pageW * 0.94, pageH * 0.94, coverThick * 1.3), pageMat);
    leftBlock.position.set(-pageW * 0.48, 0, coverThick * 0.8);
    leftPivot.add(leftBlock);

    const rightCover = new THREE.Mesh(new THREE.BoxGeometry(pageW, pageH, coverThick), coverMat);
    rightCover.position.set(pageW * 0.5, 0, 0);
    rightCover.castShadow = enableShadows;
    rightPivot.add(rightCover);

    const rightBlock = new THREE.Mesh(new THREE.BoxGeometry(pageW * 0.94, pageH * 0.94, coverThick * 1.3), pageMat);
    rightBlock.position.set(pageW * 0.48, 0, coverThick * 0.8);
    rightPivot.add(rightBlock);

    leftPivot.rotation.y = (1 - openProgress) * (Math.PI * 0.48);
    rightPivot.rotation.y = -(1 - openProgress) * (Math.PI * 0.48);
    group.add(leftPivot);
    group.add(rightPivot);

    // Flipping pages
    const pageCount = Math.max(1, Math.min(8, Number(opts.pages ?? 3)));
    for (let i = 0; i < pageCount; i++) {
      const localFlip = clamp(flipProgress * pageCount - i, 0, 1);
      const flipPivot = new THREE.Group();
      flipPivot.position.set(0, 0, coverThick * 1.5 + i * 0.008);
      const pageMesh = new THREE.Mesh(new THREE.PlaneGeometry(pageW * 0.92, pageH * 0.93, 8, 1), pageMat);
      pageMesh.position.set(pageW * 0.46, 0, 0);
      // Subtle page bend during mid-flip
      const bend = Math.sin(localFlip * Math.PI) * 0.14;
      const posAttr = pageMesh.geometry.attributes.position;
      if (posAttr) {
        for (let v = 0; v < posAttr.count; v++) {
          const vx = posAttr.getX(v);
          const u = (vx + pageW * 0.46) / (pageW * 0.92);
          posAttr.setZ(v, Math.sin(u * Math.PI) * bend);
        }
        posAttr.needsUpdate = true;
      }
      flipPivot.add(pageMesh);
      flipPivot.rotation.y = -localFlip * Math.PI;
      group.add(flipPivot);
    }

    applyPosRotScale(group, opts);
    scene.add(group);
    return group;
  };

  kitApi.addChart3D = function addChart3D(type = 'bar', data = [0.4, 0.75, 0.55, 0.95], progress = 1.0, opts = {}) {
    const kind = String(type || 'bar').toLowerCase();
    const values = Array.isArray(data) && data.length
      ? data.map((item) => (typeof item === 'object' && item !== null ? Number(item.value ?? item.y ?? 0.5) : Number(item)))
      : [0.4, 0.7, 0.9];
    const p = clamp(Number(progress ?? 1.0), 0, 1);
    const palette = opts.colors || [0x38bdf8, 0x818cf8, 0x34d399, 0xf59e0b, 0xf43f5e, 0xa855f7];
    const group = new THREE.Group();

    const maxVal = Math.max(0.001, ...values.map((v) => Math.abs(v)));
    const width = Number(opts.width ?? 2.4);
    const maxH = Number(opts.height ?? 1.8);

    if (kind === 'pie') {
      const total = Math.max(0.001, values.reduce((acc, v) => acc + Math.max(0, v), 0));
      let startAngle = 0;
      const radius = Number(opts.radius ?? 0.95);
      const depth = Number(opts.depth ?? 0.24);
      for (let i = 0; i < values.length; i++) {
        const frac = Math.max(0, values[i]) / total;
        const sweep = frac * Math.PI * 2 * p;
        if (sweep <= 0.001) continue;
        const geo = new THREE.CylinderGeometry(radius, radius, depth, 24, 1, false, startAngle, sweep);
        const mat = new THREE.MeshStandardMaterial({
          color: palette[i % palette.length],
          roughness: 0.35,
          metalness: 0.25,
        });
        const seg = new THREE.Mesh(geo, mat);
        const midAngle = startAngle + sweep * 0.5;
        const explode = i === Number(opts.highlightIndex ?? -1) ? 0.12 : 0.02;
        seg.position.set(Math.cos(midAngle) * explode, depth * 0.5, Math.sin(midAngle) * explode);
        seg.castShadow = enableShadows;
        group.add(seg);
        startAngle += sweep;
      }
    } else if (kind === 'line') {
      const stepX = values.length > 1 ? width / (values.length - 1) : 0;
      const pts = [];
      for (let i = 0; i < values.length; i++) {
        const localP = clamp(p * values.length - i, 0, 1);
        const x = -width * 0.5 + i * stepX;
        const y = (values[i] / maxVal) * maxH * p;
        pts.push(new THREE.Vector3(x, y, 0));
        if (localP > 0) {
          const node = new THREE.Mesh(
            new THREE.SphereGeometry(0.085 * localP, 12, 12),
            new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.25 })
          );
          node.position.set(x, y, 0);
          node.castShadow = enableShadows;
          group.add(node);
        }
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dist = a.distanceTo(b);
        const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.035, dist, 10),
          new THREE.MeshStandardMaterial({ color: opts.lineColor ?? 0x38bdf8, roughness: 0.3 })
        );
        bar.position.copy(mid);
        bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(b, a).normalize());
        group.add(bar);
      }
    } else {
      // Default: 3D Bar Chart
      const count = values.length;
      const slotW = width / Math.max(1, count);
      const barW = Math.min(0.45, slotW * 0.68);
      for (let i = 0; i < count; i++) {
        const staggerP = clamp(p * 1.35 - (i / Math.max(1, count)) * 0.35, 0, 1);
        const eased = 1 - Math.pow(1 - staggerP, 3);
        const h = Math.max(0.04, (Math.max(0, values[i]) / maxVal) * maxH * eased);
        const geo = new THREE.BoxGeometry(barW, h, barW);
        const mat = new THREE.MeshStandardMaterial({
          color: palette[i % palette.length],
          roughness: 0.32,
          metalness: 0.2,
        });
        const bar = new THREE.Mesh(geo, mat);
        const x = -width * 0.5 + slotW * (i + 0.5);
        bar.position.set(x, h * 0.5, 0);
        bar.castShadow = enableShadows;
        bar.receiveShadow = enableShadows;
        group.add(bar);
      }
    }

    // Subtle pedestal base
    if (opts.base !== false) {
      const baseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.45, 0.06, 0.85),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 })
      );
      baseMesh.position.set(0, -0.03, 0);
      baseMesh.receiveShadow = enableShadows;
      group.add(baseMesh);
    }

    applyPosRotScale(group, opts);
    scene.add(group);
    return group;
  };

  kitApi.addRoomStage = function addRoomStage(opts = {}) {
    const group = new THREE.Group();
    const roomW = Number(opts.width ?? 6.5);
    const roomD = Number(opts.depth ?? 5.5);
    const roomH = Number(opts.height ?? 3.8);
    const floorColor = opts.floorColor ?? opts.floor ?? 0x1e293b;
    const wallColor = opts.wallColor ?? opts.walls ?? 0x0f172a;

    const floorMat = new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.72 });
    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.82 });

    // Floor
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.12, roomD), floorMat);
    floorMesh.position.set(0, -0.06, 0);
    floorMesh.receiveShadow = enableShadows;
    group.add(floorMesh);

    // Back wall
    if (opts.walls !== false) {
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.14), wallMat);
      backWall.position.set(0, roomH * 0.5, -roomD * 0.5);
      backWall.receiveShadow = enableShadows;
      group.add(backWall);

      // Left wall with window frame
      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, roomH, roomD), wallMat);
      leftWall.position.set(-roomW * 0.5, roomH * 0.5, 0);
      leftWall.receiveShadow = enableShadows;
      group.add(leftWall);

      const windowPane = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 1.5),
        new THREE.MeshBasicMaterial({ color: opts.windowColor ?? 0xfef08a, transparent: true, opacity: 0.65 })
      );
      windowPane.rotation.y = Math.PI * 0.5;
      windowPane.position.set(-roomW * 0.5 + 0.08, roomH * 0.58, -0.4);
      group.add(windowPane);
    }

    // Studio Desk
    if (opts.desk !== false) {
      const deskGroup = new THREE.Group();
      const deskW = 2.1;
      const deskD = 0.95;
      const deskH = 0.78;
      const topMat = new THREE.MeshStandardMaterial({ color: opts.deskColor ?? 0x78350f, roughness: 0.55 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.4, metalness: 0.6 });
      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.07, deskD), topMat);
      deskTop.position.set(0, deskH, -0.8);
      deskTop.castShadow = enableShadows;
      deskTop.receiveShadow = enableShadows;
      deskGroup.add(deskTop);

      const legOffsets = [
        [-deskW * 0.44, -deskD * 0.4],
        [deskW * 0.44, -deskD * 0.4],
        [-deskW * 0.44, deskD * 0.4],
        [deskW * 0.44, deskD * 0.4],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, deskH, 10), legMat);
        leg.position.set(lx, deskH * 0.5, -0.8 + lz);
        leg.castShadow = enableShadows;
        deskGroup.add(leg);
      }
      group.add(deskGroup);
    }

    // Volumetric Window God Rays
    if (opts.windowGodRays !== false) {
      for (let i = 0; i < 3; i++) {
        const beamGeo = new THREE.CylinderGeometry(0.24, 0.85, 3.8, 12, 1, true);
        const beamMat = new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.095,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(-roomW * 0.22 + i * 0.35, roomH * 0.44, -0.5 + i * 0.25);
        beam.rotation.z = -0.62;
        group.add(beam);
      }
    }

    applyPosRotScale(group, opts);
    scene.add(group);
    return group;
  };

  kitApi.addSoilCrossSection = function addSoilCrossSection(opts = {}) {
    const group = new THREE.Group();
    const blockW = Number(opts.width ?? 2.3);
    const blockD = Number(opts.depth ?? 1.4);
    const layers = Array.isArray(opts.layers) && opts.layers.length
      ? opts.layers
      : [
          { name: 'Humus & Mulsa', height: 0.28, color: 0x3f2314 },
          { name: 'Topsoil Subur', height: 0.52, color: 0x5c341d },
          { name: 'Subsoil Mineral', height: 0.55, color: 0x7c4728 },
          { name: 'Drainase Kerikil', height: 0.35, color: 0x57534e },
        ];

    const totalH = layers.reduce((acc, l) => acc + Number(l.height ?? 0.4), 0);
    let curY = totalH;

    // Grass / moss top crown
    const turfMesh = new THREE.Mesh(
      new THREE.BoxGeometry(blockW * 1.01, 0.08, blockD * 1.01),
      new THREE.MeshStandardMaterial({ color: opts.grassColor ?? 0x16a34a, roughness: 0.65 })
    );
    turfMesh.position.set(0, totalH + 0.04, 0);
    turfMesh.castShadow = enableShadows;
    turfMesh.receiveShadow = enableShadows;
    group.add(turfMesh);

    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      const lh = Number(l.height ?? 0.4);
      curY -= lh * 0.5;
      const mat = new THREE.MeshStandardMaterial({
        color: l.color ?? 0x5c341d,
        roughness: 0.85,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(blockW, lh, blockD), mat);
      mesh.position.set(0, curY, 0);
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = enableShadows;
      group.add(mesh);
      curY -= lh * 0.5;
    }

    // Animated Root System on front cutaway face + interior
    const rootGrow = clamp(Number(opts.roots ?? opts.rootProgress ?? 1.0), 0, 1);
    const rootBranches = Number(opts.rootCount ?? 7);
    const rootMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.55 });
    const frontZ = blockD * 0.51;

    for (let b = 0; b < rootBranches; b++) {
      const segs = 6;
      let rx = (b - (rootBranches - 1) * 0.5) * 0.14;
      let ry = totalH;
      for (let s = 0; s < segs; s++) {
        const segP = clamp(rootGrow * segs - s, 0, 1);
        if (segP <= 0) break;
        const spread = (b - (rootBranches - 1) * 0.5) * 0.09 + Math.sin(s * 1.4 + b) * 0.07;
        const nx = rx + spread * segP;
        const ny = ry - (totalH * 0.82 / segs) * segP;
        const len = Math.hypot(nx - rx, ny - ry) || 0.01;
        const r = Math.max(0.01, (0.038 - s * 0.005) * segP);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.75, len, 8), rootMat);
        cyl.position.set((rx + nx) * 0.5, (ry + ny) * 0.5, frontZ);
        cyl.rotation.z = Math.atan2(nx - rx, ry - ny);
        group.add(cyl);
        rx = nx;
        ry = ny;
      }
    }

    // Animated Water & Nutrient Flow droplets
    const waterFlow = clamp(Number(opts.waterFlowProgress ?? 0.65), 0, 1);
    if (waterFlow > 0) {
      const dropMat = new THREE.MeshBasicMaterial({
        color: opts.waterColor ?? 0x38bdf8,
        transparent: true,
        opacity: 0.85,
      });
      const dropGeo = new THREE.SphereGeometry(0.036, 8, 8);
      for (let d = 0; d < 16; d++) {
        const cycle = ((waterFlow * 2.2 + d * 0.13 + t * 0.45) % 1);
        const dx = ((d % 5) - 2) * (blockW * 0.18) + Math.sin(cycle * 6 + d) * 0.06;
        const dy = totalH * (1 - cycle * 0.9);
        const droplet = new THREE.Mesh(dropGeo, dropMat);
        droplet.position.set(dx, dy, frontZ + 0.015);
        group.add(droplet);
      }
    }

    applyPosRotScale(group, opts);
    scene.add(group);
    return group;
  };

  return kitApi;
}

// ---------------------------------------------------------------------------
// 3. 2.5D PHOTO PARALLAX (`fx.cinema.drawPhotoParallax`)
// ---------------------------------------------------------------------------
function makeCinema25DApi(W, H, S, t, ui) {
  function drawPhotoParallax(ctx, assetNameOrImg, opts = {}) {
    if (!ctx) return false;
    const x = Number(opts.x ?? W * 0.12);
    const y = Number(opts.y ?? H * 0.16);
    const w = Number(opts.w ?? opts.width ?? W * 0.76);
    const h = Number(opts.h ?? opts.height ?? H * 0.56);
    const radius = Number(opts.radius ?? 24 * S);
    const tiltX = clamp(Number(opts.tiltX ?? Math.sin(t * 1.1) * 0.18), -1, 1);
    const tiltY = clamp(Number(opts.tiltY ?? Math.cos(t * 0.85) * 0.15), -1, 1);
    const zoom = Math.max(0.8, Number(opts.zoom ?? 1.08));
    const depthShadow = opts.depthShadow !== false;
    const lightSweep = Number(opts.lightSweep ?? ((t * 0.38) % 1.4) - 0.2);

    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const shiftX = tiltY * 22 * S;
    const shiftY = -tiltX * 22 * S;

    ctx.save();
    ctx.translate(cx + shiftX * 0.35, cy + shiftY * 0.35);
    // Fake 2.5D perspective skew/scale matrix from tiltX/tiltY
    const scaleX = 1 - Math.abs(tiltY) * 0.06;
    const scaleY = 1 - Math.abs(tiltX) * 0.06;
    const skewX = tiltY * 0.08;
    const skewY = -tiltX * 0.08;
    if (typeof ctx.transform === 'function') {
      ctx.transform(scaleX, skewY, skewX, scaleY, 0, 0);
    } else {
      ctx.scale(scaleX, scaleY);
      ctx.rotate(skewY * 0.45);
    }

    // Floating 3D drop shadow
    if (depthShadow) {
      ctx.save();
      ctx.shadowColor = opts.shadowColor || 'rgba(2, 6, 23, 0.62)';
      ctx.shadowBlur = Number(opts.shadowBlur ?? 42 * S);
      ctx.shadowOffsetX = -tiltY * 28 * S;
      ctx.shadowOffsetY = (18 + tiltX * 24) * S;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(-w * 0.5, -h * 0.5, w, h, radius);
      } else {
        ctx.rect(-w * 0.5, -h * 0.5, w, h);
      }
      ctx.fill();
      ctx.restore();
    }

    // Clip card rounded border
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(-w * 0.5, -h * 0.5, w, h, radius);
    } else {
      ctx.rect(-w * 0.5, -h * 0.5, w, h);
    }
    ctx.clip();

    // Draw underlying photo asset with internal parallax counter-pan + zoom
    const panX = -tiltY * 26 * S;
    const panY = tiltX * 26 * S;
    const drawW = w * zoom;
    const drawH = h * zoom;

    let drawn = false;
    if (typeof assetNameOrImg === 'string' && ui && typeof ui.drawImage === 'function') {
      drawn = ui.drawImage(ctx, assetNameOrImg, -drawW * 0.5 + panX, -drawH * 0.5 + panY, drawW, drawH, {
        fit: opts.fit || 'cover',
        radius: 0,
      });
    } else if (assetNameOrImg && typeof assetNameOrImg === 'object') {
      try {
        ctx.drawImage(assetNameOrImg, -drawW * 0.5 + panX, -drawH * 0.5 + panY, drawW, drawH);
        drawn = true;
      } catch (_) {}
    }

    if (!drawn) {
      // Rich procedural fallback card when external photo is not loaded
      const grad = ctx.createLinearGradient(-drawW * 0.5, -drawH * 0.5, drawW * 0.5, drawH * 0.5);
      grad.addColorStop(0, opts.fallbackColorA || '#0f172a');
      grad.addColorStop(0.5, opts.fallbackColorB || '#1e3a8a');
      grad.addColorStop(1, opts.fallbackColorC || '#0284c7');
      ctx.fillStyle = grad;
      ctx.fillRect(-drawW * 0.5, -drawH * 0.5, drawW, drawH);

      // Subtle inner parallax grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1.5 * S;
      const step = 48 * S;
      for (let gx = -drawW * 0.5; gx <= drawW * 0.5; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx + panX, -drawH * 0.5);
        ctx.lineTo(gx + panX, drawH * 0.5);
        ctx.stroke();
      }
      if (typeof assetNameOrImg === 'string' && assetNameOrImg) {
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = `600 ${Math.round(22 * S)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(opts.title || assetNameOrImg, panX * 0.6, panY * 0.6);
      }
    }

    // Specular light sweep across card surface
    if (opts.lightSweep !== false) {
      const sweepX = (-0.75 + lightSweep * 1.5) * w;
      const sheen = ctx.createLinearGradient(sweepX - w * 0.28, -h * 0.5, sweepX + w * 0.28, h * 0.5);
      sheen.addColorStop(0, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.5, 'rgba(255,255,255,0.22)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    }
    ctx.restore();

    // Subtle glass rim border
    ctx.strokeStyle = opts.borderColor || 'rgba(255,255,255,0.28)';
    ctx.lineWidth = Number(opts.borderWidth ?? 2 * S);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(-w * 0.5, -h * 0.5, w, h, radius);
    } else {
      ctx.rect(-w * 0.5, -h * 0.5, w, h);
    }
    ctx.stroke();

    ctx.restore();
    return true;
  }

  return {
    drawPhotoParallax,
  };
}

// ---------------------------------------------------------------------------
// 4. TRUE 3D DEPTH-OF-FIELD (BOKEH) & RACK FOCUS POST-PASS (3D LAYER ONLY)
// ---------------------------------------------------------------------------
function applyStudio3DDepthOfFieldPost(targetCtx, domCanvas, cam, dofState, W, H, isExportMode) {
  if (!targetCtx || !domCanvas) return false;
  if (!dofState || !dofState.enabled || dofState.aperture <= 0.0005) {
    targetCtx.drawImage(domCanvas, 0, 0, W, H);
    return false;
  }

  // Compute distance from camera to focal target vs scene average depth
  let targetDist = Number(dofState.focusDistance ?? 4.5);
  if (dofState.focusTarget && cam && cam.position) {
    const tObj = dofState.focusTarget.group || dofState.focusTarget.root || dofState.focusTarget;
    const pos = tObj && (tObj.position || tObj);
    if (pos && typeof pos.x === 'number') {
      const dx = pos.x - cam.position.x;
      const dy = (pos.y ?? 0) - cam.position.y;
      const dz = (pos.z ?? 0) - cam.position.z;
      targetDist = Math.hypot(dx, dy, dz);
    }
  }

  const camDist = cam && cam.position ? Math.hypot(cam.position.x, cam.position.y, cam.position.z) : 5.0;
  const defocusDelta = Math.abs(camDist - targetDist);
  const aperture = clamp(Number(dofState.aperture ?? 0.04), 0, 1);

  // Base draw of sharp 3D canvas
  targetCtx.drawImage(domCanvas, 0, 0, W, H);

  // Apply multi-tap bokeh ring blend ONLY on the 3D canvas transfer (never touches 2D HUD)
  const blurRadiusPx = clamp((defocusDelta * 2.8 + 1.4) * aperture * (isExportMode ? 18 : 9), 0.5, isExportMode ? 14 : 7);
  if (blurRadiusPx < 0.6) return true;

  const taps = isExportMode ? 6 : 4;
  const ringAlpha = clamp(aperture * (0.28 + Math.min(0.45, defocusDelta * 0.14)), 0.06, 0.52) / taps;

  targetCtx.save();
  targetCtx.globalAlpha = ringAlpha;
  for (let i = 0; i < taps; i++) {
    const angle = (i / taps) * Math.PI * 2;
    const ox = Math.cos(angle) * blurRadiusPx;
    const oy = Math.sin(angle) * blurRadiusPx;
    targetCtx.drawImage(domCanvas, ox, oy, W, H);
  }
  targetCtx.restore();
  return true;
}

function lerpHexColor(hexA, hexB, t) {
  const u = clamp(Number(t) || 0, 0, 1);
  const rA = (hexA >> 16) & 0xff;
  const gA = (hexA >> 8) & 0xff;
  const bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff;
  const gB = (hexB >> 8) & 0xff;
  const bB = hexB & 0xff;
  const r = Math.round(rA + (rB - rA) * u);
  const g = Math.round(gA + (gB - gA) * u);
  const b = Math.round(bA + (bB - bA) * u);
  return (r << 16) | (g << 8) | b;
}
