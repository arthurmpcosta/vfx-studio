import type { SimulationInput } from '../core/simulation/simulation';
import { checkField, checkKeys, firstPerPath, isPlainObject, joinPath, type FieldSpec, type ValidationIssue } from '../model/fields';
import { toBase64 } from '../model/png';
import {
  EMISSION_MODES,
  LIMITS,
  PARTICLE_FRAME_MODES,
  PARTICLE_SHAPES,
  SCHEMA_VERSION,
  SIMULATION_HZ,
  type Asset,
  type Project,
} from '../model/project';
import { validateProject } from '../model/validate';

/**
 * `vfx-studio-recipe`: the contract with other programs. See docs/formats/recipe.md for the
 * format and its evolution policy. This module has no DOM, React or PixiJS, so it can be
 * copied together with the simulation.
 */
export const RECIPE_FORMAT = 'vfx-studio-recipe';
export const RECIPE_VERSION = 1;

/**
 * Names of the algorithms the simulation uses, documented with the format. They change if
 * the numbers they produce ever change, so a consumer can tell.
 */
export const RECIPE_ALGORITHMS = {
  random: 'sfc32-splitmix32-fnv1a/1',
  integration: 'semi-implicit-euler/1',
  colorInterpolation: 'srgb-gamma',
} as const;

export const RECIPE_CONVENTIONS = {
  origin: 'canvas-centre',
  xAxis: 'right',
  yAxis: 'down',
  angles: 'degrees-clockwise',
  time: 'ms',
} as const;

export const recipeImagePath = (assetId: string) => `images/${assetId}.png`;

/** An image the effect draws. `file` is its path next to the recipe. */
export interface RecipeImage extends Omit<Asset, 'data' | 'mime'> {
  readonly file: string;
}

/**
 * A validated effect, ready for `new Simulation(effect)`. For another visual seed, pass
 * `{ ...effect, seed }`; the layer IDs are part of the random numbers and must stay.
 * `layers` belongs to the simulation: draw from its snapshots instead.
 *
 * The recipe's `loop` is left out on purpose. It is a preview setting; how the effect
 * plays is decided by whoever publishes it.
 */
export interface RecipeEffect extends SimulationInput {
  readonly id: string;
  readonly name: string;
  readonly author: string;
  readonly canvas: Project['canvas'];
  readonly assets: readonly RecipeImage[];
}

export type RecipeResult =
  | { readonly ok: true; readonly effect: RecipeEffect }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

/** An object of the recipe and its path in the document. */
interface Node {
  readonly path: string;
  readonly value: Record<string, unknown>;
}

const LABEL: FieldSpec = { kind: 'text', maxLength: 120, allowEmpty: true };

/** Collects problems, and where in the recipe each value of the internal document came from. */
class Reading {
  readonly issues: ValidationIssue[] = [];
  private readonly origins = new Map<string, string>([['assets', 'images']]);

  report(path: string, message: string): void {
    this.issues.push({ path, message });
  }

  /** Reports missing and unknown keys. A value that is not an object reads as an empty one. */
  object(value: unknown, path: string, keys: (value: Record<string, unknown>) => readonly string[]): Node {
    if (!isPlainObject(value)) {
      this.report(path, 'deve ser um objeto');
      return { path, value: {} };
    }
    checkKeys(value, keys(value), path, this.issues);
    return { path, value };
  }

  child(parent: Node, key: string, keys: readonly string[] | ((value: Record<string, unknown>) => readonly string[])): Node {
    return this.object(parent.value[key], joinPath(parent.path, key), typeof keys === 'function' ? keys : () => keys);
  }

  list(parent: Node, key: string, max: number): unknown[] {
    const value = parent.value[key];
    if (Array.isArray(value) && value.length <= max) return value;
    this.report(joinPath(parent.path, key), `deve ser uma lista de até ${max} itens`);
    return [];
  }

  check(node: Node, key: string, spec: FieldSpec): void {
    const message = checkField(node.value[key], spec);
    if (message) this.report(joinPath(node.path, key), message);
  }

  /** For names and conventions with a single known value. */
  only(node: Node, expected: Readonly<Record<string, string | number>>): void {
    for (const [key, value] of Object.entries(expected)) {
      if (node.value[key] !== value) this.report(joinPath(node.path, key), `não suportado (esperado: ${value})`);
    }
  }

