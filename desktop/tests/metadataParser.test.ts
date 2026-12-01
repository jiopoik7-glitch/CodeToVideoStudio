import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSubtitlesToSrt,
  parseFlexibleDurationSeconds,
  parseProjectMetadata,
  parseSubtitlesText,
  validateScriptHealth,
  writeBackMetadata,
} from '../src/shared/metadataParser';
import { ALL_TEMPLATES, FEATURE_DEMOS, buildCopyableMasterPromptV50 } from '../src/shared/masterPromptV50';

test('parseFlexibleDurationSeconds parses numeric, suffixed, and MM:SS formats', () => {
  assert.equal(parseFlexibleDurationSeconds(30), 30);
  assert.equal(parseFlexibleDurationSeconds('45s'), 45);
  assert.equal(parseFlexibleDurationSeconds('01:30'), 90);
  assert.equal(parseFlexibleDurationSeconds('5m'), 180); // clamped to MAX_DURATION_SECONDS
  assert.equal(parseFlexibleDurationSeconds('invalid'), null);
});

test('parseProjectMetadata parses schema v11..v50 props, scenes, audio cues, and P.<key> inference', () => {
  const sampleScript = `/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Rocket Physics Demo",
  "defaultDurationSeconds": 15,
  "seed": 777,
  "colorGrade": "apple_clean",
  "props": [
    { "key": "headline", "label": "Headline", "type": "TEXT", "value": "LIFTOFF" },
    { "key": "accent", "label": "Accent", "type": "COLOR", "value": "#38BDF8" },
    { "key": "speed", "label": "Speed", "type": "RANGE", "value": "1.5", "min": 0.5, "max": 3 }
  ],
  "music": { "bed": "upbeat_explainer_marimba" },
  "audio": {
    "ambience": "soft_wind",
    "cues": [
      { "at": 0.5, "type": "silk_swoosh", "gain": 0.9, "pan": -0.3, "pitch": 1.1, "reverb": "room" }
    ]
  }
}
</studio-meta>*/
const title = P.headline || "Default";
const extraFlag = P.customBanner;
const s1 = fx.scene(p, 0.0, 0.5);
const s2 = fx.scene(p, 0.5, 1.0);
ctx.fillRect(0, 0, W, H);
`;

  const meta = parseProjectMetadata(sampleScript);
  assert.equal(meta.schemaVersion, 50);
  assert.equal(meta.title, 'Rocket Physics Demo');
  assert.equal(meta.defaultDurationSeconds, 15);
  assert.equal(meta.seed, 777);
  assert.equal(meta.colorGrade, 'apple_clean');
  assert.equal(meta.musicBed, 'upbeat_explainer_marimba');
  assert.equal(meta.audioAmbience, 'soft_wind');
  assert.equal(meta.sfxCues.length, 1);
  assert.equal(meta.sfxCues[0].reverb, 'room');
  assert.equal(meta.props.length, 4); // 3 declared + 1 inferred P.customBanner
  assert.equal(meta.scenes.length, 2);
  assert.equal(meta.scenes[1].startSec, 7.5);
  assert.equal(meta.scenes[1].endSec, 15);
});

test('writeBackMetadata preserves user code body while updating props and audio cues', () => {
  const orig = `/*<studio-meta>\n{"schemaVersion": 50, "title": "Old"}\n</studio-meta>*/\nctx.fillRect(0, 0, W, H);`;
  const updated = writeBackMetadata(orig, {
    title: 'New Title',
    durationSeconds: 20,
    musicBed: 'lofi_warm_piano',
  });
  assert.ok(updated.includes('ctx.fillRect(0, 0, W, H);'));
  const reParsed = parseProjectMetadata(updated);
  assert.equal(reParsed.title, 'New Title');
  assert.equal(reParsed.defaultDurationSeconds, 20);
  assert.equal(reParsed.musicBed, 'lofi_warm_piano');
});

