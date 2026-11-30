#!/usr/bin/env node
/**
 * Builds Electron Main, Preload, and Audio Worker bundles via esbuild.
 * Outputs CommonJS (.cjs) files into desktop/dist-electron/ for deterministic Electron execution.
 */

import esbuild from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DESKTOP_ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(DESKTOP_ROOT, 'dist-electron');

fs.mkdirSync(OUT_DIR, { recursive: true });

const common = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: false,
  external: ['electron'],
  logLevel: 'info',
};

await Promise.all([
  esbuild.build({
    ...common,
    entryPoints: [path.join(DESKTOP_ROOT, 'electron', 'main.ts')],
    outfile: path.join(OUT_DIR, 'main.cjs'),
  }),
  esbuild.build({
    ...common,
    entryPoints: [path.join(DESKTOP_ROOT, 'electron', 'preload.ts')],
    outfile: path.join(OUT_DIR, 'preload.cjs'),
  }),
  esbuild.build({
    ...common,
    entryPoints: [path.join(DESKTOP_ROOT, 'electron', 'audio', 'audioWorker.ts')],
    outfile: path.join(OUT_DIR, 'audioWorker.cjs'),
  }),
]);

console.log('Built Electron bundles -> dist-electron/{main,preload,audioWorker}.cjs');
