/**
 * Declarative field descriptions. A single table drives the TypeScript types,
 * the import validator and the ranges shown by the inspector, so they cannot
 * drift apart. Pure module: no DOM, React or PixiJS.
 */
export type FieldSpec =
  | { readonly kind: 'number'; readonly min: number; readonly max: number; readonly integer?: boolean }
  | { readonly kind: 'enum'; readonly values: readonly string[] }
  | { readonly kind: 'color' }
  | { readonly kind: 'boolean' }
  | { readonly kind: 'text'; readonly maxLength: number; readonly allowEmpty?: boolean }
  /** A number that changes over normalised particle life. */
  | { readonly kind: 'curve'; readonly min: number; readonly max: number }
  /** A colour that changes over normalised particle life. */
  | { readonly kind: 'ramp' }
  /** ID of a project asset; whether it exists is checked with the whole project. */
  | { readonly kind: 'asset'; readonly optional: boolean };

export type FieldTable = Readonly<Record<string, FieldSpec>>;

/** `#rrggbb`, lower case, sRGB. Alpha always lives in a separate 0–1 field. */
export type HexColor = `#${string}`;

export const CURVE_INTERPOLATIONS = ['linear', 'smooth', 'hold'] as const;
export type CurveInterpolation = (typeof CURVE_INTERPOLATIONS)[number];
export const CURVE_KEYS = { min: 2, max: 8 } as const;

export interface CurveKey {
  /** Normalised life. The first key is at 0 and the last at 1. */
  readonly t: number;
  readonly value: number;
}
export interface ColorKey {
  readonly t: number;
  readonly color: HexColor;
}
export interface ValueCurve {
  readonly interpolation: CurveInterpolation;
  readonly keys: readonly CurveKey[];
}
export interface ColorRamp {
  readonly interpolation: CurveInterpolation;
  readonly keys: readonly ColorKey[];
}

type FieldValue<S extends FieldSpec> = S extends { kind: 'number' }
  ? number
  : S extends { kind: 'enum'; values: readonly (infer V)[] }
    ? V
    : S extends { kind: 'color' }
      ? HexColor
      : S extends { kind: 'boolean' }
        ? boolean
        : S extends { kind: 'curve' }
          ? ValueCurve
          : S extends { kind: 'ramp' }
            ? ColorRamp
            : S extends { kind: 'asset'; optional: true }
              ? string | null
              : string;

export type InferFields<T extends FieldTable> = { readonly [K in keyof T]: FieldValue<T[K]> };

export interface ValidationIssue {
  /** JSON path such as `layers[0].properties.lifeMs`; empty for the document root. */
  readonly path: string;
  readonly message: string;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const COLOR_PATTERN = /^#[0-9a-f]{6}$/;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function checkId(value: unknown): string | null {
  return typeof value === 'string' && ID_PATTERN.test(value)
    ? null
    : 'deve ter de 1 a 64 letras, dígitos, "-" ou "_"';
}

/** Returns a problem description, or `null` when the value satisfies the spec. */
export function checkField(value: unknown, spec: FieldSpec): string | null {
  switch (spec.kind) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return 'deve ser um número finito';
      if (spec.integer && !Number.isInteger(value)) return 'deve ser um número inteiro';
      if (value < spec.min || value > spec.max) return `deve estar entre ${spec.min} e ${spec.max}`;
      return null;
    case 'enum':
      return typeof value === 'string' && spec.values.includes(value)
        ? null
        : `deve ser um de: ${spec.values.join(', ')}`;
    case 'color':
      return typeof value === 'string' && COLOR_PATTERN.test(value)
        ? null
        : 'deve ser uma cor #rrggbb em minúsculas';
    case 'boolean':
      return typeof value === 'boolean' ? null : 'deve ser verdadeiro ou falso';
    case 'text':
      if (typeof value !== 'string') return 'deve ser um texto';
      if (!spec.allowEmpty && value.trim() === '') return 'não pode ser vazio';
      return value.length <= spec.maxLength ? null : `deve ter no máximo ${spec.maxLength} caracteres`;
    case 'curve':
      return checkCurve(value, 'value', { kind: 'number', min: spec.min, max: spec.max });
    case 'ramp':
      return checkCurve(value, 'color', { kind: 'color' });
    case 'asset':
      if (value === null) return spec.optional ? null : 'deve indicar um recurso';
      return checkId(value);
  }
}

