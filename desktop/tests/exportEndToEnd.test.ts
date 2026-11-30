import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { locateFfmpegBinaries } from '../electron/render/ffmpegLocator';
import { probeHardwareEncoders } from '../electron/render/encoderProbe';
import { FfmpegFramePipeSession } from '../electron/render/ffmpegExportPipeline';
import { validateMp4WithFfprobe } from '../electron/render/ffprobeValidator';
import { ProceduralAudioEngineDesktop } from '../electron/audio/proceduralAudioEngine';
import { createDefaultAudioConfig } from '../src/shared/projectTypes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SFX_DIR = path.resolve(__dirname, '..', 'resources', 'sfx');

test('End-to-End Export Pipeline renders deterministic RGBA frames + 48 kHz WAV into ffprobe-verified H.264/AAC MP4', async () => {
  const bins = locateFfmpegBinaries();
  assert.ok(bins.ffmpegPath, 'FFmpeg must be available in environment for E2E test');
  assert.ok(bins.ffprobePath, 'FFprobe must be available in environment for E2E test');

  const probe = await probeHardwareEncoders({
    ffmpegPath: bins.ffmpegPath,
    ffprobePath: bins.ffprobePath,
  });
  assert.ok(probe.availableEncoders[probe.selectedEncoder], 'At least one H.264 encoder must pass runtime probe');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctvs-e2e-export-'));
  try {
    const width = 320;
    const height = 180;
    const fps = 30;
    const durationSeconds = 1;
    const totalFrames = fps * durationSeconds;

    // 1. Render real 48 kHz 4-track WAV mix
    const audioEngine = new ProceduralAudioEngineDesktop({ sfxDir: SFX_DIR, ffmpegPath: bins.ffmpegPath });
    const audioCfg = createDefaultAudioConfig();
    audioCfg.musicBed = 'editorial_minimal_pad';
    audioCfg.ambienceType = 'warm_editorial_hum';
    audioCfg.sfxCues = [{ id: 's1', atSec: 0.25, type: 'bubble_pop', gain: 0.85, pan: 0, pitch: 1, reverb: 'room' }];

    const mix = await audioEngine.renderFullProjectMix(audioCfg, durationSeconds);
    const wavPath = path.join(tmpDir, 'mix_48k.wav');
    fs.writeFileSync(wavPath, mix.wavBuffer);

    // 2. Stream 30 deterministic animated RGBA frames through FfmpegFramePipeSession
    const outMp4 = path.join(tmpDir, 'verified_output.mp4');
    const pipe = new FfmpegFramePipeSession({
      ffmpegPath: bins.ffmpegPath,
      width,
      height,
      fps,
      encoder: probe.selectedEncoder,
      quality: 'standard',
      outputPath: outMp4,
      audioWavPath: wavPath,
      audioBitrateKbps: 192,
    });

    const frameBuf = Buffer.allocUnsafe(width * height * 4);
    for (let f = 0; f < totalFrames; f++) {
      const r = Math.round((f / totalFrames) * 200) + 20;
      const g = 90;
      const b = 220 - Math.round((f / totalFrames) * 140);
      for (let i = 0; i < frameBuf.length; i += 4) {
        frameBuf[i] = r;
        frameBuf[i + 1] = g;
        frameBuf[i + 2] = b;
        frameBuf[i + 3] = 255;
      }
      await pipe.writeFrameRgba(frameBuf);
    }
    await pipe.finish();

    // 3. Validate MP4 strictly via ffprobe
    const validation = await validateMp4WithFfprobe({
      ffprobePath: bins.ffprobePath,
      filePath: outMp4,
      expectedWidth: width,
      expectedHeight: height,
      expectedFps: fps,
      expectedDurationSeconds: durationSeconds,
      expectAudio: true,
    });

    assert.equal(validation.valid, true, `ffprobe validation errors: ${validation.errors.join('; ')}`);
    assert.equal(validation.videoCodec, 'h264');
    assert.equal(validation.pixelFormat, 'yuv420p');
    assert.equal(validation.width, width);
    assert.equal(validation.height, height);
    assert.equal(validation.hasAudio, true);
    assert.equal(validation.audioCodec, 'aac');
    assert.equal(validation.audioSampleRate, 48000);
    assert.equal(validation.audioChannels, 2);
    assert.ok(validation.fileSizeBytes > 5000);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('FfmpegFramePipeSession cancels cleanly mid-stream without hanging', async () => {
  const bins = locateFfmpegBinaries();
  assert.ok(bins.ffmpegPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctvs-cancel-test-'));
  try {
    const outMp4 = path.join(tmpDir, 'cancelled.mp4');
    const pipe = new FfmpegFramePipeSession({
      ffmpegPath: bins.ffmpegPath,
      width: 160,
      height: 120,
      fps: 30,
      encoder: 'libx264',
      quality: 'draft',
      outputPath: outMp4,
    });
    const frameBuf = Buffer.alloc(160 * 120 * 4, 128);
    await pipe.writeFrameRgba(frameBuf);
    pipe.cancel();
    await assert.rejects(() => pipe.writeFrameRgba(frameBuf), /cancelled/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
