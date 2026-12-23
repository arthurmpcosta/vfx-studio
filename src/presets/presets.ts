import type { ColorRamp, CurveInterpolation, HexColor, ValueCurve } from '../model/fields';
import { EMITTER_DEFAULTS, HALO_DEFAULTS, LAYER_DEFAULTS, SPRITE_DEFAULTS } from '../model/defaults';
import {
  SCHEMA_VERSION,
  SIMULATION_HZ,
  type Asset,
  type EmitterProperties,
  type HaloProperties,
  type Layer,
  type LayerCommon,
  type Project,
  type SpriteProperties,
} from '../model/project';
import { flame, puff, rune } from './images';

/**
 * Original presets made for VFX Studio: procedural shapes, plus images drawn by
 * scripts/make-assets.mjs. No external assets.
 */
export interface Preset {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly project: Project;
}

type Common = { readonly id: string; readonly name: string } & Partial<LayerCommon>;

function emitter(common: Common, properties: Partial<EmitterProperties>): Layer {
  return { ...LAYER_DEFAULTS, ...common, type: 'emitter', properties: { ...EMITTER_DEFAULTS, ...properties } };
}

function halo(common: Common, properties: Partial<HaloProperties>): Layer {
  return { ...LAYER_DEFAULTS, ...common, type: 'halo', properties: { ...HALO_DEFAULTS, ...properties } };
}

function sprite(common: Common, properties: Partial<SpriteProperties> & { readonly assetId: string }): Layer {
  return { ...LAYER_DEFAULTS, ...common, type: 'sprite', properties: { ...SPRITE_DEFAULTS, ...properties } };
}

/** `curve([0, 10], [0.3, 40], [1, 0])`: pairs of life position and value. */
function curve(...points: readonly (readonly [t: number, value: number])[]): ValueCurve {
  return { interpolation: 'linear', keys: points.map(([t, value]) => ({ t, value })) };
}

function smooth(...points: readonly (readonly [t: number, value: number])[]): ValueCurve {
  return { ...curve(...points), interpolation: 'smooth' };
}

function ramp(
  points: readonly (readonly [t: number, color: HexColor])[],
  interpolation: CurveInterpolation = 'linear',
): ColorRamp {
  return { interpolation, keys: points.map(([t, color]) => ({ t, color })) };
}

function asset(
  id: string,
  name: string,
  filter: Asset['filter'],
  image: Pick<Asset, 'width' | 'height' | 'frames' | 'data'>,
): Asset {
  return { id, name, author: 'VFX Studio', license: 'Original do projeto', filter, mime: 'image/png', ...image };
}

const BASE = {
  schemaVersion: SCHEMA_VERSION,
  canvas: { width: 512, height: 512 },
  loop: true,
  simulationHz: SIMULATION_HZ,
  assets: [],
} as const;

const plasma: Project = {
  ...BASE,
  projectId: 'preset-plasma',
  metadata: { name: 'Plasma', author: 'VFX Studio' },
  durationMs: 6000,
  seed: 20261222,
  layers: [
    halo(
      { id: 'aura', name: 'Aura', blend: 'add', startMs: 0, durationMs: 5400 },
      {
        color: '#2456ff',
        opacity: 0.55,
        radiusStartPx: 170,
        radiusEndPx: 190,
        fadeInMs: 500,
        fadeOutMs: 900,
        pulseAmount: 0.3,
        pulseHz: 1.5,
      },
    ),
    emitter(
      { id: 'corpo', name: 'Corpo de plasma', blend: 'add', startMs: 0, durationMs: 4900 },
      {
        shape: 'glow',
        ratePerSecond: 80,
        spawnRadiusPx: 34,
        lifeMs: 750,
        speedPxPerS: 48,
        speedVariation: 0.6,
        sizeVariation: 0.35,
        sizeOverLife: curve([0, 74], [1, 14]),
        colorOverLife: ramp([[0, '#27b4ff'], [1, '#7a24ff']]),
        opacityOverLife: curve([0, 0.24], [1, 0]),
      },
    ),
    emitter(
      { id: 'filamentos', name: 'Filamentos', blend: 'add', startMs: 150, durationMs: 4700 },
      {
        shape: 'spark',
        ratePerSecond: 120,
        spawnRadiusPx: 18,
        lifeMs: 620,
        lifeVariation: 0.4,
        speedPxPerS: 190,
        speedVariation: 0.5,
        sizeVariation: 0.4,
        sizeOverLife: curve([0, 30], [1, 8]),
        colorOverLife: ramp([[0, '#b8f6ff'], [1, '#5a3bff']]),
        opacityOverLife: curve([0, 0.9], [1, 0]),
        orientation: 'velocity',
      },
    ),
    halo(
      { id: 'nucleo', name: 'Núcleo', blend: 'add', startMs: 0, durationMs: 5200 },
      {
        color: '#d6fbff',
        opacity: 0.95,
        radiusStartPx: 34,
        radiusEndPx: 38,
        fadeInMs: 350,
        fadeOutMs: 700,
        pulseAmount: 0.18,
        pulseHz: 6,
      },
    ),
  ],
};

