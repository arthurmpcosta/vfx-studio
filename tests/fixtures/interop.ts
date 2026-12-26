import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { Simulation, type SimulationInput } from '../../src/core/simulation/simulation';
import { packPublication, unpackPublication } from '../../src/export/publication';
import { effectRecipe } from '../../src/export/recipe';
import {
  CONFORMANCE_FORMAT,
  openCase,
  simulationState,
  type ConformanceCase,
  type ConformanceDocument,
} from '../../src/interop/conformance';
import type { PublicationIdentity } from '../../src/interop/publication';
import { recipeImagePath, type RecipeVersion } from '../../src/interop/recipe';
import { usedAssets, type Asset, type EasingCurve, type Keyframe, type Primitive, type Project } from '../../src/model/project';
import { encodePng, type Rgba } from './png';
import {
  emitterLayer,
  fade,
  groupLayer,
  haloLayer,
  line,
  project,
  shapeLayer,
  SHEET_COLORS,
  sheetAsset,
  spriteLayer,
} from './projects';

/*
 * Contents of `interop/`. Version 1, at its root, is a frozen record of commit a69cd16: the
 * tests check that today's code still produces it, and nothing writes it again. Version 2,
 * in `interop/v2/`, is written by `npm run interop`. Everything here is original and
 * neutral: it proves the contract and belongs to no game.
 */

/** Four 9×9 frames of a mote that shrinks from a cross to a point. */
function moteAsset(): Asset {
  const reach = [4, 3, 2, 1];
  const pixel = (x: number, y: number): Rgba => {
    const size = reach[Math.floor(x / 9)]!;
    const [dx, dy] = [Math.abs((x % 9) - 4), Math.abs(y - 4)];
    const inside = dx + dy < size || (dx * dy === 0 && dx + dy <= size);
    return inside ? [255, 255, 255, dx + dy === size ? 170 : 255] : [0, 0, 0, 0];
  };
  return {
    id: 'particula',
    name: 'Partícula de energia',
    author: 'VFX Studio',
    license: 'MIT',
    filter: 'nearest',
    width: 36,
    height: 9,
    mime: 'image/png',
    frames: [0, 9, 18, 27].map((x) => ({ x, y: 0, width: 9, height: 9 })),
    data: encodePng(36, 9, pixel, 0).toString('base64'),
  };
}

export const FIXTURE_IDENTITY: PublicationIdentity = {
  effectId: 'dispersao-leve',
  consumer: 'exemplo',
  revision: 1,
  baseRevision: 0,
};
/** Fixed, so that writing the files again changes nothing. */
export const FIXTURE_DATE = '2026-12-24T00:00:00.000Z';

/** Light dispersion of energy: eight particles, once, gone before 400 ms. */
export const FIXTURE_PROJECT: Project = project({
  projectId: 'fixture-dispersao-leve',
  metadata: { name: 'Dispersão leve', author: 'VFX Studio' },
  durationMs: 400,
  // On purpose: whoever obeys the preview's loop instead of the manifest repeats the effect.
  loop: true,
  seed: 20261224,
  assets: [moteAsset()],
  layers: [
    emitterLayer(
      {
        shape: 'image',
        assetId: 'particula',
        frameMode: 'life',
        emissionMode: 'burst',
        burstCount: 8,
        maxParticles: 8,
        spawnRadiusPx: 5,
        lifeMs: 310,
        lifeVariation: 0.2,
        speedPxPerS: 105,
        speedVariation: 0.4,
        spreadDeg: 360,
        accelYPxPerS2: -40,
        sizeOverLife: { interpolation: 'smooth', keys: [{ t: 0, value: 12 }, { t: 1, value: 6 }] },
        sizeVariation: 0.25,
        colorOverLife: {
          interpolation: 'linear',
          keys: [{ t: 0, color: '#ffffff' }, { t: 0.35, color: '#8fe6d2' }, { t: 1, color: '#3b78b8' }],
        },
        opacityOverLife: { interpolation: 'smooth', keys: [{ t: 0, value: 1 }, { t: 0.5, value: 0.9 }, { t: 1, value: 0 }] },
      },
      { id: 'dispersao', name: 'Dispersão', durationMs: 50 },
    ),
  ],
});

