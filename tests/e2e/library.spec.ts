import type { Page } from '@playwright/test';
import { LIMITS } from '../../src/model/project';
import { CATEGORIES, CATEGORY_LABELS } from '../../src/presets/catalog';
import { STARTER_LIBRARY } from '../../src/presets/library/index';
import { PRESETS } from '../../src/presets/presets';
import { decodePng } from '../fixtures/png';
import { emitterLayer, project } from '../fixtures/projects';
import {
  chooseInLibrary,
  currentProject,
  difference,
  expect,
  goToStep,
  openEditor,
  openPreset,
  openProject,
  previewPixels,
  readEffect,
  runExport,
  selectLayer,
  test,
} from './support';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const cards = (page: Page) => page.locator('.library-card');
const search = (page: Page) => page.getByLabel('Pesquisar presets');
const preview = (page: Page) => page.getByTestId('library-preview');
const library = (page: Page) => page.getByRole('dialog', { name: 'Biblioteca de presets' });

test('shows, searches and filters the library with static thumbnails', async ({ page }) => {
  await openEditor(page);
  await button(page, 'Biblioteca…').click();
  await expect(cards(page)).toHaveCount(PRESETS.length);
  await expect(search(page)).toBeFocused();
  // Every thumbnail exists and is a picture; none of the cards is a live canvas.
  for (const card of await cards(page).all()) {
    await card.scrollIntoViewIfNeeded();
    await expect.poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(320);
  }
  await expect(cards(page).locator('canvas')).toHaveCount(0);
  await expect(preview(page).locator('canvas')).toHaveCount(1);

  await search(page).fill('ciclone');
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByTestId('library-name')).toContainText('Cyclone');
  await search(page).fill('FRAGMENTOS');
  await expect(cards(page)).toHaveCount(2);
  await search(page).fill('nada disso');
  await expect(page.getByText('Nenhum preset encontrado para “nada disso”.')).toBeVisible();
  await expect(button(page, 'Abrir preset')).toBeDisabled();
  await button(page, 'Limpar pesquisa').click();
  await expect(cards(page)).toHaveCount(PRESETS.length);

  // The preview follows the size of the window.
  await page.setViewportSize({ width: 1024, height: 680 });
  const fits = () =>
    preview(page).evaluate((host) => host.clientHeight - host.querySelector('canvas')!.getBoundingClientRect().height);
  await expect.poll(fits).toBe(0);

  await button(page, 'Elementos').click();
  await expect(cards(page)).toHaveCount(10);
  await expect(page.getByRole('group', { name: 'Gelo' }).locator('.library-card')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(library(page)).toHaveCount(0);
  await expect(page.getByTestId('project-name')).toHaveText('Plasma');
});

