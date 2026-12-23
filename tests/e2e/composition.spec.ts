import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { emitterLayer, haloLayer, line, project, sheetAsset, sheetPng, spriteLayer } from '../fixtures/projects';
import {
  currentProject,
  expect,
  goToStep,
  openEditor,
  openGroup,
  openProject,
  openText,
  readEffect,
  rendererStats,
  selectLayer,
  test,
} from './support';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const layerNames = async (page: Page) => (await currentProject(page)).layers.map((layer) => layer.name);
const png = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/png', buffer });

/** Goes through the visible button, which decides what the chosen image is for. */
async function importPng(page: Page, trigger: string, name: string, buffer: Buffer): Promise<void> {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, trigger).click()]);
  await chooser.setFiles(png(name, buffer));
}

async function drag(page: Page, target: Locator, dx: number, at = 0.5): Promise<void> {
  const box = (await target.boundingBox())!;
  const [x, y] = [box.x + box.width * at, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 8 });
  await page.mouse.up();
}

test('builds, saves and reopens a composition from a blank project', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
  await openEditor(page);
  await button(page, 'Em branco').click();
  await button(page, '+ Halo').click();
  await importPng(page, '+ Sprite…', 'cores.png', sheetPng());
  await expect(page.getByRole('list', { name: 'Recursos' })).toContainText('cores');
  expect(await layerNames(page)).toHaveLength(3);
  const [emitter, halo] = (await currentProject(page)).layers;

  // Cut the sheet into four frames; the sprite follows.
  await page.getByRole('list', { name: 'Recursos' }).getByText('cores').click();
  await page.getByLabel('Colunas').fill('4');
  await page.keyboard.press('Enter');
  await page.getByLabel('Velocidade dos frames fps').fill('10');
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Escala ×' }).fill('5');
  await page.keyboard.press('Enter');
  const composed = await currentProject(page);
  expect(composed.assets[0]!.frames).toHaveLength(4);
  expect(composed.assets[0]!.data).toBe(sheetPng().toString('base64')); // original bytes
  expect(composed.layers[2]).toMatchObject({ type: 'sprite', name: 'cores', scaleX: 5, properties: { lastFrame: 3 } });
  expect(composed.layers.slice(0, 2)).toEqual([emitter, halo]); // the others are untouched

  // Each frame lasts 12 steps.
  const colours = [];
  for (const step of [6, 18, 30, 42, 54]) {
    await goToStep(page, step);
    colours.push((await readEffect(page)).centre);
  }
  expect(colours).toEqual([[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0], [255, 0, 0]]);

  const image = await readEffect(page);
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Salvar JSON').click()]);
  const text = await readFile(await download.path(), 'utf8');
  await button(page, 'Plasma').click();
  await openText(page, 'composicao.json', text);
  await expect(page.getByRole('list', { name: 'Recursos' })).toContainText('cores');
  expect(await currentProject(page)).toEqual(composed);
  await goToStep(page, 54);
  expect((await readEffect(page)).hash).toBe(image.hash);
});

test('hides, duplicates, reorders and removes layers, and undoes it all', async ({ page }) => {
  await openEditor(page);
  await button(page, 'Reator de plasma').click();
  await goToStep(page, 200);
  const original = await currentProject(page);
  const before = await readEffect(page);

  await button(page, 'Ocultar Núcleo').click();
  expect((await readEffect(page)).hash).not.toBe(before.hash);
  await button(page, 'Mostrar Núcleo').click();
  expect((await readEffect(page)).hash).toBe(before.hash);

  await selectLayer(page, 'Arcos');
  await button(page, 'Duplicar').click();
  await expect(page.getByLabel('Nome da camada')).toHaveValue('Arcos cópia');
  await button(page, 'Mover para baixo').click();
  await button(page, 'Mover para baixo').click();
  const names = await layerNames(page);
  expect(names.indexOf('Arcos cópia')).toBe(names.indexOf('Arcos') - 2);
  await button(page, 'Remover').click();
  expect(await layerNames(page)).toEqual(original.layers.map((layer) => layer.name));

  while (await button(page, 'Desfazer').isEnabled()) await button(page, 'Desfazer').click();
  expect(await currentProject(page)).toEqual(original);
  await expect(page.getByTestId('dirty')).toHaveText('Sem alterações pendentes');
  expect((await readEffect(page)).hash).toBe(before.hash);
});

