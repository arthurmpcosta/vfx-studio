import {
  MAX_RECIPE_LAYERS,
  RECIPE_ALGORITHMS,
  RECIPE_CONVENTIONS,
  RECIPE_FORMAT,
  recipeImagePath,
  requiredCapabilities,
  type RecipeVersion,
} from '../interop/recipe';
import {
  PRIMITIVE_FIELDS,
  usedAssets,
  visibleLayers,
  type EmitterProperties,
  type HaloProperties,
  type Layer,
  type Project,
  type ShapeProperties,
  type SpriteProperties,
  type Track,
} from '../model/project';

function trailRecipe(p: EmitterProperties, version: RecipeVersion) {
  if (!p.trailEnabled) return null;
  const base = { persistenceMs: p.trailMs, maxLengthPx: p.trailLengthPx, opacity: p.trailOpacity };
  const particle = { width: p.trailWidth, taper: p.trailTaper, fade: p.trailFade };
  if (version === 1) return { ...base, ...particle };
  if (p.trailMaterial === 'particle') return { ...base, material: null, ...particle };
  return {
    ...base,
    material: {
      blend: p.trailBlend,
      order: p.trailOrder,
      cap: p.trailCap,
      width: { mode: p.trailWidthMode, value: p.trailWidthMode === 'fixed' ? p.trailWidthPx : p.trailWidth },
      color: p.trailColorAlong,
      opacityAlong: p.trailOpacityAlong,
      widthAlong: p.trailWidthAlong,
      opacityOverLife: p.trailOpacityOverLife,
      strands: p.trailStrands,
    },
  };
}

function emitterRecipe(p: EmitterProperties, version: RecipeVersion) {
  return {
    emission: {
      mode: p.emissionMode,
      ...(p.emissionMode === 'burst' ? { count: p.burstCount } : { ratePerSecond: p.ratePerSecond }),
      maxParticles: p.maxParticles,
      area: { shape: 'disc', radiusPx: p.spawnRadiusPx },
    },
    motion: {
      directionDeg: p.directionDeg,
      spreadDeg: p.spreadDeg,
      speedPxPerS: p.speedPxPerS,
      speedVariation: p.speedVariation,
      accelerationPxPerS2: { x: p.accelXPxPerS2, y: p.accelYPxPerS2 },
    },
    life: { durationMs: p.lifeMs, variation: p.lifeVariation },
    appearance: {
      visual:
        p.shape === 'image'
          ? {
              type: 'image',
              image: p.assetId,
              frames: p.frameMode === 'fps' ? { mode: 'fps', framesPerSecond: p.framesPerSecond } : { mode: p.frameMode },
            }
          : { type: 'shape', shape: p.shape },
      sizePx: p.sizeOverLife,
      sizeVariation: p.sizeVariation,
      color: p.colorOverLife,
      opacity: p.opacityOverLife,
    },
    rotation: {
      orientation: p.orientation,
      initialDeg: p.rotationDeg,
      initialVariationDeg: p.rotationVariationDeg,
      spinDegPerS: p.spinDegPerS,
      spinVariation: p.spinVariation,
    },
    trail: trailRecipe(p, version),
  };
}

function haloRecipe(p: HaloProperties) {
  return {
    color: p.color,
    opacity: p.opacity,
    radiusPx: { start: p.radiusStartPx, end: p.radiusEndPx },
    fadeMs: { in: p.fadeInMs, out: p.fadeOutMs },
    pulse: { amount: p.pulseAmount, frequencyHz: p.pulseHz },
  };
}

function spriteRecipe(p: SpriteProperties) {
  return {
    image: p.assetId,
    tint: p.tint,
    opacity: p.opacity,
    anchor: { x: p.anchorX, y: p.anchorY },
    fadeMs: { in: p.fadeInMs, out: p.fadeOutMs },
    animation: {
      firstFrame: p.firstFrame,
      lastFrame: p.lastFrame,
      framesPerSecond: p.framesPerSecond,
      playback: p.playback,
    },
  };
}

function shapeRecipe(p: ShapeProperties) {
  const { primitive } = p;
  const measures = Object.fromEntries(PRIMITIVE_FIELDS[primitive].map((name) => [name, p[name]]));
  const gradient = { type: p.fill, opacity: p.fillOpacity, gradient: p.fillGradient };
  const fills = {
    none: null,
    solid: { type: p.fill, opacity: p.fillOpacity, color: p.fillColor },
    linear: { ...gradient, angleDeg: p.fillAngleDeg },
    radial: { ...gradient, centre: { x: p.fillCentreX, y: p.fillCentreY }, radius: p.fillRadius },
  };
  return {
    geometry: { type: primitive, ...measures, ...(primitive !== 'path' && { anchor: { x: p.anchorX, y: p.anchorY } }) },
    fill: fills[p.fill],
    stroke: p.strokeEnabled ? { color: p.strokeColor, widthPx: p.strokeWidthPx, opacity: p.strokeOpacity } : null,
  };
}