const impact: Project = {
  ...BASE,
  projectId: 'preset-impacto',
  metadata: { name: 'Impacto', author: 'VFX Studio' },
  durationMs: 1300,
  seed: 4122026,
  layers: [
    emitter(
      { id: 'poeira', name: 'Poeira', blend: 'normal', startMs: 40, durationMs: 10 },
      {
        emissionMode: 'burst',
        burstCount: 30,
        maxParticles: 60,
        spawnRadiusPx: 14,
        lifeMs: 850,
        speedPxPerS: 105,
        speedVariation: 0.55,
        accelYPxPerS2: -40,
        sizeVariation: 0.4,
        sizeOverLife: curve([0, 22], [1, 62]),
        colorOverLife: ramp([[0, '#8a7260'], [1, '#3b332f']]),
        opacityOverLife: curve([0, 0.5], [1, 0]),
      },
    ),
    emitter(
      { id: 'detritos', name: 'Detritos', blend: 'normal', startMs: 0, durationMs: 10 },
      {
        shape: 'square',
        emissionMode: 'burst',
        burstCount: 26,
        maxParticles: 60,
        lifeMs: 900,
        speedPxPerS: 330,
        speedVariation: 0.5,
        directionDeg: -90,
        spreadDeg: 210,
        accelYPxPerS2: 900,
        sizeVariation: 0.5,
        sizeOverLife: curve([0, 9], [1, 4]),
        colorOverLife: ramp([[0, '#e8d2b0'], [1, '#7d5a42']]),
        opacityOverLife: curve([0, 1], [1, 0.2]),
      },
    ),
    emitter(
      { id: 'onda', name: 'Onda de choque', blend: 'add', startMs: 0, durationMs: 10 },
      {
        shape: 'ring',
        emissionMode: 'burst',
        burstCount: 1,
        maxParticles: 4,
        lifeMs: 420,
        lifeVariation: 0,
        speedPxPerS: 0,
        speedVariation: 0,
        sizeVariation: 0,
        sizeOverLife: curve([0, 30], [1, 340]),
        colorOverLife: ramp([[0, '#fff0c4'], [1, '#ff5a1a']]),
        opacityOverLife: curve([0, 0.9], [1, 0]),
      },
    ),
    emitter(
      { id: 'fagulhas', name: 'Fagulhas', blend: 'add', startMs: 0, durationMs: 10 },
      {
        shape: 'spark',
        emissionMode: 'burst',
        burstCount: 80,
        maxParticles: 160,
        spawnRadiusPx: 6,
        lifeMs: 520,
        lifeVariation: 0.5,
        speedPxPerS: 430,
        speedVariation: 0.65,
        accelYPxPerS2: 500,
        sizeVariation: 0.4,
        sizeOverLife: curve([0, 34], [1, 6]),
        colorOverLife: ramp([[0, '#fff6d2'], [1, '#ff4a12']]),
        opacityOverLife: curve([0, 1], [1, 0.1]),
        orientation: 'velocity',
      },
    ),
    halo(
      { id: 'clarao', name: 'Clarão', blend: 'add', startMs: 0, durationMs: 260 },
      {
        color: '#ffb45a',
        opacity: 1,
        radiusStartPx: 70,
        radiusEndPx: 190,
        fadeInMs: 0,
        fadeOutMs: 260,
        pulseAmount: 0,
        pulseHz: 0,
      },
    ),
  ],
};

