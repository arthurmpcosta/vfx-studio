import { checkKeys, isPlainObject, joinPath, readFields, type ValidationIssue } from './fields';
import {
  CANVAS_FIELDS,
  EMITTER_FIELDS,
  HALO_FIELDS,
  LAYER_FIELDS,
  LIMITS,
  METADATA_FIELDS,
  PROJECT_FIELDS,
  SCHEMA_VERSION,
  SIMULATION_HZ,
  type Layer,
  type Project,
} from './project';

export type ValidationResult =
  | { readonly ok: true; readonly project: Project }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const PROJECT_KEYS = [
  'schemaVersion',
  'projectId',
  'simulationHz',
  'metadata',
  'canvas',
  'layers',
  ...Object.keys(PROJECT_FIELDS),
];
const LAYER_KEYS = ['id', 'type', 'properties', ...Object.keys(LAYER_FIELDS)];

function fail(path: string, message: string): ValidationResult {
  return { ok: false, issues: [{ path, message }] };
}

/**
 * Validates untrusted data. All or nothing: the result is either a freshly built
 * project containing only known fields, or the list of problems.
 */
export function validateProject(input: unknown): ValidationResult {
  if (!isPlainObject(input)) return fail('', 'o documento deve ser um objeto de projeto');
  // Checked first: in another version every remaining message would be noise.
  if (input.schemaVersion !== SCHEMA_VERSION) {
    return fail('schemaVersion', `versão não suportada (esperada: ${SCHEMA_VERSION})`);
  }

  const issues: ValidationIssue[] = [];
  checkKeys(input, PROJECT_KEYS, '', issues);
  readId(input.projectId, 'projectId', issues);
  if (input.simulationHz !== SIMULATION_HZ) {
    issues.push({ path: 'simulationHz', message: `deve ser ${SIMULATION_HZ}` });
  }
  const base = readFields(input, PROJECT_FIELDS, '', issues);
  const metadata = readSection(input.metadata, METADATA_FIELDS, 'metadata', issues);
  const canvas = readSection(input.canvas, CANVAS_FIELDS, 'canvas', issues);
  const layers = readLayers(input.layers, issues);

  if (issues.length > 0 || !metadata || !canvas) return { ok: false, issues: firstPerPath(issues) };
  return {
    ok: true,
    project: {
      schemaVersion: SCHEMA_VERSION,
      projectId: input.projectId as string,
      metadata,
      canvas,
      durationMs: base.durationMs,
      loop: base.loop,
      seed: base.seed,
      simulationHz: SIMULATION_HZ,
      layers,
    },
  };
}

/** A missing field also fails its value check; one message per field is enough. */
function firstPerPath(issues: readonly ValidationIssue[]): ValidationIssue[] {
  const seen = new Set<string>();
  return issues.filter(({ path }) => !seen.has(path) && seen.add(path));
}

function readId(value: unknown, path: string, issues: ValidationIssue[]): void {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
    issues.push({ path, message: 'deve ter de 1 a 64 letras, dígitos, "-" ou "_"' });
  }
}

function readSection<T extends Parameters<typeof readFields>[1]>(
  value: unknown,
  table: T,
  path: string,
  issues: ValidationIssue[],
) {
  if (!isPlainObject(value)) {
    issues.push({ path, message: 'deve ser um objeto' });
    return null;
  }
  checkKeys(value, Object.keys(table), path, issues);
  return readFields(value, table, path, issues);
}

function readLayers(value: unknown, issues: ValidationIssue[]): Layer[] {
  if (!Array.isArray(value)) {
    issues.push({ path: 'layers', message: 'deve ser uma lista' });
    return [];
  }
  if (value.length < 1 || value.length > LIMITS.layers) {
    issues.push({ path: 'layers', message: `deve ter de 1 a ${LIMITS.layers} camadas` });
    return [];
  }

  const layers: Layer[] = [];
  const seen = new Set<unknown>();
  let particles = 0;
  value.forEach((item: unknown, index) => {
    const path = `layers[${index}]`;
    if (!isPlainObject(item)) {
      issues.push({ path, message: 'deve ser um objeto' });
      return;
    }
    checkKeys(item, LAYER_KEYS, path, issues);
    readId(item.id, joinPath(path, 'id'), issues);
    if (seen.has(item.id)) issues.push({ path: joinPath(path, 'id'), message: 'identificador repetido' });
    seen.add(item.id);

    const id = item.id as string;
    const common = readFields(item, LAYER_FIELDS, path, issues);
    const propertiesPath = joinPath(path, 'properties');
    if (item.type === 'emitter') {
      const properties = readSection(item.properties, EMITTER_FIELDS, propertiesPath, issues);
      if (!properties) return;
      particles += properties.maxParticles;
      layers.push({ id, type: 'emitter', ...common, properties });
    } else if (item.type === 'halo') {
      const properties = readSection(item.properties, HALO_FIELDS, propertiesPath, issues);
      if (properties) layers.push({ id, type: 'halo', ...common, properties });
    } else {
      issues.push({ path: joinPath(path, 'type'), message: 'tipo de camada desconhecido' });
    }
  });
  if (particles > LIMITS.totalParticles) {
    issues.push({ path: 'layers', message: `a soma dos limites de partículas passa de ${LIMITS.totalParticles}` });
  }
  return layers;
}
