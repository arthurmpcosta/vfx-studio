import type { SimulationInput } from '../core/simulation/simulation';
import { checkField, checkKeys, firstPerPath, isPlainObject, joinPath, type FieldSpec, type ValidationIssue } from '../model/fields';
import { toBase64 } from '../model/png';
import {
  EMISSION_MODES,
  FILLS,
  LIMITS,
  PARTICLE_FRAME_MODES,
  PARTICLE_SHAPES,
  PRIMITIVE_FIELDS,
  PRIMITIVES,
  SCHEMA_VERSION,
  SIMULATION_HZ,
  TRAIL_WIDTH_MODES,
  type Asset,
  type Layer,
  type Primitive,
  type Project,
} from '../model/project';
import { GROUP_DEFAULTS, LAYER_DEFAULTS, SHAPE_DEFAULTS, TRAIL_MATERIAL_DEFAULTS } from '../model/defaults';
import { validateProject } from '../model/validate';

/**
 * `vfx-studio-recipe`: the contract with other programs. See docs/formats/recipe.md for the
 * format and its evolution policy. This module has no DOM, React or PixiJS, so it can be
 * copied together with the simulation.
 */
export const RECIPE_FORMAT = 'vfx-studio-recipe';
/** Version 1 describes what V0.2A could make; version 2 adds what V0.3 brought. Both are read. */
export type RecipeVersion = 1 | 2;
export const RECIPE_VERSIONS: readonly RecipeVersion[] = [1, 2];
export const MAX_RECIPE_LAYERS: Readonly<Record<RecipeVersion, number>> = { 1: 16, 2: LIMITS.layers };

/**
 * Names of the algorithms the simulation uses, documented with the format. They change if
 * the numbers they produce ever change, so a consumer can tell.
 */
const ALGORITHMS_V1 = {
  random: 'sfc32-splitmix32-fnv1a/1',
  integration: 'semi-implicit-euler/1',
  colorInterpolation: 'srgb-gamma',
} as const;
export const RECIPE_ALGORITHMS = {
  1: ALGORITHMS_V1,
  2: {
    ...ALGORITHMS_V1,
    keyframes: 'cubic-bezier-bisection/1',
    hierarchy: 'affine-matrix-product/1',
    geometry: 'shape-triangles/1',
  },
} as const satisfies Readonly<Record<RecipeVersion, Readonly<Record<string, string>>>>;

/**
 * What an effect needs beyond version 1, in the order it is listed. A program that lacks
 * one of these must refuse the effect instead of drawing it wrong.
 */
export const CAPABILITIES = ['groups/1', 'layer-animation/1', 'shapes/1', 'trail-material/1'] as const;
export type Capability = (typeof CAPABILITIES)[number];

export function requiredCapabilities(layers: readonly Layer[]): readonly Capability[] {
  const needs: Readonly<Record<Capability, (layer: Layer) => boolean>> = {
    'groups/1': (layer) => layer.type === 'group',
    'layer-animation/1': (layer) => layer.animation.length > 0,
    'shapes/1': (layer) => layer.type === 'shape',
    'trail-material/1': ({ type, properties }) =>
      type === 'emitter' && properties.trailEnabled && properties.trailMaterial === 'own',
  };
  return CAPABILITIES.filter((name) => layers.some(needs[name]));
}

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
  readonly formatVersion: RecipeVersion;
  /** Always empty in version 1. */
  readonly requires: readonly Capability[];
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
  constructor(readonly version: RecipeVersion) {}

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
  take(target: string, fields: Readonly<Record<string, readonly [node: Node, key: string] | undefined>>): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [field, from] of Object.entries(fields)) {
      if (!from) continue;
      const [node, key] = from;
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
  ...TRAIL_MATERIAL_DEFAULTS,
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
    ...readTrail(r, emitter, target),
  };
}