const reactor: Project = {
  ...BASE,
  projectId: 'preset-reator',
  metadata: { name: 'Reator de plasma', author: 'VFX Studio' },
  durationMs: 5000,
  seed: 77031,
  layers: [
    halo(
      { id: 'campo', name: 'Campo', blend: 'add', durationMs: 4600 },
      { color: '#5a1fd6', opacity: 0.55, radiusStartPx: 190, radiusEndPx: 220, fadeInMs: 600, fadeOutMs: 900, pulseAmount: 0.35, pulseHz: 1 },
    ),
    emitter(
      { id: 'ondas', name: 'Ondas de contenção', blend: 'add', startMs: 200, durationMs: 3600 },
      {
        shape: 'ring',
        ratePerSecond: 2.5,
        maxParticles: 12,
        lifeMs: 1100,
        lifeVariation: 0,
        speedPxPerS: 0,
        sizeVariation: 0,
        sizeOverLife: smooth([0, 40], [1, 330]),
        colorOverLife: ramp([[0, '#8ff4ff'], [0.5, '#4a7dff'], [1, '#a02bff']]),
        opacityOverLife: curve([0, 0], [0.2, 0.6], [1, 0]),
      },
    ),
    emitter(
      { id: 'massa', name: 'Massa de plasma', blend: 'add', durationMs: 4100 },
      {
        shape: 'glow',
        ratePerSecond: 75,
        maxParticles: 200,
        spawnRadiusPx: 42,
        lifeMs: 900,
        speedPxPerS: 34,
        speedVariation: 0.7,
        sizeVariation: 0.35,
        sizeOverLife: smooth([0, 12], [0.35, 92], [1, 20]),
        colorOverLife: ramp([[0, '#7df3ff'], [0.4, '#2b7bff'], [1, '#c01fff']]),
        opacityOverLife: smooth([0, 0], [0.25, 0.3], [1, 0]),
      },
    ),
    emitter(
      { id: 'arcos', name: 'Arcos', blend: 'add', startMs: 250, durationMs: 3900 },
      {
        shape: 'glow',
        ratePerSecond: 34,
        maxParticles: 90,
        spawnRadiusPx: 26,
        lifeMs: 620,
        lifeVariation: 0.35,
        speedPxPerS: 260,
        speedVariation: 0.4,
        sizeVariation: 0.4,
        sizeOverLife: curve([0, 14], [1, 5]),
        colorOverLife: ramp([[0, '#e4fdff'], [0.5, '#6fb7ff'], [1, '#b04bff']]),
        opacityOverLife: curve([0, 1], [0.7, 0.8], [1, 0]),
        trailEnabled: true,
        trailMs: 260,
        trailLengthPx: 90,
        trailOpacity: 0.75,
        trailWidth: 0.55,
      },
    ),
    emitter(
      { id: 'cristais', name: 'Cristais', blend: 'add', startMs: 400, durationMs: 3600 },
      {
        shape: 'diamond',
        ratePerSecond: 26,
        maxParticles: 80,
        spawnRadiusPx: 110,
        lifeMs: 1000,
        speedPxPerS: 24,
        accelYPxPerS2: -70,
        rotationVariationDeg: 360,
        spinDegPerS: 160,
        spinVariation: 2,
        sizeVariation: 0.5,
        sizeOverLife: smooth([0, 0], [0.3, 9], [1, 0]),
        colorOverLife: ramp([[0, '#b9fbff'], [1, '#d88bff']]),
        opacityOverLife: curve([0, 0.9], [1, 0.4]),
      },
    ),
    halo(
      { id: 'nucleo', name: 'Núcleo', blend: 'add', durationMs: 4400 },
      { color: '#e6fbff', opacity: 0.95, radiusStartPx: 30, radiusEndPx: 44, fadeInMs: 400, fadeOutMs: 700, pulseAmount: 0.25, pulseHz: 5 },
    ),
  ],
};

