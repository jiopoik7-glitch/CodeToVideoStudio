import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DESKTOP_AUDIO_SAMPLE_RATE,
  ProceduralAudioEngineDesktop,
} from '../electron/audio/proceduralAudioEngine';
import { analyzeAudioEnvelopesAoS } from '../electron/audio/envelopeAnalyzer';
import { decodeWavBufferToStereo, encodeStereoPcm16Wav } from '../electron/audio/wavEncoder';
import { createDefaultAudioConfig } from '../src/shared/projectTypes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SFX_DIR = path.resolve(__dirname, '..', 'resources', 'sfx');

function rms(arr: Float32Array, start = 0, end = arr.length): number {
  let sum = 0;
  const n = Math.max(1, end - start);
  for (let i = start; i < end; i++) sum += arr[i] * arr[i];
  return Math.sqrt(sum / n);
}

test('48 kHz Offline Audio Engine renders valid 48 kHz Stereo 16-bit WAV with bundled WAV + procedural SFX + BGM + Ambience', async () => {
  const engine = new ProceduralAudioEngineDesktop({ sfxDir: SFX_DIR, sampleRate: DESKTOP_AUDIO_SAMPLE_RATE });
  const cfg = createDefaultAudioConfig();
  cfg.musicBed = 'upbeat_explainer_marimba';
  cfg.ambienceType = 'soft_rain';
  cfg.sfxCues = [
    { id: 'c1', atSec: 0.2, type: 'bubble_pop', gain: 0.9, pan: -0.4, pitch: 1.0, reverb: 'room' }, // bundled WAV
    { id: 'c2', atSec: 0.8, type: 'cinema_impact_deep', gain: 0.95, pan: 0.3, pitch: 0.95, reverb: 'hall' }, // procedural DSP
    { id: 'c3', atSec: 1.4, type: 'underwater_plunge', gain: 0.85, pan: 0, pitch: 1.0, reverb: 'underwater' },
  ];

  const mix = await engine.renderFullProjectMix(cfg, 2.0);
  assert.equal(mix.sampleRate, 48000);
  assert.equal(mix.totalSamples, 96000);
  assert.equal(mix.wavBuffer.toString('ascii', 0, 4), 'RIFF');
  assert.equal(mix.wavBuffer.toString('ascii', 8, 12), 'WAVE');
  assert.equal(mix.wavBuffer.readUInt32LE(24), 48000);
  assert.equal(mix.wavBuffer.readUInt16LE(22), 2);
  assert.equal(mix.wavBuffer.readUInt16LE(34), 16);

  const decoded = decodeWavBufferToStereo(mix.wavBuffer);
  assert.ok(decoded && decoded.left.length === 96000);
  assert.ok(rms(decoded.left) > 0.02, 'Rendered audio mix should be non-silent');
});

test('Sidechain Ducking measurably attenuates BGM when Voice Over is active and AoS envelope matches StudioEngine contract', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctvs-vo-test-'));
  try {
    // Generate synthetic 2s VO WAV (silent 0..0.5s, loud speech tone 0.5..1.5s, silent 1.5..2.0s)
    const sr = 48000;
    const n = sr * 2;
    const voL = new Float32Array(n);
    const voR = new Float32Array(n);
    for (let i = Math.round(sr * 0.5); i < Math.round(sr * 1.5); i++) {
      const s = Math.sin((2 * Math.PI * 220 * i) / sr) * 0.7;
      voL[i] = s;
      voR[i] = s;
    }
    const voPath = path.join(tmpDir, 'vo.wav');
    fs.writeFileSync(voPath, encodeStereoPcm16Wav(voL, voR, sr));

    const engine = new ProceduralAudioEngineDesktop({ sfxDir: SFX_DIR, sampleRate: sr });
    const baseCfg = createDefaultAudioConfig();
    baseCfg.voFilePath = voPath;
    baseCfg.voGain = 0.0001; // keep VO trigger via ducking comparison? Better: test ducked vs unducked master RMS during VO window!
    // Actually test with real VO gain = 0.8 and subtract VO contribution or compare ducked vs unducked total energy:
    baseCfg.voGain = 0.85;
    baseCfg.musicBed = 'editorial_minimal_pad';
    baseCfg.bgmGain = 0.75;
    baseCfg.ambienceType = 'none';
    baseCfg.sidechainDucking = true;
    baseCfg.duckingDepth = 0.75;

    const ducked = await engine.renderFullProjectMix(baseCfg, 2.0);
    const unducked = await engine.renderFullProjectMix({ ...baseCfg, sidechainDucking: false }, 2.0);

    // Measure difference between master and VO during active VO window (0.7s..1.3s)
    const s0 = Math.round(sr * 0.7);
    const s1 = Math.round(sr * 1.3);
    const duckedBgmResidual = new Float32Array(s1 - s0);
    const unduckedBgmResidual = new Float32Array(s1 - s0);
    for (let i = s0; i < s1; i++) {
      duckedBgmResidual[i - s0] = ducked.masterLeft[i] - ducked.voLeft[i] * baseCfg.masterGain;
      unduckedBgmResidual[i - s0] = unducked.masterLeft[i] - unducked.voLeft[i] * baseCfg.masterGain;
    }
    assert.ok(
      rms(duckedBgmResidual) < rms(unduckedBgmResidual) * 0.75,
      'Sidechain ducking must significantly attenuate BGM during active VO'
    );

    // Verify AoS audio.react contract expected by StudioEngine (Array.isArray(vo) & Array.isArray(bgm))
    const env = analyzeAudioEnvelopesAoS({
      sampleRate: sr,
      fps: 30,
      totalFrames: 60,
      voLeft: ducked.voLeft,
      voRight: ducked.voRight,
      bgmLeft: ducked.bgmLeft,
      bgmRight: ducked.bgmRight,
    });
    assert.ok(Array.isArray(env.vo) && env.vo.length === 60);
    assert.ok(Array.isArray(env.bgm) && env.bgm.length === 60);
    assert.equal(env.vo[5].active, false); // 0.16s silent
    assert.equal(env.vo[30].active, true); // 1.0s speaking
    assert.ok(env.vo[30].mouthOpen > 0.3);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
