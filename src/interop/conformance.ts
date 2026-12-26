import { Simulation, type SimulationInput } from '../core/simulation/simulation';
import type { LayerSnapshot, ShapePart, TrailsSnapshot } from '../core/simulation/snapshot';
import { isPlainObject } from '../model/fields';
import { pngFromBase64 } from '../model/png';
import { readRecipe, RECIPE_VERSIONS, type RecipeEffect, type RecipeVersion } from './recipe';

/**
 * Reference states for programs that copied the simulation. See docs/interop.md.
 *
 * They compare what the simulation computes, never pixels: two renderers may draw the
 * same state with small differences.
 */
export const CONFORMANCE_FORMAT = 'vfx-studio-conformance';

export interface ConformanceSample {
  /** Step asked for; past the end, the state stays at the last one. */
  readonly seek: number;
  readonly state: unknown;
}

export interface ConformanceCase {
  readonly name: string;
  readonly covers: readonly string[];
  readonly recipe: object;
  /** PNG files in base64, by their path in the recipe. */
  readonly images: Readonly<Record<string, string>>;
  /** Replaces the recipe's seed, as a consumer may do. */
  readonly seed: number | null;
  readonly samples: readonly ConformanceSample[];
}

export interface ConformanceDocument {
  readonly format: typeof CONFORMANCE_FORMAT;
  /** That of the recipes. Version 1 states lack what version 2 added to every layer. */
  readonly formatVersion: RecipeVersion;
  /** Largest difference of a decimal number. Whole numbers and colours must be equal. */
  readonly tolerance: number;
  readonly cases: readonly ConformanceCase[];
}

const EXACT = new Set(['step', 'alive', 'discarded', 'count', 'capacity', 'points', 'color', 'frame', 'indices']);

function trailsState(trails: TrailsSnapshot, count: number, version: RecipeVersion): object {
  const { points, x, y, width, alpha, color, material } = trails;
  const used = (list: ArrayLike<number>) => Array.from({ length: count * points }, (_, i) => list[i]!);
  return {
    points,
    x: used(x),
    y: used(y),
    width: used(width),
    alpha: used(alpha),
    color: used(color),
    ...(version > 1 && { material }),
  };
}

function partState({ vertices, indices, ...part }: ShapePart): object {
  return { ...part, vertices: Array.from(vertices), indices: Array.from(indices) };
}

function layerState(layer: LayerSnapshot, version: RecipeVersion): object {
  const { matrix, slot, ...known } = layer;
  const added = version > 1 ? { matrix, slot } : {};
  if (known.kind === 'shape') return { ...known, ...added, parts: known.parts.map(partState) };
  if (known.kind !== 'particles') return { ...known, ...added };
  const { x, y, size, rotation, alpha, color, frame, trails, ...rest } = known;
  const used = (list: ArrayLike<number>) => Array.from({ length: known.count }, (_, i) => list[i]!);
  return {
    ...rest,
    ...added,
    x: used(x),
    y: used(y),
    size: used(size),
    rotation: used(rotation),
    alpha: used(alpha),
    color: used(color),
    frame: used(frame),
    trails: trails && trailsState(trails, known.count, version),
  };
}

/** Everything visible at the current step, copied out of the reused buffers. */
export function simulationState(simulation: Simulation<SimulationInput>, version: RecipeVersion): object {
  const { step, timeMs, layers } = simulation.snapshot();
  return {
    step,
    timeMs,
    atEnd: simulation.atEnd,
    alive: simulation.aliveCount,
    discarded: simulation.discardedCount,
    layers: layers.map((layer) => layerState(layer, version)),
  };
}

/** Reads the recipe of a case with its own images and seed. Throws if it is refused. */
export function openCase({ name, recipe, images, seed }: Pick<ConformanceCase, 'name' | 'recipe' | 'images' | 'seed'>): RecipeEffect {
  const files = new Map(Object.entries(images).map(([file, data]) => [file, pngFromBase64(data) ?? new Uint8Array(0)]));
  const result = readRecipe(recipe, files);
  if (!result.ok) {
    const { path, message } = result.issues[0]!;
    throw new Error(`${name}: receita recusada em ${path}: ${message}`);
  }
  return seed === null ? result.effect : { ...result.effect, seed };
}

function differences(expected: unknown, actual: unknown, path: string, tolerance: number, exact: boolean, found: string[]): void {
  if (typeof expected === 'number' && typeof actual === 'number') {
    // Written so that NaN counts as a difference.
    if (!(Math.abs(expected - actual) <= (exact ? 0 : tolerance))) found.push(`${path}: esperado ${expected}, obtido ${actual}`);
  } else if (Array.isArray(expected) && Array.isArray(actual)) {
    if (expected.length !== actual.length) found.push(`${path}: esperados ${expected.length} itens, obtidos ${actual.length}`);
    else expected.forEach((item, i) => differences(item, actual[i], `${path}[${i}]`, tolerance, exact, found));
  } else if (isPlainObject(expected) && isPlainObject(actual)) {
    for (const key of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
      differences(expected[key], actual[key], `${path}.${key}`, tolerance, EXACT.has(key), found);
    }
  } else if (expected !== actual) found.push(`${path}: esperado ${String(expected)}, obtido ${String(actual)}`);
}

/**
 * Runs every case forwards, then backwards to exercise the replay. Returns the
 * differences; an empty list means that this copy behaves like the original.
 */
export function checkConformance(document: ConformanceDocument): string[] {
  if (document.format !== CONFORMANCE_FORMAT || !RECIPE_VERSIONS.includes(document.formatVersion)) {
    return ['o documento não contém vetores de conformidade suportados'];
  }
  const found: string[] = [];
  for (const item of document.cases) {
    try {
      const simulation = new Simulation<SimulationInput>(openCase(item));
      for (const { seek, state } of [...item.samples, ...[...item.samples].reverse()]) {
        simulation.seek(seek);
        differences(state, simulationState(simulation, document.formatVersion), `${item.name} @${seek}`, document.tolerance, false, found);
      }
    } catch (error) {
      found.push(error instanceof Error ? error.message : String(error));
    }
  }
  return found;
}
