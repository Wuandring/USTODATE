import { nativeImage } from 'electron';
import { deflateSync } from 'node:zlib';

type Rgb = readonly [r: number, g: number, b: number];
type RectDef = readonly [x: number, y: number, w: number, h: number, color: Rgb];

const SLATE: Rgb = [0xcb, 0xd5, 0xe1];
const WHITE: Rgb = [0xff, 0xff, 0xff];
const NAVY: Rgb = [0x1d, 0x36, 0x68];
const BLUE: Rgb = [0x25, 0x63, 0xeb];
const CRIMSON: Rgb = [0xe1, 0x1d, 0x48];

// Exact 57x47 emblem geometry matching resources/logo.svg (without wordmark for high icon legibility)
const EMBLEM_RECTS: RectDef[] = [
  [3, 1, 51, 45, SLATE],
  [1, 3, 55, 41, SLATE],
  [2, 2, 53, 43, SLATE],
  [4, 3, 49, 41, WHITE],
  [3, 4, 51, 39, WHITE],
  // Navy arch
  [24, 5, 9, 1, NAVY],
  [21, 6, 15, 1, NAVY],
  [19, 7, 19, 1, NAVY],
  [17, 8, 23, 1, NAVY],
  [16, 9, 9, 1, NAVY], [32, 9, 9, 1, NAVY],
  [15, 10, 7, 1, NAVY], [35, 10, 7, 1, NAVY],
  [14, 11, 6, 1, NAVY], [37, 11, 6, 1, NAVY],
  [13, 12, 6, 1, NAVY], [38, 12, 6, 1, NAVY],
  [12, 13, 5, 1, NAVY], [40, 13, 5, 1, NAVY],
  [11, 14, 5, 1, NAVY], [41, 14, 5, 1, NAVY],
  [11, 15, 4, 1, NAVY], [42, 15, 4, 1, NAVY],
  [10, 16, 5, 1, NAVY], [42, 16, 5, 1, NAVY],
  [10, 17, 4, 1, NAVY], [43, 17, 4, 1, NAVY],
  [9, 18, 5, 1, NAVY], [43, 18, 5, 1, NAVY],
  [9, 19, 4, 2, NAVY],
  [8, 21, 5, 1, NAVY],
  [8, 22, 4, 7, NAVY],
  [8, 29, 5, 1, NAVY],
  [9, 30, 4, 2, NAVY],
  [9, 32, 5, 1, NAVY],
  [10, 33, 4, 1, NAVY],
  [10, 34, 5, 1, NAVY],
  [11, 35, 5, 1, NAVY],
  [11, 36, 6, 1, NAVY],
  [12, 37, 5, 1, NAVY],
  [13, 38, 4, 1, NAVY],
  // Update arrow
  [44, 21, 5, 1, CRIMSON],
  [45, 22, 4, 7, CRIMSON],
  [44, 29, 5, 1, CRIMSON],
  [44, 30, 4, 1, CRIMSON],
  [43, 31, 5, 1, CRIMSON],
  [43, 32, 4, 1, CRIMSON],
  [40, 33, 10, 1, CRIMSON],
  [40, 34, 9, 1, CRIMSON],
  [40, 35, 8, 1, CRIMSON],
  [40, 36, 7, 1, CRIMSON],
  [40, 37, 6, 1, CRIMSON],
  [40, 38, 5, 1, CRIMSON],
  [40, 39, 3, 1, CRIMSON],
  [40, 40, 2, 1, CRIMSON],
  // Upper sail
  [33, 12, 1, 1, NAVY],
  [32, 13, 2, 1, NAVY],
  [30, 14, 4, 1, NAVY],
  [29, 15, 5, 1, NAVY],
  [28, 16, 6, 1, NAVY],
  [26, 17, 7, 1, NAVY],
  [25, 18, 8, 1, NAVY],
  [23, 19, 10, 1, NAVY],
  [22, 20, 11, 1, NAVY],
  [21, 21, 12, 1, NAVY],
  [20, 22, 12, 1, NAVY],
  [19, 23, 13, 1, NAVY],
  [18, 24, 14, 2, NAVY],
  [19, 26, 13, 1, NAVY],
  [20, 27, 12, 1, NAVY],
  [22, 28, 9, 1, NAVY],
  [25, 29, 6, 1, NAVY],
  [28, 30, 3, 1, NAVY],
  // Chunky atom
  [23, 21, 2, 2, WHITE],
  [28, 21, 2, 2, WHITE],
  [25, 23, 3, 3, WHITE],
  [23, 26, 2, 2, WHITE],
  [28, 26, 2, 2, WHITE],
  // Middle wave
  [18, 28, 1, 2, BLUE],
  [19, 29, 1, 2, BLUE],
  [20, 30, 2, 2, BLUE],
  [22, 31, 3, 2, BLUE],
  [25, 32, 3, 2, BLUE],
  [28, 33, 3, 2, BLUE],
  [31, 34, 2, 2, BLUE],
  [33, 35, 2, 2, BLUE],
  [35, 36, 1, 2, BLUE],
  [36, 37, 1, 5, BLUE],
  [37, 38, 1, 4, BLUE],
  // Lower sail
  [19, 33, 1, 4, NAVY],
  [20, 34, 1, 6, NAVY],
  [21, 34, 1, 8, NAVY],
  [22, 35, 3, 7, NAVY],
  [25, 36, 3, 6, NAVY],
  [28, 37, 3, 5, NAVY],
  [31, 38, 2, 4, NAVY],
  [33, 39, 1, 3, NAVY],
];

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function createBrandPngBuffer(size: number): Buffer {
  const srcW = 57;
  const srcH = 47;
  const grid = new Array<Rgb | null>(srcW * srcH).fill(null);

  for (const [rx, ry, rw, rh, color] of EMBLEM_RECTS) {
    for (let yy = ry; yy < ry + rh && yy < srcH; yy++) {
      for (let xx = rx; xx < rx + rw && xx < srcW; xx++) {
        grid[yy * srcW + xx] = color;
      }
    }
  }

  const raw = Buffer.alloc(size * (1 + size * 4));
  const yOffset = Math.floor((srcW - srcH) / 2); // center 47px emblem vertically inside square

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    const sy = Math.floor((y * srcW) / size) - yOffset;
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const sx = Math.floor((x * srcW) / size);
      const rgb = sy >= 0 && sy < srcH ? grid[sy * srcW + sx] : null;
      if (rgb) {
        raw[px] = rgb[0];
        raw[px + 1] = rgb[1];
        raw[px + 2] = rgb[2];
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function createBrandNativeImage(size = 32): Electron.NativeImage {
  return nativeImage.createFromBuffer(createBrandPngBuffer(size));
}
