import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { Simulation } from '../../src/core/simulation/simulation';
import type { Project } from '../../src/model/project';
import { readZip } from '../../src/persistence/zip';
import { PRESETS } from '../../src/presets/presets';
import { emitterLayer, fade, haloLayer, line, project, sheetAsset, spriteLayer } from '../fixtures/projects';
import { decodePng, type DecodedPng } from '../fixtures/png';
import { currentProject, expect, goToStep, openEditor, openProject, test } from './support';

const dialog = (page: Page) => page.getByRole('dialog');
const button = (page: Page, name: string) => dialog(page).getByRole('button', { name, exact: true });

async function openExport(page: Page, kind: string): Promise<void> {
  await page.getByRole('button', { name: 'Exportar…' }).click();
  await button(page, kind).click();
}

async function openAdvanced(page: Page): Promise<void> {
  await dialog(page).getByText('Avançado').click();
}

async function fill(page: Page, label: string, value: string): Promise<void> {
  await dialog(page).getByLabel(label, { exact: true }).fill(value);
  await page.keyboard.press('Enter');
}

async function runExport(page: Page): Promise<{ name: string; bytes: Buffer }> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await button(page, 'Exportar').click();
      // Long exports outlive the click: the browser then needs another one to save.
      const save = dialog(page).getByRole('button', { name: /Salvar arquivo/ });
      const done = dialog(page).getByText(/^Download de/);
      await expect(save.or(done)).toBeVisible();
      if (await save.isVisible()) await save.click();
    })(),
  ]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

async function unzip(bytes: Buffer) {
  const files = await readZip(new Uint8Array(bytes), { entries: 5000, totalBytes: 1e9 });
  const json = [...files.keys()].find((name) => name.endsWith('.json'))!;
  return { files, metadata: JSON.parse(new TextDecoder().decode(files.get(json))) };
}

/** What the preview shows, read back from the GPU, over one of its plain backdrops. */
async function previewPixels(page: Page, background: 'dark' | 'light'): Promise<Buffer> {
  await page.getByLabel('Preview', { exact: true }).getByLabel('Fundo').selectOption(background);
  const pixels = await page.evaluate(async () => {
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const { pixels: bytes } = window.__VFX_DEBUG__.renderer!.readPixels()!;
    let text = ''; // base64: a list of a million numbers would take seconds to arrive
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  });
  return Buffer.from(pixels, 'base64');
}

const BACKDROPS = { dark: [0x07, 0x09, 0x0c], light: [0xd9, 0xdd, 0xe2] } as const;

/** Largest difference per channel after drawing the image over a backdrop, as an engine would. */
function difference(image: DecodedPng, blend: 'normal' | 'add', background: 'dark' | 'light', shown: Buffer): number {
  let largest = 0;
  for (let i = 0; i < image.rgba.length; i += 4) {
    const alpha = image.rgba[i + 3]! / 255;
    for (let c = 0; c < 3; c++) {
      const base = BACKDROPS[background][c]! * (blend === 'add' ? 1 : 1 - alpha);
      const result = Math.min(255, image.rgba[i + c]! * alpha + base);
      largest = Math.max(largest, Math.abs(result - shown[i + c]!));
    }
  }
  return Math.round(largest);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
});

const effect = (overrides: Partial<Project> = {}): Project =>
  project({
    durationMs: 500,
    canvas: { width: 64, height: 48 },
    assets: [sheetAsset({ author: 'Autora', license: 'CC0' })],
    layers: [
      haloLayer({ radiusStartPx: 20, radiusEndPx: 20, opacity: 0.5 }),
      // Off-centre: tells a flipped or shifted image from a correct one.
      spriteLayer({ framesPerSecond: 30 }, { x: -20, y: -12 }),
    ],
    ...overrides,
  });