const keys = (...list: readonly (readonly [timeMs: number, value: number, easing?: Keyframe['easing'] | EasingCurve])[]): Keyframe[] =>
  list.map(([timeMs, value, easing = 'linear']) =>
    typeof easing === 'string' ? { timeMs, value, easing } : { timeMs, value, easing: 'bezier', curve: easing },
  );
/** Exactly √x and 1 − (1 − x)³. */
const SQUARE_ROOT: EasingCurve = [0, 1 / 3, 1 / 3, 2 / 3];
const CUBIC_OUT: EasingCurve = [1 / 3, 1, 2 / 3, 1];

export const FIXTURE_V2_IDENTITY: PublicationIdentity = {
  effectId: 'clarao-composto',
  consumer: 'exemplo',
  revision: 1,
  baseRevision: 0,
};
export const FIXTURE_V2_DATE = '2026-12-26T00:00:00.000Z';

/** A flash in two parts, for two depths: solid shards below; ring, motes and trails above. */
export const FIXTURE_V2_PROJECT: Project = project({
  projectId: 'fixture-clarao-composto',
  metadata: { name: 'Clarão composto', author: 'VFX Studio' },
  durationMs: 500,
  loop: true,
  seed: 20261226,
  assets: [moteAsset()],
  layers: [
    groupLayer({
      id: 'corpo',
      name: 'Corpo',
      properties: { slot: 'corpo' },
      rotationDeg: 20,
      animation: [{ property: 'scaleX', keys: keys([0, 0.4, SQUARE_ROOT], [200, 1.2]) }],
    }),
    shapeLayer(
      {
        primitive: 'path',
        vertices: [{ x: -14, y: 0 }, { x: 0, y: -7 }, { x: 22, y: 1 }, { x: 2, y: 6 }],
        fill: 'linear',
        fillGradient: {
          interpolation: 'linear',
          keys: [{ t: 0, color: '#2d4a74', opacity: 1 }, { t: 1, color: '#d9f1ff', opacity: 1 }],
        },
        strokeEnabled: true,
        strokeColor: '#16263f',
        strokeWidthPx: 1.5,
      },
      {
        id: 'lasca',
        name: 'Lasca',
        parentId: 'corpo',
        durationMs: 420,
        rotationDeg: -35,
        animation: [
          { property: 'x', keys: keys([0, 0, CUBIC_OUT], [400, 46]) },
          { property: 'opacity', keys: keys([250, 1], [410, 0]) },
        ],
      },
    ),
    groupLayer({ id: 'luz', name: 'Luz', properties: { slot: 'luz' } }),
    shapeLayer(
      {
        primitive: 'ring',
        fill: 'radial',
        fillGradient: {
          interpolation: 'smooth',
          keys: [{ t: 0.0, color: '#ffffff', opacity: 0 }, { t: 0.8, color: '#8fe6d2', opacity: 1 }, { t: 1, color: '#3b78b8', opacity: 0 }],
        },
      },
      {
        id: 'onda',
        name: 'Onda',
        parentId: 'luz',
        blend: 'add',
        durationMs: 300,
        animation: [
          { property: 'radiusPx', keys: keys([0, 6, SQUARE_ROOT], [290, 48]) },
          { property: 'innerRadiusPx', keys: keys([0, 0, SQUARE_ROOT], [290, 40]) },
          { property: 'fillOpacity', keys: keys([0, 0.9, CUBIC_OUT], [290, 0]) },
        ],
      },
    ),
    emitterLayer(
      {
        shape: 'image',
        assetId: 'particula',
        emissionMode: 'burst',
        burstCount: 5,
        maxParticles: 5,
        lifeMs: 280,
        speedPxPerS: 150,
        speedVariation: 0.3,
        spreadDeg: 360,
        sizeOverLife: line(10, 5),
        colorOverLife: fade('#ffffff', '#8fe6d2'),
        trailEnabled: true,
        trailMs: 110,
        trailLengthPx: 40,
        trailOpacity: 0.8,
        trailMaterial: 'own',
        trailBlend: 'add',
        trailColorAlong: fade('#e9ffff', '#3b78b8'),
        trailOpacityAlong: line(1, 0),
        trailWidthAlong: line(1, 0.3),
        trailWidthMode: 'fixed',
        trailWidthPx: 3,
        trailCap: 'round',
        trailStrands: [
          { width: 3, opacity: 0.3, color: '#8fe6d2', profile: 'soft' },
          { width: 1, opacity: 1, color: '#ffffff', profile: 'solid' },
        ],
      },
      { id: 'fagulhas', name: 'Fagulhas', parentId: 'luz', blend: 'normal', durationMs: 50 },
    ),
  ],
});

