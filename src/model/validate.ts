import {
  checkField,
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
  ANIMATED_LAYER_FIELDS,
  ANIMATED_SHAPE_FIELDS,
  ASSET_FIELDS,
  CANVAS_FIELDS,
  EASING_CURVE,
  EMITTER_FIELDS,
  FRAME_FIELDS,
  GROUP_FIELDS,
  HALO_FIELDS,
  KEYFRAME_FIELDS,
  LAYER_FIELDS,
  LIMITS,
  METADATA_FIELDS,
  PROJECT_FIELDS,
  SCHEMA_VERSION,
  SHAPE_FIELDS,
  SIMULATION_HZ,
  SPRITE_FIELDS,
  animatedSpec,
  layerAssetId,
  shapeTriangles,
  type Asset,
  type AssetFrame,
  type EasingCurve,
  type Keyframe,
  type Layer,
  type Project,
  type Track,
} from './project';

export type ValidationResult =
  | { readonly ok: true; readonly project: Project }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

/** The same in schemas 2 and 3. */
export const PROJECT_KEYS = [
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
  // Each type was read with its own table, which the general signature cannot tell.
  const reader = { max: LIMITS.layers, fields: LAYER_FIELDS, ...LAYER_READER };
  const layers = readLayers(input.layers, reader, issues) as unknown as Layer[];
  if (issues.length === 0) {
    checkReferences(layers, assets, issues);
    checkHierarchy(layers, issues);
    checkComplexity(layers, issues);
  }

  if (issues.length > 0 || !head) return { ok: false, issues: firstPerPath(issues) };
  return { ok: true, project: { schemaVersion: SCHEMA_VERSION, ...head, assets, layers } };
}

function fail(path: string, message: string): ValidationResult {
  return { ok: false, issues: [{ path, message }] };
}

/** Everything but the version, assets and layers: the same in every schema. */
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

type ReadProperties<P> = (
  type: unknown,
  value: unknown,
  path: string,
  issues: ValidationIssue[],
) => P | null | undefined;

/** What changes between schemas in the way a layer is written. */
interface LayerReader<C extends FieldTable, P extends object, E extends object> {
  readonly max: number;
  readonly fields: C;
  /** `undefined` for a type of layer that does not exist, `null` for invalid content. */
  readonly readProperties: ReadProperties<P>;
  /** Keys that a table of fields cannot describe. */
  readonly extraKeys: readonly string[];
  readonly readExtra: (item: Record<string, unknown>, path: string, issues: ValidationIssue[]) => E;
}

export const NO_EXTRA = { extraKeys: [], readExtra: () => ({}) } as const;

export function readLayers<C extends FieldTable, P extends object, E extends object>(
  value: unknown,
  { max, fields, readProperties, extraKeys, readExtra }: LayerReader<C, P, E>,
  issues: ValidationIssue[],
): (InferFields<C> & E & { id: string; type: string; properties: P })[] {
  const checkUnique = uniqueIds(issues);
  const layers = readList(value, 'layers', { min: 1, max, noun: 'camadas' }, issues, (item, path) => {
    checkKeys(item, ['id', 'type', 'properties', ...extraKeys, ...Object.keys(fields)], path, issues);
    checkUnique(item.id, path);
    const common = readFields(item, fields, path, issues);
    const extra = readExtra(item, path, issues);
    const properties = readProperties(item.type, item.properties, joinPath(path, 'properties'), issues);
    if (properties === undefined) {
      issues.push({ path: joinPath(path, 'type'), message: 'tipo de camada desconhecido' });
    }
    if (!properties) return null;
    return { id: item.id as string, type: item.type as string, ...common, ...extra, properties };
  });
  const particles = layers.reduce((total, { properties }) => {
    return 'maxParticles' in properties ? total + (properties.maxParticles as number) : total;
  }, 0);
  if (particles > LIMITS.totalParticles) {
    issues.push({ path: 'layers', message: `a soma dos limites de partículas passa de ${LIMITS.totalParticles}` });
  }
  return layers;
}

const PROPERTY_FIELDS: Readonly<Record<string, FieldTable>> = {
  emitter: EMITTER_FIELDS,
  halo: HALO_FIELDS,
  sprite: SPRITE_FIELDS,
  shape: SHAPE_FIELDS,
  group: GROUP_FIELDS,
};

/** One per property of the type that has most. */
const MAX_TRACKS = Object.keys(ANIMATED_LAYER_FIELDS).length + Object.keys(ANIMATED_SHAPE_FIELDS).length;

const LAYER_READER = {
  readProperties: (type: unknown, value: unknown, path: string, issues: ValidationIssue[]) =>
    typeof type === 'string' && Object.hasOwn(PROPERTY_FIELDS, type)
      ? readSection(value, PROPERTY_FIELDS[type]!, path, issues)
      : undefined,
  extraKeys: ['parentId', 'animation'],
  readExtra: (item: Record<string, unknown>, path: string, issues: ValidationIssue[]) => {
    if (item.parentId !== null) readId(item.parentId, joinPath(path, 'parentId'), issues);
    return {
      parentId: item.parentId as string | null,
      animation: readAnimation(item.animation, String(item.type), joinPath(path, 'animation'), issues),
    };
  },
};

