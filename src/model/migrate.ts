import { checkKeys, firstPerPath, isPlainObject, readSection, type InferFields, type ValidationIssue } from './fields';
import {
  BLEND_MODES,
  EMISSION_MODES,
  EMITTER_FIELDS,
  HALO_FIELDS,
  PARTICLE_SHAPES,
  PROJECT_FIELDS,
  SCHEMA_VERSION,
  type EmitterProperties,
} from './project';
import { readLayers, readProjectHead, validateProject, type ValidationResult } from './validate';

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
} as const satisfies Partial<EmitterProperties>;

function upgradeEmitter(old: InferFields<typeof EMITTER_FIELDS_V1>): EmitterProperties {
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
    LAYER_FIELDS_V1,
    (type, value, path, found) => {
      if (type === 'emitter') return readSection(value, EMITTER_FIELDS_V1, path, found);
      return type === 'halo' ? readSection(value, HALO_FIELDS, path, found) : undefined;
    },
    issues,
  );
  if (issues.length > 0 || !head) return { ok: false, issues: firstPerPath(issues) };
  return validateProject({
    schemaVersion: SCHEMA_VERSION,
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

export type OpenResult =
  | (Extract<ValidationResult, { ok: true }> & { readonly migratedFrom?: number })
  | Extract<ValidationResult, { ok: false }>;

/** Reads a document of any supported version into the current one. */
export function openProject(input: unknown): OpenResult {
  if (isPlainObject(input)) {
    if (input.schemaVersion === 1) {
      const result = migrateV1(input);
      return result.ok ? { ...result, migratedFrom: 1 } : result;
    }
    if (input.schemaVersion !== SCHEMA_VERSION) {
      const message = `versão não suportada (esperada: 1 a ${SCHEMA_VERSION})`;
      return { ok: false, issues: [{ path: 'schemaVersion', message }] };
    }
  }
  return validateProject(input);
}
