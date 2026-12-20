"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const OUT_DIR = path.join(__dirname, "..", "icons");
const SUPERSAMPLE = 4;
const SIZES = [16, 32, 48, 128];

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function png(buffer, width, height) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    rows.push(Buffer.from([0]));
    rows.push(buffer.subarray(y * width * 4, (y + 1) * width * 4));
  }
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function roundedRect(x, y, size, radius) {
  const r = radius;
  const cx = Math.min(Math.max(x, r), size - r);
  const cy = Math.min(Math.max(y, r), size - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  let t = lengthSquared ? ((px - x1) * dx + (py - y1) * dy) / lengthSquared : 0;
  t = Math.max(0, Math.min(1, t));
  const x = x1 + t * dx;
  const y = y1 + t * dy;
  return Math.hypot(px - x, py - y);
}

function drawHighRes(size) {
  const n = size * SUPERSAMPLE;
  const pixels = new Float32Array(n * n * 4);
  const black = [15, 20, 25];
  const white = [255, 255, 255];
  const blue = [29, 155, 240];
  const radius = n * 0.225;
  const compact = size <= 32;
  const stroke = n * (compact ? 0.097 : 0.072);

  function put(index, color) {
    pixels[index] = color[0];
    pixels[index + 1] = color[1];
    pixels[index + 2] = color[2];
    pixels[index + 3] = 255;
  }

  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const index = (y * n + x) * 4;
      if (!roundedRect(x + 0.5, y + 0.5, n, radius)) continue;
      put(index, black);
    }
  }

  function paintLine(x1, y1, x2, y2, width) {
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - width));
    const maxX = Math.min(n - 1, Math.ceil(Math.max(x1, x2) + width));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - width));
    const maxY = Math.min(n - 1, Math.ceil(Math.max(y1, y2) + width));
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const distance = distanceToSegment(x + 0.5, y + 0.5, x1, y1, x2, y2);
        if (distance <= width / 2) put((y * n + x) * 4, white);
      }
    }
  }

  // Download arrow.
  if (compact) {
    paintLine(n * 0.5, n * 0.235, n * 0.5, n * 0.615, stroke);
    paintLine(n * 0.345, n * 0.47, n * 0.5, n * 0.625, stroke);
    paintLine(n * 0.655, n * 0.47, n * 0.5, n * 0.625, stroke);
    paintLine(n * 0.285, n * 0.77, n * 0.715, n * 0.77, stroke);
  } else {
    paintLine(n * 0.5, n * 0.27, n * 0.5, n * 0.575, stroke);
    paintLine(n * 0.355, n * 0.45, n * 0.5, n * 0.585, stroke);
    paintLine(n * 0.645, n * 0.45, n * 0.5, n * 0.585, stroke);
    paintLine(n * 0.3, n * 0.64, n * 0.3, n * 0.715, stroke);
    paintLine(n * 0.3, n * 0.715, n * 0.7, n * 0.715, stroke);
    paintLine(n * 0.7, n * 0.715, n * 0.7, n * 0.64, stroke);
  }

  // Accent dot.
  const dotX = n * (compact ? 0.77 : 0.745);
  const dotY = n * (compact ? 0.23 : 0.255);
  const dotRadius = n * (compact ? 0.083 : 0.073);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (Math.hypot(x + 0.5 - dotX, y + 0.5 - dotY) <= dotRadius) {
        put((y * n + x) * 4, blue);
      }
    }
  }

  return pixels;
}

function downsample(pixels, n, size) {
  const output = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SUPERSAMPLE; sy += 1) {
        for (let sx = 0; sx < SUPERSAMPLE; sx += 1) {
          const index = (((y * SUPERSAMPLE + sy) * n) + (x * SUPERSAMPLE + sx)) * 4;
          r += pixels[index];
          g += pixels[index + 1];
          b += pixels[index + 2];
          a += pixels[index + 3];
        }
      }
      const count = SUPERSAMPLE * SUPERSAMPLE;
      const out = (y * size + x) * 4;
      output[out] = Math.round(r / count);
      output[out + 1] = Math.round(g / count);
      output[out + 2] = Math.round(b / count);
      output[out + 3] = Math.round(a / count);
    }
  }
  return output;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const n = size * SUPERSAMPLE;
  const high = drawHighRes(size);
  const low = downsample(high, n, size);
  fs.writeFileSync(path.join(OUT_DIR, `icon${size}.png`), png(low, size, size));
  console.log(`icons/icon${size}.png`);
}
