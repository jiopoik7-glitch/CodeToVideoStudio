# Changelog — CodeToVideoStudio / Render Video Code

## [4.0.0] — "Director's Cut OS" (100% Offline Mobile Cinema Studio & Mini-NLE, versionCode 40)

### Added — 4-Track Audio Mixer, True Sidechain Auto-Ducking & Deterministic `audio.react`
- **4 Independent Audio Tracks** (`Voiceover (VO)` with offset & volume, `BGM / Musik` with custom MP3/WAV import or 6 built-in Procedural BGM presets `music.bed`, `Studio SFX (269 entries)` with 3D spatial panning/pitch/reverb, and `Ambience Bed`).
- **True Sidechain Auto-Ducking**: Smooth attack/release ducking of BGM & Ambience whenever VO is actively speaking or an impact/boom SFX fires.
- **Pre-Decoded Deterministic Audio Analysis (`AudioEnvelopeAnalyzer.kt` -> `audio.react`)**: Per-frame deterministic tables for `audio.react.vo(frame)` (`{ rms, peak, active, mouthOpen, syllablePulse }`), `audio.react.bgm(frame)` (`{ rms, bass, mid, treble, beat, beatIntensity, onset }`), and `audio.react.energy(frame)` without non-deterministic real-time `AnalyserNode`.
- **1-Line Auto Lip-Sync & Beat-Sync**: `actor.enableAutoLipSync(true)` (on `studio3D.actor` & `rig2D`), `cam3D.beatPump(intensity)`, and `rm.beatSpring(frame, opts)`.

### Added — Deterministic Physics & Secondary Motion Engine (`phys2D` & `phys3D`)
- **Verlet Chain Simulation (`phys3D.createChain` & `phys2D.createChain`)**: Scrub-safe fixed-timestep seeded solver for hair, hijab, scarf, cat tail, shrimp antenna, rope, cable, and plant stems reacting to inertia and `windForce`.
- **Lightweight Rigid-Body World (`phys3D.world` & `phys2D.world`)**: Gravity, restitution bounce, floor friction, and sphere/box/circle collisions.
- **Volume-Preserving 3D Jelly Deformer (`phys3D.squashStretch(mesh, amount, axis)`)**: Exact volume preservation (`scale_main = 1 + amount`, `scale_perp = 1 / sqrt(1 + amount)`).

### Added — Studio Sound Engine v4.0 (269 SFX/Ambience, 3D Spatial Audio & Procedural BGM `music.bed`)
- **Expanded Catalog to 269 Offline Entries**: 248 Studio SFX & Foley (including Botanical & ASMR Foley, Comedy & Storytelling Timing, Cartoon & Anime Physics, Modern Tech & Creator UI) + 21 Ambience & Weather Beds.
- **3D Spatial Panning, Pitch & Room Reverb**: `sfx.play(id, { time, volume, pan: -1..1, pitch: 0.5..2.0, reverb: 'none'|'room'|'hall'|'underwater' })`.
- **Offline Procedural BGM Composer (`music.bed`)**: 6 duration-adaptive presets (`lofi_warm_piano`, `editorial_minimal_pad`, `upbeat_explainer_marimba`, `dark_suspense_pulse`, `cinematic_emotional_strings`, `playful_toon_plucks`) with automatic 2-second outro chord resolution.

### Added — Cinema 3D VFX, Weather & Smart Props Kit (`studio3D.kit`, `studio3D.weather`, `fx.cinema`)
- **True 3D Depth-of-Field & Rack Focus (`cam3D.setFocus(distanceOrTarget, aperture)`)**: Isolated strictly to the 3D layer so 2D HUD and captions stay 100% razor-sharp.
- **Dynamic Weather & Time-of-Day Engine (`sc.weather`)**: `setTimeOfDay(0..24)` (dawn -> noon -> golden hour -> starry night) + 6 1-line weather presets (`rain`, `snow`, `underwater`, `sunbeams`, `falling_leaves`, `fireflies`).
- **3D Smart Props Library (`sc.kit`)**: `addDeviceMockup`, `addAnimatedBook`, `addChart3D`, `addRoomStage`, `addSoilCrossSection`.
- **2.5D Photo Parallax & Overlay Export Mode**: `fx.cinema.drawPhotoParallax` + Render tab Overlay Export Mode (`normal`, `pure_black`, `chroma_green`).

### Added — Mini-NLE UI/UX Upgrade, Visual Prompt Wizard & 3 v4.0 Showcase Templates
- **Interactive 4-Track Mini-NLE Timeline**: Scenes Track, Dual VO/BGM Waveform Track, Finger-Draggable SFX Pins Track with Spatial Pan/Pitch/Reverb Inspector, and Subtitle Karaoke Track.
- **Fixed `SfxStudioModal.kt` Button Overlap**: Separated `Stop` and `Selesai` into distinct pill buttons with clean layout spacing.
- **1-Tap HD Cover Snapshot (`📸 Cover HD`)**, **Fast Draft Export (`⚡ Draft Kilat 480p`)**, **Batch Auto-Reframe (`📦 Batch 9:16 + 16:9`)**, **Visual Prompt Wizard (`🪄 Wizard`)**, and 3 new v4.0 Showcase Templates.

## [3.1.0] — Toon Cinema Pro & Kinetic Mograph Master (versionCode 31)