test('exports the instant on screen as a transparent PNG equal to the preview', async ({ page }) => {
  await openEditor(page);
  await openProject(page, effect());
  await page.getByLabel('Origem').check();
  await goToStep(page, 9);
  const shown = await previewPixels(page, 'dark');
  await openExport(page, 'Quadro atual');
  await expect(page.getByTestId('export-summary')).toContainText('64 × 48 px');
  const { name, bytes } = await runExport(page);
  expect(name).toBe('teste.png');
  const image = decodePng(bytes);
  expect([image.width, image.height]).toEqual([64, 48]);
  expect(image.at(0, 47)).toEqual([0, 0, 0, 0]);
  // Step 9 is 67 ms in: the third frame of the sheet, blue, above and left of the centre.
  expect(image.at(12, 12)).toEqual([0, 0, 255, 255]);
  expect(image.at(52, 36)[3]).toBe(0);

  // Over a solid colour it is the preview itself: no origin marker, no grid.
  await dialog(page).getByLabel('Fundo', { exact: true }).selectOption('solid');
  await dialog(page).getByLabel('Cor do fundo').fill('#07090c');
  const solid = decodePng((await runExport(page)).bytes);
  expect(solid.rgba.equals(shown)).toBe(true);
});

test('presets exported over the preview colour match the preview exactly', async ({ page }) => {
  await openEditor(page);
  for (const name of ['Reator de plasma', 'Chama arcana']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByTestId('project-name')).toHaveText(name);
    await goToStep(page, 150);
    const shown = await previewPixels(page, 'dark');
    await openExport(page, 'Quadro atual');
    await dialog(page).getByLabel('Fundo', { exact: true }).selectOption('solid');
    await dialog(page).getByLabel('Cor do fundo').fill('#07090c');
    expect(decodePng((await runExport(page)).bytes).rgba.equals(shown), name).toBe(true);
    await button(page, 'Fechar').click();
  }
});

test('scales with hard or smooth pixels, up and down', async ({ page }) => {
  await openEditor(page);
  await openProject(page, effect());
  await goToStep(page, 9);
  await openExport(page, 'Quadro atual');
  const small = decodePng((await runExport(page)).bytes);

  await button(page, '4×').click();
  await expect(dialog(page).getByLabel('Largura px')).toHaveValue('256');
  const hard = decodePng((await runExport(page)).bytes);
  expect([hard.width, hard.height]).toEqual([256, 192]);
  for (const [x, y] of [[0, 0], [50, 50], [51, 47], [128, 96], [255, 191], [77, 101]] as const) {
    expect(hard.at(x, y)).toEqual(small.at(x >> 2, y >> 2));
  }
  await dialog(page).getByLabel('Ampliação').selectOption('linear');
  const smooth = decodePng((await runExport(page)).bytes);
  // The sprite's edge, sharp above, now has intermediate alpha.
  const edge = (image: DecodedPng) => new Set(Array.from({ length: 16 }, (_, i) => image.at(24 + i, 40)[3])).size;
  expect(edge(smooth)).toBeGreaterThan(edge(hard));

  // The width sets the scale; a reduction to a quarter still averages every pixel.
  await fill(page, 'Largura px', '16');
  await expect(dialog(page).getByLabel('Altura px')).toHaveValue('12');
  const tiny = decodePng((await runExport(page)).bytes);
  expect([tiny.width, tiny.height]).toEqual([16, 12]);
  expect(tiny.at(3, 3)[2]).toBeGreaterThan(200);
  await fill(page, 'Escala ×', '99');
  await expect(dialog(page).getByRole('alert')).toContainText('Use um valor entre');
});

test('exports a sequence from the simulation clock, the same every time', async ({ page }) => {
  await openEditor(page);
  await openProject(page, effect());
  await openExport(page, 'Sequência');
  await fill(page, 'Quadros por segundo fps', '10');
  await openAdvanced(page);
  await fill(page, 'Nome dos arquivos', 'brilho');
  await fill(page, 'Início do intervalo ms', '100');
  await fill(page, 'Primeiro número', '7');
  await fill(page, 'Dígitos', '3');
  await expect(page.getByTestId('export-summary')).toContainText('4 quadros de 64 × 48 px, 0,4 s');
  const first = await runExport(page);
  expect(first.name).toBe('brilho-frames.zip');
  const { files, metadata } = await unzip(first.bytes);
  expect([...files.keys()]).toEqual(['brilho.json', ...[7, 8, 9].map((n) => `brilho_00${n}.png`), 'brilho_010.png']);
  expect(metadata).toMatchObject({
    kind: 'sequence', fps: 10, frameCount: 4, durationMs: 400, alpha: 'straight',
    anchor: { x: 32, y: 24 },
    blending: { layers: 'mixed', recommended: 'normal', exact: false },
    credits: [{ name: 'Folha de teste', author: 'Autora', license: 'CC0' }],
  });
  // Each file holds the sprite frame the simulation has at the step in the metadata.
  const simulation = new Simulation(effect());
  const colors = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 0, 255]];
  for (const frame of metadata.frames) {
    simulation.seek(frame.step);
    const sprite = simulation.snapshot().layers[1]!;
    if (sprite.kind !== 'sprite') throw new Error('fixture');
    expect(decodePng(files.get(metadata.images[frame.image].file)!).at(12, 12)).toEqual(colors[sprite.frame]);
  }
  expect((await runExport(page)).bytes.equals(first.bytes)).toBe(true);
});

