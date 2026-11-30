import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProjectStore } from '../electron/storage/projectStore';

test('ProjectStore saves atomically, migrates Android v40 JSON, duplicates, deletes, and manages recovery snapshots', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ctvs-store-test-'));
  try {
    const store = new ProjectStore(tmpRoot);
    const initial = store.loadOrCreateDefault();
    assert.equal(initial.length, 1);
    assert.ok(initial[0].script.includes('/*<studio-meta>'));

    // Import legacy Android v40 JSON
    const androidV40Json = JSON.stringify({
      projectId: 'android-v40-demo',
      schemaVersion: 40,
      name: 'Android Exported Project',
      script: 'ctx.fillRect(0, 0, W, H);',
      width: 1080,
      height: 1920,
      fps: 30,
      durationSeconds: 10,
      audioAmbience: 'botanical_air',
      musicBed: 'lofi_warm_piano',
      sfxCues: [{ at: 1.2, type: 'bubble_pop', gain: 0.9 }],
    });
    const imported = store.importFromJsonString(androidV40Json);
    assert.equal(imported.schemaVersion, 50);
    assert.equal(imported.audio.ambienceType, 'botanical_air');
    assert.equal(imported.audio.musicBed, 'lofi_warm_piano');
    assert.equal(imported.audio.sfxCues.length, 1);

    // Duplicate & delete
    const dup = store.duplicate(imported.projectId);
    assert.notEqual(dup.projectId, imported.projectId);
    assert.ok(dup.name.includes('(Copy)'));
    assert.equal(store.delete(dup.projectId), true);
    assert.equal(store.getById(dup.projectId), null);

    // Recovery snapshot lifecycle
    store.saveRecoverySnapshot(imported);
    const snap = store.getRecoverySnapshot();
    assert.ok(snap && snap.projectId === imported.projectId);
    store.clearRecoverySnapshot();
    assert.equal(store.getRecoverySnapshot(), null);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
