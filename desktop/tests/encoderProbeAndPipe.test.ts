import test from 'node:test';
import assert from 'node:assert/strict';
import { probeHardwareEncoders, selectBestEncoder } from '../electron/render/encoderProbe';
import { buildFfmpegExportArgs } from '../electron/render/ffmpegExportPipeline';
import { locateFfmpegBinaries } from '../electron/render/ffmpegLocator';

test('selectBestEncoder strictly follows NVENC -> QSV -> AMF -> libx264 priority and honors explicit preference', () => {
  assert.equal(
    selectBestEncoder({ h264_nvenc: true, h264_qsv: true, h264_amf: true, libx264: true }, 'auto'),
    'h264_nvenc'
  );
  assert.equal(
    selectBestEncoder({ h264_nvenc: false, h264_qsv: true, h264_amf: true, libx264: true }, 'auto'),
    'h264_qsv'
  );
  assert.equal(
    selectBestEncoder({ h264_nvenc: false, h264_qsv: false, h264_amf: true, libx264: true }, 'auto'),
    'h264_amf'
  );
  assert.equal(
    selectBestEncoder({ h264_nvenc: false, h264_qsv: false, h264_amf: false, libx264: true }, 'auto'),
    'libx264'
  );
  // Explicit preference falls back gracefully if unavailable
  assert.equal(
    selectBestEncoder({ h264_nvenc: false, h264_qsv: false, h264_amf: false, libx264: true }, 'h264_nvenc'),
    'libx264'
  );
});

test('probeHardwareEncoders falls back cleanly when GPU drivers fail dummy-frame probe', async () => {
  const bins = locateFfmpegBinaries();
  const mockRes = await probeHardwareEncoders({
    ffmpegPath: bins.ffmpegPath ?? '/usr/bin/ffmpeg',
    ffprobePath: bins.ffprobePath,
    runtimeTester: async (_ff, enc) =>
      enc === 'libx264' ? { ok: true } : { ok: false, reason: 'No GPU driver in test container' },
  });
  assert.equal(mockRes.selectedEncoder, 'libx264');
  assert.equal(mockRes.availableEncoders.h264_nvenc, false);
  assert.equal(mockRes.availableEncoders.libx264, true);
});

test('buildFfmpegExportArgs builds valid yuv420p + faststart + 48 kHz AAC 192k args for all 4 encoders', () => {
  for (const encoder of ['h264_nvenc', 'h264_qsv', 'h264_amf', 'libx264'] as const) {
    const args = buildFfmpegExportArgs({
      ffmpegPath: 'ffmpeg',
      width: 1920,
      height: 1080,
      fps: 60,
      encoder,
      quality: 'high',
      outputPath: '/tmp/out.mp4',
      audioWavPath: '/tmp/mix.wav',
      audioBitrateKbps: 192,
    });
    assert.ok(args.includes(encoder));
    assert.ok(args.includes('yuv420p'));
    assert.ok(args.includes('+faststart'));
    assert.ok(args.includes('aac'));
    assert.ok(args.includes('48000'));
    assert.ok(args.includes('192k'));
  }
});