function checkCurve(value: unknown, property: 'value' | 'color', spec: FieldSpec): string | null {
  if (!isPlainObject(value) || !hasExactly(value, ['interpolation', 'keys'])) {
    return 'deve ter somente "interpolation" e "keys"';
  }
  const problem = checkField(value.interpolation, { kind: 'enum', values: CURVE_INTERPOLATIONS });
  if (problem) return `interpolação ${problem}`;
  const { keys } = value;
  if (!Array.isArray(keys) || keys.length < CURVE_KEYS.min || keys.length > CURVE_KEYS.max) {
    return `deve ter de ${CURVE_KEYS.min} a ${CURVE_KEYS.max} pontos`;
  }
  let previous = -1;
  for (const [index, key] of (keys as unknown[]).entries()) {
    const label = `ponto ${index + 1}`;
    if (!isPlainObject(key) || !hasExactly(key, ['t', property])) return `${label} deve ter somente "t" e "${property}"`;
    const issue = checkField(key.t, { kind: 'number', min: 0, max: 1 });
    if (issue) return `${label}: posição ${issue}`;
    if ((key.t as number) <= previous) return `${label}: posição deve ser maior que a anterior`;
    previous = key.t as number;
    const valueIssue = checkField(key[property], spec);
    if (valueIssue) return `${label} ${valueIssue}`;
  }
  if (keys[0].t !== 0 || keys.at(-1).t !== 1) return 'o primeiro ponto deve estar em 0 e o último em 1';
  return null;
}

function hasExactly(source: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(source).length === keys.length && keys.every((key) => Object.hasOwn(source, key));
}

/** Rebuilds nested values with a canonical key order; the value was already checked. */
function canonical(value: unknown, spec: FieldSpec): unknown {
  if (spec.kind === 'curve') {
    const { interpolation, keys } = value as ValueCurve;
    return { interpolation, keys: keys.map((key) => ({ t: key.t, value: key.value })) };
  }
  if (spec.kind === 'ramp') {
    const { interpolation, keys } = value as ColorRamp;
    return { interpolation, keys: keys.map((key) => ({ t: key.t, color: key.color })) };
  }
  return value;
}

/** Reports missing required keys and unknown keys. */
export function checkKeys(
  source: Record<string, unknown>,
  expected: readonly string[],
  path: string,
  issues: ValidationIssue[],
): void {
  for (const key of Object.keys(source)) {
    if (!expected.includes(key)) issues.push({ path: joinPath(path, key), message: 'campo desconhecido' });
  }
  for (const key of expected) {
    if (!Object.hasOwn(source, key)) issues.push({ path: joinPath(path, key), message: 'campo obrigatório ausente' });
  }
}

/** Validates the listed fields and returns a fresh object holding only them. */
export function readFields<T extends FieldTable>(
  source: Record<string, unknown>,
  table: T,
  path: string,
  issues: ValidationIssue[],
): InferFields<T> {
  const result: Record<string, unknown> = {};
  for (const [key, spec] of Object.entries(table)) {
    if (!Object.hasOwn(source, key)) continue; // already reported by checkKeys
    const problem = checkField(source[key], spec);
    if (problem) issues.push({ path: joinPath(path, key), message: problem });
    else result[key] = canonical(source[key], spec);
  }
  return result as InferFields<T>;
}

export function joinPath(base: string, key: string): string {
  return base === '' ? key : `${base}.${key}`;
}

/** Checks keys and fields of a nested object; `null` when it is not an object. */
export function readSection<T extends FieldTable>(
  value: unknown,
  table: T,
  path: string,
  issues: ValidationIssue[],
): InferFields<T> | null {
  if (!isPlainObject(value)) {
    issues.push({ path, message: 'deve ser um objeto' });
    return null;
  }
  checkKeys(value, Object.keys(table), path, issues);
  return readFields(value, table, path, issues);
}

/** A missing field also fails its value check; one message per field is enough. */
export function firstPerPath(issues: readonly ValidationIssue[]): ValidationIssue[] {
  const seen = new Set<string>();
  return issues.filter(({ path }) => !seen.has(path) && seen.add(path));
}