### Fixed (Color Pipeline, Overexposure & Layer Isolation)
- **Root-cause overexposure eliminated**: Consolidated tone mapping & exposure into a single canonical pipeline (`configureRendererColorPipeline`), fixed Three.js r149 texture encoding (`sRGBEncoding` for color textures, `LinearEncoding` for bump/roughness maps), calibrated PBR `envMapIntensity` (`0.45`) and matte roughness (`>= 0.75`), raised bloom/halation threshold to `0.88` (strength capped `<= 0.35`), and toned down `fx.glass` glare/rim while defaulting dark readable tint.
- **Strict Layer Isolation (`[BG 2D] -> [World 3D] -> [HUD 2D] -> [Captions]`)**: Added `__studioLayerState` enforcement blocking `fx.grade()` / `fx.shader.postFx()` after HUD/captions draw (`[studio3D:E201]`), removed additive/screen bloom over 2D text, and prevented project-level `colorGradePreset` from firing after HUD.
- **Anti Black-Flash Transitions (`rm.transitionSeries`)**: Fixed `makeSceneContext()` missing `ctx`, and updated `fade` / `zoomBlur` transitions so outgoing Scene A remains opaque (`scale(1 + k * 0.04)`) while incoming Scene B fades cleanly on top (eliminating mid-transition dark dips and `screen` flash glare).
- **Idempotent Lighting Presets**: `sc.addLightingPreset()` now updates canonical lights cleanly without stacking extra lights on repeated calls.
- **Real Fenestrated Monstera 3D (`addPlant3D` + `BOTANICAL_NATURE_3D`)**: Replaced cone/sphere lollipop proxy with Lathe terracotta pot, pebbled soil, arching petioles, and curved heart-shaped fenestrated `monsteraLeaf` blades with veined sRGB color + linear bump textures.

### Added — Toon Cinema Pro (`studio3D` v3.1)
- **Cel-Shaded Toon Material & Ink Outlines**: `sc.mat.toon` (3/4-band `NearestFilter` ramp + cool/warm shadow tint + capped rim), gapless smooth-normal inverted-hull `sc.addOutline` / `sc.enableSceneOutlines` / `sc.disposeOutlines` (constant screen pixel width, skips `InstancedMesh` with `[studio3D:W202]`), screen-space quad-ribbon `sc.addEdgeLines`, and `sc.addBlobShadow`.
- **Geometry Factory (`sc.geo`)**: `roundedBox`, `capsule`, `bean`, `monsteraLeaf`.
- **6 New Calibrated Lighting Presets**: `studio_soft`, `warm_room`, `toon_day`, `toon_night`, `underwater_soft`, `cutaway_flat`.
- **7 Offline Seeded Procedural Story Textures (`sc.tex`)**: `sandCaustics` (with `.update(t)`), `cardboard`, `wireMesh` (`hex`/`square` with opaque `alphaTest: 0.5`), `ceramicTile`, `woodPlank`, `furPattern` (7 patterns), `soilCutaway`, plus `preload`, `dispose`, and 96 MB LRU `stats`.
- **Cutaway & 5 Diorama Kits (`sc.kit`)**: `sc.addCutawayBlock`, `sc.kit.room`, `sc.kit.cardboardBox`, `sc.kit.wireCage`, `sc.kit.aquarium`, `sc.kit.ground`.
- **Expressive Story Actors (`sc.actor`)**: `addChibiHuman`, `addCat` / `addQuadruped`, `addSeaCreature` (`fish`, `shrimp` with stateless 6-iter CCD IK `aimAntenna` and shockwave `snapClaw`), curved 512px quantized face canvas patch with 9 moods, deterministic blink/visemes, and world-space `anchors`.
- **Story Camera, 3D->2D Projection & POV Pass (`sc.cam3D`)**: `sc.projectToScreen`, `sc.worldToScreenRect`, portrait-safe `cam3D.shotPreset` (`fovEff = min(vFov, hFov)`), `cam3D.sequence`, `cam3D.evalCamChain`, `cam3D.follow`, `cam3D.shake`, and 2nd-pass `clearDepth` `cam3D.attachPovProp` (55–70° FOV).
- **Diagnostics & Helpers**: `studio3D.debug.exposureReport`, `studio3D.safe.clampColor`, `studio3D.safe.calibrateFromReport`, `studio3D.anim.{easeOutBack,springDamped,squashStretch}`, `studio3D.rng`, `sc.post.preset`.

### Added — Pure 2D Comic HUD (`ui.comic`) & Captions
- **9 Vector Comic HUD Primitives (`ui.comic`)**: `drawBadgeHeader`, `drawFloatingAlert`, `drawDocumentCard`, `drawCrosshairHud`, `drawComparisonMeter`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag` — zero emoji, zero `ctx.filter`, safe-area clamped, returning `{ x, y, w, h }`.
- **Toon Stroke Captions**: Added `toon_stroke` and `toon_stroke_yellow` presets to `ui.captions` (round stroke-before-fill, crisp offset shadow, max 2 lines, 9:16 bottom safe zone).

### Added — Kinetic Mograph Master Engine (`rm` v3.1) & Tooling
- **Additive Overlapping Camera Physics**: `rm.EZ` (`amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`), `rm.add`, `rm.evalCamChain` returning `{ x, y, z, s, r, vx, vy, speed }`.
- **Precision HUD Primitives**: `rm.measureTextWidth`, `rm.drawKineticRow`, `rm.drawTile`, `rm.drawWaveform`.
- **Templates & Docs**: Added `Toon 3D Story Showcase` (15s 5-beat storyboard), dev-only `v3.1 API Smoke Test`, `scripts/qa_and_audio_tools.py`, updated `skill.md`, `MasterPromptV30.kt`, and `docs/MIGRATION_v3.1.md`.

## [3.0.0] — Remotion & 3D Cinema Ultra (versionCode 30)
- Introduced Remotion Core `rm`, Three.js r149 WebGL2 `studio3D`, 10 `fx.grade` presets, optical `fx.glass`, 180s duration support, Scene Jump Bar, and 108+ offline SFX.