test('exports a spritesheet whose frames equal the single images', async ({ page }) => {
  await openEditor(page);
  await openProject(page, effect());
  await openExport(page, 'Spritesheet');
  await fill(page, 'Quadros por segundo fps', '10');
  await openAdvanced(page);
  await expect(button(page, 'Exportar')).toBeInViewport({ ratio: 1 }); // also with every option open
  await fill(page, 'Colunas (0: automático)', '2');
  await fill(page, 'Entre quadros px', '3');
  await fill(page, 'Borda da folha px', '5');
  await expect(page.getByTestId('export-summary')).toContainText('grade de 2 × 3 · 1 folha de 141 × 160 px');
  const sheet = await runExport(page);
  expect(sheet.name).toBe('teste-spritesheet.zip');
  const { files, metadata } = await unzip(sheet.bytes);
  const image = decodePng(files.get('teste.png')!);
  expect([image.width, image.height]).toEqual([141, 160]);

  await button(page, 'Sequência').click();
  const sequence = await unzip((await runExport(page)).bytes);
  expect(metadata.frames).toHaveLength(5);
  metadata.frames.forEach((frame: { x: number; y: number; step: number }, index: number) => {
    const single = decodePng(sequence.files.get(`teste_000${index}.png`)!);
    expect(frame.step).toBe(sequence.metadata.frames[index].step);
    for (let y = 0; y < 48; y++) {
      const from = ((frame.y + y) * image.width + frame.x) * 4;
      expect(image.rgba.subarray(from, from + 64 * 4).equals(single.rgba.subarray(y * 256, (y + 1) * 256))).toBe(true);
    }
  });

  // Two rows only: the rest moves to further files, and the dialog says so.
  await button(page, 'Spritesheet').click();
  await fill(page, 'Linhas (0: automático)', '1');
  await expect(page.getByTestId('export-summary')).toContainText('serão 3 arquivos PNG');
  const split = await unzip((await runExport(page)).bytes);
  expect(split.metadata.images.map((item: { file: string }) => item.file)).toEqual(['teste_01.png', 'teste_02.png', 'teste_03.png']);
  await fill(page, 'Colunas (0: automático)', '200');
  await expect(dialog(page).getByRole('alert')).toContainText('Não é possível exportar assim: cabem no máximo');
  await expect(button(page, 'Exportar')).toBeDisabled();
});

test('exports a recipe with the original images', async ({ page }) => {
  await openEditor(page);
  await openProject(page, effect());
  await openExport(page, 'Receita');
  await expect(page.getByTestId('export-summary')).toContainText('2 camadas visíveis · 1 imagem');
  const { name, bytes } = await runExport(page);
  expect(name).toBe('teste-recipe.zip');
  const { files, metadata } = await unzip(bytes);
  expect(metadata).toMatchObject({ format: 'vfx-studio-recipe', formatVersion: 1, simulation: { seed: 7 } });
  expect(metadata.layers.map((layer: { blend: string }) => layer.blend)).toEqual(['add', 'normal']);
  expect(Buffer.from(files.get('images/folha.png')!).toString('base64')).toBe(sheetAsset().data);
  // It is not a project, and says so instead of half opening.
  await button(page, 'Fechar').click();
  await page.getByTestId('file-input').setInputFiles({ name, mimeType: 'application/zip', buffer: bytes });
  await expect(page.getByRole('alert')).toContainText('falta o arquivo “manifest.json”');
});

