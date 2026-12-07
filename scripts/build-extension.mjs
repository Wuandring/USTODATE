import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateMintBadgePng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const r = size / 2;
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const dx = Math.abs(x - r + 0.5);
      const dy = Math.abs(y - r + 0.5);
      const border = Math.max(dx, dy) > r - 2;
      const sprout =
        (x - r) * (x - r) + (y - r * 0.9) * (y - r * 0.9) < (r * 0.42) ** 2;

      if (border) {
        raw[px] = 0x24;
        raw[px + 1] = 0x32;
        raw[px + 2] = 0x38;
        raw[px + 3] = 255;
      } else if (sprout) {
        raw[px] = 0x40;
        raw[px + 1] = 0x91;
        raw[px + 2] = 0x6c;
        raw[px + 3] = 255;
      } else {
        raw[px] = 0xff;
        raw[px + 1] = 0xf2;
        raw[px + 2] = 0xa6;
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const iconsDir = resolve('extension/icons');
mkdirSync(iconsDir, { recursive: true });
for (const sz of [16, 48, 128]) {
  writeFileSync(resolve(iconsDir, `icon${sz}.png`), generateMintBadgePng(sz));
}

const tscBin = resolve('node_modules/.bin/tsc.cmd');
execFileSync(tscBin, ['-p', 'extension/tsconfig.json'], {
  stdio: 'inherit',
  shell: true,
});

// Content scripts are classic scripts in Chrome MV3: strip TS's `export {};` and wrap in IIFE
for (const file of ['content-fb.js', 'content-portal.js']) {
  const fullPath = resolve('extension/dist', file);
  const code = readFileSync(fullPath, 'utf8').replace(/\bexport\s*\{\s*\}\s*;?/g, '');
  writeFileSync(fullPath, `(function () {\n${code}\n})();\n`, 'utf8');
}
console.log('Extension compiled & PNG icons generated in extension/');
