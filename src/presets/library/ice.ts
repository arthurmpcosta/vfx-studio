import { curve, halo, ramp, smooth } from '../build';
import type { Preset } from '../catalog';
import { burst, flipbook, image, preset, solo, stream } from './kit';

const ENTRY = { category: 'elements', family: 'Gelo' } as const;

const FROST = ramp([[0, '#ffffff'], [0.5, '#bfe6ff'], [1, '#6fa8e8']]);
const MIST = ramp([[0, '#e4f4ff'], [1, '#8fb4d8']]);

/** One cluster of stakes; the preset repeats it from left to right. */
const cluster = (id: string, name: string, x: number, scale: number, startMs: number) =>
  flipbook(
    { id, name, x, y: 150, scaleX: scale, scaleY: Math.abs(scale), startMs, durationMs: 1750 - startMs },
    'stakes',
    { tint: '#a8dcff', anchorY: 1, fadeOutMs: 300, framesPerSecond: 30, playback: 'once' },
  );

const chips = (id: string, name: string, x: number, startMs: number) =>
  burst({ id, name, x, y: 130, startMs }, 9, {
    ...image('crystal'),
    orientation: 'velocity',
    spawnRadiusPx: 22,
    lifeMs: 460,
    speedPxPerS: 280,
    speedVariation: 0.4,
    directionDeg: -90,
    spreadDeg: 110,
    accelYPxPerS2: 900,
    sizeOverLife: curve([0, 34], [1, 18]),
    sizeVariation: 0.5,
    colorOverLife: FROST,
    opacityOverLife: curve([0, 1], [0.7, 1], [1, 0]),
  });

const mist = (id: string, name: string, directionDeg: number) =>
  stream({ id, name, y: 138, durationMs: 1300 }, 15, {
    ...image('smoke'),
    spawnRadiusPx: 26,
    lifeMs: 860,
    lifeVariation: 0.15,
    speedPxPerS: 135,
    speedVariation: 0.95,
    directionDeg,
    spreadDeg: 6,
    rotationVariationDeg: 360,
    sizeOverLife: smooth([0, 40], [1, 104]),
    sizeVariation: 0.3,
    colorOverLife: MIST,
    opacityOverLife: curve([0, 0], [0.35, 0.3], [1, 0]),
  });