test('edits curves, colour ramps and trails', async ({ page }) => {
  await openEditor(page);
  await openProject(page, project({ metadata: { name: 'Vida', author: '' } }));
  await goToStep(page, 60);
  await button(page, 'Avançado').click();
  const size = page.getByRole('group', { name: 'Tamanho px' });
  await size.getByRole('button', { name: 'Adicionar ponto' }).click();
  await size.getByLabel('Valor do ponto 2').fill('60');
  await page.keyboard.press('Enter');
  const curve = await readEffect(page);

  const colour = page.getByRole('group', { name: 'Cor', exact: true });
  await colour.getByRole('button', { name: 'Adicionar cor' }).click();
  await colour.getByLabel('Cor do ponto 2').fill('#00ff00');
  await colour.getByLabel('Interpolação').selectOption('hold');
  const ramp = await readEffect(page);
  expect(ramp.hash).not.toBe(curve.hash);
  const [layer] = (await currentProject(page)).layers;
  expect(layer!.properties).toMatchObject({
    sizeOverLife: { keys: [{ value: 10 }, { t: 0.5, value: 60 }, { value: 0 }] },
    colorOverLife: { interpolation: 'hold', keys: [{}, { t: 0.5, color: '#00ff00' }, {}] },
  });

  // A dragged point is one history entry.
  const point = size.locator('circle').nth(1);
  await point.scrollIntoViewIfNeeded();
  const box = (await point.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 30, { steps: 6 });
  await page.mouse.up();
  await expect(size.getByLabel('Valor do ponto 2')).not.toHaveValue('60');
  await button(page, 'Desfazer').click();
  await expect(size.getByLabel('Valor do ponto 2')).toHaveValue('60');

  await openGroup(page, 'Rastro');
  await page.getByLabel('Desenhar rastro').check();
  await page.getByLabel('Persistência ms').fill('300');
  await page.keyboard.press('Enter');
  const trail = await readEffect(page);
  expect(trail.hash).not.toBe(ramp.hash);
  await page.getByLabel('Desenhar rastro').uncheck();
  expect((await readEffect(page)).hash).toBe(ramp.hash);
});

test('a trail draws where its particle passed', async ({ page }) => {
  await openEditor(page);
  // One particle moving right at 100 px/s from the centre of a 128 px canvas.
  await openProject(page, project({
    metadata: { name: 'Rastro', author: '' },
    layers: [emitterLayer({
      emissionMode: 'burst', burstCount: 1, lifeMs: 2000, sizeOverLife: line(8, 8), opacityOverLife: line(1, 1),
      trailEnabled: true, trailMs: 200, trailFade: 1,
    })],
  }));
  await goToStep(page, 60); // at x = +50, with the trail starting at +30
  await readEffect(page);
  const red = await page.evaluate(() => {
    const { pixels, width, height } = window.__VFX_DEBUG__.renderer!.readPixels()!;
    return [15, 26, 34, 40, 48].map((dx) => pixels[((height >> 1) * width + (width >> 1) + dx) * 4]!);
  });
  expect(red[0]).toBe(7); // backdrop
  expect(red[1]).toBe(7);
  expect(red[2]).toBeGreaterThan(15);
  expect(red[3]).toBeGreaterThan(red[2]!);
  expect(red[4]).toBeGreaterThan(150);
});

