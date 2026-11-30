#!/usr/bin/env node
/**
 * Generates clean, valid desktop/resources/icon.png (256x256) and desktop/resources/icon.ico
 * (PNG-compressed 256x256 Windows Vista/10/11 ICO format) with zero external image dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RESOURCES_DIR = path.resolve(__dirname, '..', 'resources');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIconPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size * 0.5;
  const cy = size * 0.5;
  const radius = size * 0.22;

  for (let y = 0; y < size; y++) {
    const rowOff = y * (1 + size * 4);
    raw[rowOff] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const px = rowOff + 1 + x * 4;
      // Rounded square mask
      const dx = Math.max(0, Math.abs(x - cx) - (size * 0.44 - radius));
      const dy = Math.max(0, Math.abs(y - cy) - (size * 0.44 - radius));
      const dist = Math.hypot(dx, dy);
      if (dist > radius) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      // Deep studio obsidian background gradient
      const gy = y / size;
      let r = Math.round(13 + gy * 12);
      let g = Math.round(18 + gy * 16);
      let b = Math.round(30 + gy * 24);

      // Subtle inner border ring
      if (dist > radius - size * 0.018) {
        r = 56;
        g = 189;
        b = 248;
      }

      // Crisp centered studio play-chevron emblem (sky-blue #38BDF8)
      const nx = (x - cx) / size;
      const ny = (y - cy) / size;
      const inPlay =
        nx >= -0.14 &&
        nx <= 0.21 &&
        Math.abs(ny) <= (0.21 - nx) * 0.62;
      if (inPlay) {
        r = 56;
        g = 189;
        b = 248;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function buildMultiSizeIco(pngBuffersWithSize) {
  const count = pngBuffersWithSize.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(count, 4);

  const entries = [];
  let offset = 6 + count * 16;
  for (const { size, png } of pngBuffersWithSize) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    entries.push(entry);
  }

  return Buffer.concat([header, ...entries, ...pngBuffersWithSize.map((p) => p.png)]);
}

fs.mkdirSync(RESOURCES_DIR, { recursive: true });
const png256 = renderIconPng(256);
const png48 = renderIconPng(48);
const png32 = renderIconPng(32);
const png16 = renderIconPng(16);

fs.writeFileSync(path.join(RESOURCES_DIR, 'icon.png'), png256);
fs.writeFileSync(
  path.join(RESOURCES_DIR, 'icon.ico'),
  buildMultiSizeIco([
    { size: 256, png: png256 },
    { size: 48, png: png48 },
    { size: 32, png: png32 },
    { size: 16, png: png16 },
  ])
);

console.log('Generated desktop/resources/icon.png and desktop/resources/icon.ico');