test('exporting leaves project, history, dirty state, instant and playback alone', async ({ page }) => {
  await openEditor(page);
  await page.getByLabel('Nome da camada').fill('Minha aura');
  await page.keyboard.press('Enter');
  const before = await currentProject(page);
  await page.getByRole('button', { name: 'Fixar atual como B' }).click();
  await page.getByRole('button', { name: 'B · referência' }).click();
  await openExport(page, 'Sequência');
  await fill(page, 'Quadros por segundo fps', '5');
  const step = await page.evaluate(() => window.__VFX_DEBUG__.playback.getState().step);
  await runExport(page);
  expect(await page.evaluate(() => window.__VFX_DEBUG__.playback.getState())).toMatchObject({ playing: false, step });
  expect(await currentProject(page)).toEqual(before);
  await page.keyboard.press('Control+z'); // shortcuts belong to the dialog while it is open
  expect(await currentProject(page)).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByTestId('dirty')).toContainText('Alterações não salvas');
  expect(await page.evaluate(() => window.__VFX_DEBUG__.playback.getState().playing)).toBe(true);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByLabel('Nome da camada')).toHaveValue('Aura');
  // The options are offered again for the same project.
  await page.getByRole('button', { name: 'Exportar…' }).click();
  await expect(dialog(page).getByLabel('Quadros por segundo fps')).toHaveValue('5');
});

test('cancels a long export without a file, keeping the page responsive', async ({ page }) => {
  let downloads = 0;
  page.on('download', () => downloads++);
  await openEditor(page);
  await openExport(page, 'Sequência');
  await fill(page, 'Quadros por segundo fps', '120');
  await button(page, '2×').click();
  await button(page, 'Exportar').click();
  const progress = dialog(page).getByRole('progressbar');
  await expect.poll(() => progress.evaluate((bar: HTMLProgressElement) => bar.value)).toBeGreaterThan(3);
  await expect(dialog(page).getByLabel('Escala ×')).toBeDisabled();
  await button(page, 'Cancelar exportação').click();
  await expect(dialog(page).getByRole('status')).toContainText('Exportação cancelada');
  await expect(progress).toHaveCount(0);
  expect(downloads).toBe(0);
  // Escape cancels too, instead of closing.
  await button(page, 'Exportar').click();
  await expect(progress).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page).getByRole('status')).toContainText('Exportação cancelada');
  await button(page, '1×').click();
  await fill(page, 'Quadros por segundo fps', '2');
  expect((await runExport(page)).name).toBe('plasma-frames.zip');
});

test('opening the dialog again and again does not exhaust WebGL', async ({ page }) => {
  await openEditor(page);
  // Browsers keep about 16 contexts alive and drop the oldest, which would be the preview.
  for (let i = 0; i < 20; i++) {
    await page.getByRole('button', { name: 'Exportar…' }).click();
    await expect(button(page, 'Exportar')).toBeEnabled();
    await button(page, 'Fechar').click();
  }
  await expect(page.getByText('O navegador interrompeu o WebGL')).toHaveCount(0);
  expect(await page.evaluate(() => window.__VFX_DEBUG__.renderer!.stats().layerViews)).toBeGreaterThan(0);
});

test('saves through the native dialog; cancelling it keeps the result', async ({ page }) => {
  await page.addInitScript(() => {
    const outcomes = ['cancel', 'write'];
    Object.assign(window, {
      showSaveFilePicker: async (options: { suggestedName: string }) => {
        if (outcomes.shift() === 'cancel') throw new DOMException('cancelado', 'AbortError');
        return (await navigator.storage.getDirectory()).getFileHandle(options.suggestedName, { create: true });
      },
    });
  });
  await openEditor(page);
  await goToStep(page, 60);
  await openExport(page, 'Quadro atual');
  await button(page, 'Exportar').click();
  await dialog(page).getByRole('button', { name: /Salvar arquivo/ }).click();
  await expect(dialog(page).getByRole('status')).toContainText('Exportado como plasma.png');
  const size = await page.evaluate(async () => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle('plasma.png');
    return (await handle.getFile()).size;
  });
  expect(size).toBeGreaterThan(1000);
});

