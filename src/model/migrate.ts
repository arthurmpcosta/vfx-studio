import { TRAIL_MATERIAL_DEFAULTS } from './defaults';
import { sameJson } from './equality';
import { checkKeys, firstPerPath, isPlainObject, readSection, type InferFields, type ValidationIssue } from './fields';
import {
  BLEND_MODES,
  EMISSION_MODES,
  EMITTER_FIELDS_V2 as EMITTER_FIELDS,
  HALO_FIELDS,
  LAYER_FIELDS,
  PARTICLE_SHAPES,
  PROJECT_FIELDS,
  SCHEMA_VERSION,
  SPRITE_FIELDS,
  type Layer,
  type Project,
} from './project';
import {
  NO_EXTRA,
  PROJECT_KEYS,
  readAssets,
  readLayers,
  readProjectHead,
  validateProject,
  type ValidationResult,
} from './validate';

/** Of schemas 1 and 2. */
export const MAX_LAYERS_V2 = 16;

type EmitterV2 = InferFields<typeof EMITTER_FIELDS>;

/** Schema v1 fields that differ from the current ones. Frozen: V0.1A files never change. */
const LAYER_FIELDS_V1 = {
  name: { kind: 'text', maxLength: 60 },
  blend: { kind: 'enum', values: BLEND_MODES },
  x: { kind: 'number', min: -2048, max: 2048 },
  y: { kind: 'number', min: -2048, max: 2048 },
  startMs: { kind: 'number', min: 0, max: 30_000 },
  durationMs: { kind: 'number', min: 10, max: 30_000 },
} as const;

const EMITTER_FIELDS_V1 = {
  shape: { kind: 'enum', values: PARTICLE_SHAPES },
  emissionMode: { kind: 'enum', values: EMISSION_MODES },
  ratePerSecond: EMITTER_FIELDS.ratePerSecond,
  burstCount: EMITTER_FIELDS.burstCount,
  maxParticles: EMITTER_FIELDS.maxParticles,
  spawnRadiusPx: EMITTER_FIELDS.spawnRadiusPx,
  lifeMs: EMITTER_FIELDS.lifeMs,
  lifeVariation: EMITTER_FIELDS.lifeVariation,
  speedPxPerS: EMITTER_FIELDS.speedPxPerS,
  speedVariation: EMITTER_FIELDS.speedVariation,
  directionDeg: EMITTER_FIELDS.directionDeg,
  spreadDeg: EMITTER_FIELDS.spreadDeg,
  accelXPxPerS2: EMITTER_FIELDS.accelXPxPerS2,
  accelYPxPerS2: EMITTER_FIELDS.accelYPxPerS2,
  sizeStartPx: { kind: 'number', min: 0, max: 1024 },
  sizeEndPx: { kind: 'number', min: 0, max: 1024 },
  sizeVariation: EMITTER_FIELDS.sizeVariation,
  colorStart: { kind: 'color' },
  colorEnd: { kind: 'color' },
  opacityStart: { kind: 'number', min: 0, max: 1 },
  opacityEnd: { kind: 'number', min: 0, max: 1 },
} as const;

const PROJECT_KEYS_V1 = [
  'schemaVersion',
  'projectId',
  'simulationHz',
  'metadata',
  'canvas',
  'layers',
  ...Object.keys(PROJECT_FIELDS),
];

/** Values that make a v2 emitter behave like a v1 one. */
const EMITTER_ADDITIONS = {
  assetId: null,
  frameMode: 'life',
  framesPerSecond: 12,
  orientation: 'fixed',
  rotationDeg: 0,
  rotationVariationDeg: 0,
  spinDegPerS: 0,
  spinVariation: 0,
  trailEnabled: false,
  trailMs: 250,
  trailLengthPx: 160,
  trailOpacity: 0.6,
  trailWidth: 0.6,
  trailTaper: 0.8,
  trailFade: 1,
} as const satisfies Partial<EmitterV2>;

function upgradeEmitter(old: InferFields<typeof EMITTER_FIELDS_V1>): EmitterV2 {
  const { sizeStartPx, sizeEndPx, colorStart, colorEnd, opacityStart, opacityEnd, ...kept } = old;
  const curve = (from: number, to: number) =>
    ({ interpolation: 'linear', keys: [{ t: 0, value: from }, { t: 1, value: to }] }) as const;
  return {
    ...kept,
    ...EMITTER_ADDITIONS,
    // In v1 sparks, and only sparks, always followed their motion.
    orientation: old.shape === 'spark' ? 'velocity' : 'fixed',
    sizeOverLife: curve(sizeStartPx, sizeEndPx),
    opacityOverLife: curve(opacityStart, opacityEnd),
    colorOverLife: { interpolation: 'linear', keys: [{ t: 0, color: colorStart }, { t: 1, color: colorEnd }] },
  };
}

/** Validates by the rules of v1 first, so messages refer to the fields in the file. */
function migrateV1(input: Record<string, unknown>): ValidationResult {
  const issues: ValidationIssue[] = [];
  checkKeys(input, PROJECT_KEYS_V1, '', issues);
  const head = readProjectHead(input, issues);
  const layers = readLayers(
    input.layers,
    {
      max: MAX_LAYERS_V2,
      fields: LAYER_FIELDS_V1,
      ...NO_EXTRA,
      readProperties: (type, value, path, found) => {
        if (type === 'emitter') return readSection(value, EMITTER_FIELDS_V1, path, found);
        return type === 'halo' ? readSection(value, HALO_FIELDS, path, found) : undefined;
      },
    },
    issues,
  );
  if (issues.length > 0 || !head) return { ok: false, issues: firstPerPath(issues) };
  return migrateV2({
    schemaVersion: 2,
    ...head,
    assets: [],
    layers: layers.map(({ properties, ...common }) => ({
      ...common,
      visible: true,
      rotationDeg: 0,
      scaleX: 1,
      scaleY: 1,
      properties: 'maxParticles' in properties ? upgradeEmitter(properties) : properties,
    })),
  });
}