export const ICE: readonly Preset[] = [
  preset({
    ...ENTRY,
    id: 'estacas-de-gelo',
    name: 'Estacas de gelo',
    nameEn: 'Ice Shards',
    variation: 'Do chão',
    description: 'Três grupos de estacas rompem o chão em sequência.',
    construction: 'O mesmo sprite, que cresce em seis frames, aparece três vezes com início, tamanho e lado diferentes. Lascas saltam a cada grupo e uma névoa baixa une tudo. Mude os inícios para deixar o avanço mais rápido.',
    tags: ['gelo', 'frio', 'cristal', 'chão', 'magia', 'estacas', 'sprite'],
    thumbnailMs: 800,
    canvas: { width: 704, height: 448 },
    durationMs: 2300,
    seed: 701,
    layers: [
      halo(
        { id: 'luz-fria', name: 'Luz fria', blend: 'add', y: 130, scaleX: 1.5, scaleY: 0.5, durationMs: 1900 },
        { color: '#3a8cff', opacity: 0.55, radiusStartPx: 90, radiusEndPx: 200, fadeInMs: 250, fadeOutMs: 500 },
      ),
      cluster('estacas-1', 'Estacas à esquerda', -188, 1.25, 80),
      cluster('estacas-2', 'Estacas do meio', -20, -1.75, 220),
      cluster('estacas-3', 'Estacas à direita', 176, 2.3, 360),
      chips('lascas-1', 'Lascas à esquerda', -188, 90),
      chips('lascas-2', 'Lascas do meio', -20, 230),
      chips('lascas-3', 'Lascas à direita', 176, 370),
      mist('nevoa-esquerda', 'Névoa à esquerda', 180),
      mist('nevoa-direita', 'Névoa à direita', 0),
      stream({ id: 'brilhos', name: 'Brilhos', blend: 'add', x: 30, y: 26, startMs: 350, durationMs: 1150 }, 26, {
        ...image('star'),
        spawnRadiusPx: 170,
        lifeMs: 420,
        speedPxPerS: 0,
        rotationVariationDeg: 60,
        sizeOverLife: smooth([0, 0], [0.5, 26], [1, 0]),
        sizeVariation: 0.5,
        colorOverLife: ramp([[0, '#ffffff'], [1, '#8fd0ff']]),
        opacityOverLife: curve([0, 1], [1, 1]),
      }),
    ],
  }),
  preset({
    ...ENTRY,
    id: 'explosao-gelida',
    name: 'Explosão gélida',
    nameEn: 'Frost Burst',
    variation: 'Radial',
    description: 'Um floco se abre e estoura em cristais, névoa e neve.',
    construction: 'O floco grande é uma partícula única que cresce girando. No estouro, cristais seguem a própria direção, a névoa se expande por trás e flocos pequenos caem devagar no fim.',
    tags: ['gelo', 'frio', 'neve', 'cristal', 'magia', 'explosão', 'congelar'],
    thumbnailMs: 520,
    canvas: { width: 640, height: 640 },
    durationMs: 2200,
    seed: 702,
    layers: [
      burst({ id: 'nevoa', name: 'Névoa gelada', startMs: 330 }, 26, {
        ...image('smoke'),
        spawnRadiusPx: 40,
        lifeMs: 1150,
        lifeVariation: 0.2,
        speedPxPerS: 135,
        speedVariation: 0.6,
        rotationVariationDeg: 360,
        spinDegPerS: 40,
        spinVariation: 2,
        sizeOverLife: smooth([0, 50], [0.4, 130], [1, 160]),
        sizeVariation: 0.3,
        colorOverLife: MIST,
        opacityOverLife: curve([0, 0.45], [0.4, 0.28], [1, 0]),
      }),
      halo(
        { id: 'luz', name: 'Luz azul', blend: 'add', durationMs: 1000 },
        { color: '#2f7dff', opacity: 0.8, radiusStartPx: 90, radiusEndPx: 280, fadeInMs: 250, fadeOutMs: 600 },
      ),
      solo(
        { id: 'floco', name: 'Floco central', blend: 'add' },
        {
          ...image('snowflake'),
          lifeMs: 620,
          rotationDeg: -30,
          spinDegPerS: 100,
          sizeOverLife: smooth([0, 0], [0.5, 190], [0.62, 210], [1, 420]),
          colorOverLife: ramp([[0, '#5fb4ff'], [0.5, '#ffffff'], [1, '#6fb8ff']]),
          opacityOverLife: curve([0, 1], [0.55, 1], [1, 0]),
        },
      ),
      solo(
        { id: 'onda', name: 'Onda de frio', blend: 'add', startMs: 330 },
        {
          shape: 'ring',
          lifeMs: 560,
          sizeOverLife: curve([0, 110], [0.4, 440], [1, 580]),
          colorOverLife: ramp([[0, '#ffffff'], [0.5, '#8fd4ff'], [1, '#2f6de0']]),
          opacityOverLife: curve([0, 0.8], [1, 0]),
        },
      ),
      burst({ id: 'cristais', name: 'Cristais lançados', startMs: 330 }, 30, {
        ...image('crystal'),
        orientation: 'velocity',
        spawnRadiusPx: 34,
        lifeMs: 640,
        lifeVariation: 0.25,
        speedPxPerS: 330,
        speedVariation: 0.35,
        sizeOverLife: curve([0, 74], [0.6, 62], [1, 10]),
        sizeVariation: 0.5,
        colorOverLife: FROST,
        opacityOverLife: curve([0, 1], [0.7, 1], [1, 0]),
        trailEnabled: true,
        trailMs: 150,
        trailLengthPx: 80,
        trailOpacity: 0.35,
        trailWidth: 0.25,
      }),
      burst({ id: 'neve', name: 'Neve caindo', startMs: 420 }, 34, {
        ...image('snowflake'),
        spawnRadiusPx: 210,
        lifeMs: 1450,
        lifeVariation: 0.25,
        speedPxPerS: 26,
        speedVariation: 0.7,
        accelYPxPerS2: 46,
        rotationVariationDeg: 360,
        spinDegPerS: 90,
        spinVariation: 2,
        sizeOverLife: smooth([0, 0], [0.15, 22], [0.8, 18], [1, 0]),
        sizeVariation: 0.5,
        colorOverLife: ramp([[0, '#ffffff'], [1, '#a8d4ff']]),
        opacityOverLife: curve([0, 1], [0.7, 0.9], [1, 0]),
      }),
      solo(
        { id: 'clarao', name: 'Clarão', blend: 'add', startMs: 320 },
        {
          ...image('star'),
          lifeMs: 240,
          sizeOverLife: smooth([0, 120], [0.3, 400], [1, 260]),
          colorOverLife: ramp([[0, '#ffffff'], [1, '#6fb8ff']]),
          opacityOverLife: curve([0, 1], [0.4, 0.8], [1, 0]),
        },
      ),
    ],
  }),
];
