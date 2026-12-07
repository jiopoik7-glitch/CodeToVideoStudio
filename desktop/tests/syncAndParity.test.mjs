import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DESKTOP_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(DESKTOP_ROOT, '..');

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

test('sync-engine.mjs builds studio-engine.js with 100% SHA-256 parity to Android studio-engine.js', () => {
  const out = execFileSync(process.execPath, [path.join(DESKTOP_ROOT, 'scripts', 'sync-engine.mjs')], {
    encoding: 'utf8',
  });
  const summary = JSON.parse(out);
  assert.equal(summary.status, 'ok');
  assert.equal(summary.engineModules, 28);
  assert.equal(summary.engineParityWithAndroid, true);
  assert.equal(summary.fontsSynced, 4);
  assert.equal(summary.wavsSynced, 24);
  assert.equal(summary.sfxCatalogEntries, 317);
  assert.equal(summary.bgmPresets, 7);
  assert.equal(summary.templatesSynced, 19);
  assert.equal(summary.v50FeatureDemos, 6);
  assert.equal(summary.v50WizardFeatures, 18);

  const desktopEngine = path.join(DESKTOP_ROOT, 'public', 'engine', 'studio-engine.js');
  const androidEngine = path.join(REPO_ROOT, 'app', 'src', 'main', 'assets', 'web', 'studio-engine.js');
  assert.equal(sha256File(desktopEngine), sha256File(androidEngine));
});

test('worker_parts ASCII sort places 04d0..04d5 before 04d and 04m1..04m5 strictly before 05_studio_2d_entry.js', () => {
  const engineSrc = fs.readFileSync(path.join(DESKTOP_ROOT, 'public', 'engine', 'studio-engine.js'), 'utf8');
  const idxCalib = engineSrc.indexOf('scripts/worker_parts/04d0_studio3d_calibration.js');
  const idxVfx = engineSrc.indexOf('scripts/worker_parts/04d5_studio3d_vfx_props.js');
  const idxThree = engineSrc.indexOf('scripts/worker_parts/04d_studio3d_three.js');
  const idxV11Core = engineSrc.indexOf('scripts/worker_parts/04m1_v11_runtime_core.js');
  const idxV115Light = engineSrc.indexOf('scripts/worker_parts/04m4b_v115_light_anim.js');
  const idxV11Post = engineSrc.indexOf('scripts/worker_parts/04m5_v11_post_hud_preflight.js');
  const idxEntry = engineSrc.indexOf('scripts/worker_parts/05_studio_2d_entry.js');
  assert.ok(idxCalib > 0 && idxVfx > idxCalib && idxThree > idxVfx, 'ASCII 04d module order violated');
  assert.ok(idxV11Core > idxThree && idxV115Light > idxV11Core && idxV11Post > idxV115Light && idxEntry > idxV11Post, 'ASCII 04m v11/v11.5 module order violated');
});

test('all 4 TTF fonts, Three.js r149, and 24 WAVs are staged cleanly for offline runtime', () => {
  const fonts = ['inter.ttf', 'jetbrains_mono.ttf', 'playfair_display.ttf', 'plus_jakarta_sans.ttf'];
  for (const font of fonts) {
    const p = path.join(DESKTOP_ROOT, 'public', 'fonts', font);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 10_000, `Missing font ${font}`);
  }
  const threePath = path.join(DESKTOP_ROOT, 'public', 'libs', 'three.min.js');
  assert.ok(fs.existsSync(threePath));
  assert.match(fs.readFileSync(threePath, 'utf8').slice(0, 400), /"149"/);

  const wavDir = path.join(DESKTOP_ROOT, 'resources', 'sfx');
  const wavs = fs.readdirSync(wavDir).filter((f) => f.endsWith('.wav'));
  assert.equal(wavs.length, 24);
});