const LAYER_FIELDS_V2 = {
  name: LAYER_FIELDS.name,
  visible: LAYER_FIELDS.visible,
  blend: LAYER_FIELDS.blend,
  x: LAYER_FIELDS.x,
  y: LAYER_FIELDS.y,
  rotationDeg: LAYER_FIELDS.rotationDeg,
  scaleX: LAYER_FIELDS.scaleX,
  scaleY: LAYER_FIELDS.scaleY,
  startMs: LAYER_FIELDS.startMs,
  durationMs: LAYER_FIELDS.durationMs,
} as const;

/** Values that make a layer of schema 3 behave like one of schema 2. */
const LAYER_ADDITIONS = { parentId: null, opacity: 1, locked: false, animation: [] } as const satisfies Partial<Layer>;
/** Validates by the rules of v2, limits included, before adding what v3 brought. */
function migrateV2(input: Record<string, unknown>): ValidationResult {
  const issues: ValidationIssue[] = [];
  checkKeys(input, PROJECT_KEYS, '', issues);
  const head = readProjectHead(input, issues);
  const assets = readAssets(input.assets, issues);
  const layers = readLayers(
    input.layers,
    {
      max: MAX_LAYERS_V2,
      fields: LAYER_FIELDS_V2,
      ...NO_EXTRA,
      readProperties: (type, value, path, found) => {
        if (type === 'emitter') return readSection(value, EMITTER_FIELDS, path, found);
        if (type === 'halo') return readSection(value, HALO_FIELDS, path, found);
        return type === 'sprite' ? readSection(value, SPRITE_FIELDS, path, found) : undefined;
      },
    },
    issues,
  );
  if (issues.length > 0 || !head) return { ok: false, issues: firstPerPath(issues) };
  return validateProject({
    schemaVersion: SCHEMA_VERSION,
    ...head,
    assets,
    layers: layers.map((layer) => ({
      ...layer,
      ...LAYER_ADDITIONS,
      properties: layer.type === 'emitter' ? { ...layer.properties, ...TRAIL_MATERIAL_DEFAULTS } : layer.properties,
    })),
  });
}

export type DowngradeResult =
  | { readonly ok: true; readonly document: Record<string, unknown> }
  /** What the project has that schema 2 cannot say, in the words of the interface. */
  | { readonly ok: false; readonly reasons: readonly string[] };

/**
 * The same project as a schema 2 document, for tools that only read that version. Never
 * approximate: either opening the result gives back this exact project, or it is refused.
 */
export function toSchemaV2(project: Project): DowngradeResult {
  const { layers, ...head } = project;
  const reasons: string[] = [];
  if (layers.length > MAX_LAYERS_V2) reasons.push(`mais de ${MAX_LAYERS_V2} camadas (${layers.length})`);
  for (const layer of layers) reasons.push(...layerReasons(layer).map((reason) => `“${layer.name}”: ${reason}`));
  if (reasons.length > 0) return { ok: false, reasons };

  const document = {
    ...head,
    schemaVersion: 2,
    layers: layers.map((layer) => ({
      ...pick(layer, ['id', 'type', ...Object.keys(LAYER_FIELDS_V2)]),
      properties: layer.type === 'emitter' ? pick(layer.properties, Object.keys(EMITTER_FIELDS)) : layer.properties,
    })),
  };
  const reopened = migrateV2(document);
  if (reopened.ok && sameJson(reopened.project, project)) return { ok: true, document };
  return { ok: false, reasons: ['o projeto não volta idêntico do formato anterior'] };
}

function layerReasons(layer: Layer): string[] {
  const reasons: string[] = [];
  if (layer.type === 'group') reasons.push('grupo');
  if (layer.type === 'shape') reasons.push('forma');
  if (layer.animation.length > 0) reasons.push('keyframes');
  if (layer.opacity !== 1) reasons.push('opacidade da camada');
  if (layer.locked) reasons.push('camada bloqueada');
  if (layer.type === 'emitter') {
    const { properties } = layer;
    if (properties.trailMaterial === 'own') reasons.push('material próprio do rastro');
    else if (!sameJson(pick(properties, Object.keys(TRAIL_MATERIAL_DEFAULTS)), TRAIL_MATERIAL_DEFAULTS)) {
      reasons.push('ajustes guardados do material próprio do rastro');
    }
  }
  return reasons;
}

function pick(source: object, names: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(names.map((name) => [name, (source as Record<string, unknown>)[name]]));
}

export type OpenResult =
  | (Extract<ValidationResult, { ok: true }> & { readonly migratedFrom?: number })
  | Extract<ValidationResult, { ok: false }>;

/** Reads a document of any supported version into the current one. */
export function openProject(input: unknown): OpenResult {
  if (isPlainObject(input)) {
    if (input.schemaVersion === 1 || input.schemaVersion === 2) {
      const result = input.schemaVersion === 1 ? migrateV1(input) : migrateV2(input);
      return result.ok ? { ...result, migratedFrom: input.schemaVersion } : result;
    }
    if (input.schemaVersion !== SCHEMA_VERSION) {
      const message = `versão não suportada (esperada: 1 a ${SCHEMA_VERSION})`;
      return { ok: false, issues: [{ path: 'schemaVersion', message }] };
    }
  }
  return validateProject(input);
}
