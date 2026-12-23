import { expect, goToStep, openEditor, readEffect, test } from '../e2e/support';

/** The other browser tests run on the development server, which bundles differently. */
test('the production build starts and draws', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Chama arcana' }).click();
  await expect(page.getByTestId('project-name')).toHaveText('Chama arcana');
  await goToStep(page, 200);
  expect((await readEffect(page)).lit).toBeGreaterThan(5000);
});
