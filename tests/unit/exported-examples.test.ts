import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { framesMetadata } from '../../src/export/metadata';
import { effectRecipe } from '../../src/export/recipe';
import { unpackProject } from '../../src/persistence/projectPackage';
import { PRESETS } from '../../src/presets/presets';
import { decodePng } from '../fixtures/png';

const folder = 'examples/v0.1c';
const json = (path: string) => JSON.parse(readFileSync(`${folder}/${path}`, 'utf8'));
const chama = PRESETS.find((preset) => preset.name === 'Chama arcana')!.project;

/** The editor gives an opened preset an identifier of its own. */
it('the example package opens as the preset it came from', async () => {
  const result = await unpackProject(new Uint8Array(readFileSync(`${folder}/chama-arcana.vfxproj`)));
  expect(result).toEqual({ ok: true, project: { ...chama, projectId: expect.any(String) }, migratedFrom: 2 });
});

it('the example recipe is what the current code writes', () => {
  const recipe = json('chama-arcana-recipe/recipe.json');
  expect(effectRecipe({ ...chama, projectId: recipe.effect.id }, 1)).toEqual(recipe);
});

it.each(['chama-arcana-spritesheet/chama-arcana', 'impacto-frames/impacto'])('%s matches its images', (path) => {
  const metadata = json(`${path}.json`);
  expect(Object.keys(metadata)).toEqual(Object.keys(framesMetadata({
    project: chama, settings: {}, frame: {}, samples: [], layout: null, files: [],
  } as unknown as Parameters<typeof framesMetadata>[0])));
  for (const { file, width, height } of metadata.images) {
    const image = decodePng(readFileSync(`${folder}/${path.split('/')[0]}/${file}`));
    expect([image.width, image.height]).toEqual([width, height]);
  }
  for (const { image, x, y, width, height } of metadata.frames) {
    expect(x + width).toBeLessThanOrEqual(metadata.images[image].width);
    expect(y + height).toBeLessThanOrEqual(metadata.images[image].height);
  }
});
