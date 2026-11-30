#!/usr/bin/env node
/**
 * Downloads and verifies Windows x64 FFmpeg GPL build (BtbN/FFmpeg-Builds)
 * containing h264_nvenc, h264_qsv, h264_amf, libx264, aac, ffmpeg.exe, and ffprobe.exe.
 *
 * Used automatically in GitHub Actions (build-windows.yml) and local Windows packaging.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DESKTOP_ROOT = path.resolve(__dirname, '..');
const BIN_DIR = path.join(DESKTOP_ROOT, 'resources', 'bin', 'win32-x64');

// Default to BtbN FFmpeg 7.1 GPL static win64 build (includes NVENC, QSV, AMF, libx264, AAC, ffprobe)
const DEFAULT_URL =
  process.env.CTVS_FFMPEG_WIN64_URL ||
  'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-n7.1-latest-win64-gpl-7.1.zip';
const EXPECTED_SHA256 = (process.env.CTVS_FFMPEG_WIN64_SHA256 || '').trim().toLowerCase();

async function downloadFile(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function findFileRecursive(rootDir, filename) {
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(rootDir, e.name);
    if (e.isDirectory()) {
      const hit = findFileRecursive(full, filename);
      if (hit) return hit;
    } else if (e.name.toLowerCase() === filename.toLowerCase()) {
      return full;
    }
  }
  return null;
}

async function main() {
  fs.mkdirSync(BIN_DIR, { recursive: true });
  const ffmpegOut = path.join(BIN_DIR, 'ffmpeg.exe');
  const ffprobeOut = path.join(BIN_DIR, 'ffprobe.exe');

  if (fs.existsSync(ffmpegOut) && fs.existsSync(ffprobeOut) && process.env.FORCE_FETCH !== '1') {
    console.log('Windows x64 ffmpeg.exe and ffprobe.exe already present in resources/bin/win32-x64.');
    return;
  }

  const tmpDir = path.join(DESKTOP_ROOT, '.tmp-ffmpeg-fetch');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  try {
    const zipPath = path.join(tmpDir, 'ffmpeg-win64.zip');
    console.log(`Downloading Windows x64 FFmpeg build from: ${DEFAULT_URL}`);
    const actualHash = await downloadFile(DEFAULT_URL, zipPath);
    console.log(`Downloaded archive SHA-256: ${actualHash}`);

    if (EXPECTED_SHA256 && actualHash !== EXPECTED_SHA256) {
      throw new Error(`SHA-256 mismatch! Expected ${EXPECTED_SHA256}, got ${actualHash}`);
    }

    const extractDir = path.join(tmpDir, 'extracted');
    fs.mkdirSync(extractDir, { recursive: true });

    if (process.platform === 'win32') {
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
        ],
        { stdio: 'inherit' }
      );
    } else {
      execFileSync('unzip', ['-q', zipPath, '-d', extractDir], { stdio: 'inherit' });
    }

    const ffmpegSrc = findFileRecursive(extractDir, 'ffmpeg.exe');
    const ffprobeSrc = findFileRecursive(extractDir, 'ffprobe.exe');
    const licenseSrc = findFileRecursive(extractDir, 'LICENSE.txt');

    if (!ffmpegSrc || !ffprobeSrc) {
      throw new Error('Archive did not contain both ffmpeg.exe and ffprobe.exe');
    }

    fs.copyFileSync(ffmpegSrc, ffmpegOut);
    fs.copyFileSync(ffprobeSrc, ffprobeOut);
    if (licenseSrc) {
      fs.copyFileSync(licenseSrc, path.join(BIN_DIR, 'FFMPEG_LICENSE.txt'));
    }

    const metadata = {
      sourceUrl: DEFAULT_URL,
      archiveSha256: actualHash,
      ffmpegSha256: crypto.createHash('sha256').update(fs.readFileSync(ffmpegOut)).digest('hex'),
      ffprobeSha256: crypto.createHash('sha256').update(fs.readFileSync(ffprobeOut)).digest('hex'),
      ffmpegBytes: fs.statSync(ffmpegOut).size,
      ffprobeBytes: fs.statSync(ffprobeOut).size,
      fetchedAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(BIN_DIR, 'ffmpeg-manifest.json'), JSON.stringify(metadata, null, 2));
    console.log('Successfully staged Windows FFmpeg + FFprobe:', metadata);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('fetch-ffmpeg-win64 failed:', err);
  process.exit(1);
});
