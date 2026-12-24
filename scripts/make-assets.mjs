// Draws the original images used by the presets, from formulas only, and embeds them in
// src/presets/images.ts (first presets) and src/presets/library/images.ts (Starter Library,
// drawn by library-drawings.mjs). Run after changing a drawing: node scripts/make-assets.mjs
// Pass a folder to also write the PNG files there for inspection.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { drawings } from './library-drawings.mjs';

const TAU = Math.PI * 2;

/** `pixel(x, y)` returns [r, g, b, a], each 0–255. */
function encodePng(width, height, pixel) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) raw.set(pixel(x, y), y * (width * 4 + 1) + 1 + x * 4);
  }
  return pngFile(width, height, 6, raw);
}

/**
 * Grey and alpha, `pixel(x, y)` returning each 0–1. The value of a transparent pixel is
 * never seen, so it is made regular; each row uses the filter that leaves it smallest.
 */
function encodeGreyPng(width, height, pixel) {
  const stride = width * 2;
  const raw = Buffer.alloc((stride + 1) * height);
  let above = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(stride);
    for (let x = 0; x < width; x++) {
      const [grey, alpha] = pixel(x, y);
      // 64 levels of alpha are enough for soft light and compress much better.
      const level = Math.round(Math.min(1, Math.max(0, alpha)) * 63);
      row[x * 2] = level === 0 ? 255 : Math.round(grey * 51) * 5;
      row[x * 2 + 1] = Math.round((level * 255) / 63);
    }
    const candidates = [
      row,
      row.map((value, i) => value - (row[i - 2] ?? 0)),
      row.map((value, i) => value - above[i]),
    ];
    const cost = (line) => line.reduce((total, value) => total + Math.min(value, 256 - value), 0);
    const costs = candidates.map(cost);
    const filter = costs.indexOf(Math.min(...costs));
    raw[y * (stride + 1)] = filter;
    candidates[filter].copy(raw, y * (stride + 1) + 1);
    above = row;
  }
  return pngFile(width, height, 4, raw);
}

