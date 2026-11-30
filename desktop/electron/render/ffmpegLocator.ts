import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export interface LocatedBinaries {
  ffmpegPath: string | null;
  ffprobePath: string | null;
  source: 'env' | 'bundled' | 'dev-resources' | 'system-path' | 'missing';
}

function isExecutableFile(p: string | undefined | null): p is string {
  if (!p) return false;
  try {
    const st = fs.statSync(p);
    return st.isFile() && st.size > 0;
  } catch {
    return false;
  }
}

function whichBinary(name: string): string | null {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    const out = execFileSync(cmd, [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find(Boolean);
    return out && isExecutableFile(out) ? out : null;
  } catch {
    return null;
  }
}

export function locateFfmpegBinaries(opts?: { resourcesPath?: string; desktopRoot?: string }): LocatedBinaries {
  const exeSuffix = process.platform === 'win32' ? '.exe' : '';
  const ffmpegName = `ffmpeg${exeSuffix}`;
  const ffprobeName = `ffprobe${exeSuffix}`;

  // 1. Explicit env override
  if (isExecutableFile(process.env.CTVS_FFMPEG_PATH)) {
    const envFfmpeg = process.env.CTVS_FFMPEG_PATH;
    const siblingProbe = path.join(path.dirname(envFfmpeg), ffprobeName);
    const envProbe = isExecutableFile(process.env.CTVS_FFPROBE_PATH)
      ? process.env.CTVS_FFPROBE_PATH
      : isExecutableFile(siblingProbe)
        ? siblingProbe
        : whichBinary(ffprobeName);
    return { ffmpegPath: envFfmpeg, ffprobePath: envProbe, source: 'env' };
  }

  // 2. Packaged Electron extraResources (Windows x64 BtbN win64-gpl build)
  if (opts?.resourcesPath) {
    const binDir = path.join(opts.resourcesPath, 'bin', `${process.platform}-${process.arch}`);
    const bundledFfmpeg = path.join(binDir, ffmpegName);
    const bundledFfprobe = path.join(binDir, ffprobeName);
    if (isExecutableFile(bundledFfmpeg)) {
      return {
        ffmpegPath: bundledFfmpeg,
        ffprobePath: isExecutableFile(bundledFfprobe) ? bundledFfprobe : whichBinary(ffprobeName),
        source: 'bundled',
      };
    }
  }

  // 3. Local dev desktop/resources/bin/<platform>-<arch>
  if (opts?.desktopRoot) {
    const devDir = path.join(opts.desktopRoot, 'resources', 'bin', `${process.platform}-${process.arch}`);
    const devFfmpeg = path.join(devDir, ffmpegName);
    const devFfprobe = path.join(devDir, ffprobeName);
    if (isExecutableFile(devFfmpeg)) {
      return {
        ffmpegPath: devFfmpeg,
        ffprobePath: isExecutableFile(devFfprobe) ? devFfprobe : whichBinary(ffprobeName),
        source: 'dev-resources',
      };
    }
  }

  // 4. System PATH fallback (Linux/macOS/Windows dev machines)
  const sysFfmpeg = whichBinary(ffmpegName);
  const sysFfprobe = whichBinary(ffprobeName);
  if (sysFfmpeg) {
    return { ffmpegPath: sysFfmpeg, ffprobePath: sysFfprobe, source: 'system-path' };
  }

  return { ffmpegPath: null, ffprobePath: null, source: 'missing' };
}