/** Same content as `sheetAsset`, with bytes that do not depend on the version of zlib. */
const sheet = () => sheetAsset({ data: encodePng(32, 8, (x) => SHEET_COLORS[x >> 3]!, 0).toString('base64') });

interface CaseSource {
  readonly name: string;
  readonly covers: readonly string[];
  readonly project: Project;
  readonly steps: readonly number[];
  readonly seed?: number;
}

const BURST = project({
  durationMs: 400,
  layers: [
    emitterLayer({
      emissionMode: 'burst',
      burstCount: 4,
      maxParticles: 3,
      lifeMs: 200,
      lifeVariation: 0.5,
      speedVariation: 0.5,
      spreadDeg: 90,
      directionDeg: -45,
      sizeVariation: 0.5,
    }),
  ],
});

const CASES: readonly CaseSource[] = [
  {
    name: 'burst',
    covers: ['estado inicial', 'primeiro passo', 'emissão burst', 'descarte pelo limite', 'encerramento de partículas'],
    project: BURST,
    steps: [0, 1, 2, 20, 48],
  },
  { name: 'seed-alternativa', covers: ['seed visual escolhida pelo consumidor'], project: BURST, steps: [1, 20], seed: 4294967295 },
  {
    name: 'emissao-continua',
    covers: ['emissão contínua', 'janela temporal', 'taxa fracionária'],
    project: project({
      layers: [emitterLayer({ ratePerSecond: 17.5, lifeMs: 150 }, { startMs: 100, durationMs: 300 })],
    }),
    steps: [11, 12, 13, 19, 20, 40, 48, 49, 70],
  },
  {
    name: 'aparencia',
    covers: ['cor', 'tamanho', 'opacidade', 'rotação', 'aceleração', 'raio de origem'],
    project: project({
      layers: [
        emitterLayer({
          emissionMode: 'burst',
          burstCount: 3,
          lifeMs: 400,
          lifeVariation: 0.3,
          spawnRadiusPx: 20,
          spreadDeg: 360,
          accelXPxPerS2: 35,
          accelYPxPerS2: 300,
          orientation: 'velocity',
          rotationDeg: 15,
          rotationVariationDeg: 60,
          spinDegPerS: 200,
          spinVariation: 1.5,
          sizeVariation: 0.4,
          sizeOverLife: { interpolation: 'smooth', keys: [{ t: 0, value: 4 }, { t: 0.3, value: 20 }, { t: 1, value: 1 }] },
          colorOverLife: {
            interpolation: 'smooth',
            keys: [{ t: 0, color: '#ffee88' }, { t: 0.5, color: '#ff4411' }, { t: 1, color: '#220033' }],
          },
          opacityOverLife: { interpolation: 'hold', keys: [{ t: 0, value: 1 }, { t: 0.4, value: 0.5 }, { t: 1, value: 0.1 }] },
        }),
      ],
    }),
    steps: [1, 9, 24, 40],
  },
  {
    name: 'frames',
    covers: ['frames ao longo da vida', 'frames por velocidade', 'frame aleatório', 'imagens'],
    project: project({
      assets: [sheet()],
      layers: (['life', 'fps', 'random'] as const).map((frameMode) =>
        emitterLayer(
          { shape: 'image', assetId: 'folha', frameMode, emissionMode: 'burst', burstCount: 3, lifeVariation: 0.4, spreadDeg: 40 },
          { id: frameMode },
        ),
      ),
    }),
    steps: [1, 12, 13, 25, 48],
  },
  {
    name: 'halos',
    covers: ['halos', 'entrada e saída graduais', 'pulso'],
    project: project({
      layers: [
        haloLayer({ opacity: 0.8, fadeInMs: 100, fadeOutMs: 200, pulseAmount: 0.6, pulseHz: 5 }, { startMs: 50, durationMs: 500 }),
      ],
    }),
    steps: [6, 7, 12, 30, 55, 66, 67],
  },
  {
    name: 'sprites',
    covers: ['sprites', 'repetir, tocar uma vez, ida e volta', 'âncora e cor'],
    project: project({
      assets: [sheet()],
      layers: (['loop', 'once', 'pingpong'] as const).map((playback, i) =>
        spriteLayer(
          { playback, firstFrame: i === 1 ? 1 : 0, lastFrame: 9, tint: '#80c0ff', anchorY: 1, opacity: 0.7, fadeOutMs: 300 },
          { id: playback },
        ),
      ),
    }),
    steps: [1, 13, 37, 49, 61, 100, 120, 121],
  },
  {
    name: 'rastros',
    covers: ['rastros', 'corte por comprimento', 'rastro após a morte da partícula'],
    project: project({
      layers: [
        emitterLayer({
          shape: 'spark',
          emissionMode: 'burst',
          burstCount: 2,
          lifeMs: 200,
          speedPxPerS: 300,
          speedVariation: 0.5,
          spreadDeg: 60,
          accelYPxPerS2: 900,
          sizeOverLife: line(16, 8),
          trailEnabled: true,
          trailMs: 120,
          trailLengthPx: 30,
          trailOpacity: 0.8,
          trailWidth: 0.9,
          trailTaper: 0.7,
          trailFade: 0.6,
        }),
      ],
    }),
    steps: [1, 4, 18, 30, 38, 40],
  },
  {
    name: 'ordenacao',
    covers: ['ordem das camadas', 'ordem das partículas', 'misturas normal e aditiva alternadas', 'transformações', 'formas'],
    project: project({
      assets: [sheet()],
      layers: [
        haloLayer({}, { id: 'fundo', blend: 'normal' }),
        emitterLayer({ shape: 'glow', ratePerSecond: 30 }, { id: 'brilho', blend: 'add', x: -12.5, rotationDeg: 30 }),
        spriteLayer({}, { id: 'meio', scaleX: -2, scaleY: 0.5, y: 8 }),
        emitterLayer({ shape: 'ring', ratePerSecond: 30, directionDeg: 180 }, { id: 'anel', startMs: 100 }),
        haloLayer({ color: '#ffaa00' }, { id: 'frente', rotationDeg: -90 }),
      ],
    }),
    steps: [1, 24],
  },
  {
    name: 'encerramento',
    covers: ['encerramento', 'fim do efeito com partículas vivas', 'pedido além do fim'],
    project: project({ durationMs: 250, loop: true, layers: [emitterLayer({ ratePerSecond: 24, lifeMs: 2000 })] }),
    steps: [29, 30, 9999],
  },
  { name: 'dispersao-leve', covers: ['fixture publicada'], project: FIXTURE_PROJECT, steps: [0, 1, 12, 24, 36, 44, 48] },
];

