import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Page } from '@playwright/test';
import { readZip } from '../../src/persistence/zip';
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
    await page.screenshot({ path: `docs/evidence/v0.1c/${info.project.name}-${name}.png` });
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

const dialog = (page: Page) => page.getByRole('dialog');

test('export dialog', async ({ page }, info) => {
  test.skip(info.project.name !== 'chrome');
  const shot = async (name: string) => {
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `docs/evidence/v0.1c/chrome-${name}.png` });
  };
  await openPreset(page, 'Chama arcana', 200);
  await button(page, 'Exportar…').click();
  await dialog(page).getByRole('button', { name: 'Spritesheet' }).click();
  await dialog(page).getByText('Avançado').click();
  await shot('exportar-spritesheet');
  await dialog(page).getByRole('button', { name: 'Fechar' }).click();

  // The same additive effect over a light background, drawn in the two ways.
  await openPreset(page, 'Reator de plasma', 200);
  await button(page, 'Exportar…').click();
  await dialog(page).getByLabel('Ver sobre fundo').selectOption('light');
  await shot('exportar-aditivo-mistura-normal');
  await dialog(page).getByLabel('Ver com mistura aditiva').check();
  await shot('exportar-aditivo-mistura-aditiva');
});

/** Writes examples/v0.1c with the files a user would get, unpacked so they can be browsed. */
test('exported examples', async ({ page }, info) => {
  test.skip(info.project.name !== 'chrome');
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
  const folder = 'examples/v0.1c';
  const receive = async (action: () => Promise<void>) => {
    const [download] = await Promise.all([page.waitForEvent('download'), action()]);
    return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
  };
  const unpack = async ({ name, bytes }: { name: string; bytes: Buffer }) => {
    for (const [path, data] of await readZip(new Uint8Array(bytes), { entries: 100, totalBytes: 1e8 })) {
      const target = join(folder, name.replace('.zip', ''), path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, data);
    }
  };
  const run = () => receive(() => dialog(page).getByRole('button', { name: 'Exportar', exact: true }).click());
  const kind = (name: string) => dialog(page).getByRole('button', { name, exact: true }).click();
  const fill = async (label: string, value: string) => {
    await dialog(page).getByLabel(label).fill(value);
    await page.keyboard.press('Enter');
  };
  await mkdir(folder, { recursive: true });

  await openPreset(page, 'Chama arcana', 200);
  const project = await receive(() => button(page, 'Salvar').click());
  await writeFile(join(folder, project.name), project.bytes);
  await button(page, 'Exportar…').click();
  await kind('Receita');
  await unpack(await run());
  await kind('Spritesheet');
  await fill('Quadros por segundo fps', '8');
  await kind('0,5×');
  await dialog(page).getByLabel('Ampliação').selectOption('linear');
  await unpack(await run());

  await openPreset(page, 'Impacto', 14);
  await button(page, 'Exportar…').click();
  await kind('Sequência');
  await kind('0,5×');
  await fill('Quadros por segundo fps', '12');
  await dialog(page).getByLabel('Ampliação').selectOption('linear');
  await dialog(page).getByText('Avançado').click();
  await fill('Fim do intervalo ms', '1000');
  await unpack(await run());

  await openPreset(page, 'Reator de plasma', 200);
  await button(page, 'Exportar…').click();
  const image = await run();
  await writeFile(join(folder, image.name), image.bytes);
});
