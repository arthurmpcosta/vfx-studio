import { checkField, checkKeys, firstPerPath, isPlainObject, joinPath, type FieldSpec, type ValidationIssue } from '../model/fields';
import { LIMITS, SIMULATION_HZ } from '../model/project';
import { checkCapabilities, RECIPE_ALGORITHMS, RECIPE_VERSIONS, type RecipeVersion } from './recipe';

/**
 * `vfx-studio-publication`: identity, revision and integrity of a published effect. See
 * docs/formats/publication.md. Pure module, copied together with the recipe reader.
 */
export const PUBLICATION_FORMAT = 'vfx-studio-publication';
/** A manifest has the version of the recipe it comes with. */
export type PublicationVersion = RecipeVersion;
export const PUBLICATION_FILES = {
  manifest: 'publication.json',
  recipe: 'recipe.json',
  source: 'source.vfxproj',
} as const;

/** Newest project schema each version may carry: whoever reads version 1 knows no other. */
export const MAX_SOURCE_SCHEMA: Readonly<Record<PublicationVersion, number>> = { 1: 2, 2: 3 };

export interface PublicationIdentity {
  /** Chosen once, in the consumer's catalogue. Unrelated to the project's ID and name. */
  readonly effectId: string;
  /** Opaque name of the program that uses the effect. */
  readonly consumer: string;
  /** Never used before for this effect, also not by a revision that was rolled back. */
  readonly revision: number;
  /** Revision that was active when this one was made; 0 for the first. */
  readonly baseRevision: number;
}

export interface PublicationResource {
  readonly file: string;
  readonly bytes: number;
  readonly sha256: string;
}

export interface Publication extends PublicationIdentity {
  readonly format: typeof PUBLICATION_FORMAT;
  readonly formatVersion: PublicationVersion;
  /** ISO 8601, in UTC. */
  readonly publishedAt: string;
  /** Prevails over the `loop` of the recipe, which only concerns the preview. */
  readonly playback: 'oneShot';
  readonly source: {
    readonly file: typeof PUBLICATION_FILES.source;
    readonly schemaVersion: number;
    /** Of the project.json inside the package: the ZIP itself may be compressed differently. */
    readonly contentSha256: string;
  };
  readonly recipe: {
    readonly file: typeof PUBLICATION_FILES.recipe;
    readonly formatVersion: RecipeVersion;
    readonly sha256: string;
  };
  readonly resources: readonly PublicationResource[];
  readonly compatibility: {
    readonly stepsPerSecond: number;
    /** Names of the algorithms, as in the recipe. Only random and integration in version 1. */
    readonly [algorithm: string]: unknown;
    /** The capabilities the recipe needs; always empty in version 1. */
    readonly requires: readonly string[];
  };
}

const { random, integration } = RECIPE_ALGORITHMS[1];
const { colorInterpolation: _always, ...ALGORITHMS_V2 } = RECIPE_ALGORITHMS[2];
/** What this code can run. */
export const COMPATIBILITY = {
  1: { stepsPerSecond: SIMULATION_HZ, random, integration },
  2: { stepsPerSecond: SIMULATION_HZ, ...ALGORITHMS_V2 },
} as const;

export type PublicationResult =
  | { readonly ok: true; readonly publication: Publication }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

const ID_PATTERN = /^[a-z0-9-]{1,64}$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const RESOURCE_PATTERN = /^images\/[A-Za-z0-9_-]{1,64}\.png$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const MAX_REVISION = Number.MAX_SAFE_INTEGER;

const integer = (min: number, max: number): FieldSpec => ({ kind: 'number', min, max, integer: true });
const matches = (value: unknown, pattern: RegExp): value is string => typeof value === 'string' && pattern.test(value);

function isUtcDate(value: unknown): boolean {
  if (!matches(value, DATE_PATTERN)) return false;
  const date = new Date(value);
  // Comparing refuses days that do not exist, such as 30 February.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 19) === value.slice(0, 19);
}

/** Also used while the identity is being typed. */
export function checkIdentity(identity: Readonly<Record<keyof PublicationIdentity, unknown>>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const key of ['effectId', 'consumer'] as const) {
    if (!matches(identity[key], ID_PATTERN)) {
      issues.push({ path: key, message: 'deve ter de 1 a 64 letras minúsculas sem acento, dígitos ou "-"' });
    }
  }
  const revision = checkField(identity.revision, integer(1, MAX_REVISION));
  if (revision) issues.push({ path: 'revision', message: revision });
  const base = checkField(identity.baseRevision, integer(0, MAX_REVISION));
  if (base) issues.push({ path: 'baseRevision', message: base });
  if (!revision && !base && (identity.revision as number) <= (identity.baseRevision as number)) {
    issues.push({ path: 'revision', message: 'deve ser maior que a revisão de base' });
  }
  return issues;
}

