import { TRAIL_MATERIAL_DEFAULTS } from '../../src/model/defaults';
import type { ColorRamp, HexColor, ValueCurve } from '../../src/model/fields';
import type {
  Asset,
  EmitterLayer,
  EmitterProperties,
  GroupLayer,
  HaloLayer,
  Project,
  ShapeLayer,
  ShapeProperties,
  SpriteLayer,
  SpriteProperties,
} from '../../src/model/project';
import { encodePng, type Rgba } from './png';

/** Straight line between two values, the only shape V0.1A had. */
export function line(from: number, to: number): ValueCurve {
  return { interpolation: 'linear', keys: [{ t: 0, value: from }, { t: 1, value: to }] };
}

export function fade(from: HexColor, to: HexColor): ColorRamp {
  return { interpolation: 'linear', keys: [{ t: 0, color: from }, { t: 1, color: to }] };
}

const COMMON = {
  visible: true,
  x: 0,
  y: 0,
  rotationDeg: 0,
  scaleX: 1,
  scaleY: 1,
  startMs: 0,
  durationMs: 1000,
  opacity: 1,
  locked: false,
  parentId: null,
  animation: [],
} as const;

/** Synthetic fixtures written for these tests; no external material. */
export function emitterLayer(
  properties: Partial<EmitterProperties> = {},
  common: Partial<Omit<EmitterLayer, 'type' | 'properties'>> = {},
): EmitterLayer {
  return {
    ...COMMON,
    id: 'emissor',
    type: 'emitter',
    name: 'Emissor',
    blend: 'normal',
    ...common,
    properties: {
      shape: 'circle',
      assetId: null,
      frameMode: 'life',
      framesPerSecond: 10,
      emissionMode: 'continuous',
      ratePerSecond: 60,
      burstCount: 10,
      maxParticles: 500,
      spawnRadiusPx: 0,
      lifeMs: 500,
      lifeVariation: 0,
      speedPxPerS: 100,
      speedVariation: 0,
      directionDeg: 0,
      spreadDeg: 0,
      accelXPxPerS2: 0,
      accelYPxPerS2: 0,
      orientation: 'fixed',
      rotationDeg: 0,
      rotationVariationDeg: 0,
      spinDegPerS: 0,
      spinVariation: 0,
      sizeOverLife: line(10, 0),
      sizeVariation: 0,
      colorOverLife: fade('#ff0000', '#0000ff'),
      opacityOverLife: line(1, 0),
      trailEnabled: false,
      trailMs: 200,
      trailLengthPx: 2000,
      trailOpacity: 1,
      trailWidth: 1,
      trailTaper: 0,
      trailFade: 1,
      ...TRAIL_MATERIAL_DEFAULTS,
      ...properties,
    },
  };
}

export function haloLayer(
  properties: Partial<HaloLayer['properties']> = {},
  common: Partial<Omit<HaloLayer, 'type' | 'properties'>> = {},
): HaloLayer {
  return {
    ...COMMON,
    id: 'halo',
    type: 'halo',
    name: 'Halo',
    blend: 'add',
    ...common,
    properties: {
      color: '#336699',
      opacity: 1,
      radiusStartPx: 10,
      radiusEndPx: 20,
      fadeInMs: 0,
      fadeOutMs: 0,
      pulseAmount: 0,
      pulseHz: 0,
      ...properties,
    },
  };
}

export function spriteLayer(
  properties: Partial<SpriteProperties> = {},
  common: Partial<Omit<SpriteLayer, 'type' | 'properties'>> = {},
): SpriteLayer {
  return {
    ...COMMON,
    id: 'sprite',
    type: 'sprite',
    name: 'Sprite',
    blend: 'normal',
    ...common,
    properties: {
      assetId: 'folha',
      tint: '#ffffff',
      opacity: 1,
      anchorX: 0.5,
      anchorY: 0.5,
      fadeInMs: 0,
      fadeOutMs: 0,
      firstFrame: 0,
      lastFrame: 3,
      framesPerSecond: 10,
      playback: 'loop',
      ...properties,
    },
  };
}