function readTrail(r: Reading, emitter: Node, target: string): object {
  if (emitter.value.trail === null) return NO_TRAIL;
  const own = (trail: Record<string, unknown>) => r.version > 1 && trail.material !== null;
  const trail = r.child(emitter, 'trail', (value) => [
    'persistenceMs', 'maxLengthPx', 'opacity',
    ...(r.version > 1 ? ['material'] : []),
    ...(own(value) ? [] : ['width', 'taper', 'fade']),
  ]);
  const base = {
    ...NO_TRAIL,
    trailEnabled: true,
    ...r.take(target, {
      trailMs: [trail, 'persistenceMs'],
      trailLengthPx: [trail, 'maxLengthPx'],
      trailOpacity: [trail, 'opacity'],
    }),
  };
  if (!own(trail.value)) {
    return {
      ...base,
      ...r.take(target, { trailWidth: [trail, 'width'], trailTaper: [trail, 'taper'], trailFade: [trail, 'fade'] }),
    };
  }
  const material = r.child(trail, 'material', [
    'blend', 'order', 'cap', 'width', 'color', 'opacityAlong', 'widthAlong', 'opacityOverLife', 'strands',
  ]);
  const width = r.child(material, 'width', ['mode', 'value']);
  r.check(width, 'mode', { kind: 'enum', values: TRAIL_WIDTH_MODES });
  return {
    ...base,
    trailMaterial: 'own',
    ...r.take(target, {
      trailBlend: [material, 'blend'],
      trailOrder: [material, 'order'],
      trailCap: [material, 'cap'],
      trailColorAlong: [material, 'color'],
      trailOpacityAlong: [material, 'opacityAlong'],
      trailWidthAlong: [material, 'widthAlong'],
      trailOpacityOverLife: [material, 'opacityOverLife'],
      trailStrands: [material, 'strands'],
      trailWidthMode: [width, 'mode'],
      [width.value.mode === 'fixed' ? 'trailWidthPx' : 'trailWidth']: [width, 'value'],
    }),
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

function readShape(r: Reading, layer: Node, target: string): object {
  const shape = r.child(layer, 'shape', ['geometry', 'fill', 'stroke']);
  const known = (type: unknown): type is Primitive => (PRIMITIVES as readonly unknown[]).includes(type);
  const geometry = r.child(shape, 'geometry', ({ type }) => [
    'type', ...(known(type) ? PRIMITIVE_FIELDS[type] : []), ...(type === 'path' ? [] : ['anchor']),
  ]);
  const { type } = geometry.value;
  r.check(geometry, 'type', { kind: 'enum', values: PRIMITIVES });
  const measures = known(type) ? PRIMITIVE_FIELDS[type] : [];
  const anchor = type === 'path' ? null : r.child(geometry, 'anchor', ['x', 'y']);
  return {
    ...SHAPE_DEFAULTS,
    ...r.take(target, {
      primitive: [geometry, 'type'],
      ...Object.fromEntries(measures.map((name) => [name, [geometry, name] as const])),
      ...(anchor && { anchorX: [anchor, 'x'], anchorY: [anchor, 'y'] }),
    }),
    ...readFill(r, shape, target),
    ...readStroke(r, shape, target),
  };
}

function readFill(r: Reading, shape: Node, target: string): object {
  if (shape.value.fill === null) return { fill: 'none' };
  const fill = r.child(shape, 'fill', ({ type }) => [
    'type', 'opacity',
    ...(type === 'solid' ? ['color'] : ['gradient']),
    ...(type === 'linear' ? ['angleDeg'] : []),
    ...(type === 'radial' ? ['centre', 'radius'] : []),
  ]);
  const { type } = fill.value;
  r.check(fill, 'type', { kind: 'enum', values: FILLS.filter((name) => name !== 'none') });
  const centre = type === 'radial' ? r.child(fill, 'centre', ['x', 'y']) : null;
  return r.take(target, {
    fill: [fill, 'type'],
    fillOpacity: [fill, 'opacity'],
    ...(type === 'solid' ? { fillColor: [fill, 'color'] } : { fillGradient: [fill, 'gradient'] }),
    ...(type === 'linear' && { fillAngleDeg: [fill, 'angleDeg'] }),
    ...(centre && { fillCentreX: [centre, 'x'], fillCentreY: [centre, 'y'], fillRadius: [fill, 'radius'] }),
  });
}

function readStroke(r: Reading, shape: Node, target: string): object {
  if (shape.value.stroke === null) return { strokeEnabled: false };
  const stroke = r.child(shape, 'stroke', ['color', 'widthPx', 'opacity']);
  return {
    strokeEnabled: true,
    ...r.take(target, {
      strokeColor: [stroke, 'color'],
      strokeWidthPx: [stroke, 'widthPx'],
      strokeOpacity: [stroke, 'opacity'],
    }),
  };
}

function readGroup(r: Reading, layer: Node, target: string): object {
  return { ...GROUP_DEFAULTS, ...r.take(target, { slot: [r.child(layer, 'group', ['slot']), 'slot'] }) };
}

const CONTENT_V1 = { emitter: readEmitter, halo: readHalo, sprite: readSprite } as const;
const CONTENT = {
  1: CONTENT_V1,
  2: { ...CONTENT_V1, shape: readShape, group: readGroup },
} as const satisfies Readonly<Record<RecipeVersion, object>>;

function readLayer(r: Reading, value: unknown, index: number): object {
  const target = `layers[${index}]`;
  const content: Readonly<Record<string, typeof readEmitter>> = CONTENT[r.version];
  const reader = (type: unknown) => (typeof type === 'string' && Object.hasOwn(content, type) ? content[type] : undefined);
  const layer = r.object(value, target, ({ type }) => [
    'id', 'name', 'type', 'startMs', 'transform',
    // A group blends nothing and has no end of its own.
    ...(type === 'group' ? [] : ['blend', 'durationMs']),
    ...(r.version > 1 ? ['parent', 'opacity', 'animation'] : []),
    ...(reader(type) ? [type as string] : Object.keys(content)),
  ]);
  const { type } = layer.value;
  const transform = r.child(layer, 'transform', ['x', 'y', 'rotationDeg', 'scaleX', 'scaleY']);
  const read = reader(type);
  if (!read) {
    r.report(joinPath(target, 'type'), 'tipo de camada desconhecido');
    return {};
  }
  return {
    ...LAYER_DEFAULTS,
    type,
    ...r.take(target, {
      id: [layer, 'id'],
      name: [layer, 'name'],
      startMs: [layer, 'startMs'],
      x: [transform, 'x'],
      y: [transform, 'y'],
      rotationDeg: [transform, 'rotationDeg'],
      scaleX: [transform, 'scaleX'],
      scaleY: [transform, 'scaleY'],
      ...(type !== 'group' && { blend: [layer, 'blend'], durationMs: [layer, 'durationMs'] }),
      ...(r.version > 1 && { parentId: [layer, 'parent'], opacity: [layer, 'opacity'], animation: [layer, 'animation'] }),
    }),
    properties: read(r, layer, `${target}.properties`),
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

export const sameList = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

/** Shared with the manifest: names this code knows, each once and in the documented order. */
export function checkCapabilities(value: unknown, path: string, issues: ValidationIssue[]): void {
  if (!Array.isArray(value)) {
    issues.push({ path, message: 'deve ser uma lista' });
    return;
  }
  const known: readonly unknown[] = CAPABILITIES;
  const unknown = value.findIndex((name) => !known.includes(name));
  if (unknown >= 0) {
    issues.push({ path: `${path}[${unknown}]`, message: `capacidade desconhecida: ${String(value[unknown]).slice(0, 80)}` });
  } else if (!sameList(value, known.filter((name) => value.includes(name)))) {
    issues.push({ path, message: 'deve citar cada capacidade uma vez, na ordem do formato' });
  }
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
  const version = RECIPE_VERSIONS.find((known) => known === document.formatVersion);
  if (!version) {
    const message = `versão não suportada (esperada: ${RECIPE_VERSIONS.join(' ou ')})`;
    return { ok: false, issues: [{ path: 'formatVersion', message }] };
  }

  const r = new Reading(version);
  const root = r.object(document, '', () => [
    'format', 'formatVersion', 'generator', 'effect', 'canvas', 'conventions', 'timeline', 'simulation', 'images', 'layers',
    ...(version > 1 ? ['requires'] : []),
  ]);
  if (version > 1) checkCapabilities(document.requires, 'requires', r.issues);
  r.check(root, 'generator', LABEL);
  const effect = r.child(root, 'effect', ['id', 'name', 'author']);
  r.only(r.child(root, 'conventions', Object.keys(RECIPE_CONVENTIONS)), RECIPE_CONVENTIONS);
  const timeline = r.child(root, 'timeline', ['durationMs', 'loop']);
  const simulation = r.child(root, 'simulation', ['stepsPerSecond', 'seed', ...Object.keys(RECIPE_ALGORITHMS[version])]);
  r.only(simulation, { stepsPerSecond: SIMULATION_HZ, ...RECIPE_ALGORITHMS[version] });

  const images = r.list(root, 'images', LIMITS.assets).map((image, index) => readImage(r, image, index, files));
  const layers = r.list(root, 'layers', MAX_RECIPE_LAYERS[version]).map((layer, index) => readLayer(r, layer, index));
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
  const requires = requiredCapabilities(read);
  // A list that says less, or more, than the effect needs cannot be trusted by whoever only reads it.
  if (version > 1 && !sameList(document.requires as unknown[], requires)) {
    const message = `não corresponde ao conteúdo (esperado: ${JSON.stringify(requires)})`;
    return { ok: false, issues: [{ path: 'requires', message }] };
  }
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
      formatVersion: version,
      requires,
    },
  };
}