/** Validates an untrusted manifest. All or nothing; never throws. The files are not checked here. */
export function readPublication(document: unknown): PublicationResult {
  if (!isPlainObject(document) || document.format !== PUBLICATION_FORMAT) {
    return { ok: false, issues: [{ path: 'format', message: 'o documento não é uma publicação do VFX Studio' }] };
  }
  const version = RECIPE_VERSIONS.find((known) => known === document.formatVersion);
  if (!version) {
    const message = `versão não suportada (esperada: ${RECIPE_VERSIONS.join(' ou ')})`;
    return { ok: false, issues: [{ path: 'formatVersion', message }] };
  }
  const supported = COMPATIBILITY[version];

  const issues: ValidationIssue[] = [];
  const report = (path: string, message: string) => void issues.push({ path, message });
  const section = (value: unknown, path: string, keys: readonly string[]): Record<string, unknown> => {
    if (!isPlainObject(value)) {
      report(path, 'deve ser um objeto');
      return {};
    }
    checkKeys(value, keys, path, issues);
    return value;
  };
  const only = (source: Record<string, unknown>, path: string, expected: Readonly<Record<string, string | number>>) => {
    for (const [key, value] of Object.entries(expected)) {
      if (source[key] !== value) report(joinPath(path, key), `não suportado (esperado: ${value})`);
    }
  };
  const hash = (source: Record<string, unknown>, path: string, key: string) => {
    if (!matches(source[key], SHA256_PATTERN)) report(joinPath(path, key), 'deve ser um SHA-256 em hexadecimal minúsculo');
  };

  checkKeys(document, [
    'format', 'formatVersion', 'effectId', 'consumer', 'revision', 'baseRevision', 'publishedAt', 'playback',
    'source', 'recipe', 'resources', 'compatibility',
  ], '', issues);
  const { effectId, consumer, revision, baseRevision, publishedAt } = document;
  issues.push(...checkIdentity({ effectId, consumer, revision, baseRevision }));
  if (!isUtcDate(publishedAt)) report('publishedAt', 'deve ser uma data ISO 8601 em UTC');
  only(document, '', { playback: 'oneShot' });

  const source = section(document.source, 'source', ['file', 'schemaVersion', 'contentSha256']);
  only(source, 'source', { file: PUBLICATION_FILES.source });
  const schema = checkField(source.schemaVersion, integer(1, MAX_SOURCE_SCHEMA[version]));
  if (schema) report('source.schemaVersion', schema);
  hash(source, 'source', 'contentSha256');

  const recipe = section(document.recipe, 'recipe', ['file', 'formatVersion', 'sha256']);
  only(recipe, 'recipe', { file: PUBLICATION_FILES.recipe, formatVersion: version });
  hash(recipe, 'recipe', 'sha256');

  const resources = readResources(document.resources, section, hash, report);
  const compatibility = section(document.compatibility, 'compatibility', [...Object.keys(supported), 'requires']);
  only(compatibility, 'compatibility', supported);
  const { requires } = compatibility;
  checkCapabilities(requires, 'compatibility.requires', issues);
  if (version === 1 && Array.isArray(requires) && requires.length > 0) {
    report('compatibility.requires[0]', `capacidade desconhecida na versão 1: ${String(requires[0]).slice(0, 80)}`);
  }
  if (issues.length > 0) return { ok: false, issues: firstPerPath(issues) };

  // Rebuilt from the checked values, so nothing else can come along.
  return {
    ok: true,
    publication: {
      format: PUBLICATION_FORMAT,
      formatVersion: version,
      effectId: effectId as string,
      consumer: consumer as string,
      revision: revision as number,
      baseRevision: baseRevision as number,
      publishedAt: publishedAt as string,
      playback: 'oneShot',
      source: {
        file: PUBLICATION_FILES.source,
        schemaVersion: source.schemaVersion as number,
        contentSha256: source.contentSha256 as string,
      },
      recipe: { file: PUBLICATION_FILES.recipe, formatVersion: version, sha256: recipe.sha256 as string },
      resources,
      compatibility: { ...supported, requires: [...(requires as string[])] },
    },
  };
}

function readResources(
  value: unknown,
  section: (value: unknown, path: string, keys: readonly string[]) => Record<string, unknown>,
  hash: (source: Record<string, unknown>, path: string, key: string) => void,
  report: (path: string, message: string) => void,
): PublicationResource[] {
  if (!Array.isArray(value) || value.length > LIMITS.assets) {
    report('resources', `deve ser uma lista de até ${LIMITS.assets} itens`);
    return [];
  }
  const seen = new Set<string>();
  let total = 0;
  const resources = value.map((item: unknown, index) => {
    const path = `resources[${index}]`;
    const resource = section(item, path, ['file', 'bytes', 'sha256']);
    const { file, bytes } = resource;
    if (!matches(file, RESOURCE_PATTERN)) report(joinPath(path, 'file'), 'deve ser images/<id>.png');
    // Windows ignores case, so such names would collide once written to disk.
    else if (seen.size === seen.add(file.toLowerCase()).size) report(joinPath(path, 'file'), 'recurso repetido');
    const size = checkField(bytes, integer(1, LIMITS.assetBytes));
    if (size) report(joinPath(path, 'bytes'), size);
    else total += bytes as number;
    hash(resource, path, 'sha256');
    return { file: file as string, bytes: bytes as number, sha256: resource.sha256 as string };
  });
  if (total > LIMITS.totalAssetBytes) report('resources', `as imagens somam mais de ${LIMITS.totalAssetBytes / 2 ** 20} MB`);
  return resources;
}