test('works with the keyboard alone', async ({ page }) => {
  await openEditor(page);
  await button(page, 'Biblioteca…').focus();
  await page.keyboard.press('Enter');
  await expect(search(page)).toBeFocused();
  await page.keyboard.type('gelo estacas');
  await expect(cards(page)).toHaveCount(1);
  for (let i = 0; i < 40; i++) {
    if (await button(page, 'Abrir preset').evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('project-name')).toHaveText('Estacas de gelo');
  await expect(library(page)).toHaveCount(0);
});

test('asks before discarding, and returns to the library when the answer is no', async ({ page }) => {
  await openEditor(page);
  await page.getByLabel('Nome da camada').fill('Minha aura');
  await page.keyboard.press('Enter');
  const mine = await currentProject(page);
  await button(page, 'Biblioteca…').click();
  await search(page).fill('raio');
  await cards(page).filter({ hasText: 'Queda de raio' }).click();
  await button(page, 'Abrir preset').click();
  const question = page.getByRole('dialog', { name: 'Descartar alterações não salvas?' });
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(question).toHaveCount(0);
  await expect(search(page)).toHaveValue('raio');
  await expect(page.getByTestId('library-name')).toContainText('Queda de raio');
  expect(await currentProject(page)).toEqual(mine);

  await button(page, 'Abrir preset').click();
  await question.getByRole('button', { name: 'Descartar e abrir' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('project-name')).toHaveText('Queda de raio');
  await expect(page.getByTestId('dirty')).toHaveText('Sem alterações pendentes');
});

test('opens independent copies', async ({ page }) => {
  await openEditor(page);
  await openPreset(page, 'Impacto leve');
  const first = await currentProject(page);
  await page.getByLabel('Nome da camada').fill('Alterada');
  await page.keyboard.press('Enter');
  await chooseInLibrary(page, 'Impacto leve');
  await button(page, 'Abrir preset').click();
  await button(page, 'Descartar e abrir').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const second = await currentProject(page);
  expect(second.projectId).not.toBe(first.projectId);
  expect({ ...second, projectId: '' }).toEqual({ ...first, projectId: '' });
});

test('adds a preset to the open project as one undoable edit', async ({ page }) => {
  await openEditor(page);
  await openPreset(page, 'Corte rápido');
  const before = await currentProject(page);
  await chooseInLibrary(page, 'Faíscas de metal');
  await button(page, 'Adicionar ao projeto').click();
  await expect(library(page)).toHaveCount(0);
  const notice = page.getByRole('status').filter({ hasText: 'foi somado ao projeto' });
  await expect(notice).toContainText('5 camadas');
  await expect(notice).toContainText('A duração do projeto passou para 1,15 s.');
  const after = await currentProject(page);
  expect(after.layers.slice(0, before.layers.length)).toEqual(before.layers);
  expect(after.layers).toHaveLength(before.layers.length + 5);
  expect(new Set(after.layers.map((layer) => layer.id)).size).toBe(after.layers.length);
  expect(new Set(after.assets.map((asset) => asset.data)).size).toBe(after.assets.length);
  await goToStep(page, 24);
  expect((await readEffect(page)).lit).toBeGreaterThan(2000);

  await button(page, 'Desfazer').click();
  expect(await currentProject(page)).toEqual(before);
  await expect(page.getByTestId('dirty')).toHaveText('Sem alterações pendentes');
  await button(page, 'Refazer').click();
  expect(await currentProject(page)).toEqual(after);
});

test('warns when the added preset is larger than the canvas', async ({ page }) => {
  await openEditor(page);
  await openPreset(page, 'Corte rápido');
  await chooseInLibrary(page, 'Impacto esmagador');
  await button(page, 'Adicionar ao projeto').click();
  await expect(page.getByRole('status').filter({ hasText: 'foi somado ao projeto' })).toContainText('704 × 512 px');
});

test('refuses to add beyond the limits and says why, without changing the project', async ({ page }) => {
  await openEditor(page);
  const layers = Array.from({ length: LIMITS.layers - 2 }, (_, i) => emitterLayer({ maxParticles: 10 }, { id: `c${i}`, name: `C${i}` }));
  await openProject(page, project({ metadata: { name: 'Cheio', author: '' }, layers }));
  const before = await currentProject(page);
  await chooseInLibrary(page, 'Impacto leve');
  await button(page, 'Adicionar ao projeto').click();
  await expect(library(page).getByRole('alert')).toContainText('o projeto ficaria com 130 camadas, e o limite é 128');
  expect(await currentProject(page)).toEqual(before);
  await button(page, 'Fechar').click();
  await expect(button(page, 'Desfazer')).toBeDisabled();
});

test('plays one preview at a time, pauses the editor and releases everything', async ({ page }) => {
  await page.addInitScript(() => {
    const live = { contexts: [] as WebGLRenderingContext[], bitmaps: 0 };
    Object.assign(window, { live });
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      const context = Reflect.apply(getContext, this, args);
      if (String(args[0]).startsWith('webgl') && context && !live.contexts.includes(context)) live.contexts.push(context);
      return context;
    } as typeof getContext;
    const create = window.createImageBitmap;
    window.createImageBitmap = (async (...args: Parameters<typeof create>) => {
      live.bitmaps++;
      return create(...args);
    }) as typeof create;
    const { close } = ImageBitmap.prototype;
    ImageBitmap.prototype.close = function () {
      live.bitmaps--;
      close.call(this);
    };
  });
  const counts = () =>
    page.evaluate(() => {
      const { live } = window as unknown as { live: { contexts: WebGLRenderingContext[]; bitmaps: number } };
      return { contexts: live.contexts.filter((gl) => !gl.isContextLost()).length, bitmaps: live.bitmaps };
    });
  await openEditor(page);
  const playing = () => page.evaluate(() => window.__VFX_DEBUG__.playback.getState().playing);
  expect(await playing()).toBe(true);
  const before = await counts();

  for (let round = 0; round < 3; round++) {
    await button(page, 'Biblioteca…').click();
    await expect(library(page)).toBeVisible();
    expect(await playing()).toBe(false);
    for (const name of ['Ciclone', 'Feixe supremo', 'Pilar infernal']) {
      await cards(page).filter({ has: page.getByText(name, { exact: true }) }).click();
      const { id } = PRESETS.find((preset) => preset.name === name)!;
      await expect(preview(page)).toHaveAttribute('data-shown', id);
      await expect(preview(page).locator('canvas')).toHaveCount(1);
      expect((await counts()).contexts).toBe(before.contexts + 1);
    }
    // Skipping through entries before their images are ready leaves nothing behind.
    await cards(page).evaluateAll(async (elements) => {
      for (const element of elements.slice(0, 12)) {
        (element as HTMLElement).click();
        await new Promise((done) => setTimeout(done, 1));
      }
    });
    await button(page, 'Fechar').click();
    await expect.poll(counts).toEqual(before);
    expect(await playing()).toBe(true);
  }
});

test('respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openEditor(page);
  await button(page, 'Biblioteca…').click();
  await expect(preview(page)).toHaveAttribute('data-shown', 'corte-rapido');
  await library(page).getByRole('button', { name: 'Reproduzir' }).click();
  await expect(library(page).getByRole('button', { name: 'Pausar' })).toBeVisible();
});