function content(layer: Layer, version: RecipeVersion) {
  switch (layer.type) {
    case 'emitter':
      return { emitter: emitterRecipe(layer.properties, version) };
    case 'halo':
      return { halo: haloRecipe(layer.properties) };
    case 'sprite':
      return { sprite: spriteRecipe(layer.properties) };
    case 'shape':
      return { shape: shapeRecipe(layer.properties) };
    case 'group':
      return { group: { slot: layer.properties.slot } };
  }
}

/** Whether a track changes anything the layer draws as it is now. */
function isActive(layer: Layer, { property }: Track): boolean {
  if (layer.type !== 'shape') return true;
  const { primitive, fill, strokeEnabled } = layer.properties;
  if (property === 'fillOpacity') return fill !== 'none';
  if (property === 'strokeOpacity' || property === 'strokeWidthPx') return strokeEnabled;
  const measures = Object.values(PRIMITIVE_FIELDS).flat() as readonly string[];
  return !measures.includes(property) || (PRIMITIVE_FIELDS[primitive] as readonly string[]).includes(property);
}

/** What a recipe describes: visible layers, the groups that hold them and the keyframes in effect. */
export function recipeLayers({ layers }: Pick<Project, 'layers'>): readonly Layer[] {
  const needed = new Set<string>();
  // Backwards, so that whatever is inside a group is seen before the group.
  const used = [...visibleLayers(layers)].reverse().filter((layer) => {
    if (layer.type === 'group' && !needed.has(layer.id)) return false;
    if (layer.parentId !== null) needed.add(layer.parentId);
    return true;
  });
  return used
    .reverse()
    .map((layer) => ({ ...layer, animation: layer.animation.filter((track) => isActive(layer, track)) }));
}

/** What keeps the effect from being written in version 1 without loss; empty when it can be. */
export function recipeV1Blockers(project: Project): readonly string[] {
  const layers = recipeLayers(project);
  const reasons = layers.flatMap((layer) => {
    const found: string[] = [];
    if (layer.type === 'group') found.push('grupo');
    if (layer.type === 'shape') found.push('forma');
    if (layer.animation.length > 0) found.push('keyframes');
    if (layer.opacity !== 1) found.push('opacidade da camada');
    if (layer.type === 'emitter' && layer.properties.trailEnabled && layer.properties.trailMaterial === 'own') {
      found.push('material próprio do rastro');
    }
    return found.map((reason) => `“${layer.name}”: ${reason}`);
  });
  if (layers.length > MAX_RECIPE_LAYERS[1]) reasons.unshift(`mais de ${MAX_RECIPE_LAYERS[1]} camadas (${layers.length})`);
  return reasons;
}

/**
 * Description of the effect for other programs: what is drawn, without what only the
 * editor needs (hidden layers, unused images, inactive settings). The editor cannot open
 * it again; `readRecipe` turns it back into something the simulation can run.
 *
 * Throws if version 1 was asked for and cannot say everything.
 */
export function effectRecipe(project: Project, version: RecipeVersion): object {
  const [blocker] = version === 1 ? recipeV1Blockers(project) : [];
  if (blocker) throw new Error(`a versão 1 não representa este efeito (${blocker})`);
  const layers = recipeLayers(project);
  return {
    format: RECIPE_FORMAT,
    formatVersion: version,
    generator: 'VFX Studio',
    effect: { id: project.projectId, name: project.metadata.name, author: project.metadata.author },
    canvas: project.canvas,
    conventions: RECIPE_CONVENTIONS,
    timeline: { durationMs: project.durationMs, loop: project.loop },
    simulation: { stepsPerSecond: project.simulationHz, seed: project.seed, ...RECIPE_ALGORITHMS[version] },
    ...(version > 1 && { requires: requiredCapabilities(layers) }),
    images: usedAssets(project).map(({ id, name, author, license, filter, width, height, frames }) => ({
      id,
      file: recipeImagePath(id),
      name,
      author,
      license,
      filter,
      width,
      height,
      frames,
    })),
    // Drawn first to last: the last layer is on top.
    layers: layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      type: layer.type,
      ...(version > 1 && { parent: layer.parentId }),
      ...(layer.type !== 'group' && { blend: layer.blend }),
      ...(version > 1 && { opacity: layer.opacity }),
      startMs: layer.startMs,
      ...(layer.type !== 'group' && { durationMs: layer.durationMs }),
      transform: { x: layer.x, y: layer.y, rotationDeg: layer.rotationDeg, scaleX: layer.scaleX, scaleY: layer.scaleY },
      ...(version > 1 && { animation: layer.animation }),
      ...content(layer, version),
    })),
  };
}
