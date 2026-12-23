import {
  checkId,
  checkKeys,
  firstPerPath,
  isPlainObject,
  joinPath,
  readFields,
  readSection,
  type FieldTable,
  type InferFields,
  type ValidationIssue,
} from './fields';
import { readPng } from './png';
import {
  ASSET_FIELDS,
  CANVAS_FIELDS,
  EMITTER_FIELDS,
  FRAME_FIELDS,
  HALO_FIELDS,
  LAYER_FIELDS,
  LIMITS,
  METADATA_FIELDS,
  PROJECT_FIELDS,
  SCHEMA_VERSION,
  SIMULATION_HZ,
  SPRITE_FIELDS,
  layerAssetId,
  type Asset,
  type AssetFrame,
  type Layer,
  type Project,
} from './project';

export type ValidationResult =
  | { readonly ok: true; readonly project: Project }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

const PROJECT_KEYS = [
  'schemaVersion',
  'projectId',
  'simulationHz',
  'metadata',
  'canvas',
  'assets',
  'layers',
  ...Object.keys(PROJECT_FIELDS),
];
const ASSET_KEYS = ['id', 'mime', 'frames', 'data', ...Object.keys(ASSET_FIELDS)];

/**
 * Validates untrusted data in the current schema version. All or nothing: the result
 * is either a freshly built project containing only known fields, or the problems.
 */
export function validateProject(input: unknown): ValidationResult {
  if (!isPlainObject(input)) return fail('', 'o documento deve ser um objeto de projeto');
  // Checked first: in another version every remaining message would be noise.
  if (input.schemaVersion !== SCHEMA_VERSION) {
    return fail('schemaVersion', `versão não suportada (esperada: ${SCHEMA_VERSION})`);
  }

  const issues: ValidationIssue[] = [];
  checkKeys(input, PROJECT_KEYS, '', issues);
  const head = readProjectHead(input, issues);
  const assets = readAssets(input.assets, issues);
  const layers = readLayers(input.layers, LAYER_FIELDS, readLayerProperties, issues) as Layer[];
  if (issues.length === 0) checkReferences(layers, assets, issues);

  if (issues.length > 0 || !head) return { ok: false, issues: firstPerPath(issues) };
  return { ok: true, project: { schemaVersion: SCHEMA_VERSION, ...head, assets, layers } };
}

function fail(path: string, message: string): ValidationResult {
  return { ok: false, issues: [{ path, message }] };
}

/** Everything but the version, assets and layers: the same in schemas 1 and 2. */
export function readProjectHead(input: Record<string, unknown>, issues: ValidationIssue[]) {
  readId(input.projectId, 'projectId', issues);
  if (input.simulationHz !== SIMULATION_HZ) {
    issues.push({ path: 'simulationHz', message: `deve ser ${SIMULATION_HZ}` });
  }
  const { durationMs, loop, seed } = readFields(input, PROJECT_FIELDS, '', issues);
  const metadata = readSection(input.metadata, METADATA_FIELDS, 'metadata', issues);
  const canvas = readSection(input.canvas, CANVAS_FIELDS, 'canvas', issues);
  if (!metadata || !canvas) return null;
  return {
    projectId: input.projectId as string,
    metadata,
    canvas,
    durationMs,
    loop,
    seed,
    simulationHz: SIMULATION_HZ,
  } as const;
}

function readId(value: unknown, path: string, issues: ValidationIssue[]): void {
  const message = checkId(value);
  if (message) issues.push({ path, message });
}

/** Checks a list's length, then reads each item. */
function readList<T>(
  value: unknown,
  path: string,
  size: { readonly min: number; readonly max: number; readonly noun: string },
  issues: ValidationIssue[],
  read: (item: Record<string, unknown>, path: string) => T | null,
): T[] {
  if (!Array.isArray(value)) {
    issues.push({ path, message: 'deve ser uma lista' });
    return [];
  }
  if (value.length < size.min || value.length > size.max) {
    issues.push({ path, message: `deve ter de ${size.min} a ${size.max} ${size.noun}` });
    return [];
  }
  const result: T[] = [];
  value.forEach((item: unknown, index) => {
    const itemPath = `${path}[${index}]`;
    if (!isPlainObject(item)) {
      issues.push({ path: itemPath, message: 'deve ser um objeto' });
      return;
    }
    const parsed = read(item, itemPath);
    if (parsed) result.push(parsed);
  });
  return result;
}

function uniqueIds(issues: ValidationIssue[]) {
  const seen = new Set<unknown>();
  return (id: unknown, path: string) => {
    readId(id, joinPath(path, 'id'), issues);
    if (seen.has(id)) issues.push({ path: joinPath(path, 'id'), message: 'identificador repetido' });
    seen.add(id);
  };
}