/** Shared with the recipe reader: a track is written the same way in both. */
export function readAnimation(value: unknown, layerType: string, path: string, issues: ValidationIssue[]): Track[] {
  const seen = new Set<unknown>();
  return readList(value, path, { min: 0, max: MAX_TRACKS, noun: 'trilhas' }, issues, (item, trackPath) => {
    checkKeys(item, ['property', 'keys'], trackPath, issues);
    const { property } = item;
    const spec = typeof property === 'string' ? animatedSpec(layerType, property) : undefined;
    if (!spec || seen.has(property)) {
      const message = spec ? 'propriedade com mais de uma trilha' : 'propriedade que esta camada não anima';
      issues.push({ path: joinPath(trackPath, 'property'), message });
      return null;
    }
    seen.add(property);
    const size = { min: 1, max: LIMITS.keysPerTrack, noun: 'chaves' };
    let previous = -1;
    const keys = readList(item.keys, joinPath(trackPath, 'keys'), size, issues, (key, keyPath) => {
      const read = readKeyframe(key, spec, keyPath, issues);
      if (read && read.timeMs <= previous) {
        issues.push({ path: joinPath(keyPath, 'timeMs'), message: 'deve ser maior que o da chave anterior' });
      }
      if (read) previous = read.timeMs;
      return read;
    });
    return { property: property as Track['property'], keys };
  });
}

function readKeyframe(
  key: Record<string, unknown>,
  range: { readonly min: number; readonly max: number },
  path: string,
  issues: ValidationIssue[],
): Keyframe | null {
  const known = issues.length;
  const bezier = key.easing === 'bezier';
  checkKeys(key, ['timeMs', 'value', 'easing', ...(bezier ? ['curve'] : [])], path, issues);
  const { timeMs, easing } = readFields(key, KEYFRAME_FIELDS, path, issues);
  const message = checkField(key.value, { kind: 'number', min: range.min, max: range.max });
  if (message) issues.push({ path: joinPath(path, 'value'), message });
  if (bezier) {
    const { curve } = key;
    const { x, y } = EASING_CURVE;
    const problem =
      Array.isArray(curve) && curve.length === 4
        ? (curve as unknown[]).map((number, index) => checkField(number, index % 2 === 0 ? x : y)).find(Boolean)
        : 'deve ter quatro números';
    if (problem) issues.push({ path: joinPath(path, 'curve'), message: problem });
  }
  if (issues.length > known) return null;
  const value = key.value as number;
  if (!bezier) return { timeMs, value, easing };
  const [x1, y1, x2, y2] = key.curve as unknown as EasingCurve;
  return { timeMs, value, easing, curve: [x1, y1, x2, y2] };
}

/**
 * Assets returned by this module. They are frozen, so an edit that keeps one does not
 * have to scan megabytes of image data again.
 */
const knownAssets = new WeakSet<object>();

export function readAssets(value: unknown, issues: ValidationIssue[]): Asset[] {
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
    if (layer.type !== 'emitter' && layer.type !== 'sprite') return;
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

/**
 * Each layer must come right after its group or after another layer inside it. That alone
 * rules out missing parents, cycles and groups split in pieces.
 */
function checkHierarchy(layers: readonly Layer[], issues: ValidationIssue[]): void {
  const open: string[] = [];
  layers.forEach(({ id, type, parentId, properties }, index) => {
    const path = `layers[${index}]`;
    while (open.length > 0 && open.at(-1) !== parentId) open.pop();
    if (parentId !== null && open.length === 0) {
      issues.push({ path: `${path}.parentId`, message: 'deve indicar um grupo que venha logo antes, com as camadas dele' });
    }
    if (type !== 'group') return;
    open.push(id);
    if (open.length > LIMITS.groupDepth) {
      issues.push({ path: `${path}.parentId`, message: `os grupos passam de ${LIMITS.groupDepth} níveis` });
    }
    if (parentId !== null && properties.slot !== null) {
      issues.push({ path: `${path}.properties.slot`, message: 'só um grupo fora de outros pode ter ponto de composição' });
    }
  });
}

/** Totals that keep the memory and the work of any valid project bounded. */
function checkComplexity(layers: readonly Layer[], issues: ValidationIssue[]): void {
  let [keys, triangles, ribbons] = [0, 0, 0];
  for (const { type, properties, animation } of layers) {
    for (const track of animation) keys += track.keys.length;
    if (type === 'shape') triangles += shapeTriangles(properties);
    if (type === 'emitter' && properties.trailEnabled && properties.trailMaterial === 'own') {
      ribbons += properties.maxParticles * properties.trailStrands.length;
    }
  }
  const check = (total: number, limit: number, what: string) => {
    if (total > limit) issues.push({ path: 'layers', message: `${what} passa de ${limit}` });
  };
  check(keys, LIMITS.totalKeys, 'a soma das chaves de animação');
  check(triangles, LIMITS.shapeTriangles, 'a soma dos triângulos das formas');
  check(ribbons, LIMITS.trailRibbons, 'a soma de partículas × faixas de rastro');
}
