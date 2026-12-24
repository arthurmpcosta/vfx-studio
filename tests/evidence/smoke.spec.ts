import { expect, goToStep, openEditor, openPreset, readEffect, test } from '../e2e/support';

/** The other browser tests run on the development server, which bundles differently. */
test('the production build starts and draws', async ({ page }) => {
  await openEditor(page);
  await openPreset(page, 'Chama arcana');
  await goToStep(page, 200);
  expect((await readEffect(page)).lit).toBeGreaterThan(5000);
});