export function shapeLayer(
  properties: Partial<ShapeProperties> = {},
  common: Partial<Omit<ShapeLayer, 'type' | 'properties'>> = {},
): ShapeLayer {
  return {
    ...COMMON,
    id: 'forma',
    type: 'shape',
    name: 'Forma',
    blend: 'normal',
    ...common,
    properties: {
      primitive: 'rectangle',
      widthPx: 40,
      heightPx: 20,
      radiusPx: 20,
      innerRadiusPx: 10,
      sides: 5,
      startDeg: 0,
      sweepDeg: 90,
      lengthPx: 40,
      thicknessPx: 10,
      endThicknessPx: 10,
      cap: 'flat',
      vertices: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 0, y: 20 }],
      anchorX: 0.5,
      anchorY: 0.5,
      fill: 'solid',
      fillColor: '#ff0000',
      fillGradient: {
        interpolation: 'linear',
        keys: [{ t: 0, color: '#ff0000', opacity: 1 }, { t: 1, color: '#0000ff', opacity: 0 }],
      },
      fillAngleDeg: 0,
      fillCentreX: 0.5,
      fillCentreY: 0.5,
      fillRadius: 1,
      fillOpacity: 1,
      strokeEnabled: false,
      strokeColor: '#ffffff',
      strokeWidthPx: 2,
      strokeOpacity: 1,
      ...properties,
    },
  };
}

export function groupLayer(common: Partial<Omit<GroupLayer, 'type'>> = {}): GroupLayer {
  return { ...COMMON, id: 'grupo', type: 'group', name: 'Grupo', blend: 'normal', properties: { slot: null }, ...common };
}

export const SHEET_COLORS: readonly Rgba[] = [
  [255, 0, 0, 255],
  [0, 255, 0, 255],
  [0, 0, 255, 255],
  [255, 255, 0, 255],
];

/** Four flat 8×8 frames side by side: red, green, blue, yellow. */
export function sheetPng(): Buffer {
  return encodePng(32, 8, (x) => SHEET_COLORS[x >> 3]!);
}

export function sheetAsset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 'folha',
    name: 'Folha de teste',
    author: '',
    license: '',
    filter: 'nearest',
    width: 32,
    height: 8,
    mime: 'image/png',
    frames: [0, 8, 16, 24].map((x) => ({ x, y: 0, width: 8, height: 8 })),
    data: sheetPng().toString('base64'),
    ...overrides,
  };
}

export function project(overrides: Partial<Project> = {}): Project {
  return {
    schemaVersion: 3,
    projectId: 'teste',
    metadata: { name: 'Teste', author: '' },
    canvas: { width: 128, height: 128 },
    durationMs: 2000,
    loop: false,
    seed: 7,
    simulationHz: 120,
    assets: [],
    layers: [emitterLayer()],
    ...overrides,
  };
}

/** Exactly 1,000 particles alive once warmed up: 500/s living 2 s each. */
export function thousandParticles(): Project {
  return project({
    projectId: 'medicao-1000',
    metadata: { name: 'Medição 1000', author: '' },
    canvas: { width: 512, height: 512 },
    durationMs: 30_000,
    layers: [
      emitterLayer(
        {
          ratePerSecond: 500,
          lifeMs: 2000,
          maxParticles: 2000,
          speedPxPerS: 110,
          speedVariation: 0.8,
          spreadDeg: 360,
          sizeOverLife: line(8, 4),
          opacityOverLife: line(1, 0.2),
        },
        { durationMs: 30_000 },
      ),
    ],
  });
}

/** The same 1,000 particles, now with trails, plus 500 animated image particles and three sprites. */
export function heavyComposition(): Project {
  const base = thousandParticles();
  const [trails] = base.layers as readonly [EmitterLayer];
  const whole = { durationMs: 30_000 };
  return {
    ...base,
    projectId: 'medicao-composicao',
    metadata: { name: 'Medição composição', author: '' },
    assets: [sheetAsset()],
    layers: [
      { ...trails, blend: 'add', properties: { ...trails.properties, trailEnabled: true, trailMs: 300 } },
      emitterLayer(
        {
          shape: 'image',
          assetId: 'folha',
          ratePerSecond: 250,
          lifeMs: 2000,
          maxParticles: 1000,
          spreadDeg: 360,
          spinDegPerS: 180,
          sizeOverLife: line(16, 16),
        },
        { ...whole, id: 'imagens' },
      ),
      ...[-120, 0, 120].map((x) => spriteLayer({}, { ...whole, id: `sprite${x}`, x, scaleX: 6, scaleY: 6 })),
    ],
  };
}
