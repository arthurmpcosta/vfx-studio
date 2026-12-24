import { readFileSync } from 'node:fs';
import { expect, openEditor, test } from './support';

test('the conformance vectors written by Node hold in the browser', async ({ page }) => {
  await openEditor(page);
  const document = JSON.parse(readFileSync('interop/conformance/vectors.json', 'utf8'));
  const differences = await page.evaluate(async ([path, vectors]) => {
    const { checkConformance } = await import(path as string);
    return checkConformance(vectors) as string[];
  }, ['/src/interop/conformance.ts', document] as const);
  expect(differences).toEqual([]);
});

test('the published fixture is accepted by the browser', async ({ page }) => {
  await openEditor(page);
  const bytes = [...readFileSync('interop/fixture/dispersao-leve-r1-publication.zip')];
  const result = await page.evaluate(async ([path, data]) => {
    const { unpackPublication } = await import(path as string);
    const read = await unpackPublication(new Uint8Array(data as number[]));
    return read.ok ? read.publication.effectId : read.issues;
  }, ['/src/export/publication.ts', bytes] as const);
  expect(result).toBe('dispersao-leve');
});