const EVERY_PRIMITIVE: readonly Primitive[] = ['rectangle', 'ellipse', 'circle', 'polygon', 'star', 'ring', 'arc', 'segment', 'path'];

/** What version 2 adds. The version 1 vectors still apply to everything else. */
const CASES_V2: readonly CaseSource[] = [
  {
    name: 'keyframes',
    covers: ['transformação animada', 'curvas linear, em degrau e Bézier', 'antes da primeira chave e depois da última', 'limite do overshoot'],
    project: project({
      assets: [sheet()],
      layers: [
        haloLayer(
          {},
          {
            startMs: 100,
            durationMs: 600,
            animation: [
              { property: 'x', keys: keys([50, -20], [150, 30, 'hold'], [250, -10, SQUARE_ROOT], [450, 40]) },
              { property: 'opacity', keys: keys([0, 0.2, [0.3, 1.8, 0.6, 1.6]], [300, 1]) },
            ],
          },
        ),
        emitterLayer(
          { ratePerSecond: 30, lifeMs: 200 },
          { durationMs: 200, animation: [{ property: 'rotationDeg', keys: keys([0, 0, [0.42, 0, 0.58, 1]], [400, 720]) }] },
        ),
        spriteLayer({ opacity: 0.5 }, { opacity: 0.5, animation: [{ property: 'scaleY', keys: keys([0, -1], [200, 2]) }] }),
      ],
    }),
    steps: [0, 1, 12, 13, 18, 19, 30, 36, 42, 60, 84, 85],
  },
  {
    name: 'formas',
    covers: ['as nove formas', 'preenchimento sólido, linear e radial', 'contorno', 'âncora', 'janela temporal'],
    project: project({
      layers: EVERY_PRIMITIVE.map((primitive, i) =>
        shapeLayer(
          {
            primitive,
            radiusPx: 6 + i,
            sides: 3 + (i % 4),
            startDeg: 30,
            sweepDeg: -200,
            endThicknessPx: 4,
            cap: 'round',
            vertices: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 10, y: 6 }, { x: 0, y: 20 }],
            anchorX: 0.25,
            fill: (['solid', 'linear', 'radial'] as const)[i % 3]!,
            fillAngleDeg: 40,
            fillCentreX: 0.3,
            fillRadius: 1.5,
            fillOpacity: 0.8,
            strokeEnabled: i % 2 === 0,
            strokeOpacity: 0.6,
          },
          { id: primitive, durationMs: 100 },
        ),
      ),
    }),
    steps: [0, 1, 13],
  },
  {
    name: 'formas-animadas',
    covers: ['geometria animada', 'lados da curva conforme o tamanho e a escala', 'contorno animado'],
    project: project({
      layers: [
        shapeLayer(
          { primitive: 'arc', strokeEnabled: true },
          {
            durationMs: 500,
            animation: [
              { property: 'radiusPx', keys: keys([0, 0, SQUARE_ROOT], [400, 60]) },
              { property: 'innerRadiusPx', keys: keys([0, 10], [400, 50]) },
              { property: 'startDeg', keys: keys([0, 0], [400, 500]) },
              { property: 'sweepDeg', keys: keys([0, 0], [400, 360]) },
              { property: 'strokeWidthPx', keys: keys([0, 0], [100, 3, 'hold'], [300, 1]) },
              { property: 'strokeOpacity', keys: keys([0, 1], [400, 0.2]) },
            ],
          },
        ),
        shapeLayer({ primitive: 'circle', radiusPx: 5 }, { id: 'escala', animation: [{ property: 'scaleX', keys: keys([0, 1], [400, 8]) }] }),
      ],
    }),
    steps: [1, 13, 31, 49],
  },
  {
    name: 'grupos',
    covers: ['hierarquia', 'cisalhamento', 'opacidade herdada', 'grupo animado', 'ponto de composição', 'ordem', 'grupo oculto'],
    project: project({
      layers: [
        haloLayer({}, { id: 'fundo' }),
        groupLayer({ id: 'externo', properties: { slot: 'corpo' }, x: 10, rotationDeg: 30, scaleX: 2, scaleY: 0.5, opacity: 0.5 }),
        haloLayer({}, { id: 'direto', parentId: 'externo', x: 5, opacity: 0.8 }),
        groupLayer({
          id: 'interno',
          parentId: 'externo',
          y: -4,
          animation: [
            { property: 'rotationDeg', keys: keys([0, 0], [200, 90]) },
            { property: 'opacity', keys: keys([0, 1], [200, 0]) },
          ],
        }),
        emitterLayer({ emissionMode: 'burst', burstCount: 2, spreadDeg: 90, trailEnabled: true }, { id: 'neto', parentId: 'interno', rotationDeg: 45, scaleX: 3 }),
        groupLayer({ id: 'oculto', visible: false }),
        haloLayer({}, { id: 'escondida', parentId: 'oculto' }),
        haloLayer({}, { id: 'topo' }),
      ],
    }),
    steps: [1, 13, 24, 30],
  },
  {
    name: 'rastros-com-material',
    covers: ['material próprio', 'largura relativa e fixa', 'faixas', 'ordem e pontas', 'opacidade ao longo da vida', 'material da partícula na versão 2'],
    project: project({
      layers: (['relative', 'fixed', 'particle'] as const).map((mode, i) =>
        emitterLayer(
          {
            emissionMode: 'burst',
            burstCount: 1,
            lifeMs: 200,
            speedPxPerS: 200,
            directionDeg: 120 * i,
            accelYPxPerS2: 400,
            sizeOverLife: line(12, 6),
            colorOverLife: fade('#404040', '#202020'),
            trailEnabled: true,
            trailMs: 100,
            trailLengthPx: 25,
            trailOpacity: 0.9,
            trailWidth: 0.8,
            trailMaterial: mode === 'particle' ? 'particle' : 'own',
            trailWidthMode: mode === 'fixed' ? 'fixed' : 'relative',
            trailWidthPx: 5,
            trailColorAlong: fade('#80ffff', '#0040ff'),
            trailOpacityAlong: { interpolation: 'smooth', keys: [{ t: 0, value: 1 }, { t: 0.4, value: 0.7 }, { t: 1, value: 0 }] },
            trailWidthAlong: line(1, 0.25),
            trailOpacityOverLife: line(1, 0.5),
            trailBlend: i === 0 ? 'add' : 'normal',
            trailOrder: i === 0 ? 'front' : 'behind',
            trailCap: i === 0 ? 'round' : 'flat',
            trailStrands: [
              { width: 2, opacity: 0.4, color: '#4080ff', profile: 'soft' },
              { width: 0.5, opacity: 1, color: '#ffffff', profile: 'solid' },
            ],
          },
          { id: mode, opacity: 0.75 },
        ),
      ),
    }),
    steps: [1, 6, 24, 30, 35, 36],
  },
  { name: 'clarao-composto', covers: ['fixture publicada'], project: FIXTURE_V2_PROJECT, steps: [0, 1, 12, 30, 48, 60] },
];

