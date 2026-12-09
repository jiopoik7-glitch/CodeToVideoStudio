import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const rootDir = process.cwd();
const enginePath = path.join(rootDir, 'app/src/main/assets/web/studio-engine.js');
const studioJsPath = path.join(rootDir, 'app/src/main/assets/web/studio.js');

function loadStudioEngine() {
  const code = fs.readFileSync(enginePath, 'utf8');
  const sandbox = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Map,
    Set,
    Promise,
    Uint8Array,
    Uint8ClampedArray,
    Float32Array,
    Int32Array,
    ArrayBuffer,
    setTimeout,
    clearTimeout,
    performance: { now: () => 0 }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.runInNewContext(code, sandbox);
  return sandbox.StudioEngine;
}

test('html-sandbox builds hardened srcdoc with strict CSP and NO allow-same-origin', () => {
  const engine = loadStudioEngine();
  assert.equal(typeof engine.buildHardenedHtmlSandboxDoc, 'function');
  assert.equal(typeof engine.validateSandboxBridgeMessage, 'function');
  assert.equal(typeof engine.isAllowedLocalVaultPath, 'function');

  const doc = engine.buildHardenedHtmlSandboxDoc('<div class="card">Hello</div>', {
    W: 540,
    H: 960,
    projectSessionId: 'sess_test_1',
    sessionNonce: '0123456789abcdef0123456789abcdef',
    props: { title: 'Demo' }
  });

  assert.match(doc, /Content-Security-Policy/);
  assert.match(doc, /connect-src 'none'/);
  assert.match(doc, /frame-src 'none'/);
  assert.match(doc, /studioVault/);

  const routerSrc = fs.readFileSync(path.join(rootDir, 'scripts/worker_parts/04k_omni_router.js'), 'utf8');
  const routerCodeOnly = routerSrc
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  assert.match(routerCodeOnly, /iframe\.setAttribute\("sandbox", "allow-scripts"\)/);
  assert.equal(routerCodeOnly.includes('allow-same-origin'), false, 'html-sandbox must NEVER enable allow-same-origin');
});

test('html-sandbox postMessage bridge rejects spoofed null origin, wrong nonce, wrong source, external URLs, and oversized payloads', () => {
  const engine = loadStudioEngine();
  const fakeWindow = { id: 'sandbox_win' };
  const otherWindow = { id: 'attacker_win' };
  const expected = {
    active: true,
    projectSessionId: 'sess_valid',
    sessionNonce: 'abcdef0123456789abcdef0123456789'
  };

  const validMsg = {
    protocolVersion: 2,
    channel: 'sandbox',
    projectSessionId: 'sess_valid',
    sessionNonce: 'abcdef0123456789abcdef0123456789',
    requestId: 'vault_1',
    type: 'requestVaultAsset',
    assetPath: '/vault/abc123.png'
  };

  // Valid message succeeds
  assert.equal(engine.validateSandboxBridgeMessage(validMsg, expected, fakeWindow, fakeWindow).ok, true);

  // Wrong event.source rejected even if message has valid fields
  assert.equal(engine.validateSandboxBridgeMessage(validMsg, expected, otherWindow, fakeWindow).reason, 'source_mismatch');

  // Wrong nonce rejected (never trusts opaque origin "null" alone)
  assert.equal(
    engine.validateSandboxBridgeMessage({ ...validMsg, sessionNonce: 'wrong_nonce_0000000000' }, expected, fakeWindow, fakeWindow).reason,
    'nonce_mismatch'
  );

  // Wrong projectSessionId rejected
  assert.equal(
    engine.validateSandboxBridgeMessage({ ...validMsg, projectSessionId: 'sess_stale' }, expected, fakeWindow, fakeWindow).reason,
    'session_id_mismatch'
  );

  // Inactive session rejected
  assert.equal(
    engine.validateSandboxBridgeMessage(validMsg, { ...expected, active: false }, fakeWindow, fakeWindow).reason,
    'inactive_session'
  );

  // Disallowed message type rejected
  assert.equal(
    engine.validateSandboxBridgeMessage({ ...validMsg, type: 'execNative' }, expected, fakeWindow, fakeWindow).reason,
    'disallowed_type'
  );

  // External URLs and path traversal rejected in local vault bridge
  assert.equal(engine.isAllowedLocalVaultPath('/vault/abc_123.webp'), true);
  assert.equal(engine.isAllowedLocalVaultPath('/media/logo.png'), true);
  assert.equal(engine.isAllowedLocalVaultPath('https://evil.example/a.png'), false);
  assert.equal(engine.isAllowedLocalVaultPath('/vault/../secret.txt'), false);
  assert.equal(engine.isAllowedLocalVaultPath('/vault/%2e%2e/secret.txt'), false);
  assert.equal(
    engine.validateSandboxBridgeMessage({ ...validMsg, assetPath: 'https://evil.example/x.png' }, expected, fakeWindow, fakeWindow).reason,
    'disallowed_asset_path'
  );

  // Oversized message rejected (> 64 KB)
  const hugeMsg = { ...validMsg, type: 'sandboxError', message: 'A'.repeat(70000) };
  assert.equal(
    engine.validateSandboxBridgeMessage(hugeMsg, expected, fakeWindow, fakeWindow).reason,
    'payload_too_large'
  );
});