const explosion: Project = {
  ...BASE,
  projectId: 'preset-explosao',
  metadata: { name: 'Explosão energética', author: 'VFX Studio' },
  durationMs: 1700,
  seed: 904,
  assets: [asset('fumaca', 'Fumaça em 8 frames', 'nearest', puff)],
  layers: [
    emitter(
      { id: 'fumaca', name: 'Fumaça', startMs: 110, durationMs: 10 },
      {
        shape: 'image',
        assetId: 'fumaca',
        emissionMode: 'burst',
        burstCount: 24,
        maxParticles: 40,
        spawnRadiusPx: 34,
        lifeMs: 1150,
        speedPxPerS: 85,
        speedVariation: 0.6,
        accelYPxPerS2: -50,
        rotationVariationDeg: 360,
        spinDegPerS: 40,
        spinVariation: 2,
        sizeVariation: 0.35,
        sizeOverLife: smooth([0, 34], [0.4, 82], [1, 96]),
        colorOverLife: ramp([[0, '#a05ad0'], [0.35, '#54407c'], [1, '#262138']]),
        opacityOverLife: curve([0, 0.85], [0.6, 0.6], [1, 0]),
      },
    ),
    emitter(
      { id: 'energia', name: 'Massa de energia', blend: 'add', durationMs: 10 },
      {
        shape: 'image',
        assetId: 'fumaca',
        emissionMode: 'burst',
        burstCount: 26,
        maxParticles: 40,
        spawnRadiusPx: 16,
        lifeMs: 560,
        speedPxPerS: 175,
        speedVariation: 0.7,
        rotationVariationDeg: 360,
        sizeVariation: 0.4,
        sizeOverLife: smooth([0, 24], [0.35, 74], [1, 52]),
        colorOverLife: ramp([[0, '#fffbe0'], [0.25, '#ffc64a'], [0.6, '#ff3f8e'], [1, '#5a1fd6']]),
        opacityOverLife: curve([0, 0.8], [0.5, 0.5], [1, 0]),
      },
    ),
    emitter(
      { id: 'onda', name: 'Onda frontal', blend: 'add', startMs: 30, durationMs: 10 },
      {
        shape: 'ring',
        emissionMode: 'burst',
        burstCount: 1,
        maxParticles: 1,
        lifeMs: 480,
        lifeVariation: 0,
        speedPxPerS: 0,
        sizeVariation: 0,
        sizeOverLife: curve([0, 40], [0.4, 300], [1, 420]),
        colorOverLife: ramp([[0, '#fff3c4'], [1, '#ff2f9a']]),
        opacityOverLife: curve([0, 0.9], [1, 0]),
      },
    ),
    emitter(
      { id: 'onda-solo', name: 'Onda no solo', blend: 'add', y: 40, scaleY: 0.3, startMs: 120, durationMs: 10 },
      {
        shape: 'ring',
        emissionMode: 'burst',
        burstCount: 1,
        maxParticles: 1,
        lifeMs: 720,
        lifeVariation: 0,
        speedPxPerS: 0,
        sizeVariation: 0,
        sizeOverLife: curve([0, 60], [0.45, 400], [1, 500]),
        colorOverLife: ramp([[0, '#ffd27a'], [1, '#6a28e0']]),
        opacityOverLife: curve([0, 0.7], [1, 0]),
      },
    ),
    emitter(
      { id: 'estilhacos', name: 'Estilhaços com rastro', blend: 'add', durationMs: 10 },
      {
        shape: 'spark',
        orientation: 'velocity',
        emissionMode: 'burst',
        burstCount: 38,
        maxParticles: 60,
        spawnRadiusPx: 8,
        lifeMs: 700,
        lifeVariation: 0.45,
        speedPxPerS: 420,
        speedVariation: 0.6,
        accelYPxPerS2: 620,
        sizeVariation: 0.4,
        sizeOverLife: curve([0, 26], [1, 8]),
        colorOverLife: ramp([[0, '#fffdf0'], [0.4, '#ffb43a'], [1, '#ff2f6a']]),
        opacityOverLife: curve([0, 1], [0.7, 0.9], [1, 0]),
        trailEnabled: true,
        trailMs: 190,
        trailLengthPx: 110,
        trailOpacity: 0.65,
        trailWidth: 0.7,
      },
    ),
    halo(
      { id: 'clarao', name: 'Clarão', blend: 'add', durationMs: 300 },
      { color: '#ffdc9a', opacity: 1, radiusStartPx: 90, radiusEndPx: 240, fadeInMs: 0, fadeOutMs: 300 },
    ),
  ],
};