/** The way out that docs/guia-exportacao.md suggests for mixed effects. */
test('a mixed effect exported in two parts repeats the preview over any background', async ({ page }, info) => {
  const layers = (show: 'all' | 'normal' | 'add') =>
    (['normal', 'add'] as const).map((blend) =>
      emitterLayer(
        { ratePerSecond: 300, spreadDeg: 360, sizeOverLife: line(14, 4), colorOverLife: fade('#ffcc66', '#3366ff'), opacityOverLife: line(0.8, 0.1) },
        { id: `fagulhas-${blend}`, blend, durationMs: 500, visible: show === 'all' || show === blend },
      ),
    );
  const part = (show: 'all' | 'normal' | 'add') => effect({ metadata: { name: show, author: '' }, assets: [], layers: layers(show) });
  await openEditor(page);
  await openProject(page, part('all'));
  await goToStep(page, 40);
  const shown = { dark: await previewPixels(page, 'dark'), light: await previewPixels(page, 'light') };
  const images: DecodedPng[] = [];
  for (const show of ['normal', 'add'] as const) {
    await openProject(page, part(show));
    await goToStep(page, 40);
    await openExport(page, 'Quadro atual');
    images.push(decodePng((await runExport(page)).bytes));
    await button(page, 'Fechar').click();
  }
  const [covering, glowing] = images as [DecodedPng, DecodedPng];
  for (const background of ['dark', 'light'] as const) {
    let largest = 0;
    for (let i = 0; i < covering.rgba.length; i += 4) {
      const [under, over] = [covering.rgba[i + 3]! / 255, glowing.rgba[i + 3]! / 255];
      for (let c = 0; c < 3; c++) {
        const base = covering.rgba[i + c]! * under + BACKDROPS[background][c]! * (1 - under);
        const result = Math.min(255, base + glowing.rgba[i + c]! * over);
        largest = Math.max(largest, Math.abs(result - shown[background][i + c]!));
      }
    }
    info.annotations.push({ type: `largest difference over ${background}`, description: largest.toFixed(1) });
    expect(largest).toBeLessThanOrEqual(4);
  }
});

/** The investigation reported in docs/guia-exportacao.md. */
test('transparency repeats pure effects with the recommended blend, and mixed ones only in part', async ({ page }, info) => {
  const sparks = (blend: 'normal' | 'add') =>
    emitterLayer(
      { ratePerSecond: 300, spreadDeg: 360, sizeOverLife: line(14, 4), colorOverLife: fade('#ffcc66', '#3366ff'), opacityOverLife: line(0.8, 0.1) },
      { id: `fagulhas-${blend}`, blend, durationMs: 500 },
    );
  const cases = {
    normal: effect({ metadata: { name: 'normal', author: '' }, assets: [], layers: [sparks('normal')] }),
    add: effect({ metadata: { name: 'add', author: '' }, assets: [], layers: [sparks('add'), haloLayer({ radiusEndPx: 24 })] }),
    mixed: effect({ metadata: { name: 'mixed', author: '' }, assets: [], layers: [sparks('normal'), haloLayer({ radiusStartPx: 24, radiusEndPx: 24 })] }),
  };
  await openEditor(page);
  const report: Record<string, number> = {};
  const measure = async (name: string, step: number) => {
    await goToStep(page, step);
    const shown = { dark: await previewPixels(page, 'dark'), light: await previewPixels(page, 'light') };
    await openExport(page, 'Quadro atual');
    const image = decodePng((await runExport(page)).bytes);
    await button(page, 'Fechar').click();
    for (const blend of ['normal', 'add'] as const) {
      for (const background of ['dark', 'light'] as const) {
        report[`${name} / ${blend} / ${background}`] = difference(image, blend, background, shown[background]);
      }
    }
  };
  for (const [name, source] of Object.entries(cases)) {
    await openProject(page, source);
    await measure(name, 40);
  }
  for (const { name } of PRESETS) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByTestId('project-name')).toHaveText(name);
    await measure(name, name === 'Impacto' || name === 'Explosão energética' ? 30 : 150);
  }
  info.annotations.push({ type: 'largest difference, 0–255', description: JSON.stringify(report) });
  for (const background of ['dark', 'light'] as const) {
    // The GPU rounds to 8 bits once per overlapping particle, in the image and in the preview.
    expect(report[`normal / normal / ${background}`]).toBeLessThanOrEqual(4);
    for (const name of ['add', 'Plasma', 'Reator de plasma', 'Faíscas direcionais']) {
      expect(report[`${name} / add / ${background}`], name).toBeLessThanOrEqual(1);
    }
  }
  expect(report['add / normal / light']).toBeGreaterThan(20);
  expect(report['mixed / normal / light']).toBeGreaterThan(20);
  expect(report['mixed / normal / dark']).toBeLessThanOrEqual(14);
});
