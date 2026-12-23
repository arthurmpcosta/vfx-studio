import { expect, goToStep, openEditor, test } from '../e2e/support';

test('captures', async ({ page }, info) => {
  await openEditor(page);
  const shot = (name: string) => page.screenshot({ path: `docs/evidence/${info.project.name}-${name}.png` });
  await page.getByRole('list', { name: 'Camadas' }).getByRole('button', { name: 'Filamentos' }).click();
  await goToStep(page, 240);
  await shot('plasma');
  if (info.project.name !== 'chrome') return;

  await page.getByRole('button', { name: 'Aumentar zoom' }).click();
  await page.getByRole('button', { name: 'Aumentar zoom' }).click();
  await page.getByRole('button', { name: 'Avançado' }).click();
  await shot('plasma-zoom-300-nearest');
  await page.getByRole('button', { name: 'Ajustar' }).click();
  await page.getByRole('button', { name: 'Básico' }).click();

  await page.getByRole('button', { name: /^Impacto/ }).click();
  await page.getByRole('list', { name: 'Camadas' }).getByRole('button', { name: 'Fagulhas' }).click();
  await goToStep(page, 14);
  await shot('impacto-117ms');
  await goToStep(page, 50);
  await shot('impacto-417ms');

  await page.getByLabel('Velocidade px/s').fill('150');
  await page.keyboard.press('Enter');
  await page.getByTestId('file-input').setInputFiles({
    name: 'invalido.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"schemaVersion": 1, "durationMs": -5}'),
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await shot('editado-e-arquivo-rejeitado');
});
