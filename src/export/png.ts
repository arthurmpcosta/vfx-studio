import { concatBytes, crc32, type Bytes } from '../persistence/bytes';

/** 8-bit RGBA pixels, top row first, with colour already multiplied by alpha, as the GPU works. */
export interface PixelImage {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
}

const SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type: string, data: Uint8Array): Bytes {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/**
 * PNG stores colour not multiplied by alpha. The division is rounded so that multiplying
 * again gives the original value back. Fully transparent pixels become plain zeros.
 */
function readStraightRow({ width, pixels }: PixelImage, y: number, row: Uint8Array): void {
  let at = y * width * 4;
  for (let i = 0; i < width * 4; i += 4, at += 4) {
    const alpha = pixels[at + 3]!;
    if (alpha === 255 || alpha === 0) {
      row[i] = alpha && pixels[at]!;
      row[i + 1] = alpha && pixels[at + 1]!;
      row[i + 2] = alpha && pixels[at + 2]!;
    } else {
      const factor = 255 / alpha;
      row[i] = Math.min(255, Math.round(pixels[at]! * factor));
      row[i + 1] = Math.min(255, Math.round(pixels[at + 1]! * factor));
      row[i + 2] = Math.min(255, Math.round(pixels[at + 2]! * factor));
    }
    row[i + 3] = alpha;
  }
}

/** The pixels exactly as a file holds them, for showing on a canvas. */
export function straightPixels(image: PixelImage): Uint8ClampedArray<ArrayBuffer> {
  const { width, height } = image;
  const result = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    readStraightRow(image, y, new Uint8Array(result.buffer, y * width * 4, width * 4));
  }
  return result;
}

/** Writes filter type and bytes of the row to `out`: whichever of "Sub" and "Up" varies less. */
function filterRow(row: Uint8Array, above: Uint8Array, out: Uint8Array): void {
  let sub = 0;
  let up = 0;
  for (let i = 0; i < row.length; i++) {
    const value = row[i]!;
    sub += Math.abs(((value - (i < 4 ? 0 : row[i - 4]!)) << 24) >> 24);
    up += Math.abs(((value - above[i]!) << 24) >> 24);
  }
  if (up <= sub) {
    out[0] = 2;
    for (let i = 0; i < row.length; i++) out[i + 1] = row[i]! - above[i]!;
  } else {
    out[0] = 1;
    for (let i = 0; i < row.length; i++) out[i + 1] = row[i]! - (i < 4 ? 0 : row[i - 4]!);
  }
}

/** Rows filtered between two calls of `pause`. */
const PIXELS_PER_BATCH = 1 << 18;

/**
 * Lossless RGBA PNG, without colour profile. Written here because a canvas would round
 * the colour of translucent pixels twice. `pause` lets the page breathe, and may throw
 * to give up.
 */
export async function encodePng(image: PixelImage, pause: () => Promise<void> = async () => {}): Promise<Bytes> {
  const { width, height } = image;
  const deflate = new CompressionStream('deflate');
  const compressed = new Response(deflate.readable).arrayBuffer();
  const writer = deflate.writable.getWriter();
  try {
    let above = new Uint8Array(width * 4);
    let row = new Uint8Array(width * 4);
    const stride = width * 4 + 1;
    const batchRows = Math.max(1, Math.floor(PIXELS_PER_BATCH / width));
    for (let top = 0; top < height; top += batchRows) {
      const rows = Math.min(batchRows, height - top);
      const batch = new Uint8Array(rows * stride);
      for (let i = 0; i < rows; i++) {
        readStraightRow(image, top + i, row);
        filterRow(row, above, batch.subarray(i * stride, (i + 1) * stride));
        [above, row] = [row, above];
      }
      await writer.write(batch);
      await pause();
    }
    await writer.close();
  } catch (error) {
    compressed.catch(() => {}); // reported through `error`
    await writer.abort(error).catch(() => {});
    throw error;
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA, no interlacing
  return concatBytes([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', new Uint8Array(await compressed)),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
