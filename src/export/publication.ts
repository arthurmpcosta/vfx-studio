import {
  checkIdentity,
  COMPATIBILITY,
  PUBLICATION_FILES,
  PUBLICATION_FORMAT,
  type Publication,
  type PublicationIdentity,
  type PublicationVersion,
} from '../interop/publication';
import { recipeImagePath, requiredCapabilities } from '../interop/recipe';
import { sameJson } from '../model/equality';
import type { ValidationIssue } from '../model/fields';
import { toSchemaV2 } from '../model/migrate';
import { LIMITS, SCHEMA_VERSION, usedAssets, type Project } from '../model/project';
import { bytesFromBase64 } from '../persistence/base64';
import { jsonBytes, sha256, type Bytes } from '../persistence/bytes';
import { canonicalProject } from '../persistence/projectJson';
import { PACKAGE_LIMITS, packProject, packProjectV2, PROJECT_DOCUMENT, unpackProject } from '../persistence/projectPackage';
import { parseJsonFile, readPublishedFiles, type PublishedResult } from '../persistence/publishedFiles';
import { readZip, ZipWriter } from '../persistence/zip';
import { effectRecipe, recipeLayers } from './recipe';

export const PUBLICATION_LIMITS = {
  /** Size of the ZIP file, checked before opening it. */
  fileBytes: 32 * 1024 * 1024,
  totalBytes: 64 * 1024 * 1024,
  entries: Object.keys(PUBLICATION_FILES).length + LIMITS.assets,
} as const;

const bytesOf = async (blob: Blob): Promise<Bytes> => new Uint8Array(await blob.arrayBuffer());

/** Hash of the document inside a .vfxproj, which does not depend on its compression. */
async function projectHash(source: Bytes): Promise<string> {
  return sha256((await readZip(source, PACKAGE_LIMITS)).get(PROJECT_DOCUMENT)!);
}

function describe(issues: readonly ValidationIssue[]): string {
  const { path, message } = issues[0]!;
  return path ? `${path}: ${message}` : message;
}

/**
 * What keeps a project from being published in version 1; empty when it can be. Stricter
 * than for a recipe alone, because the editable source has to come back identical too.
 */
export function publicationV1Blockers(project: Project): readonly string[] {
  const older = toSchemaV2(project);
  return older.ok ? [] : older.reasons;
}

/**
 * The editable source, the recipe made from it, its images and the manifest, as one ZIP.
 * The result is read back and checked as a consumer would before anyone gets it, so an
 * inconsistent package is never produced. Rejects with a message for the user.
 *
 * Version 1 carries the source in schema 2, so that programs made for it can read both.
 */
export async function packPublication(
  source: Project,
  identity: PublicationIdentity,
  publishedAt: string,
  version: PublicationVersion,
): Promise<Blob> {
  const { effectId, consumer, revision, baseRevision } = identity;
  const problems = checkIdentity(identity);
  if (problems.length > 0) throw new Error(describe(problems));
  const project = canonicalProject(source);
  const layers = recipeLayers(project);
  if (layers.length === 0) throw new Error('nenhuma camada visível para publicar');
  const [blocker] = version === 1 ? publicationV1Blockers(project) : [];
  if (blocker) throw new Error(`a versão 1 não representa este projeto (${blocker})`);

  const sourceBytes = await bytesOf(await (version === 1 ? packProjectV2(project) : packProject(project)));
  const recipeBytes = jsonBytes(effectRecipe(project, version));
  const images = usedAssets(project).map(({ id, data }) => ({ name: recipeImagePath(id), data: bytesFromBase64(data) }));
  const manifest: Publication = {
    format: PUBLICATION_FORMAT,
    formatVersion: version,
    effectId,
    consumer,
    revision,
    baseRevision,
    publishedAt,
    playback: 'oneShot',
    source: {
      file: PUBLICATION_FILES.source,
      schemaVersion: version === 1 ? 2 : SCHEMA_VERSION,
      contentSha256: await projectHash(sourceBytes),
    },
    recipe: { file: PUBLICATION_FILES.recipe, formatVersion: version, sha256: await sha256(recipeBytes) },
    resources: await Promise.all(
      images.map(async ({ name, data }) => ({ file: name, bytes: data.length, sha256: await sha256(data) })),
    ),
    compatibility: { ...COMPATIBILITY[version], requires: requiredCapabilities(layers) },
  };

  const zip = new ZipWriter();
  await zip.add({ name: PUBLICATION_FILES.manifest, data: jsonBytes(manifest), compress: true });
  await zip.add({ name: PUBLICATION_FILES.recipe, data: recipeBytes, compress: true });
  await zip.add({ name: PUBLICATION_FILES.source, data: sourceBytes });
  for (const image of images) await zip.add(image);
  const file = zip.finish();
  const check = await unpackPublication(await bytesOf(file));
  if (!check.ok) throw new Error(`o pacote não passou na verificação (${describe(check.issues)})`);
  return file;
}

export type UnpackedPublication =
  | (Extract<PublishedResult, { ok: true }> & {
      /** The editable source, as `.vfxproj` would open it. */
      readonly project: Project;
      /** Every file, ready to be stored as the revision's folder. */
      readonly files: ReadonlyMap<string, Bytes>;
    })
  | Extract<PublishedResult, { ok: false }>;

/**
 * Reads and validates an untrusted publication package completely, in memory: nothing is
 * written, and links or special files of the archive are plain content here. Besides what
 * `readPublishedFiles` checks, the recipe must be the one its source produces. Never rejects.
 */
export async function unpackPublication(bytes: Bytes): Promise<UnpackedPublication> {
  const fail = (path: string, message: string): UnpackedPublication => ({ ok: false, issues: [{ path, message }] });
  if (bytes.length > PUBLICATION_LIMITS.fileBytes) {
    return fail('', `o arquivo passa de ${PUBLICATION_LIMITS.fileBytes / 2 ** 20} MB`);
  }
  let files: Map<string, Bytes>;
  try {
    files = await readZip(bytes, PUBLICATION_LIMITS);
  } catch (error) {
    return fail('', error instanceof Error ? error.message : String(error));
  }
  const published = await readPublishedFiles(files);
  if (!published.ok) return published;

  const { file, schemaVersion, contentSha256 } = published.publication.source;
  const source = files.get(file);
  if (!source) return fail(file, 'arquivo ausente');
  const opened = await unpackProject(source);
  if (!opened.ok) return fail(file, describe(opened.issues));
  if ((await projectHash(source)) !== contentSha256 || (opened.migratedFrom ?? SCHEMA_VERSION) !== schemaVersion) {
    return fail(file, 'o conteúdo não corresponde ao manifesto');
  }
  const recipe = parseJsonFile(files, PUBLICATION_FILES.recipe);
  if ('issue' in recipe || !sameJson(effectRecipe(opened.project, published.publication.recipe.formatVersion), recipe.value)) {
    return fail(PUBLICATION_FILES.recipe, 'a receita não corresponde ao projeto de origem');
  }
  return { ...published, project: opened.project, files };
}