/** Shared with the v1 reader, which has other layer types and fields. */
export function readLayers<C extends FieldTable, P extends object>(
  value: unknown,
  commonFields: C,
  readProperties: (type: unknown, value: unknown, path: string, issues: ValidationIssue[]) => P | null | undefined,
  issues: ValidationIssue[],
): (InferFields<C> & { id: string; type: string; properties: P })[] {
  const checkUnique = uniqueIds(issues);
  const size = { min: 1, max: LIMITS.layers, noun: 'camadas' };
  const layers = readList(value, 'layers', size, issues, (item, path) => {
    checkKeys(item, ['id', 'type', 'properties', ...Object.keys(commonFields)], path, issues);
    checkUnique(item.id, path);
    const common = readFields(item, commonFields, path, issues);
    const properties = readProperties(item.type, item.properties, joinPath(path, 'properties'), issues);
    if (properties === undefined) {
      issues.push({ path: joinPath(path, 'type'), message: 'tipo de camada desconhecido' });
    }
    if (!properties) return null;
    return { id: item.id as string, type: item.type as string, ...common, properties };
  });
  const particles = layers.reduce((total, { properties }) => {
    return 'maxParticles' in properties ? total + (properties.maxParticles as number) : total;
  }, 0);
  if (particles > LIMITS.totalParticles) {
    issues.push({ path: 'layers', message: `a soma dos limites de partículas passa de ${LIMITS.totalParticles}` });
  }
  return layers;
}

function readLayerProperties(type: unknown, value: unknown, path: string, issues: ValidationIssue[]) {
  switch (type) {
    case 'emitter':
      return readSection(value, EMITTER_FIELDS, path, issues);
    case 'halo':
      return readSection(value, HALO_FIELDS, path, issues);
    case 'sprite':
      return readSection(value, SPRITE_FIELDS, path, issues);
    default:
      return undefined;
  }
}

/**
 * Assets returned by this module. They are frozen, so an edit that keeps one does not
 * have to scan megabytes of image data again.
 */
const knownAssets = new WeakSet<object>();

function readAssets(value: unknown, issues: ValidationIssue[]): Asset[] {
  const checkUnique = uniqueIds(issues);
  const size = { min: 0, max: LIMITS.assets, noun: 'recursos' };
  const assets = readList(value, 'assets', size, issues, (item, path) => {
    checkUnique(item.id, path);
    return knownAssets.has(item) ? (item as unknown as Asset) : readAsset(item, path, issues);
  });
  const bytes = assets.reduce((total, asset) => total + (asset.data.length / 4) * 3, 0);
  if (bytes > LIMITS.totalAssetBytes) {
    issues.push({ path: 'assets', message: `as imagens somam mais de ${LIMITS.totalAssetBytes / 2 ** 20} MB` });
  }
  const pixels = assets.reduce((total, asset) => total + asset.width * asset.height, 0);
  if (pixels > LIMITS.totalAssetPixels) {
    issues.push({ path: 'assets', message: 'as imagens somam mais de 4096 × 4096 pixels' });
  }
  return assets;
}

function readAsset(item: Record<string, unknown>, path: string, issues: ValidationIssue[]): Asset | null {
  const known = issues.length;
  checkKeys(item, ASSET_KEYS, path, issues);
  const fields = readFields(item, ASSET_FIELDS, path, issues);
  if (item.mime !== 'image/png') issues.push({ path: joinPath(path, 'mime'), message: 'deve ser image/png' });
  const size = { min: 1, max: LIMITS.framesPerAsset, noun: 'frames' };
  const frames = readList(item.frames, joinPath(path, 'frames'), size, issues, (frame, framePath) => {
    const read = readSection(frame, FRAME_FIELDS, framePath, issues);
    if (read && (read.x + read.width > fields.width || read.y + read.height > fields.height)) {
      issues.push({ path: framePath, message: 'o frame passa da borda da imagem' });
    }
    return read as AssetFrame | null;
  });
  const dataPath = joinPath(path, 'data');
  const { data } = item;
  const png = typeof data === 'string' ? readPng(data) : null;
  if (!png) issues.push({ path: dataPath, message: 'deve ser um arquivo PNG em base64' });
  else if (png.byteLength > LIMITS.assetBytes) {
    issues.push({ path: dataPath, message: `o PNG passa de ${LIMITS.assetBytes / 2 ** 20} MB` });
  } else if (png.width !== fields.width || png.height !== fields.height) {
    issues.push({ path: dataPath, message: 'as dimensões informadas não são as do PNG' });
  }
  if (issues.length > known) return null;
  const asset: Asset = Object.freeze({
    id: item.id as string,
    ...fields,
    mime: 'image/png',
    frames: Object.freeze(frames.map((frame) => Object.freeze(frame))),
    data: data as string,
  });
  knownAssets.add(asset);
  return asset;
}

function checkReferences(layers: readonly Layer[], assets: readonly Asset[], issues: ValidationIssue[]): void {
  const ids = new Set(assets.map((asset) => asset.id));
  let trailParticles = 0;
  layers.forEach((layer, index) => {
    if (layer.type === 'halo') return;
    const path = `layers[${index}].properties.assetId`;
    const { assetId } = layer.properties;
    if (assetId !== null && !ids.has(assetId)) issues.push({ path, message: 'indica um recurso que não existe' });
    if (layer.type !== 'emitter') return;
    if (layer.properties.shape === 'image' && layerAssetId(layer) === null) {
      issues.push({ path, message: 'a forma Imagem precisa de um recurso' });
    }
    if (layer.properties.trailEnabled) trailParticles += layer.properties.maxParticles;
  });
  if (trailParticles > LIMITS.trailParticles) {
    issues.push({
      path: 'layers',
      message: `a soma dos limites de partículas em camadas com rastro passa de ${LIMITS.trailParticles}`,
    });
  }
}