  /** Takes values for the internal object at `target`, whose fields have other names. */
  take<K extends string>(target: string, fields: Readonly<Record<K, readonly [node: Node, key: string]>>): Record<K, unknown> {
    const result = {} as Record<K, unknown>;
    for (const field of Object.keys(fields) as K[]) {
      const [node, key] = fields[field];
      this.origins.set(joinPath(target, field), joinPath(node.path, key));
      result[field] = node.value[key];
    }
    return result;
  }

  /** Path in the recipe of a path in the internal document. */
  origin(path: string): string {
    for (let end = path.length; end > 0; end = Math.max(path.lastIndexOf('.', end - 1), path.lastIndexOf('[', end - 1))) {
      const known = this.origins.get(path.slice(0, end));
      if (known !== undefined) return known + path.slice(end);
    }
    return path;
  }
}

/*
 * The recipe leaves out settings that its layers do not use. The internal document needs
 * some value there; these are never read, so they cannot change the effect.
 */
const UNUSED_VISUAL = { assetId: null, frameMode: 'life', framesPerSecond: 0 } as const;
const NO_TRAIL = {
  trailEnabled: false,
  trailMs: 20,
  trailLengthPx: 1,
  trailOpacity: 0,
  trailWidth: 0,
  trailTaper: 0,
  trailFade: 0,
} as const;

function readVisual(r: Reading, appearance: Node, target: string): object {
  const visual = r.child(appearance, 'visual', ({ type }) => (type === 'image' ? ['type', 'image', 'frames'] : ['type', 'shape']));
  r.check(visual, 'type', { kind: 'enum', values: ['shape', 'image'] });
  if (visual.value.type !== 'image') {
    r.check(visual, 'shape', { kind: 'enum', values: PARTICLE_SHAPES });
    return { ...UNUSED_VISUAL, shape: visual.value.shape };
  }
  const frames = r.child(visual, 'frames', ({ mode }) => (mode === 'fps' ? ['mode', 'framesPerSecond'] : ['mode']));
  r.check(frames, 'mode', { kind: 'enum', values: PARTICLE_FRAME_MODES });
  return {
    ...UNUSED_VISUAL,
    shape: 'image',
    ...r.take(target, { assetId: [visual, 'image'], frameMode: [frames, 'mode'] }),
    ...(frames.value.mode === 'fps' && r.take(target, { framesPerSecond: [frames, 'framesPerSecond'] })),
  };
}

function readEmitter(r: Reading, layer: Node, target: string): object {
  const emitter = r.child(layer, 'emitter', ['emission', 'motion', 'life', 'appearance', 'rotation', 'trail']);
  const emission = r.child(emitter, 'emission', ({ mode }) => [
    'mode', mode === 'burst' ? 'count' : 'ratePerSecond', 'maxParticles', 'area',
  ]);
  r.check(emission, 'mode', { kind: 'enum', values: EMISSION_MODES });
  const area = r.child(emission, 'area', ['shape', 'radiusPx']);
  r.only(area, { shape: 'disc' });
  const motion = r.child(emitter, 'motion', [
    'directionDeg', 'spreadDeg', 'speedPxPerS', 'speedVariation', 'accelerationPxPerS2',
  ]);
  const acceleration = r.child(motion, 'accelerationPxPerS2', ['x', 'y']);
  const life = r.child(emitter, 'life', ['durationMs', 'variation']);
  const appearance = r.child(emitter, 'appearance', ['visual', 'sizePx', 'sizeVariation', 'color', 'opacity']);
  const rotation = r.child(emitter, 'rotation', [
    'orientation', 'initialDeg', 'initialVariationDeg', 'spinDegPerS', 'spinVariation',
  ]);
  const trail = emitter.value.trail === null
    ? null
    : r.child(emitter, 'trail', ['persistenceMs', 'maxLengthPx', 'opacity', 'width', 'taper', 'fade']);
  return {
    burstCount: 0,
    ratePerSecond: 0,
    ...r.take(target, {
      emissionMode: [emission, 'mode'],
      [emission.value.mode === 'burst' ? 'burstCount' : 'ratePerSecond']: [
        emission, emission.value.mode === 'burst' ? 'count' : 'ratePerSecond',
      ],
      maxParticles: [emission, 'maxParticles'],
      spawnRadiusPx: [area, 'radiusPx'],
      directionDeg: [motion, 'directionDeg'],
      spreadDeg: [motion, 'spreadDeg'],
      speedPxPerS: [motion, 'speedPxPerS'],
      speedVariation: [motion, 'speedVariation'],
      accelXPxPerS2: [acceleration, 'x'],
      accelYPxPerS2: [acceleration, 'y'],
      lifeMs: [life, 'durationMs'],
      lifeVariation: [life, 'variation'],
      sizeOverLife: [appearance, 'sizePx'],
      sizeVariation: [appearance, 'sizeVariation'],
      colorOverLife: [appearance, 'color'],
      opacityOverLife: [appearance, 'opacity'],
      orientation: [rotation, 'orientation'],
      rotationDeg: [rotation, 'initialDeg'],
      rotationVariationDeg: [rotation, 'initialVariationDeg'],
      spinDegPerS: [rotation, 'spinDegPerS'],
      spinVariation: [rotation, 'spinVariation'],
    }),
    ...readVisual(r, appearance, target),
    ...(trail
      ? {
          trailEnabled: true,
          ...r.take(target, {
            trailMs: [trail, 'persistenceMs'],
            trailLengthPx: [trail, 'maxLengthPx'],
            trailOpacity: [trail, 'opacity'],
            trailWidth: [trail, 'width'],
            trailTaper: [trail, 'taper'],
            trailFade: [trail, 'fade'],
          }),
        }
      : NO_TRAIL),
  };
}

