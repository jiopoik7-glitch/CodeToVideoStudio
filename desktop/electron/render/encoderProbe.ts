import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { EncoderPreference, EncoderProbeResult } from '../../src/shared/projectTypes';

const execFileAsync = promisify(execFile);

export type ConcreteEncoder = Exclude<EncoderPreference, 'auto'>;

const ENCODER_PRIORITY: readonly ConcreteEncoder[] = [
  'h264_nvenc',
  'h264_qsv',
  'h264_amf',
  'libx264',
];

async function getFfmpegVersion(ffmpegPath: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync(ffmpegPath, ['-version'], { timeout: 5000 });
    const firstLine = stdout.split(/\r?\n/)[0] ?? 'unknown';
    return firstLine.trim();
  } catch {
    return 'unavailable';
  }
}

async function listCompiledEncoders(ffmpegPath: string): Promise<Set<string>> {
  const set = new Set<string>();
  try {
    const { stdout } = await execFileAsync(ffmpegPath, ['-hide_banner', '-encoders'], { timeout: 5000 });
    for (const enc of ENCODER_PRIORITY) {
      if (new RegExp(`\\b${enc}\\b`).test(stdout)) {
        set.add(enc);
      }
    }
  } catch {
    // ignore
  }
  return set;
}

/**
 * Real runtime dummy-frame hardware probe: verifies GPU driver & encoder actually initialize
 * rather than trusting `-encoders` compilation flags alone.
 */
async function testEncoderRuntime(ffmpegPath: string, encoder: ConcreteEncoder): Promise<{ ok: boolean; reason?: string }> {
  try {
    await execFileAsync(
      ffmpegPath,
      [
        '-hide_banner',
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=256x256:r=30:d=0.14',
        '-frames:v',
        '4',
        '-c:v',
        encoder,
        '-pix_fmt',
        'yuv420p',
        '-f',
        'null',
        '-',
      ],
      { timeout: 6000 }
    );
    return { ok: true };
  } catch (err) {
    const msg = (err as { stderr?: string; message?: string })?.stderr || (err as Error).message || 'probe failed';
    return { ok: false, reason: msg.split(/\r?\n/).find(Boolean)?.slice(0, 140) || 'probe failed' };
  }
}

export function selectBestEncoder(
  available: EncoderProbeResult['availableEncoders'],
  preference: EncoderPreference = 'auto'
): ConcreteEncoder {
  if (preference !== 'auto' && available[preference]) {
    return preference;
  }
  for (const enc of ENCODER_PRIORITY) {
    if (available[enc]) return enc;
  }
  return 'libx264';
}

export async function probeHardwareEncoders(opts: {
  ffmpegPath: string | null;
  ffprobePath: string | null;
  runtimeTester?: (ffmpegPath: string, encoder: ConcreteEncoder) => Promise<{ ok: boolean; reason?: string }>;
}): Promise<EncoderProbeResult> {
  const notes: string[] = [];
  const available: EncoderProbeResult['availableEncoders'] = {
    h264_nvenc: false,
    h264_qsv: false,
    h264_amf: false,
    libx264: false,
  };

  if (!opts.ffmpegPath) {
    notes.push('FFmpeg binary not found. Place ffmpeg.exe in resources/bin/win32-x64 or set CTVS_FFMPEG_PATH.');
    return {
      ffmpegPath: null,
      ffprobePath: opts.ffprobePath,
      ffmpegVersion: 'not installed',
      selectedEncoder: 'libx264',
      availableEncoders: available,
      probeNotes: notes,
      probedAtIso: new Date().toISOString(),
    };
  }

  const version = await getFfmpegVersion(opts.ffmpegPath);
  const compiled = opts.runtimeTester ? new Set<string>(ENCODER_PRIORITY) : await listCompiledEncoders(opts.ffmpegPath);
  const tester = opts.runtimeTester ?? testEncoderRuntime;

  for (const enc of ENCODER_PRIORITY) {
    if (!compiled.has(enc)) {
      notes.push(`${enc}: not compiled in this FFmpeg build`);
      continue;
    }
    const res = await tester(opts.ffmpegPath, enc);
    available[enc] = res.ok;
    if (res.ok) {
      notes.push(`${enc}: verified working`);
    } else {
      notes.push(`${enc}: unavailable (${res.reason ?? 'driver not detected'})`);
    }
  }

  const selectedEncoder = selectBestEncoder(available, 'auto');

  return {
    ffmpegPath: opts.ffmpegPath,
    ffprobePath: opts.ffprobePath,
    ffmpegVersion: version,
    selectedEncoder,
    availableEncoders: available,
    probeNotes: notes,
    probedAtIso: new Date().toISOString(),
  };
}