const sparks: Project = {
  ...BASE,
  projectId: 'preset-faiscas',
  metadata: { name: 'Faíscas direcionais', author: 'VFX Studio' },
  durationMs: 2600,
  seed: 51515,
  layers: [
    emitter(
      { id: 'brasas', name: 'Brasas', blend: 'add', x: -150, y: 70, durationMs: 1700 },
      {
        shape: 'glow',
        ratePerSecond: 30,
        maxParticles: 80,
        spawnRadiusPx: 5,
        lifeMs: 900,
        lifeVariation: 0.4,
        speedPxPerS: 150,
        speedVariation: 0.7,
        directionDeg: -50,
        spreadDeg: 70,
        accelYPxPerS2: 260,
        sizeVariation: 0.5,
        sizeOverLife: curve([0, 16], [1, 4]),
        colorOverLife: ramp([[0, '#ffcf5a'], [0.5, '#ff6a1a'], [1, '#7a1206']]),
        opacityOverLife: curve([0, 0.7], [1, 0]),
      },
    ),
    emitter(
      { id: 'jato', name: 'Jato de faíscas', blend: 'add', x: -150, y: 70, durationMs: 1700 },
      {
        shape: 'spark',
        orientation: 'velocity',
        ratePerSecond: 120,
        maxParticles: 260,
        spawnRadiusPx: 3,
        lifeMs: 720,
        lifeVariation: 0.45,
        speedPxPerS: 520,
        speedVariation: 0.4,
        directionDeg: -34,
        spreadDeg: 30,
        accelYPxPerS2: 950,
        sizeVariation: 0.4,
        sizeOverLife: curve([0, 20], [1, 7]),
        colorOverLife: ramp([[0, '#ffffff'], [0.25, '#ffe27a'], [0.65, '#ff8a1f'], [1, '#c9240a']]),
        opacityOverLife: curve([0, 1], [0.75, 0.85], [1, 0]),
        trailEnabled: true,
        trailMs: 130,
        trailLengthPx: 80,
        trailOpacity: 0.7,
        trailWidth: 0.8,
      },
    ),
    halo(
      { id: 'contato', name: 'Ponto de contato', blend: 'add', x: -150, y: 70, durationMs: 1750 },
      { color: '#ffd58a', opacity: 0.95, radiusStartPx: 46, radiusEndPx: 46, fadeInMs: 30, fadeOutMs: 120, pulseAmount: 0.55, pulseHz: 13 },
    ),
  ],
};

