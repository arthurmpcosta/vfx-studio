/** Minimal PNG inspection without DOM or Node APIs. Decoding pixels is left to the consumer. */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
/** Signature, length and type of the IHDR chunk, width and height. */
const HEADER_BYTES = 24;
const PADDING = 61; // "="

export interface PngInfo {
  readonly width: number;
  readonly height: number;
  readonly byteLength: number;
}

function decodeStart(base64: string, bytes: number): number[] {
  const out: number[] = [];
  for (let i = 0; out.length < bytes; i += 4) {
    const group = [0, 1, 2, 3].map((offset) => ALPHABET.indexOf(base64[i + offset] ?? '='));
    const [a, b, c, d] = group as [number, number, number, number];
    out.push((a << 2) | (b >> 4), ((b & 15) << 4) | (c >> 2), ((c & 3) << 6) | d);
  }
  return out.slice(0, bytes);
}

/** For the validator, which reads images as text. Uses no platform API. */
export function toBase64(bytes: Uint8Array): string {
  const blocks: string[] = [];
  const codes: number[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b, c] = [bytes[i]!, bytes[i + 1], bytes[i + 2]];
    codes.push(
      ALPHABET.charCodeAt(a >> 2),
      ALPHABET.charCodeAt(((a & 3) << 4) | ((b ?? 0) >> 4)),
      b === undefined ? PADDING : ALPHABET.charCodeAt(((b & 15) << 2) | ((c ?? 0) >> 6)),
      c === undefined ? PADDING : ALPHABET.charCodeAt(c & 63),
    );
    if (codes.length < 0x4000) continue;
    blocks.push(String.fromCharCode(...codes));
    codes.length = 0;
  }
  return blocks.join('') + String.fromCharCode(...codes);
}

/** The PNG file held by a base64 text, or `null` when it is not one. */
export function pngFromBase64(base64: string): Uint8Array | null {
  const info = readPng(base64);
  return info && Uint8Array.from(decodeStart(base64, info.byteLength));
}

/** Returns `null` unless the text is canonical base64 that starts like a PNG file. */
export function readPng(base64: string): PngInfo | null {
  if (base64.length % 4 !== 0 || base64.length < 44 || !BASE64_PATTERN.test(base64)) return null;
  const bytes = decodeStart(base64, HEADER_BYTES);
  if (SIGNATURE.some((value, i) => bytes[i] !== value)) return null;
  if (String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') return null;
  const uint32 = (at: number) =>
    ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return { width: uint32(16), height: uint32(20), byteLength: (base64.length / 4) * 3 - padding };
}