export function conformanceDocument(version: RecipeVersion): ConformanceDocument {
  return {
    format: CONFORMANCE_FORMAT,
    formatVersion: version,
    tolerance: 1e-6,
    cases: { 1: CASES, 2: CASES_V2 }[version].map(({ name, covers, project: source, steps, seed = null }): ConformanceCase => {
      const recipe = effectRecipe(source, version);
      const images = Object.fromEntries(usedAssets(source).map(({ id, data }) => [recipeImagePath(id), data]));
      const simulation = new Simulation<SimulationInput>(openCase({ name, recipe, images, seed }));
      const samples = steps.map((seek) => {
        simulation.seek(seek);
        return { seek, state: simulationState(simulation, version) };
      });
      return { name, covers, recipe, images, seed, samples };
    }),
  };
}

/** One line per sample: small enough to store, and a change shows which states moved. */
export function conformanceText(version: RecipeVersion): string {
  const { cases, ...head } = conformanceDocument(version);
  const written = cases.map(({ samples, ...rest }) => {
    const lines = samples.map((sample) => `    ${JSON.stringify(sample)}`).join(',\n');
    return `  ${JSON.stringify(rest).slice(0, -1)},"samples":[\n${lines}\n  ]}`;
  });
  return `${JSON.stringify(head).slice(0, -1)},"cases":[\n${written.join(',\n')}\n]}\n`;
}