test('studio.js hides window.studioNative in private closure, supports BridgeProtocolV2 setProjectSession, and fails closed on missing preflight', async () => {
  const studioJs = fs.readFileSync(studioJsPath, 'utf8');
  const sentMessages = [];
  const mockCanvas = {
    width: 540,
    height: 960,
    getContext: () => ({ clearRect() {} })
  };
  const mockEngine = {
    init: async () => ({ fontsLoaded: true, threeLoaded: true, softwareGpu: false }),
    getStatus: () => ({ fontsLoaded: true, threeLoaded: true, softwareGpu: false }),
    renderPreviewToCanvas: async (_c, job) => ({
      width: job.W,
      height: job.H,
      renderMs: 4.2,
      runtimeMode: 'studio-v6',
      fontsLoaded: true,
      threeLoaded: true,
      uses3d: false,
      blankFrame: false,
      softwareGpu: false
    }),
    runPreFlight: null
  };

  const sandbox = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Promise,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    document: {
      getElementById: (id) => (id === 'preview' ? mockCanvas : null)
    },
    StudioEngine: mockEngine,
    studioNative: {
      postMessage: (msg) => sentMessages.push(JSON.parse(msg))
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(studioJs, sandbox);

  // Wait for startInit microtasks
  await new Promise((r) => setTimeout(r, 20));

  // Global window.studioNative MUST be undefined and non-writable
  assert.equal(sandbox.window.studioNative, undefined);
  assert.equal(sandbox.window.studioRuntimeStatus().nativeBridgeExposedGlobally, false);
  assert.equal(sandbox.window.studioRuntimeStatus().exportSupported, true);

  // Set project session once, then send compact <2KB preview delta
  const ok = sandbox.window.setProjectSession({
    protocolVersion: 2,
    projectSessionId: 'sess_bridge_test',
    payload: {
      sourceBody: 'ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);',
      fps: 30,
      D: 5,
      totalFrames: 150,
      seed: 42
    }
  });
  assert.equal(ok, true);

  sandbox.window.renderPreview({
    protocolVersion: 2,
    channel: 'preview',
    requestId: 'prev_1',
    projectSessionId: 'sess_bridge_test',
    sequence: 1,
    generation: 1,
    frame: 5,
    W: 540,
    H: 960,
    previewProfile: 'fast_playback'
  });

  await new Promise((r) => setTimeout(r, 30));

  const previewOk = sentMessages.find((m) => m.type === 'previewOk');
  assert.ok(previewOk, 'Expected previewOk message via private nativeBridge closure');
  assert.equal(previewOk.protocolVersion, 2);
  assert.equal(previewOk.projectSessionId, 'sess_bridge_test');
  assert.equal(previewOk.frame, 5);

  // runPreFlight must FAIL-CLOSED when engine.runPreFlight is unavailable
  sandbox.window.runPreFlight({ token: 'pf_1', projectSessionId: 'sess_bridge_test' });
  const pfMsg = sentMessages.find((m) => m.type === 'preFlightResult');
  assert.ok(pfMsg, 'Expected preFlightResult message');
  assert.equal(pfMsg.allowExport, false);
  assert.equal(pfMsg.status, 'BLOCKED BY ERRORS');
});

test('p5-native caches compiled runner in __omniP5Cache and isolates user scope from p5Api parameters', () => {
  const routerSrc = fs.readFileSync(path.join(rootDir, 'scripts/worker_parts/04k_omni_router.js'), 'utf8');
  assert.match(routerSrc, /__omniP5Cache\.source === code/);
  assert.match(routerSrc, /return \(function\(\) \{/);
});