test('drags layers on the timeline without disturbing the rest', async ({ page }) => {
  await openEditor(page);
  await openProject(page, project({
    metadata: { name: 'Tempo', author: '' },
    layers: [emitterLayer(), haloLayer({}, { startMs: 500 })],
  }));
  await goToStep(page, 100);
  const bar = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}: início`) });
  const track = (await page.locator('.track').first().boundingBox())!.width;
  const halo = async () => (await currentProject(page)).layers[1]!;

  await drag(page, bar('Halo'), track * 0.2); // 400 of 2,000 ms
  expect((await halo()).startMs).toBeGreaterThanOrEqual(890);
  expect((await halo()).startMs).toBeLessThanOrEqual(910);
  expect((await halo()).durationMs).toBe(1000);
  await button(page, 'Desfazer').click();
  expect(await halo()).toMatchObject({ startMs: 500, durationMs: 1000 });
  await expect(button(page, 'Desfazer')).toBeDisabled(); // the whole drag was one step

  // The same with another field focused and text not applied yet.
  await page.getByLabel('Raio final px').fill('44');
  await drag(page, bar('Halo'), track * 0.1);
  await button(page, 'Desfazer').click();
  expect(await halo()).toMatchObject({ startMs: 500, properties: { radiusEndPx: 44 } });

  await drag(page, bar('Halo'), -track * 0.1, 0.998); // right edge
  expect((await halo()).startMs).toBe(500);
  expect((await halo()).durationMs).toBeLessThan(820);
  await bar('Halo').focus();
  await page.keyboard.press('ArrowRight');
  expect((await halo()).startMs).toBe(510);
  await expect(bar('Halo')).toBeFocused();
  await expect(page.getByTestId('step')).toHaveText('passo 100 de 240');
  expect((await currentProject(page)).layers[0]).toEqual(emitterLayer());
});

test('scrubs with the pointer and the keyboard, then keeps playing', async ({ page }) => {
  await openEditor(page);
  const step = page.getByTestId('step');
  const number = async () => Number(/\d+/.exec((await step.textContent())!)![0]);
  const ruler = page.getByRole('slider', { name: 'Cursor da timeline' });
  const box = (await ruler.boundingBox())!;

  await page.mouse.move(box.x + box.width * 0.25, box.y + 10);
  await page.mouse.down();
  await expect(step).toHaveText('passo 180 de 720');
  await page.mouse.move(box.x + box.width * 0.75, box.y + 10, { steps: 5 });
  await expect(step).toHaveText('passo 540 de 720');
  const scrubbed = await readEffectWhileHeld(page);
  await page.mouse.up();
  await expect.poll(number).not.toBe(540); // it was playing before
  await goToStep(page, 540);
  expect((await readEffect(page)).hash).toBe(scrubbed);

  await ruler.focus();
  await page.keyboard.press('Home');
  await expect(step).toHaveText('passo 0 de 720');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(step).toHaveText('passo 11 de 720');
  await button(page, 'Voltar 1 passo').click();
  await expect(step).toHaveText('passo 10 de 720');
  await ruler.focus();
  await page.keyboard.press('End');
  await expect(step).toHaveText('passo 720 de 720');
});

/** Same pixels as `readEffect`, without touching the page's controls mid-drag. */
async function readEffectWhileHeld(page: Page): Promise<string> {
  await page.evaluate(() => {
    const select = [...document.querySelectorAll('select')].find((item) => item.value === 'checker')!;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(select, 'dark');
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return (await readEffect(page)).hash;
}

test('compares A and B at the same instant without changing either', async ({ page }) => {
  await openEditor(page);
  await selectLayer(page, 'Filamentos');
  await goToStep(page, 150);
  const b = await readEffect(page);
  const pinned = await currentProject(page);
  await button(page, 'Fixar atual como B').click();
  await page.getByLabel('Velocidade px/s').fill('500');
  await page.keyboard.press('Enter');
  const edited = await currentProject(page);
  const a = await readEffect(page);
  expect(a.hash).not.toBe(b.hash);

  await button(page, 'B · referência').click();
  await expect(page.getByTestId('preview-host')).toContainText('B · Plasma');
  expect((await readEffect(page)).hash).toBe(b.hash);
  await expect(page.getByTestId('step')).toHaveText('passo 150 de 720');
  expect(await currentProject(page)).toEqual(edited);
  await page.getByTestId('preview-host').click();
  await page.keyboard.press('b');
  expect((await readEffect(page)).hash).toBe(a.hash);

  // With another seed in A, "same seed" isolates the effect of the settings.
  await button(page, 'Projeto').click();
  await page.getByLabel('Seed', { exact: true }).fill('4242');
  await page.keyboard.press('Enter');
  await button(page, 'B · referência').click();
  expect((await readEffect(page)).hash).not.toBe(b.hash);
  await page.getByLabel('Mesma seed').uncheck();
  expect((await readEffect(page)).hash).toBe(b.hash);
  const reference = await page.evaluate(() => window.__VFX_DEBUG__.store.getState().reference!.project);
  expect(reference).toEqual(pinned);

  // Any edit returns to A, so nobody edits while looking at something else.
  await page.getByLabel('Autoria').fill('Teste');
  await page.keyboard.press('Enter');
  await expect(button(page, 'A · atual')).toHaveAttribute('aria-pressed', 'true');
});

test('opens another file as B, keeping the instant past its end', async ({ page }) => {
  await openEditor(page);
  await goToStep(page, 400);
  const a = await readEffect(page);
  await page.getByTestId('reference-input').setInputFiles({
    name: 'b.json', mimeType: 'application/json', buffer: await readFile('tests/fixtures/v0.1a/impacto.vfx.json'),
  });
  await expect(page.getByTestId('preview-host')).toContainText('B · Impacto');
  await expect(page.getByTestId('project-name')).toHaveText('Plasma');
  await button(page, 'A · atual').click();
  await expect(page.getByTestId('step')).toHaveText('passo 400 de 720');
  expect((await readEffect(page)).hash).toBe(a.hash);
  await button(page, 'Remover referência B').click();
  await expect(button(page, 'Fixar atual como B')).toBeVisible();
});

test('opens V0.1A files and says they were converted', async ({ page }) => {
  await openEditor(page);
  await openText(page, 'antigo.vfx.json', await readFile('tests/fixtures/v0.1a/impacto.vfx.json', 'utf8'));
  await expect(page.getByTestId('project-name')).toHaveText('Impacto');
  await expect(page.getByRole('status').filter({ hasText: 'antigo.vfx.json é da V0.1A' })).toBeVisible();
  await expect(page.getByTestId('dirty')).toHaveText('Sem alterações pendentes');
  expect((await currentProject(page)).schemaVersion).toBe(2);
  await goToStep(page, 14);
  const migrated = await readEffect(page);
  await button(page, 'Impacto').click();
  await goToStep(page, 14);
  expect((await readEffect(page)).hash).toBe(migrated.hash);
});

test('refuses files that are not usable images', async ({ page }) => {
  await openEditor(page);
  const before = await currentProject(page);
  const alert = page.getByRole('alert');
  await importPng(page, 'Importar PNG…', 'texto.png', Buffer.from('não é imagem'));
  await expect(alert).toContainText('o arquivo não é um PNG');
  const truncated = sheetPng().subarray(0, 48);
  await importPng(page, 'Importar PNG…', 'cortado.png', truncated);
  await expect(alert).toContainText('cortado.png não foi importado');

  // Valid JSON, valid header, damaged pixels: the whole project is refused.
  const damaged = sheetPng();
  damaged.fill(0, 45, damaged.length - 16);
  const broken = project({ assets: [sheetAsset({ data: damaged.toString('base64') })], layers: [spriteLayer()] });
  await openText(page, 'danificado.json', JSON.stringify(broken));
  await expect(alert).toContainText('danificado.json não foi aberto');
  await expect(alert).toContainText('Folha de teste');
  expect(await currentProject(page)).toEqual(before);
  await expect(page.getByTestId('dirty')).toHaveText('Sem alterações pendentes');
});

test('keeps an image in use and removes it when free', async ({ page }) => {
  await openEditor(page);
  await openProject(page, project({
    metadata: { name: 'Uso', author: '' }, assets: [sheetAsset()], layers: [emitterLayer(), spriteLayer()],
  }));
  await page.getByRole('list', { name: 'Recursos' }).getByText('Folha de teste').click();
  await button(page, 'Remover recurso').click();
  await expect(page.getByRole('alert')).toContainText('em uso por “Sprite”');
  await selectLayer(page, 'Sprite');
  await button(page, 'Remover').click();
  await button(page, 'Remover recurso').click();
  expect((await currentProject(page)).assets).toEqual([]);
  await button(page, 'Desfazer').click();
  await button(page, 'Desfazer').click();
  await goToStep(page, 6);
  expect((await currentProject(page)).assets).toHaveLength(1);
  expect((await rendererStats(page)).assetTextures).toBe(1);
});

test('magnifies sprites with hard or smooth pixels, by asset', async ({ page }) => {
  await openEditor(page);
  /** Distinct colours along the enlarged sprite: four flat ones, or a blend of them. */
  const colours = async (filter: 'nearest' | 'linear') => {
    await openProject(page, project({
      metadata: { name: `Filtro ${filter}`, author: '' },
      assets: [sheetAsset({ filter, frames: [{ x: 0, y: 0, width: 32, height: 8 }] })],
      layers: [spriteLayer({ lastFrame: 0 }, { scaleX: 3, scaleY: 3 })],
    }));
    await goToStep(page, 6);
    await readEffect(page);
    return page.evaluate(() => {
      const { pixels, width, height } = window.__VFX_DEBUG__.renderer!.readPixels()!;
      const row = (height >> 1) * width;
      const seen = new Set<string>();
      for (let x = 20; x < 108; x++) seen.add(pixels.slice((row + x) * 4, (row + x) * 4 + 3).join());
      return seen.size;
    });
  };
  expect(await colours('nearest')).toBe(4);
  expect(await colours('linear')).toBeGreaterThan(8);
});

test('images do not accumulate on the GPU and survive a lost context', async ({ page, problems }) => {
  await openEditor(page);
  const visit = async () => {
    for (const name of ['Chama arcana', 'Explosão energética', 'Reator de plasma', 'Chama arcana']) {
      await button(page, name).click();
      await expect(page.getByTestId('project-name')).toHaveText(name);
      await goToStep(page, 100);
    }
    return rendererStats(page);
  };
  const first = await visit();
  expect(first.assetTextures).toBe(2);
  for (let i = 0; i < 4; i++) await visit();
  expect(await visit()).toEqual(first);

  const before = await readEffect(page);
  await page.evaluate(() => {
    const extension = document.querySelector('canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    extension.loseContext();
    setTimeout(() => extension.restoreContext(), 300);
  });
  await expect(page.getByRole('alert')).toContainText('interrompeu o WebGL');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await goToStep(page, 100);
  expect((await readEffect(page)).hash).toBe(before.hash);
  problems.length = 0; // browsers log the deliberate context loss
});
