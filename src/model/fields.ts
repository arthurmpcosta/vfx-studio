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
  | { readonly kind: 'text'; readonly maxLength: number; readonly allowEmpty?: boolean };

export type FieldTable = Readonly<Record<string, FieldSpec>>;

/** `#rrggbb`, lower case, sRGB. Alpha always lives in a separate 0–1 field. */
export type HexColor = `#${string}`;

type FieldValue<S extends FieldSpec> = S extends { kind: 'number' }
  ? number
  : S extends { kind: 'enum'; values: readonly (infer V)[] }
    ? V
    : S extends { kind: 'color' }
      ? HexColor
      : S extends { kind: 'boolean' }
        ? boolean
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
  }
}

/** Reports missing required keys and keys unknown to schema v1. */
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
    else result[key] = source[key];
  }
  return result as InferFields<T>;
}

export function joinPath(base: string, key: string): string {
  return base === '' ? key : `${base}.${key}`;
}