test('parseSubtitlesText supports SRT, simple start-end lines, plain text auto-timing, and SRT round-trip', () => {
  const srt = `1\n00:00:00,500 --> 00:00:02,250\nHello desktop studio\n\n2\n00:00:02,500 --> 00:00:05,000\nSecond caption line`;
  const parsedSrt = parseSubtitlesText(srt, 10);
  assert.equal(parsedSrt.length, 2);
  assert.equal(parsedSrt[0].startSec, 0.5);
  assert.equal(parsedSrt[0].endSec, 2.25);
  assert.ok(formatSubtitlesToSrt(parsedSrt).includes('00:00:00,500 --> 00:00:02,250'));

  const simple = parseSubtitlesText('0.0-2.0: Intro\n2.0-4.5: Climax', 6);
  assert.equal(simple.length, 2);
  assert.equal(simple[1].text, 'Climax');

  const plain = parseSubtitlesText('Line one\nLine two', 8);
  assert.equal(plain.length, 2);
  assert.equal(plain[0].startSec, 0);
  assert.equal(plain[1].startSec, 4);
});

test('validateScriptHealth detects unbalanced brackets, blocked APIs, and validates all 25 synced templates/demos', () => {
  const bad = validateScriptHealth('function render() { ctx.fillRect(0, 0, W, H);');
  assert.equal(bad.status, 'ERROR');

  const blocked = validateScriptHealth('fetch("https://example.com"); ctx.fillRect(0,0,W,H);');
  assert.equal(blocked.status, 'WARNING');

  for (const demo of FEATURE_DEMOS) {
    const rep = validateScriptHealth(demo.demoScript);
    assert.notEqual(rep.status, 'ERROR', `v5.0 Feature Demo ${demo.id} failed health check`);
  }
  for (const tpl of ALL_TEMPLATES) {
    const rep = validateScriptHealth(tpl.script);
    assert.notEqual(rep.status, 'ERROR', `Template ${tpl.id} failed health check`);
  }
});

test('parseProjectMetadata matches Android parity for audio.bgmPreset, audio.bgm, and object-format subtitles', () => {
  const scriptWithParityMeta = `/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Android Parity Check",
  "defaultDurationSeconds": 10,
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "ambience": "warm_room_tone",
    "cues": [{ "at": 0.5, "sfx": "editorial_paper_fold", "gain": 0.7 }]
  },
  "subtitles": {
    "enabled": true,
    "preset": "pill_highlight",
    "accentColor": "#2563EB",
    "yRatio": 0.84,
    "cues": [
      { "start": 0.2, "end": 3.5, "text": "Baris pertama sinkron" },
      { "start": 3.6, "end": 7.0, "text": "Baris kedua sinkron" }
    ]
  }
}
</studio-meta>*/
ctx.fillRect(0, 0, W, H);
`;
  const parsed = parseProjectMetadata(scriptWithParityMeta);
  assert.equal(parsed.musicBed, 'editorial_minimal_pad');
  assert.equal(parsed.audioAmbience, 'warm_room_tone');
  assert.equal(parsed.subtitles.length, 2);
  assert.equal(parsed.subtitles[0].startSec, 0.2);
  assert.equal(parsed.subtitles[0].text, 'Baris pertama sinkron');
  assert.equal(parsed.subtitles[1].endSec, 7.0);

  const bgmAliasScript = `/*<studio-meta>{"audio":{"bgm":"lofi_warm_piano"}}</studio-meta>*/ctx.fillRect(0,0,W,H);`;
  assert.equal(parseProjectMetadata(bgmAliasScript).musicBed, 'lofi_warm_piano');
});

test('buildCopyableMasterPromptV50 is populated from MasterPromptV50.kt with resolved SfxCatalog and zero ghost APIs', () => {
  const prompt = buildCopyableMasterPromptV50();
  assert.ok(prompt.length > 1000, `Expected populated Master Prompt v5.0, got length ${prompt.length}`);
  assert.ok(!prompt.includes('${SfxCatalog.'), 'Unresolved Kotlin SfxCatalog interpolation found in desktop master prompt');
  assert.ok(prompt.includes('ui.safeRect'), 'Master prompt must include ui.safeRect');
  assert.ok(prompt.includes('rm.beatSpring'), 'Master prompt must include rm.beatSpring');
  assert.ok(prompt.includes('sc.addRoundedBox'), 'Master prompt must include sc.addRoundedBox');
  assert.ok(prompt.includes('editorial_paper_fold'), 'Master prompt must include resolved SfxCatalog IDs');
  assert.ok(!prompt.includes('rm.beatPump'), 'Master prompt must not include ghost API rm.beatPump');
  assert.ok(!prompt.includes('studio3D.buildToonMaterial'), 'Master prompt must not include ghost API studio3D.buildToonMaterial');
  assert.ok(!prompt.includes('sc.addMesh'), 'Master prompt must not include ghost API sc.addMesh');
});