const arcaneFlame: Project = {
  ...BASE,
  projectId: 'preset-chama',
  metadata: { name: 'Chama arcana', author: 'VFX Studio' },
  durationMs: 4000,
  seed: 1313,
  assets: [
    asset('chama', 'Chama em 8 frames', 'nearest', flame),
    asset('runa', 'Círculo rúnico', 'linear', rune),
  ],
  layers: [
    halo(
      { id: 'luz', name: 'Luz ambiente', blend: 'add', y: 20, durationMs: 3900 },
      { color: '#5b2be0', opacity: 0.5, radiusStartPx: 180, radiusEndPx: 200, fadeInMs: 500, fadeOutMs: 700, pulseAmount: 0.25, pulseHz: 2 },
    ),
    emitter(
      { id: 'runa', name: 'Círculo rúnico', blend: 'add', y: 104, scaleY: 0.34, durationMs: 10 },
      {
        shape: 'image',
        assetId: 'runa',
        emissionMode: 'burst',
        burstCount: 1,
        maxParticles: 1,
        lifeMs: 3950,
        lifeVariation: 0,
        speedPxPerS: 0,
        spinDegPerS: 45,
        sizeVariation: 0,
        sizeOverLife: smooth([0, 60], [0.12, 270], [0.88, 270], [1, 330]),
        colorOverLife: ramp([[0, '#ffffff'], [0.2, '#8f7bff'], [0.8, '#5fd8ff'], [1, '#7a2ce8']]),
        opacityOverLife: curve([0, 0], [0.12, 0.9], [0.85, 0.75], [1, 0]),
      },
    ),
    sprite(
      { id: 'chama', name: 'Chama', blend: 'normal', y: 106, scaleX: 3, scaleY: 3, startMs: 250, durationMs: 3500 },
      { assetId: 'chama', anchorX: 0.5, anchorY: 1, fadeInMs: 250, fadeOutMs: 350, lastFrame: 7, framesPerSecond: 12 },
    ),
    halo(
      { id: 'miolo', name: 'Brilho da chama', blend: 'add', y: 56, scaleY: 1.4, startMs: 250, durationMs: 3500 },
      { color: '#4aa8ff', opacity: 0.45, radiusStartPx: 70, radiusEndPx: 70, fadeInMs: 300, fadeOutMs: 400, pulseAmount: 0.4, pulseHz: 6 },
    ),
    emitter(
      { id: 'centelhas', name: 'Centelhas', blend: 'add', y: 70, startMs: 400, durationMs: 2700 },
      {
        shape: 'diamond',
        ratePerSecond: 22,
        maxParticles: 60,
        spawnRadiusPx: 46,
        lifeMs: 1100,
        speedPxPerS: 70,
        speedVariation: 0.5,
        directionDeg: -90,
        spreadDeg: 70,
        accelYPxPerS2: -130,
        rotationVariationDeg: 90,
        spinDegPerS: 120,
        spinVariation: 2,
        sizeVariation: 0.4,
        sizeOverLife: smooth([0, 0], [0.2, 9], [1, 0]),
        colorOverLife: ramp([[0, '#f0ffff'], [0.4, '#6fe2ff'], [1, '#8a3bff']]),
        opacityOverLife: curve([0, 1], [0.8, 0.9], [1, 0]),
        trailEnabled: true,
        trailMs: 300,
        trailLengthPx: 60,
        trailOpacity: 0.5,
        trailWidth: 0.5,
      },
    ),
  ],
};

export const PRESETS: readonly Preset[] = [
  { id: 'plasma', name: 'Plasma', description: 'Energia contínua, aditiva', project: plasma },
  { id: 'impacto', name: 'Impacto', description: 'Explosão curta, burst', project: impact },
  { id: 'reator', name: 'Reator de plasma', description: 'Seis camadas, curvas e rastros', project: reactor },
  { id: 'explosao', name: 'Explosão energética', description: 'Sprites animados e ondas', project: explosion },
  { id: 'faiscas', name: 'Faíscas direcionais', description: 'Cone com gravidade e rastros', project: sparks },
  { id: 'chama', name: 'Chama arcana', description: 'Pixel art animada e runa', project: arcaneFlame },
];

/** One editable emitter: the starting point for a composition of your own. */
export const BLANK: Preset = {
  id: 'novo',
  name: 'Em branco',
  description: 'Começar com um emissor',
  project: {
    ...BASE,
    projectId: 'preset-novo',
    metadata: { name: 'Novo efeito', author: '' },
    durationMs: 3000,
    seed: 1,
    layers: [emitter({ id: 'emissor', name: 'Emissor', blend: 'add', durationMs: 2200 }, { shape: 'glow' })],
  },
};
