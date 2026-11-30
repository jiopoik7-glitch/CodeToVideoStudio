import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import type { VideoFps, VideoQualityPreset } from '../../src/shared/projectTypes';
import type { ConcreteEncoder } from './encoderProbe';

export interface FfmpegPipeOptions {
  ffmpegPath: string;
  width: number;
  height: number;
  fps: VideoFps;
  encoder: ConcreteEncoder;
  quality: VideoQualityPreset;
  outputPath: string;
  audioWavPath?: string | null;
  audioBitrateKbps?: number;
}

export function buildFfmpegExportArgs(opts: FfmpegPipeOptions): string[] {
  const args: string[] = [
    '-y',
    '-hide_banner',
    '-v',
    'error',
    // Input 0: Raw RGBA frames piped deterministically over stdin
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    `${opts.width}x${opts.height}`,
    '-r',
    String(opts.fps),
    '-i',
    'pipe:0',
  ];

  // Input 1: Optional offline-rendered 48 kHz Stereo 16-bit PCM WAV
  if (opts.audioWavPath) {
    args.push('-i', opts.audioWavPath);
  }

  // Video encoder settings tuned per hardware/software encoder + quality tier
  const bitrateMap: Record<VideoQualityPreset, { crf: number; cq: number; bitrate: string }> = {
    draft: { crf: 25, cq: 27, bitrate: '6M' },
    standard: { crf: 20, cq: 22, bitrate: '12M' },
    high: { crf: 17, cq: 19, bitrate: '20M' },
    master: { crf: 14, cq: 16, bitrate: '35M' },
  };
  const tier = bitrateMap[opts.quality] ?? bitrateMap.high;

  args.push('-map', '0:v:0');
  if (opts.audioWavPath) {
    args.push('-map', '1:a:0');
  }

  args.push('-c:v', opts.encoder);

  if (opts.encoder === 'h264_nvenc') {
    args.push('-preset', opts.quality === 'draft' ? 'p3' : 'p5', '-rc', 'vbr', '-cq', String(tier.cq), '-b:v', '0');
  } else if (opts.encoder === 'h264_qsv') {
    args.push('-preset', opts.quality === 'draft' ? 'veryfast' : 'medium', '-global_quality', String(tier.cq));
  } else if (opts.encoder === 'h264_amf') {
    args.push(
      '-quality',
      opts.quality === 'draft' ? 'speed' : 'quality',
      '-rc',
      'cqp',
      '-qp_i',
      String(tier.cq),
      '-qp_p',
      String(tier.cq)
    );
  } else {
    // libx264 CPU fallback
    args.push(
      '-preset',
      opts.quality === 'draft' ? 'veryfast' : opts.quality === 'master' ? 'slow' : 'medium',
      '-crf',
      String(tier.crf)
    );
  }

  args.push(
    '-pix_fmt',
    'yuv420p',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-colorspace',
    'bt709'
  );

  if (opts.audioWavPath) {
    args.push(
      '-c:a',
      'aac',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-b:a',
      `${opts.audioBitrateKbps ?? 192}k`,
      '-shortest'
    );
  }

  args.push('-movflags', '+faststart', opts.outputPath);
  return args;
}

export function forceKillProcessTree(proc: ChildProcess): void {
  if (!proc || proc.killed || !proc.pid) return;
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore' });
    } else {
      proc.kill('SIGKILL');
    }
  } catch {
    try {
      proc.kill();
    } catch {
      // already exited
    }
  }
}

/**
 * Streaming FFmpeg Raw RGBA Pipe Writer with strict backpressure and clean cancellation.
 */
export class FfmpegFramePipeSession {
  private proc: ChildProcess | null = null;
  private stderrLines: string[] = [];
  private closed = false;
  private cancelled = false;
  private exitPromise: Promise<number>;
  private resolveExit!: (code: number) => void;
  private rejectExit!: (err: Error) => void;

  constructor(private readonly opts: FfmpegPipeOptions) {
    fs.mkdirSync(path.dirname(opts.outputPath), { recursive: true });
    const args = buildFfmpegExportArgs(opts);
    this.proc = spawn(opts.ffmpegPath, args, {
      stdio: ['pipe', 'ignore', 'pipe'],
      windowsHide: true,
    });

    this.exitPromise = new Promise<number>((resolve, reject) => {
      this.resolveExit = resolve;
      this.rejectExit = reject;
    });

    this.proc.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (text) {
        this.stderrLines.push(text);
        if (this.stderrLines.length > 40) this.stderrLines.shift();
      }
    });

    this.proc.on('error', (err) => {
      this.closed = true;
      this.rejectExit(err);
    });

    this.proc.on('close', (code) => {
      this.closed = true;
      this.resolveExit(code ?? -1);
    });
  }

  public async writeFrameRgba(rgba: Uint8Array | Buffer): Promise<void> {
    if (this.cancelled) {
      throw new Error('Export cancelled by user.');
    }
    if (this.closed || !this.proc || !this.proc.stdin) {
      throw new Error(`FFmpeg stdin closed unexpectedly. ${this.getStderrSummary()}`);
    }

    const expectedBytes = this.opts.width * this.opts.height * 4;
    if (rgba.byteLength !== expectedBytes) {
      throw new Error(`Frame RGBA byte size mismatch: expected ${expectedBytes}, got ${rgba.byteLength}`);
    }

    const buf = Buffer.isBuffer(rgba) ? rgba : Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
    const stdin = this.proc.stdin;

    if (!stdin.write(buf)) {
      await new Promise<void>((resolve, reject) => {
        const onDrain = () => {
          cleanup();
          resolve();
        };
        const onError = (err: Error) => {
          cleanup();
          reject(err);
        };
        const onClose = () => {
          cleanup();
          reject(new Error(`FFmpeg closed while waiting for stdin drain. ${this.getStderrSummary()}`));
        };
        const cleanup = () => {
          stdin.off('drain', onDrain);
          stdin.off('error', onError);
          stdin.off('close', onClose);
        };
        stdin.once('drain', onDrain);
        stdin.once('error', onError);
        stdin.once('close', onClose);
      });
    }
  }

  public async finish(): Promise<void> {
    if (this.cancelled) {
      throw new Error('Export cancelled.');
    }
    if (this.proc?.stdin && !this.proc.stdin.writableEnded) {
      this.proc.stdin.end();
    }
    const code = await this.exitPromise;
    if (code !== 0) {
      throw new Error(`FFmpeg exited with code ${code}: ${this.getStderrSummary()}`);
    }
  }

  public cancel(): void {
    this.cancelled = true;
    if (this.proc) {
      try {
        this.proc.stdin?.destroy();
      } catch {
        // ignore
      }
      forceKillProcessTree(this.proc);
    }
  }

  public getStderrSummary(): string {
    return this.stderrLines.join(' | ').slice(-500);
  }
}
