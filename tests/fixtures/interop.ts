import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { Simulation, type SimulationInput } from '../../src/core/simulation/simulation';
import { packPublication, unpackPublication } from '../../src/export/publication';
import { effectRecipe } from '../../src/export/recipe';
import {
  CONFORMANCE_FORMAT,
  CONFORMANCE_VERSION,
  openCase,
  simulationState,
  type ConformanceCase,
  type ConformanceDocument,
} from '../../src/interop/conformance';
import type { PublicationIdentity } from '../../src/interop/publication';
import { recipeImagePath } from '../../src/interop/recipe';
import { usedAssets, type Asset, type Project } from '../../src/model/project';
import { encodePng, type Rgba } from './png';
import { emitterLayer, haloLayer, line, project, SHEET_COLORS, sheetAsset, spriteLayer } from './projects';

/*
 * Contents of `interop/`, written by `npm run interop`. Everything here is original and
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

export function conformanceDocument(): ConformanceDocument {
  return {
    format: CONFORMANCE_FORMAT,
    formatVersion: CONFORMANCE_VERSION,
    tolerance: 1e-6,
    cases: CASES.map(({ name, covers, project: source, steps, seed = null }): ConformanceCase => {
      const recipe = effectRecipe(source);
      const images = Object.fromEntries(usedAssets(source).map(({ id, data }) => [recipeImagePath(id), data]));
      const simulation = new Simulation<SimulationInput>(openCase({ name, recipe, images, seed }));
      const samples = steps.map((seek) => {
        simulation.seek(seek);
        return { seek, state: simulationState(simulation) };
      });
      return { name, covers, recipe, images, seed, samples };
    }),
  };
}

/** One line per sample: small enough to store, and a change shows which states moved. */
export function conformanceText(): string {
  const { cases, ...head } = conformanceDocument();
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
    conformance: describe(['interop/conformance/vectors.json']).files[0],
  };
}

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

export const FIXTURE_FOLDER = `interop/fixture/${FIXTURE_IDENTITY.effectId}`;
export const FIXTURE_ZIP = `${FIXTURE_FOLDER}-r${FIXTURE_IDENTITY.revision}-publication.zip`;

/** The package and its files. Compressed ones may differ between versions of zlib. */
export async function fixtureFiles(): Promise<Map<string, Uint8Array>> {
  const zip = await bytesOf(await packPublication(FIXTURE_PROJECT, FIXTURE_IDENTITY, FIXTURE_DATE));
  const unpacked = await unpackPublication(zip);
  if (!unpacked.ok) throw new Error(JSON.stringify(unpacked.issues));
  return new Map([[FIXTURE_ZIP, zip], ...[...unpacked.files].map(([name, data]) => [`${FIXTURE_FOLDER}/${name}`, data] as const)]);
}

/** Path and content of everything in `interop/`; `write` stores each file before the next step. */
export async function writeInterop(write: (path: string, data: string | Uint8Array) => void): Promise<void> {
  // A package that already holds this content stays as it is.
  const current = existsSync(FIXTURE_ZIP) && (await unpackPublication(new Uint8Array(readFileSync(FIXTURE_ZIP))));
  const files = await fixtureFiles();
  const same = current && current.ok && Buffer.from(files.get(`${FIXTURE_FOLDER}/publication.json`)!).equals(current.files.get('publication.json')!);
  if (!same) for (const [path, data] of files) write(path, data);
  write('interop/conformance/vectors.json', conformanceText());
  write('interop/consumer-files.json', `${JSON.stringify(consumerFiles(), null, 2)}\n`);
}

