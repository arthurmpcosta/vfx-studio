import type { Page } from '@playwright/test';
import { goToStep, openEditor, openGroup, selectLayer, test } from '../e2e/support';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function openPreset(page: Page, name: string, step: number): Promise<void> {
  await openEditor(page);
  await button(page, name).click();
  await page.getByTestId('project-name').getByText(name).waitFor();
  await goToStep(page, step);
}

test('captures', async ({ page }, info) => {
  const shot = async (name: string) => {
    await page.mouse.move(0, 0); // no hover highlight
    await page.screenshot({ path: `docs/evidence/v0.1b/${info.project.name}-${name}.png` });
  };
  await openPreset(page, 'Reator de plasma', 200);
  await selectLayer(page, 'Arcos');
  await shot('reator-de-plasma');
  if (info.project.name !== 'chrome') return;

  await openPreset(page, 'Explosão energética', 30);
  await selectLayer(page, 'Estilhaços com rastro');
  await button(page, 'Avançado').click();
  await shot('explosao-energetica');

  await openPreset(page, 'Faíscas direcionais', 120);
  await selectLayer(page, 'Jato de faíscas');
  await button(page, 'Avançado').click();
  await openGroup(page, 'Rastro');
  await page.getByLabel('Dissipação 0–1').scrollIntoViewIfNeeded();
  await shot('faiscas-direcionais-rastro');

  await openPreset(page, 'Chama arcana', 200);
  await selectLayer(page, 'Chama');
  await page.getByRole('list', { name: 'Recursos' }).getByText('Chama em 8 frames').click();
  await page.getByLabel('Frames usados').first().scrollIntoViewIfNeeded();
  await shot('chama-arcana-frames');

  await openPreset(page, 'Reator de plasma', 200);
  await selectLayer(page, 'Arcos');
  await button(page, 'Fixar atual como B').click();
  await page.getByLabel('Velocidade px/s').fill('700');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Fechar aviso' }).click();
  await shot('comparacao-a');
  await button(page, 'B · referência').click();
  await goToStep(page, 200);
  await shot('comparacao-b');
});