/** `colorType` 6 is RGBA and 4 is grey with alpha, both with 8 bits per channel. */
function pngFile(width, height, colorType, raw) {
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, colorType, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Lays frames of equal size in a grid, left to right and top to bottom. */
function sheet(columns, rows, width, height, pixel, encode = encodePng) {
  const png = encode(columns * width, rows * height, (x, y) =>
    pixel(x % width, y % height, Math.floor(y / height) * columns + Math.floor(x / width)),
  );
  const frames = Array.from({ length: columns * rows }, (_, i) => ({
    x: (i % columns) * width,
    y: Math.floor(i / columns) * height,
    width,
    height,
  }));
  return { png, width: columns * width, height: rows * height, frames };
}

/** Pixel art flame. Every wave has a whole number of cycles, so the loop is seamless. */
const FLAME = [
  [58, 26, 140, 255],
  [122, 44, 232, 255],
  [92, 130, 255, 255],
  [110, 226, 255, 255],
  [240, 255, 255, 255],
];
const flame = sheet(4, 2, 48, 64, (x, y, frame) => {
  const time = frame / 8;
  const up = 1 - (y + 0.5) / 64;
  const sway =
    0.16 * up * Math.sin(TAU * (up * 1.2 - time)) + 0.09 * up * Math.sin(TAU * (up * 2.7 - 2 * time) + 1.7);
  const side = (x + 0.5) / 24 - 1 - sway;
  const flicker = 1 + 0.14 * Math.sin(TAU * (up * 3.1 - 2 * time) + side * 3);
  const half = 1.05 * Math.min(1, up * 7) ** 0.5 * (1 - up) ** 0.85 * flicker;
  const heat = half <= 0 ? 0 : (1 - Math.abs(side) / half) * (1.08 - 0.55 * up);
  if (heat <= 0.02) return [0, 0, 0, 0];
  return FLAME[Math.min(4, Math.floor(heat * 5.4))];
});

/** White ring with an eight-pointed star and marks; coloured by the layer. */
const rune = sheet(1, 1, 128, 128, (px, py) => {
  const x = px - 63.5;
  const y = py - 63.5;
  const radius = Math.hypot(x, y);
  const stroke = (distance, half) => Math.min(1, Math.max(0, half + 0.5 - Math.abs(distance)));
  let cover = Math.max(stroke(radius - 59, 1.4), stroke(radius - 47, 0.8));
  // Two squares, one turned by 45 degrees.
  for (let side = 0; side < 8; side++) {
    const angle = (side / 8) * TAU;
    if (radius < 47) cover = Math.max(cover, stroke(x * Math.cos(angle) + y * Math.sin(angle) - 33.2, 0.9));
  }
  cover = Math.max(cover, stroke(radius - 17, 0.8));
  if (radius > 47 && radius < 59) {
    const slice = ((Math.atan2(y, x) / TAU + 1) * 24) % 1;
    const long = Math.floor(((Math.atan2(y, x) / TAU + 1) * 24) % 3) === 0;
    if (Math.abs(slice - 0.5) < (long ? 0.16 : 0.07)) cover = Math.max(cover, long ? 1 : 0.7);
  }
  return [255, 255, 255, Math.round(cover * 255)];
});

/** Eight frames of a puff that swells and breaks apart, in three greys. */
const LOBES = Array.from({ length: 9 }, (_, i) => {
  const angle = i * 2.399963; // golden angle: even spread without randomness
  const reach = i === 0 ? 0 : 0.28 + 0.2 * ((i * 5) % 3) * 0.5;
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, size: 0.34 - 0.018 * i, end: 0.55 + 0.05 * i };
});
const puff = sheet(4, 2, 32, 32, (px, py, frame) => {
  const life = (frame + 0.5) / 8;
  const x = (px + 0.5) / 16 - 1;
  const y = (py + 0.5) / 16 - 1;
  let depth = 0;
  for (const lobe of LOBES) {
    const spread = 0.75 + 0.75 * life;
    const size = lobe.size * (0.8 + 0.5 * life) * Math.min(1, Math.max(0, (lobe.end + 0.45 - life) * 2.4));
    if (size <= 0) continue;
    const inside = 1 - Math.hypot(x - lobe.x * spread, y - lobe.y * spread) / size;
    if (inside > 0) depth = Math.max(depth, inside * 0.7 + 0.3 * (0.5 - (x + y) / 2.6));
  }
  if (depth <= 0.06) return [0, 0, 0, 0];
  const grey = depth > 0.52 ? 255 : depth > 0.28 ? 205 : 150;
  return [grey, grey, grey, 255];
});

const library = Object.fromEntries(
  Object.entries(drawings).map(([name, { columns, rows, width, height, draw }]) => [
    name,
    // Normalised to [-1, 1] at the centre of each pixel.
    sheet(columns, rows, width, height, (x, y, frame) => draw(((x + 0.5) / width) * 2 - 1, ((y + 0.5) / height) * 2 - 1, frame), encodeGreyPng),
  ]),
);

const folder = process.argv[2];
for (const [file, images] of [
  ['src/presets/images.ts', { flame, rune, puff }],
  ['src/presets/library/images.ts', library],
]) {
  const code = Object.entries(images).map(
    ([name, { png, ...rest }]) =>
      `export const ${name} = {\n  width: ${rest.width},\n  height: ${rest.height},\n  frames: [\n${rest.frames
        .map((f) => `    { x: ${f.x}, y: ${f.y}, width: ${f.width}, height: ${f.height} },`)
        .join('\n')}\n  ],\n  data: '${png.toString('base64')}',\n} as const;`,
  );
  writeFileSync(
    file,
    `/** Generated by scripts/make-assets.mjs: original images, drawn by formulas. Do not edit. */\n\n${code.join('\n\n')}\n`,
  );
  for (const [name, { png }] of Object.entries(images)) {
    console.log(name, png.length, 'bytes');
    if (folder) writeFileSync(join(folder, `${name}.png`), png);
  }
}