function readHalo(r: Reading, layer: Node, target: string): object {
  const halo = r.child(layer, 'halo', ['color', 'opacity', 'radiusPx', 'fadeMs', 'pulse']);
  const radius = r.child(halo, 'radiusPx', ['start', 'end']);
  const fade = r.child(halo, 'fadeMs', ['in', 'out']);
  const pulse = r.child(halo, 'pulse', ['amount', 'frequencyHz']);
  return r.take(target, {
    color: [halo, 'color'],
    opacity: [halo, 'opacity'],
    radiusStartPx: [radius, 'start'],
    radiusEndPx: [radius, 'end'],
    fadeInMs: [fade, 'in'],
    fadeOutMs: [fade, 'out'],
    pulseAmount: [pulse, 'amount'],
    pulseHz: [pulse, 'frequencyHz'],
  });
}

function readSprite(r: Reading, layer: Node, target: string): object {
  const sprite = r.child(layer, 'sprite', ['image', 'tint', 'opacity', 'anchor', 'fadeMs', 'animation']);
  const anchor = r.child(sprite, 'anchor', ['x', 'y']);
  const fade = r.child(sprite, 'fadeMs', ['in', 'out']);
  const animation = r.child(sprite, 'animation', ['firstFrame', 'lastFrame', 'framesPerSecond', 'playback']);
  return r.take(target, {
    assetId: [sprite, 'image'],
    tint: [sprite, 'tint'],
    opacity: [sprite, 'opacity'],
    anchorX: [anchor, 'x'],
    anchorY: [anchor, 'y'],
    fadeInMs: [fade, 'in'],
    fadeOutMs: [fade, 'out'],
    firstFrame: [animation, 'firstFrame'],
    lastFrame: [animation, 'lastFrame'],
    framesPerSecond: [animation, 'framesPerSecond'],
    playback: [animation, 'playback'],
  });
}

const CONTENT = { emitter: readEmitter, halo: readHalo, sprite: readSprite } as const;

function readLayer(r: Reading, value: unknown, index: number): object {
  const target = `layers[${index}]`;
  const known = (type: unknown): type is keyof typeof CONTENT => typeof type === 'string' && Object.hasOwn(CONTENT, type);
  const common = ['id', 'name', 'type', 'blend', 'startMs', 'durationMs', 'transform'];
  const layer = r.object(value, target, ({ type }) => (known(type) ? [...common, type] : [...common, ...Object.keys(CONTENT)]));
  const { type } = layer.value;
  const transform = r.child(layer, 'transform', ['x', 'y', 'rotationDeg', 'scaleX', 'scaleY']);
  if (!known(type)) {
    r.report(joinPath(target, 'type'), 'tipo de camada desconhecido');
    return {};
  }
  return {
    type,
    visible: true,
    ...r.take(target, {
      id: [layer, 'id'],
      name: [layer, 'name'],
      blend: [layer, 'blend'],
      startMs: [layer, 'startMs'],
      durationMs: [layer, 'durationMs'],
      x: [transform, 'x'],
      y: [transform, 'y'],
      rotationDeg: [transform, 'rotationDeg'],
      scaleX: [transform, 'scaleX'],
      scaleY: [transform, 'scaleY'],
    }),
    properties: CONTENT[type](r, layer, `${target}.properties`),
  };
}

