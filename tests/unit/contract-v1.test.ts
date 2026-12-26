import { beforeAll, describe, expect, it } from 'vitest';
import { Simulation, type SimulationInput } from '../../src/core/simulation/simulation';
import type { LayerSnapshot, Snapshot } from '../../src/core/simulation/snapshot';
import { packPublication } from '../../src/export/publication';
import { effectRecipe } from '../../src/export/recipe';
import { recipeImagePath, type RecipeResult } from '../../src/interop/recipe';
import { toSchemaV2 } from '../../src/model/migrate';
import { usedAssets, type Project } from '../../src/model/project';
import { bytesFromBase64 } from '../../src/persistence/base64';
import type { Bytes } from '../../src/persistence/bytes';
import { canonicalProject } from '../../src/persistence/projectJson';
import { PRESETS } from '../../src/presets/presets';
import { FIXTURE_V2_PROJECT } from '../fixtures/interop';
import { original } from '../fixtures/contractV1';

/*
 * The code consumers of version 1 already run, taken from the commit that fixed the
 * contract, against what the current Studio writes.
 */
type Result = { readonly ok: boolean; readonly issues?: readonly { path: string; message: string }[] };
let old: {
  readRecipe: (document: unknown, files: ReadonlyMap<string, Uint8Array>) => RecipeResult;
  Simulation: typeof Simulation;
  unpackPublication: (bytes: Bytes) => Promise<Result & { publication: any; project: unknown; effect: SimulationInput }>;
  readPublishedFiles: (files: ReadonlyMap<string, Bytes>) => Promise<Result>;
  openProject: (input: unknown) => Result & { project: unknown };
};

beforeAll(async () => {
  const [recipe, simulation, publication, files, migrate] = await Promise.all([
    original<Pick<typeof old, 'readRecipe'>>('interop/recipe.ts'),
    original<Pick<typeof old, 'Simulation'>>('core/simulation/simulation.ts'),
    original<Pick<typeof old, 'unpackPublication'>>('export/publication.ts'),
    original<Pick<typeof old, 'readPublishedFiles'>>('persistence/publishedFiles.ts'),
    original<Pick<typeof old, 'openProject'>>('model/migrate.ts'),
  ]);
  old = { ...recipe, ...simulation, ...publication, ...files, ...migrate };
}, 60_000);

const imagesOf = (source: Project) => new Map(usedAssets(source).map(({ id, data }) => [recipeImagePath(id), bytesFromBase64(data)]));
const written = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;
const identity = { effectId: 'efeito', consumer: 'exemplo', revision: 3, baseRevision: 2 };
const pack = async (source: Project, version: 1 | 2) =>
  new Uint8Array(await (await packPublication(source, identity, '2026-12-26T00:00:00.000Z', version)).arrayBuffer());

type Typed = Float32Array | Float64Array | Uint16Array | Uint32Array;
const same = (a: Typed, b: Typed, count: number) => {
  for (let i = 0; i < count; i++) if (!Object.is(a[i], b[i])) return false;
  return true;
};

/** First field of a layer whose value is not bit by bit the same, among those version 1 has. */
function difference(layer: LayerSnapshot, before: LayerSnapshot): string | null {
  for (const [name, value] of Object.entries(before)) {
    const now = (layer as unknown as Record<string, unknown>)[name];
    if (ArrayBuffer.isView(value)) {
      const { count } = before as unknown as { count: number };
      if (!same(now as Typed, value as unknown as Typed, count)) return name;
    } else if (name === 'trails' && value !== null) {
      const { count } = before as unknown as { count: number };
      const [trails, former] = [now, value] as [Record<string, Typed>, Record<string, Typed> & { points: number }];
      for (const field of ['x', 'y', 'width', 'alpha', 'color']) {
        if (!same(trails[field]!, former[field]!, count * former.points)) return `trails.${field}`;
      }
    } else if (JSON.stringify(now) !== JSON.stringify(value)) return name;
  }
  return null;
}

function compare(now: Snapshot, before: Snapshot): string | null {
  if (now.step !== before.step || now.layers.length !== before.layers.length) return 'step or layers';
  for (const [i, layer] of now.layers.entries()) {
    const found = difference(layer, before.layers[i]!);
    if (found) return `${layer.layerId}.${found}`;
  }
  return null;
}

describe('what the Studio writes in version 1, read by the original code', () => {
  it.each(PRESETS)('$name plays identically at every step', ({ project }) => {
    const read = old.readRecipe(written(effectRecipe(project, 1)), imagesOf(project));
    if (!read.ok) throw new Error(JSON.stringify(read.issues));
    const former = new old.Simulation(read.effect);
    const current = new Simulation(project);
    do expect(compare(current.snapshot(), former.snapshot()), `step ${current.stepIndex}`).toBeNull();
    while (former.step() && current.step());
    expect(current.atEnd).toBe(true);
  });

  it.each(PRESETS)('$name installs from its publication, source included', async ({ project }) => {
    const result = await old.unpackPublication(await pack(project, 1));
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.publication).toMatchObject({ formatVersion: 1, ...identity, source: { schemaVersion: 2 }, recipe: { formatVersion: 1 } });
    const older = toSchemaV2(canonicalProject(project));
    expect(result.project).toEqual(older.ok && older.document);
  });

  it('opens the source documents as its own', () => {
    for (const { project } of PRESETS) {
      const older = toSchemaV2(canonicalProject(project));
      expect(older.ok && old.openProject(older.document)).toMatchObject({ ok: true });
    }
  });
});

describe('what the Studio writes in version 2', () => {
  it('is refused by the original code for its version, never misread', async () => {
    const recipe = old.readRecipe(written(effectRecipe(FIXTURE_V2_PROJECT, 2)), imagesOf(FIXTURE_V2_PROJECT));
    expect(!recipe.ok && recipe.issues).toMatchObject([{ path: 'formatVersion', message: expect.stringContaining('não suportada') }]);
    const publication = await old.unpackPublication(await pack(FIXTURE_V2_PROJECT, 2));
    expect(publication.ok).toBe(false);
    expect(publication.issues).toMatchObject([{ path: 'publication.json#formatVersion' }]);
  });
});
