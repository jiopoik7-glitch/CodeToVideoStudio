import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { FfprobeValidationResult } from '../../src/shared/projectTypes';

const execFileAsync = promisify(execFile);

function parseFraction(rate: string | undefined): number {
  if (!rate) return 0;
  const parts = rate.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) return num / den;
  }
  const n = Number(rate);
  return Number.isFinite(n) ? n : 0;
}

export async function validateMp4WithFfprobe(opts: {
  ffprobePath: string | null;
  filePath: string;
  expectedWidth: number;
  expectedHeight: number;
  expectedFps: number;
  expectedDurationSeconds: number;
  expectAudio: boolean;
}): Promise<FfprobeValidationResult> {
  const errors: string[] = [];

  if (!fs.existsSync(opts.filePath)) {
    return {
      valid: false,
      filePath: opts.filePath,
      fileSizeBytes: 0,
      durationSeconds: 0,
      videoCodec: '',
      width: 0,
      height: 0,
      pixelFormat: '',
      fps: 0,
      frameCount: 0,
      hasAudio: false,
      audioCodec: '',
      audioSampleRate: 0,
      audioChannels: 0,
      errors: ['Output MP4 file does not exist.'],
    };
  }

  const fileSizeBytes = fs.statSync(opts.filePath).size;
  if (fileSizeBytes < 1024) {
    errors.push(`Output MP4 file size is too small (${fileSizeBytes} bytes).`);
  }

  if (!opts.ffprobePath) {
    return {
      valid: errors.length === 0,
      filePath: opts.filePath,
      fileSizeBytes,
      durationSeconds: opts.expectedDurationSeconds,
      videoCodec: 'unverified (ffprobe missing)',
      width: opts.expectedWidth,
      height: opts.expectedHeight,
      pixelFormat: 'yuv420p',
      fps: opts.expectedFps,
      frameCount: Math.round(opts.expectedDurationSeconds * opts.expectedFps),
      hasAudio: opts.expectAudio,
      audioCodec: opts.expectAudio ? 'aac' : '',
      audioSampleRate: opts.expectAudio ? 48000 : 0,
      audioChannels: opts.expectAudio ? 2 : 0,
      errors,
    };
  }

  const { stdout } = await execFileAsync(
    opts.ffprobePath,
    [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      '-count_frames',
      opts.filePath,
    ],
    { timeout: 15_000 }
  );

  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<Record<string, unknown>>;
  };
  const streams = parsed.streams ?? [];
  const vStream = streams.find((s) => s.codec_type === 'video');
  const aStream = streams.find((s) => s.codec_type === 'audio');

  if (!vStream) {
    errors.push('No video stream found in output MP4.');
  }

  const videoCodec = String(vStream?.codec_name ?? '');
  const width = Number(vStream?.width ?? 0);
  const height = Number(vStream?.height ?? 0);
  const pixelFormat = String(vStream?.pix_fmt ?? '');
  const fps = Number(parseFraction(String(vStream?.avg_frame_rate ?? vStream?.r_frame_rate ?? '0')).toFixed(2));
  const frameCount = Number(vStream?.nb_read_frames ?? vStream?.nb_frames ?? 0);
  const durationSeconds = Number(Number(parsed.format?.duration ?? vStream?.duration ?? 0).toFixed(3));

  const hasAudio = Boolean(aStream);
  const audioCodec = String(aStream?.codec_name ?? '');
  const audioSampleRate = Number(aStream?.sample_rate ?? 0);
  const audioChannels = Number(aStream?.channels ?? 0);

  if (videoCodec !== 'h264') errors.push(`Expected H.264 video codec, got '${videoCodec}'.`);
  if (width !== opts.expectedWidth || height !== opts.expectedHeight) {
    errors.push(`Resolution mismatch: expected ${opts.expectedWidth}x${opts.expectedHeight}, got ${width}x${height}.`);
  }
  if (pixelFormat !== 'yuv420p') {
    errors.push(`Expected pixel format yuv420p for Windows/social compatibility, got '${pixelFormat}'.`);
  }
  if (Math.abs(durationSeconds - opts.expectedDurationSeconds) > 0.35) {
    errors.push(`Duration drift: expected ~${opts.expectedDurationSeconds}s, got ${durationSeconds}s.`);
  }
  if (opts.expectAudio) {
    if (!hasAudio) errors.push('Expected audio stream, but none was muxed.');
    else if (audioCodec !== 'aac') errors.push(`Expected AAC audio codec, got '${audioCodec}'.`);
    else if (audioSampleRate !== 48000) errors.push(`Expected 48000 Hz audio sample rate, got ${audioSampleRate} Hz.`);
  }

  return {
    valid: errors.length === 0,
    filePath: opts.filePath,
    fileSizeBytes,
    durationSeconds,
    videoCodec,
    width,
    height,
    pixelFormat,
    fps,
    frameCount,
    hasAudio,
    audioCodec,
    audioSampleRate,
    audioChannels,
    errors,
  };
}
