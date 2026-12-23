import { concatBytes, crc32, deflateRaw, inflateRaw, type Bytes } from './bytes';

/**
 * The small part of ZIP that this application needs: whole files, stored or deflated,
 * without ZIP64, encryption or split archives. Files written here open in any ZIP tool.
 */
export interface ZipFile {
  /** Relative path with "/" separators. */
  readonly name: string;
  readonly data: Bytes;
  /** Worth it for text; PNG files are already compressed. */
  readonly compress?: boolean;
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const END_SIZE = 22;
const UTF8_NAMES = 0x0800;
const ENCRYPTED = 0x0001;
/** 1 January 1980, the earliest date ZIP can hold: equal content gives equal files. */
const FIXED_DATE = 0x0021;
const MAX_ENTRIES = 0xffff;
const MAX_SIZE = 0xffffffff;

function record(size: number, fields: readonly (readonly [offset: number, bytes: 2 | 4, value: number])[]): Bytes {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  for (const [offset, width, value] of fields) {
    if (width === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
  }
  return bytes;
}

/** Builds an archive piece by piece, so finished files do not have to be copied again. */
export class ZipWriter {
  private readonly parts: Blob[] = [];
  private readonly directory: Bytes[] = [];
  private offset = 0;

  async add({ name, data, compress = false }: ZipFile): Promise<void> {
    const encodedName = new TextEncoder().encode(name);
    const body = compress ? await deflateRaw(data) : data;
    const method = compress ? 8 : 0;
    const crc = crc32(data);
    if (this.directory.length === MAX_ENTRIES || this.offset + body.length > MAX_SIZE) {
      throw new Error('o arquivo ZIP passa do tamanho máximo');
    }
    const local = record(30, [
      [0, 4, LOCAL], [4, 2, 20], [6, 2, UTF8_NAMES], [8, 2, method], [12, 2, FIXED_DATE],
      [14, 4, crc], [18, 4, body.length], [22, 4, data.length], [26, 2, encodedName.length],
    ]);
    const central = record(46, [
      [0, 4, CENTRAL], [4, 2, 20], [6, 2, 20], [8, 2, UTF8_NAMES], [10, 2, method], [14, 2, FIXED_DATE],
      [16, 4, crc], [20, 4, body.length], [24, 4, data.length], [28, 2, encodedName.length], [42, 4, this.offset],
    ]);
    // A blob may leave the memory of the page, unlike an array.
    this.parts.push(new Blob([local, encodedName, body]));
    this.directory.push(concatBytes([central, encodedName]));
    this.offset += local.length + encodedName.length + body.length;
  }

  finish(type = 'application/zip'): Blob {
    const directory = concatBytes(this.directory);
    const count = this.directory.length;
    const end = record(END_SIZE, [
      [0, 4, END], [8, 2, count], [10, 2, count], [12, 4, directory.length], [16, 4, this.offset],
    ]);
    return new Blob([...this.parts, directory, end], { type });
  }
}

export interface ZipLimits {
  readonly entries: number;
  /** Sum of all files once decompressed. */
  readonly totalBytes: number;
}

export function looksLikeZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function damaged(): Error {
  return new Error('o pacote está incompleto ou danificado');
}

/** Plain relative paths only: nothing that could point outside the archive. */
function isSafeName(name: string): boolean {
  return (
    name.length <= 200 &&
    !/[\\:\u0000-\u001f]/.test(name) &&
    name.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
  );
}

function findEnd(view: DataView): number {
  // The record is last, followed only by a comment of up to 65,535 bytes.
  const lowest = Math.max(0, view.byteLength - END_SIZE - 0xffff);
  for (let at = view.byteLength - END_SIZE; at >= lowest; at--) {
    if (view.getUint32(at, true) === END && at + END_SIZE + view.getUint16(at + 20, true) === view.byteLength) return at;
  }
  throw damaged();
}

/**
 * Reads an untrusted archive completely, or rejects with a message for the user.
 * The limits also apply while decompressing, so false sizes cannot exhaust memory.
 */
export async function readZip(bytes: Bytes, limits: ZipLimits): Promise<Map<string, Bytes>> {
  try {
    return await readEntries(bytes, limits);
  } catch (error) {
    // Reads past the end (RangeError) and corrupt compressed data (TypeError).
    throw error instanceof RangeError || error instanceof TypeError ? damaged() : error;
  }
}

async function readEntries(bytes: Bytes, limits: ZipLimits): Promise<Map<string, Bytes>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = findEnd(view);
  const count = view.getUint16(end + 10, true);
  if (count > limits.entries) throw new Error(`o pacote tem mais de ${limits.entries} arquivos`);
  let at = view.getUint32(end + 16, true);

  const files = new Map<string, Bytes>();
  const names = new Set<string>();
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== CENTRAL) throw damaged();
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const packed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);

    const isFolder = name.endsWith('/');
    if (!isSafeName(isFolder ? name.slice(0, -1) : name)) throw new Error('o pacote tem um caminho de arquivo inseguro');
    // Windows ignores case, so such names could still collide once extracted.
    if (names.has(name.toLowerCase())) throw new Error(`o pacote tem dois arquivos chamados “${name}”`);
    names.add(name.toLowerCase());
    if (isFolder && size === 0) continue; // added by some tools
    if (flags & ENCRYPTED) throw new Error('o pacote está protegido por senha');
    if (method !== 0 && method !== 8) throw new Error('o pacote usa uma compressão não suportada');
    total += size;
    if (total > limits.totalBytes) {
      throw new Error(`o conteúdo do pacote passa de ${Math.floor(limits.totalBytes / 2 ** 20)} MB`);
    }

    if (view.getUint32(local, true) !== LOCAL) throw damaged();
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + packed > bytes.length) throw damaged();
    const body = bytes.slice(start, start + packed);
    const data = method === 8 ? await inflateRaw(body, size) : body;
    if (data.length !== size || crc32(data) !== crc) throw new Error(`“${name}” está danificado no pacote`);
    files.set(name, data);
  }
  return files;
}
