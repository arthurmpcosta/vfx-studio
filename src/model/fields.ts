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
  | { readonly kind: 'asset'; readonly optional: boolean }
  /** Colours with their own opacity along a gradient, from 0 to 1. */
  | { readonly kind: 'gradient' }
  /** Corners of a closed outline that never crosses itself. */
  | { readonly kind: 'vertices'; readonly min: number; readonly max: number; readonly limit: number }
  /** Luminous bands that share the path of a trail, from back to front. */
  | { readonly kind: 'strands'; readonly max: number }
  /** Opaque name that a consumer maps to something of its own, or `null`. */
  | { readonly kind: 'slot' };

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

export interface GradientStop {
  readonly t: number;
  readonly color: HexColor;
  readonly opacity: number;
}
/** Same rules as a curve: 2 to 8 stops, the first at 0 and the last at 1. */
export interface Gradient {
  readonly interpolation: CurveInterpolation;
  readonly keys: readonly GradientStop[];
}
export interface Vertex {
  readonly x: number;
  readonly y: number;
}
export const STRAND_PROFILES = ['soft', 'solid'] as const;
export interface TrailStrand {
  /** Multiplies the width of the trail. */
  readonly width: number;
  readonly opacity: number;
  /** Multiplies the colour of the trail; white keeps it. */
  readonly color: HexColor;
  /** Across the band: fading towards both edges, or even with a clean edge. */
  readonly profile: (typeof STRAND_PROFILES)[number];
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
            : S extends { kind: 'asset'; optional: true } | { kind: 'slot' }
              ? string | null
              : S extends { kind: 'gradient' }
                ? Gradient
                : S extends { kind: 'vertices' }
                  ? readonly Vertex[]
                  : S extends { kind: 'strands' }
                    ? readonly TrailStrand[]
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
const SLOT_PATTERN = /^[a-z0-9-]{1,64}$/;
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
      return checkCurve(value, { value: { kind: 'number', min: spec.min, max: spec.max } });
    case 'ramp':
      return checkCurve(value, { color: { kind: 'color' } });
    case 'gradient':
      return checkCurve(value, { color: { kind: 'color' }, opacity: UNIT });
    case 'vertices':
      return checkVertices(value, spec);
    case 'strands':
      return checkItems(value, STRAND_FIELDS, { min: 1, max: spec.max }, 'faixa');
    case 'slot':
      return value === null || (typeof value === 'string' && SLOT_PATTERN.test(value))
        ? null
        : 'deve ter de 1 a 64 letras minúsculas sem acento, dígitos ou "-"';
    case 'asset':
      if (value === null) return spec.optional ? null : 'deve indicar um recurso';
      return checkId(value);
  }
}

const UNIT: FieldSpec = { kind: 'number', min: 0, max: 1 };
const STRAND_FIELDS: FieldTable = {
  width: { kind: 'number', min: 0, max: 8 },
  opacity: UNIT,
  color: { kind: 'color' },
  profile: { kind: 'enum', values: STRAND_PROFILES },
};

/** A list of objects with exactly the given fields. */
function checkItems(value: unknown, table: FieldTable, size: { readonly min: number; readonly max: number }, noun: string): string | null {
  if (!Array.isArray(value) || value.length < size.min || value.length > size.max) {
    return `deve ter de ${size.min} a ${size.max} itens`;
  }
  const names = Object.keys(table);
  for (const [index, item] of (value as unknown[]).entries()) {
    const label = `${noun} ${index + 1}`;
    if (!isPlainObject(item) || !hasExactly(item, names)) return `${label} deve ter somente "${names.join('", "')}"`;
    for (const name of names) {
      const issue = checkField(item[name], table[name]!);
      if (issue) return `${label}: "${name}" ${issue}`;
    }
  }
  return null;
}

/** Twice the signed area of a triangle; its sign tells on which side of a→b point c is. */
export function side(a: Vertex, b: Vertex, c: Vertex): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function within(a: Vertex, b: Vertex, p: Vertex): boolean {
  return Math.min(a.x, b.x) <= p.x && p.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y);
}

/** Whether two edges have any point in common. */
function edgesMeet(a: Vertex, b: Vertex, c: Vertex, d: Vertex): boolean {
  const [abc, abd, cda, cdb] = [side(a, b, c), side(a, b, d), side(c, d, a), side(c, d, b)].map(Math.sign);
  if (abc !== abd && cda !== cdb) return true;
  return (
    (abc === 0 && within(a, b, c)) || (abd === 0 && within(a, b, d)) || (cda === 0 && within(c, d, a)) || (cdb === 0 && within(c, d, b))
  );
}

/** Any renderer must agree on the inside, so the outline may not touch or cross itself. */
function checkVertices(value: unknown, spec: Extract<FieldSpec, { kind: 'vertices' }>): string | null {
  const coordinate: FieldSpec = { kind: 'number', min: -spec.limit, max: spec.limit };
  const issue = checkItems(value, { x: coordinate, y: coordinate }, spec, 'vértice');
  if (issue) return issue;
  const points = value as Vertex[];
  const count = points.length;
  const at = (index: number) => points[index % count]!;
  for (let i = 0; i < count; i++) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    if (a.x === b.x && a.y === b.y) return `os vértices ${i + 1} e ${((i + 1) % count) + 1} estão no mesmo lugar`;
    // Going straight back over the previous edge leaves no inside.
    if (side(a, b, c) === 0 && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0) return 'o contorno não pode se cruzar';
    for (let j = i + 2; j < count; j++) {
      if ((j + 1) % count !== i && edgesMeet(a, b, at(j), at(j + 1))) return 'o contorno não pode se cruzar';
    }
  }
  return null;
}

/** `fields` are what a key holds besides its position. */
function checkCurve(value: unknown, fields: FieldTable): string | null {
  if (!isPlainObject(value) || !hasExactly(value, ['interpolation', 'keys'])) {
    return 'deve ter somente "interpolation" e "keys"';
  }
  const problem = checkField(value.interpolation, { kind: 'enum', values: CURVE_INTERPOLATIONS });
  if (problem) return `interpolação ${problem}`;
  const { keys } = value;
  if (!Array.isArray(keys) || keys.length < CURVE_KEYS.min || keys.length > CURVE_KEYS.max) {
    return `deve ter de ${CURVE_KEYS.min} a ${CURVE_KEYS.max} pontos`;
  }
  const names = Object.keys(fields);
  let previous = -1;
  for (const [index, key] of (keys as unknown[]).entries()) {
    const label = `ponto ${index + 1}`;
    if (!isPlainObject(key) || !hasExactly(key, ['t', ...names])) {
      return `${label} deve ter somente "${['t', ...names].join('", "').replace(/, (?=[^,]*$)/, ' e ')}"`;
    }
    const issue = checkField(key.t, UNIT);
    if (issue) return `${label}: posição ${issue}`;
    if ((key.t as number) <= previous) return `${label}: posição deve ser maior que a anterior`;
    previous = key.t as number;
    for (const name of names) {
      const valueIssue = checkField(key[name], fields[name]!);
      if (valueIssue) return `${label} ${valueIssue}`;
    }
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
  if (spec.kind === 'gradient') {
    const { interpolation, keys } = value as Gradient;
    return { interpolation, keys: keys.map(({ t, color, opacity }) => ({ t, color, opacity })) };
  }
  if (spec.kind === 'vertices') return (value as readonly Vertex[]).map(({ x, y }) => ({ x, y }));
  if (spec.kind === 'strands') {
    return (value as readonly TrailStrand[]).map(({ width, opacity, color, profile }) => ({ width, opacity, color, profile }));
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