function readImage(r: Reading, value: unknown, index: number, files: ReadonlyMap<string, Uint8Array>): object {
  const image = r.object(value, `images[${index}]`, () => [
    'id', 'file', 'name', 'author', 'license', 'filter', 'width', 'height', 'frames',
  ]);
  const { id, file } = image.value;
  const target = `assets[${index}]`;
  const path = joinPath(image.path, 'file');
  const data = typeof file === 'string' ? files.get(file) : undefined;
  // One possible path per image: nothing to normalise, and nothing that points elsewhere.
  if (typeof id !== 'string' || file !== recipeImagePath(id)) r.report(path, 'deve ser images/<id>.png');
  else if (!data) r.report(path, `a imagem “${file}” não foi encontrada`);
  else if (data.length > LIMITS.assetBytes) r.report(path, `o PNG passa de ${LIMITS.assetBytes / 2 ** 20} MB`);
  return {
    mime: 'image/png',
    ...r.take(target, {
      data: [image, 'file'],
      id: [image, 'id'],
      name: [image, 'name'],
      author: [image, 'author'],
      license: [image, 'license'],
      filter: [image, 'filter'],
      width: [image, 'width'],
      height: [image, 'height'],
      frames: [image, 'frames'],
    }),
    data,
  };
}

/**
 * Validates an untrusted recipe and its images, keyed by the paths in the recipe. All or
 * nothing, and never throws. Problems are reported with paths of the recipe.
 *
 * Images are checked for type and dimensions; decoding their pixels is up to the consumer.
 */
export function readRecipe(document: unknown, files: ReadonlyMap<string, Uint8Array>): RecipeResult {
  // Checked first: in another version every remaining message would be noise.
  if (!isPlainObject(document) || document.format !== RECIPE_FORMAT) {
    return { ok: false, issues: [{ path: 'format', message: 'o documento não é uma receita do VFX Studio' }] };
  }
  if (document.formatVersion !== RECIPE_VERSION) {
    return { ok: false, issues: [{ path: 'formatVersion', message: `versão não suportada (esperada: ${RECIPE_VERSION})` }] };
  }

  const r = new Reading();
  const root = r.object(document, '', () => [
    'format', 'formatVersion', 'generator', 'effect', 'canvas', 'conventions', 'timeline', 'simulation', 'images', 'layers',
  ]);
  r.check(root, 'generator', LABEL);
  const effect = r.child(root, 'effect', ['id', 'name', 'author']);
  r.only(r.child(root, 'conventions', Object.keys(RECIPE_CONVENTIONS)), RECIPE_CONVENTIONS);
  const timeline = r.child(root, 'timeline', ['durationMs', 'loop']);
  const simulation = r.child(root, 'simulation', ['stepsPerSecond', 'seed', ...Object.keys(RECIPE_ALGORITHMS)]);
  r.only(simulation, { stepsPerSecond: SIMULATION_HZ, ...RECIPE_ALGORITHMS });

  const images = r.list(root, 'images', LIMITS.assets).map((image, index) => readImage(r, image, index, files));
  const layers = r.list(root, 'layers', LIMITS.layers).map((layer, index) => readLayer(r, layer, index));
  if (r.issues.length > 0) return { ok: false, issues: firstPerPath(r.issues) };

  const bytes = images.reduce((total, image) => total + (image as { data: Uint8Array }).data.length, 0);
  if (bytes > LIMITS.totalAssetBytes) {
    return { ok: false, issues: [{ path: 'images', message: `as imagens somam mais de ${LIMITS.totalAssetBytes / 2 ** 20} MB` }] };
  }
  const result = validateProject({
    schemaVersion: SCHEMA_VERSION,
    ...r.take('', {
      projectId: [effect, 'id'],
      canvas: [root, 'canvas'],
      durationMs: [timeline, 'durationMs'],
      loop: [timeline, 'loop'],
      seed: [simulation, 'seed'],
    }),
    metadata: r.take('metadata', { name: [effect, 'name'], author: [effect, 'author'] }),
    simulationHz: SIMULATION_HZ,
    assets: images.map((image) => ({ ...image, data: toBase64((image as { data: Uint8Array }).data) })),
    layers,
  });
  if (!result.ok) {
    return { ok: false, issues: result.issues.map(({ path, message }) => ({ path: r.origin(path), message })) };
  }
  const { projectId, metadata, canvas, durationMs, simulationHz, seed, assets, layers: read } = result.project;
  return {
    ok: true,
    effect: {
      id: projectId,
      ...metadata,
      canvas,
      durationMs,
      simulationHz,
      seed,
      assets: assets.map(({ data: _data, mime: _mime, ...image }) => ({ ...image, file: recipeImagePath(image.id) })),
      layers: read,
    },
  };
}
