import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Page } from '@playwright/test';
import { readZip } from '../../src/persistence/zip';
import { chooseInLibrary, goToStep, openEditor, openGroup, openPreset, runExport, selectLayer, test } from '../e2e/support';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function openAt(page: Page, name: string, step: number): Promise<void> {
  await openEditor(page);
  await openPreset(page, name);
  await goToStep(page, step);
}

test('captures', async ({ page }, info) => {
  const shot = async (name: string) => {
    await page.mouse.move(0, 0); // no hover highlight
    await page.screenshot({ path: `docs/evidence/v0.2a/${info.project.name}-${name}.png` });
  };
  await openAt(page, 'Reator de plasma', 200);
  await selectLayer(page, 'Arcos');
  await shot('reator-de-plasma');
  if (info.project.name !== 'chrome') return;

  await openAt(page, 'Explosão energética', 30);
  await selectLayer(page, 'Estilhaços com rastro');
  await button(page, 'Avançado').click();
  await shot('explosao-energetica');

  await openAt(page, 'Faíscas direcionais', 120);
  await selectLayer(page, 'Jato de faíscas');
  await button(page, 'Avançado').click();
  await openGroup(page, 'Rastro');
  await page.getByLabel('Dissipação 0–1').scrollIntoViewIfNeeded();
  await shot('faiscas-direcionais-rastro');

  await openAt(page, 'Chama arcana', 200);
  await selectLayer(page, 'Chama');
  await page.getByRole('list', { name: 'Recursos' }).getByText('Chama em 8 frames').click();
  await page.getByLabel('Frames usados').first().scrollIntoViewIfNeeded();
  await shot('chama-arcana-frames');

  await openAt(page, 'Reator de plasma', 200);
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
    await page.screenshot({ path: `docs/evidence/v0.2a/chrome-${name}.png` });
  };
  await openAt(page, 'Chama arcana', 200);
  await button(page, 'Exportar…').click();
  await dialog(page).getByRole('button', { name: 'Spritesheet' }).click();
  await dialog(page).getByText('Avançado').click();
  await shot('exportar-spritesheet');
  await dialog(page).getByRole('button', { name: 'Fechar' }).click();

  // The same additive effect over a light background, drawn in the two ways.
  await openAt(page, 'Reator de plasma', 200);
  await button(page, 'Exportar…').click();
  await dialog(page).getByLabel('Ver sobre fundo').selectOption('light');
  await shot('exportar-aditivo-mistura-normal');
  await dialog(page).getByLabel('Ver com mistura aditiva').check();
  await shot('exportar-aditivo-mistura-aditiva');
});

/** The preview of the window plays on its own: wait for a representative moment of it. */
test('library', async ({ page }, info) => {
  const shot = async (name: string) => {
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `docs/evidence/v0.2a/${info.project.name}-${name}.png` });
  };
  await openEditor(page);
  await chooseInLibrary(page, 'Aura do despertar');
  await page.locator('.library-list').evaluate((element) => element.scrollTo(0, 0));
  await page.waitForTimeout(1700);
  await shot('biblioteca');
  if (info.project.name !== 'chrome') return;
  await page.getByLabel('Pesquisar presets').fill('gelo');
  await page.getByRole('button', { name: 'Estacas de gelo' }).click();
  await page.waitForTimeout(1000);
  await shot('biblioteca-pesquisa');
  await page.setViewportSize({ width: 1024, height: 680 });
  await page.waitForTimeout(300);
  await shot('biblioteca-janela-pequena');
  await page.setViewportSize({ width: 1440, height: 900 });

  await openAt(page, 'Impacto esmagador', 44);
  await selectLayer(page, 'Pedras');
  await shot('impacto-esmagador');
  await openAt(page, 'Bola de fogo', 120);
  await chooseInLibrary(page, 'Queda de raio');
  await button(page, 'Adicionar ao projeto').click();
  await goToStep(page, 24);
  await shot('adicionar-ao-projeto');
});

/** Writes examples/v0.2a with the files a user would get, unpacked so they can be browsed. */
test('exported examples', async ({ page }, info) => {
  test.skip(info.project.name !== 'chrome');
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
  const folder = 'examples/v0.2a';
  const unpack = async ({ name, bytes }: { name: string; bytes: Buffer }) => {
    for (const [path, data] of await readZip(new Uint8Array(bytes), { entries: 100, totalBytes: 1e8 })) {
      const target = join(folder, name.replace('.zip', ''), path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, data);
    }
  };
  const kind = (name: string) => dialog(page).getByRole('button', { name, exact: true }).click();
  const reduced = async (fps: string) => {
    await dialog(page).getByLabel('Quadros por segundo fps').fill(fps);
    await page.keyboard.press('Enter');
    await kind('0,5×');
    await dialog(page).getByLabel('Ampliação').selectOption('linear');
  };
  await mkdir(folder, { recursive: true });

  await openAt(page, 'Impacto esmagador', 44);
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Salvar').click()]);
  await writeFile(join(folder, download.suggestedFilename()), await readFile(await download.path()));

  await openAt(page, 'Estacas de gelo', 120);
  await button(page, 'Exportar…').click();
  await kind('Spritesheet');
  await reduced('10');
  await unpack(await runExport(page));

  await openAt(page, 'Onda de energia', 74);
  await button(page, 'Exportar…').click();
  await kind('Sequência');
  await reduced('12');
  await unpack(await runExport(page));

  await openAt(page, 'Vórtice de vento', 180);
  await button(page, 'Exportar…').click();
  const image = await runExport(page);
  await writeFile(join(folder, image.name), image.bytes);
});
