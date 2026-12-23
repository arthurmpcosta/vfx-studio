import { isPlainObject } from '../model/fields';
import { openProject, type OpenResult } from '../model/migrate';
import { LIMITS, SCHEMA_VERSION, type Project } from '../model/project';
import { base64FromBytes, bytesFromBase64 } from './base64';
import { sha256, type Bytes } from './bytes';
import { canonicalProject } from './projectJson';
import { readZip, ZipWriter } from './zip';

/**
 * `.vfxproj`: the editable project as a ZIP archive. See docs/formats/vfxproj.md.
 * project.json is the project of docs/model/schema-v2.md with `file` in place of the
 * `data` of each asset; the images are the original PNG files, byte for byte.
 */
export const PACKAGE_FORMAT = 'vfx-studio-project';
export const PACKAGE_VERSION = 1;

const MANIFEST = 'manifest.json';
const PROJECT = 'project.json';
export const PACKAGE_LIMITS = { entries: 64, totalBytes: 32 * 1024 * 1024 } as const;
/** Largest file worth reading: stored entries plus room for the ZIP structures. */
export const PACKAGE_FILE_BYTES = PACKAGE_LIMITS.totalBytes + 1024 * 1024;

const jsonBytes = (value: unknown): Bytes => new TextEncoder().encode(`${JSON.stringify(value, null, 2)}\n`);

export async function packProject(source: Project): Promise<Blob> {
  const project = canonicalProject(source);
  const images = project.assets.map(({ id, data }) => ({ name: `assets/${id}.png`, data: bytesFromBase64(data) }));
  const document = {
    ...project,
    assets: project.assets.map(({ data: _, ...asset }, index) => ({ ...asset, file: images[index]!.name })),
  };
  const files = [{ name: PROJECT, data: jsonBytes(document) }, ...images];
  const manifest = {
    format: PACKAGE_FORMAT,
    formatVersion: PACKAGE_VERSION,
    schemaVersion: SCHEMA_VERSION,
    projectId: project.projectId,
    files: await Promise.all(
      files.map(async ({ name, data }) => ({ path: name, bytes: data.length, sha256: await sha256(data) })),
    ),
  };
  const zip = new ZipWriter();
  await zip.add({ name: MANIFEST, data: jsonBytes(manifest), compress: true });
  for (const file of files) await zip.add({ ...file, compress: file.name === PROJECT });
  // Not application/zip: some systems would then rename the download.
  return zip.finish('application/octet-stream');
}

class PackageError extends Error {}

function parseJson(files: ReadonlyMap<string, Bytes>, name: string): Record<string, unknown> {
  const bytes = files.get(name);
  if (!bytes) throw new PackageError(`falta o arquivo “${name}” no pacote`);
  if (bytes.length > LIMITS.documentLength) throw new PackageError(`“${name}” é grande demais`);
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new PackageError(`“${name}” não contém JSON válido`);
  }
  if (!isPlainObject(value)) throw new PackageError(`“${name}” não contém um objeto`);
  return value;
}

/** Every file must be listed, present and unchanged; nothing else may be there. */
async function checkManifest(files: ReadonlyMap<string, Bytes>): Promise<void> {
  const manifest = parseJson(files, MANIFEST);
  if (manifest.format !== PACKAGE_FORMAT) throw new PackageError('o arquivo não é um projeto do VFX Studio');
  if (manifest.formatVersion !== PACKAGE_VERSION) {
    throw new PackageError(`versão de pacote não suportada (esperada: ${PACKAGE_VERSION})`);
  }
  const listed = new Set<string>([MANIFEST]);
  for (const entry of Array.isArray(manifest.files) ? (manifest.files as unknown[]) : []) {
    if (!isPlainObject(entry) || typeof entry.path !== 'string') throw new PackageError('a lista de arquivos é inválida');
    const data = files.get(entry.path);
    if (!data) throw new PackageError(`falta o arquivo “${entry.path}” no pacote`);
    if (data.length !== entry.bytes || (await sha256(data)) !== entry.sha256) {
      throw new PackageError(`“${entry.path}” foi alterado depois de salvo`);
    }
    listed.add(entry.path);
  }
  for (const name of files.keys()) {
    if (!listed.has(name)) throw new PackageError(`o pacote tem um arquivo desconhecido: “${name}”`);
  }
}

/** Puts the images back where the project schema expects them. */
function embedImages(document: Record<string, unknown>, files: ReadonlyMap<string, Bytes>): unknown {
  const unused = new Set([...files.keys()].filter((name) => name !== MANIFEST && name !== PROJECT));
  let assets = document.assets;
  if (Array.isArray(assets)) {
    // Checked before converting: a repeated reference must not multiply the memory.
    if (assets.length > LIMITS.assets) throw new PackageError(`o projeto tem mais de ${LIMITS.assets} recursos`);
    assets = assets.map((asset: unknown) => {
      if (!isPlainObject(asset)) return asset;
      const { file, ...rest } = asset;
      if ('data' in rest) throw new PackageError('as imagens do pacote devem ficar em arquivos próprios');
      const data = typeof file === 'string' && unused.delete(file) ? files.get(file) : undefined;
      if (!data) throw new PackageError(`a imagem “${String(file)}” não está no pacote ou aparece mais de uma vez`);
      return { ...rest, data: base64FromBytes(data) };
    });
  }
  if (unused.size > 0) throw new PackageError(`nenhum recurso usa “${[...unused][0]}”`);
  return { ...document, assets };
}

/**
 * Reads and validates an untrusted package, converting older schemas. Never rejects
 * and never returns partial data. Images are decoded later, by the caller.
 */
export async function unpackProject(bytes: Bytes): Promise<OpenResult> {
  try {
    const files = await readZip(bytes, PACKAGE_LIMITS);
    await checkManifest(files);
    const document = parseJson(files, PROJECT);
    // Version 1 had no assets, and refuses the field.
    return openProject('assets' in document ? embedImages(document, files) : document);
  } catch (error) {
    return { ok: false, issues: [{ path: '', message: error instanceof Error ? error.message : String(error) }] };
  }
}