/** What a consumer copies, by what it is for. The imports of these files are added to them. */
const GROUPS = {
  runtime: [
    'src/interop/recipe.ts',
    'src/interop/publication.ts',
    'src/interop/conformance.ts',
    'src/core/simulation/simulation.ts',
    'src/core/shapes/coverage.ts',
  ],
  package: ['src/persistence/publishedFiles.ts', 'src/export/publication.ts'],
} as const;

function withImports(entries: readonly string[], known: ReadonlySet<string>): string[] {
  const found = new Set<string>();
  const visit = (file: string) => {
    if (found.has(file) || known.has(file)) return;
    found.add(file);
    for (const [, from] of readFileSync(file, 'utf8').matchAll(/\bfrom '([^']+)'/g)) {
      if (!from!.startsWith('.')) throw new Error(`${file} depends on ${from}`);
      visit(`${posix.join(posix.dirname(file), from!)}.ts`);
    }
  };
  entries.forEach(visit);
  return [...found].sort();
}

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');

export const VECTORS: Readonly<Record<RecipeVersion, string>> = {
  1: 'interop/conformance/vectors.json',
  2: 'interop/v2/conformance/vectors.json',
};

/** Files to copy, with hashes. `sha256` of a group is that of its `<sha256>  <path>` lines. */
export function consumerFiles(): object {
  const describe = (paths: readonly string[]) => {
    const files = paths.map((path) => ({ path, sha256: sha256(readFileSync(path)) }));
    return { sha256: sha256(files.map((file) => `${file.sha256}  ${file.path}\n`).join('')), files };
  };
  const runtime = withImports(GROUPS.runtime, new Set());
  return {
    license: describe(['LICENSE']).files[0],
    runtime: describe(runtime),
    package: describe(withImports(GROUPS.package, new Set(runtime))),
    // Whoever copies this code reads both versions, so both must pass.
    conformance: describe([VECTORS[1], VECTORS[2]]).files,
  };
}

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

