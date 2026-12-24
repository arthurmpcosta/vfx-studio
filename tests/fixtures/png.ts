import { crc32, deflateSync, inflateSync } from 'node:zlib';

export type Rgba = readonly [r: number, g: number, b: number, a: number];

/**
 * Writes a real PNG file, so import tests do not depend on image files. Level 0 gives the
 * same bytes with every version of zlib, for files whose hash is recorded.
 */
export function encodePng(width: number, height: number, pixel: (x: number, y: number) => Rgba, level = -1): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) raw.set(pixel(x, y), y * (width * 4 + 1) + 1 + x * 4);
  }
  const chunk = (type: string, data: Buffer) => {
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
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export interface DecodedPng {
  readonly width: number;
  readonly height: number;
  readonly rgba: Buffer;
  at(x: number, y: number): number[];
}

/** Independent decoder for 8-bit RGBA files, checking every CRC. */
export function decodePng(file: Uint8Array): DecodedPng {
  const data = Buffer.from(file);
  const idat: Buffer[] = [];
  let width = 0;
  let height = 0;
  for (let at = 8; at < data.length; ) {
    const length = data.readUInt32BE(at);
    const type = data.toString('latin1', at + 4, at + 8);
    const body = data.subarray(at + 8, at + 8 + length);
    if (crc32(data.subarray(at + 4, at + 8 + length)) !== data.readUInt32BE(at + 8 + length)) throw new Error(`CRC ${type}`);
    if (type === 'IHDR') {
      [width, height] = [body.readUInt32BE(0), body.readUInt32BE(4)];
      if (body.subarray(8).compare(Buffer.from([8, 6, 0, 0, 0])) !== 0) throw new Error('unexpected PNG kind');
    }
    if (type === 'IDAT') idat.push(body);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  if (raw.length !== (stride + 1) * height) throw new Error('wrong amount of pixels');
  const rgba = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    for (let i = 0; i < stride; i++) {
      const left = i < 4 ? 0 : rgba[y * stride + i - 4]!;
      const above = y === 0 ? 0 : rgba[(y - 1) * stride + i]!;
      if (filter > 2) throw new Error(`filter ${filter}`);
      rgba[y * stride + i] = raw[y * (stride + 1) + 1 + i]! + [0, left, above][filter]!;
    }
  }
  return { width, height, rgba, at: (x, y) => [...rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)] };
}