test('without WebGL the library still explains, shows and opens the presets', async ({ page, problems }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.includes('webgl') ? null : Reflect.apply(original, this, [type, ...rest]);
    } as typeof original;
  });
  await page.goto('/');
  await chooseInLibrary(page, 'Ricochete');
  await expect(library(page).getByText('O preview animado precisa de WebGL')).toBeVisible();
  await expect(preview(page).locator('img')).toBeVisible();
  await button(page, 'Abrir preset').click();
  await expect(page.getByTestId('project-name')).toHaveText('Ricochete');
  problems.length = 0; // the failure to start WebGL is logged on purpose
});

/** What every entry must do, whatever it looks like. */
for (const category of CATEGORIES.filter((id) => id !== 'base')) {
  test(`every preset of ${CATEGORY_LABELS[category]} opens, draws, stays inside the canvas and ends`, async ({ page }) => {
    test.setTimeout(90_000);
    await openEditor(page);
    for (const preset of STARTER_LIBRARY.filter((entry) => entry.category === category)) {
      await openPreset(page, preset.name);
      await page.getByLabel('Fundo').selectOption('dark');
      const result = await page.evaluate(async () => {
        const { playback, renderer } = window.__VFX_DEBUG__;
        const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        playback.pause();
        playback.reset();
        const { durationSteps } = playback.getState();
        const backdrop = [7, 9, 12];
        let [border, brightest, discarded, last] = [0, 0, 0, 0];
        const stride = Math.max(4, Math.floor(durationSteps / 24));
        for (let step = stride; ; step = Math.min(durationSteps, step + stride)) {
          playback.seekTo(step);
          await frame();
          const { pixels, width, height } = renderer!.readPixels()!;
          const over = (x: number, y: number) =>
            Math.max(...backdrop.map((base, c) => pixels[(y * width + x) * 4 + c]! - base));
          for (let x = 0; x < width; x++) border = Math.max(border, over(x, 0), over(x, height - 1));
          for (let y = 0; y < height; y++) border = Math.max(border, over(0, y), over(width - 1, y));
          last = 0;
          for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! + pixels[i + 1]! + pixels[i + 2]! > 80) last++;
          brightest = Math.max(brightest, last);
          discarded = Math.max(discarded, playback.getState().discarded);
          if (step === durationSteps) break;
        }
        return { border, brightest, discarded, last };
      });
      expect(result.brightest, `${preset.name} draws`).toBeGreaterThan(1500);
      expect(result.border, `${preset.name} at the edge of the canvas, 0–255`).toBeLessThanOrEqual(16);
      expect(result.last, `${preset.name} ends empty`).toBe(0);
      expect(result.discarded, `${preset.name} discards particles`).toBe(0);
    }
  });
}

const SAMPLES = [
  { name: 'Feixe de energia', layer: 'Núcleo luminoso', blend: 'add', warning: 'só tem camadas aditivas' },
  { name: 'Vórtice de vento', layer: 'Folhas', blend: 'normal', warning: null },
  { name: 'Pilar infernal', layer: 'Fumaça preta', blend: 'normal', warning: 'combina camadas normais e aditivas' },
] as const;

for (const { name, layer, blend, warning } of SAMPLES) {
  test(`${name}: edits, saves, reopens and exports`, async ({ page }, info) => {
    await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
    await openEditor(page);
    await openPreset(page, name);
    await selectLayer(page, layer);
    await page.getByLabel('Nome da camada').fill('Camada editada');
    await page.keyboard.press('Enter');
    await goToStep(page, 110);
    const image = await readEffect(page);
    const saved = await currentProject(page);
    const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Salvar').click()]);
    expect(download.suggestedFilename()).toMatch(/\.vfxproj$/);
    const path = await download.path();
    await openPreset(page, 'Impacto leve');
    await page.getByTestId('file-input').setInputFiles(path);
    await expect(page.getByTestId('project-name')).toHaveText(name);
    expect(await currentProject(page)).toEqual(saved);
    await goToStep(page, 110);
    expect((await readEffect(page)).hash).toBe(image.hash);

    const shown = await previewPixels(page, 'dark');
    await page.getByRole('button', { name: 'Exportar…' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Quadro atual' }).click();
    for (const text of ['só tem camadas aditivas', 'combina camadas normais e aditivas']) {
      await expect(dialog.getByText(text)).toHaveCount(text === warning ? 1 : 0);
    }
    const largest = difference(decodePng((await runExport(page)).bytes), blend, 'dark', shown);
    info.annotations.push({ type: 'largest difference over dark, 0–255', description: `${name}: ${largest}` });
    // Mixed effects only come close, which is what the warning says.
    if (name !== 'Pilar infernal') expect(largest).toBeLessThanOrEqual(4);
  });
}