interface Fixture {
  readonly project: Project;
  readonly identity: PublicationIdentity;
  readonly date: string;
  readonly folder: string;
  readonly zip: string;
}

const fixture = (root: string, source: Project, identity: PublicationIdentity, date: string): Fixture => {
  const folder = `${root}/fixture/${identity.effectId}`;
  return { project: source, identity, date, folder, zip: `${folder}-r${identity.revision}-publication.zip` };
};
export const FIXTURES: Readonly<Record<RecipeVersion, Fixture>> = {
  1: fixture('interop', FIXTURE_PROJECT, FIXTURE_IDENTITY, FIXTURE_DATE),
  2: fixture('interop/v2', FIXTURE_V2_PROJECT, FIXTURE_V2_IDENTITY, FIXTURE_V2_DATE),
};

/** The package and its files. Compressed ones may differ between versions of zlib. */
export async function fixtureFiles(version: RecipeVersion): Promise<Map<string, Uint8Array>> {
  const { project: source, identity, date, folder, zip: path } = FIXTURES[version];
  const zip = await bytesOf(await packPublication(source, identity, date, version));
  const unpacked = await unpackPublication(zip);
  if (!unpacked.ok) throw new Error(JSON.stringify(unpacked.issues));
  return new Map([[path, zip], ...[...unpacked.files].map(([name, data]) => [`${folder}/${name}`, data] as const)]);
}

/** Path and content of everything in `interop/v2/`; `write` stores each file before the next step. */
export async function writeInterop(write: (path: string, data: string | Uint8Array) => void): Promise<void> {
  const { folder, zip } = FIXTURES[2];
  // A package that already holds this content stays as it is.
  const current = existsSync(zip) && (await unpackPublication(new Uint8Array(readFileSync(zip))));
  const files = await fixtureFiles(2);
  const same = current && current.ok && Buffer.from(files.get(`${folder}/publication.json`)!).equals(current.files.get('publication.json')!);
  if (!same) for (const [path, data] of files) write(path, data);
  write(VECTORS[2], conformanceText(2));
  write('interop/v2/consumer-files.json', `${JSON.stringify(consumerFiles(), null, 2)}\n`);
}
