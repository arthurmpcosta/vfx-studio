import type { Page } from '@playwright/test';
import type { Layer, Project } from '../../src/model/project';
import { readZip } from '../../src/persistence/zip';
import { EXAMPLES } from '../fixtures/advanced';
import { gradient, group, points, shape } from '../fixtures/compose';
import { decodePng } from '../fixtures/png';
import { emitterLayer, line, project } from '../fixtures/projects';
import { currentProject, difference, expect, goToStep, openEditor, openPreset, openProject, previewPixels, rendererStats, runExport, selectLayer, test } from './support';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const example = (id: string): Project => EXAMPLES.find((item) => item.project.projectId === `exemplo-${id}`)!.project;
const steady = { durationMs: 1000, startMs: 0 };

/** Two full-size layers inside a group that shears them, plus an outline. */
const SHEARED: Project = project({
  canvas: { width: 256, height: 256 },
  layers: [
    group({ id: 'fora', name: 'Fora', x: 12, y: -8, rotationDeg: 25, scaleX: 1.4, scaleY: 0.6, opacity: 0.8 }),
    group({ id: 'dentro', name: 'Dentro', parentId: 'fora', rotationDeg: -50 }),
    shape(
      { id: 'elipse', name: 'Elipse', parentId: 'dentro', ...steady, rotationDeg: 15 },
      { primitive: 'ellipse', widthPx: 150, heightPx: 90, fill: 'linear', fillAngleDeg: 0, fillGradient: gradient([0, '#ff2040', 1], [1, '#20ff60', 1]) },
    ),
    shape(
      { id: 'triangulo', name: 'Triângulo', parentId: 'dentro', ...steady, x: 10, y: 20 },
      { primitive: 'path', vertices: points([-40, -30], [50, 0], [-40, 30]), fill: 'none', strokeEnabled: true, strokeColor: '#4060ff', strokeWidthPx: 8 },
    ),
  ],
});

test('shapes in rotated and flattened groups are where a 2D canvas puts them', async ({ page }) => {
  await openEditor(page);
  await openProject(page, SHEARED);
  await goToStep(page, 10);
  const shown = await previewPixels(page, 'dark');
  const expected = await page.evaluate(() => {
    const rad = Math.PI / 180;
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#07090c';
    context.fillRect(0, 0, 256, 256);
    context.globalAlpha = 0.8;
    context.translate(128 + 12, 128 - 8);
    context.rotate(25 * rad);
    context.scale(1.4, 0.6);
    context.rotate(-50 * rad);
    context.save();
    context.rotate(15 * rad);
    const paint = context.createLinearGradient(-75, 0, 75, 0);
    paint.addColorStop(0, '#ff2040');
    paint.addColorStop(1, '#20ff60');
    context.fillStyle = paint;
    context.beginPath();
    context.ellipse(0, 0, 75, 45, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.translate(10, 20);
    context.strokeStyle = '#4060ff';
    context.lineWidth = 8;
    context.miterLimit = 4;
    context.beginPath();
    context.moveTo(-40, -30);
    context.lineTo(50, 0);
    context.lineTo(-40, 30);
    context.closePath();
    context.stroke();
    return Array.from(context.getImageData(0, 0, 256, 256).data);
  });
  let sum = 0;
  let far = 0;
  for (let i = 0; i < expected.length; i++) {
    const gap = Math.abs(expected[i]! - shown[i]!);
    sum += gap;
    if (gap > 60) far++;
  }
  // Only the antialiasing of the edges may differ.
  expect(sum / expected.length).toBeLessThan(0.6);
  expect(far / expected.length).toBeLessThan(0.004);
});

test('a trail of its own stays light over a solid particle, on both backdrops', async ({ page }) => {
  await openEditor(page);
  const solid = emitterLayer({
    shape: 'square', emissionMode: 'burst', burstCount: 1, maxParticles: 1, lifeMs: 900, lifeVariation: 0, speedPxPerS: 200, speedVariation: 0, directionDeg: 0, spreadDeg: 0, spawnRadiusPx: 0,
    sizeOverLife: line(30, 30), sizeVariation: 0, colorOverLife: { interpolation: 'linear', keys: [{ t: 0, color: '#202020' }, { t: 1, color: '#202020' }] }, opacityOverLife: line(1, 1),
    trailEnabled: true, trailMs: 400, trailLengthPx: 80, trailOpacity: 1, trailMaterial: 'own', trailBlend: 'add', trailWidthMode: 'fixed', trailWidthPx: 12,
    trailColorAlong: { interpolation: 'linear', keys: [{ t: 0, color: '#00ff00' }, { t: 1, color: '#00ff00' }] }, trailOpacityAlong: line(1, 1), trailWidthAlong: line(1, 1),
    trailStrands: [{ width: 1, opacity: 0.5, color: '#ffffff', profile: 'solid' }],
  } as Parameters<typeof emitterLayer>[0]);
  await openProject(page, project({ canvas: { width: 256, height: 256 }, layers: [{ ...solid, blend: 'normal', x: -60, y: 0 } as Layer] }));
  await goToStep(page, 60);
  for (const background of ['dark', 'light'] as const) {
    const shown = await previewPixels(page, background);
    const at = (x: number, y: number) => [...shown.subarray((y * 256 + x) * 4, (y * 256 + x) * 4 + 3)];
    const [particle, trail, away] = [at(168, 128), at(130, 128), at(20, 20)];
    // The particle hides the backdrop with its own colour; the trail only adds green.
    for (const value of particle) expect(Math.abs(value - 0x20)).toBeLessThanOrEqual(2);
    expect(Math.abs(trail[0]! - away[0]!)).toBeLessThanOrEqual(2);
    expect(Math.abs(trail[1]! - Math.min(255, away[1]! + 128))).toBeLessThanOrEqual(4);
  }
});

test('groups, keyframes and shapes are edited with undo', async ({ page }) => {
  await openEditor(page);
  await openProject(page, project({ durationMs: 1000 }));
  await goToStep(page, 0);
  await button(page, '+ Forma').click();
  const [first, added] = (await currentProject(page)).layers;
  expect(added!.type).toBe('shape');
  const list = page.getByRole('list', { name: 'Camadas' });
  await list.locator('strong').getByText(first!.name, { exact: true }).click({ modifiers: ['Control'] });
  await button(page, 'Agrupar').click();
  const grouped = (await currentProject(page)).layers;
  expect(grouped.map((layer) => layer.parentId)).toEqual([null, grouped[0]!.id, grouped[0]!.id]);

  await button(page, 'Básico').click();
  await page.getByLabel('Ponto de composição').fill('corpo');
  await page.keyboard.press('Enter');
  await expect(list).toContainText('ponto “corpo”');

  // Two keyframes, one dragged as a single step of the history, one removed with the keyboard.
  await selectLayer(page, added!.name);
  await button(page, 'Animação').click();
  await page.getByLabel('Propriedade').selectOption('x');
  await button(page, 'Animar').click();
  await page.getByLabel('Tempo exato').fill('500');
  await page.keyboard.press('Enter');
  await button(page, 'Keyframe no cursor').click();
  await page.getByLabel('Valor do keyframe 2').fill('80');
  await page.keyboard.press('Enter');
  await page.getByLabel('Curva depois do keyframe 1').selectOption({ label: 'Expansão em raiz quadrada' });
  const keys = async () => (await currentProject(page)).layers.at(-1)!.animation[0]?.keys;
  expect(await keys()).toMatchObject([{ timeMs: 0, value: 0, easing: 'bezier' }, { value: 80 }]);
  const mark = page.locator('.key-mark').nth(1);
  const box = (await mark.boundingBox())!;
  const before = (await keys())![1]!.timeMs;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 4, { steps: 4 });
  await page.mouse.move(box.x + 120, box.y + 4, { steps: 4 });
  await page.mouse.up();
  expect((await keys())![1]!.timeMs).toBeGreaterThan(before + 50);
  await button(page, 'Desfazer').click();
  expect((await keys())![1]!.timeMs).toBe(before);
  await page.locator('.key-mark').nth(1).focus();
  await page.keyboard.press('Delete');
  expect(await keys()).toHaveLength(1);
  await button(page, 'Desfazer').click();

  // A locked group keeps its layers as they are.
  await page.getByRole('button', { name: /^Bloquear .*Grupo/ }).click();
  await expect(page.locator('fieldset.layer-fields')).toHaveAttribute('disabled', '');
  const locked = await currentProject(page);
  await page.locator('.key-mark').nth(1).focus();
  await page.keyboard.press('Delete');
  expect((await currentProject(page)).layers).toEqual(locked.layers);
});

test('reviewing the motion changes neither the project nor its history', async ({ page }) => {
  await openEditor(page);
  const source = example('impacto-energetico');
  await openProject(page, source);
  const before = await currentProject(page);
  await goToStep(page, 0);
  const step = () => page.evaluate(() => window.__VFX_DEBUG__.playback.getState().step);

  await page.getByLabel('Quadros por segundo para avançar').selectOption('24');
  await button(page, 'Próximo quadro a 24 fps').click();
  await expect.poll(step).toBe(1); // the first frame of an export
  await button(page, 'Próximo quadro a 24 fps').click();
  await expect.poll(step).toBe(6);
  await button(page, 'Quadro anterior a 24 fps').click();
  await expect.poll(step).toBe(1);
  await page.getByLabel('Tempo exato').fill('250');
  await page.keyboard.press('Enter');
  await expect.poll(step).toBe(30);

  await page.getByLabel('Velocidade do preview').selectOption('0.25');
  await button(page, 'Reiniciar').click();
  await button(page, 'Reproduzir').click();
  await page.waitForTimeout(800);
  await button(page, 'Pausar').click();
  const slow = await step();
  expect(slow).toBeGreaterThan(8); // 0.8 s at a quarter of the speed is about 24 steps
  expect(slow).toBeLessThan(45);
  expect((await currentProject(page)).durationMs).toBe(source.durationMs);

  await button(page, 'Quadros…').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('canvas')).toHaveCount(16);
  await expect(dialog.getByText(/^Desenhando/)).toHaveCount(0);
  const varied = await dialog.locator('canvas').first().evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    return new Set(new Uint32Array(data.buffer)).size;
  });
  expect(varied).toBeGreaterThan(20);
  await dialog.getByRole('button', { name: /^Ir para 0,250/ }).first().click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(step).toBe(30);

  expect(await currentProject(page)).toEqual(before);
  await expect(page.getByText('Sem alterações pendentes')).toBeVisible();
  await expect(button(page, 'Desfazer')).toBeDisabled();
});

test('A and B side by side, over dark and light, share the clock and the view', async ({ page }) => {
  await openEditor(page);
  await openProject(page, SHEARED);
  await goToStep(page, 12);
  const alone = await rendererStats(page);
  await button(page, 'Fixar atual como B').click();
  await selectLayer(page, 'Elipse');
  await button(page, 'Básico').click();
  await page.getByLabel(/^Largura/).first().fill('60');
  await page.keyboard.press('Enter');
  await button(page, 'Lado a lado').click();
  await page.getByLabel('Fundo').selectOption('both');
  await expect(page.locator('.panes li')).toHaveCount(4);
  await goToStep(page, 12);
  const panes = await page.evaluate(() => [0, 1, 2, 3].map((pane) => {
    const { pixels } = window.__VFX_DEBUG__.renderer!.readPixels(pane)!;
    let hash = 0;
    for (const value of pixels) hash = (hash * 31 + value) | 0;
    return hash;
  }));
  expect(new Set(panes).size).toBe(4);

  // Keyboard and wheel move the view; the project does not notice.
  for (let i = 0; i < 3; i++) await button(page, 'Aumentar zoom').click();
  await expect(page.getByTestId('zoom')).not.toHaveText('100%');
  await page.getByTestId('preview-host').focus();
  await page.keyboard.press('ArrowLeft');
  await button(page, 'Ajustar').click();

  await page.getByLabel('Fundo').selectOption('dark');
  await button(page, 'A · atual').click();
  await button(page, 'Remover referência B').click();
  await goToStep(page, 12);
  // PixiJS keeps its one-pixel white texture from the first time a plain rectangle is drawn.
  expect(await rendererStats(page)).toEqual({ ...alone, managedTextures: alone.managedTextures + 1 });
});

test('exported frames of the new layers are the preview', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
  await openEditor(page);
  await openProject(page, SHEARED);
  await goToStep(page, 12);
  await button(page, 'Exportar…').click();
  const { bytes } = await runExport(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  await goToStep(page, 12);
  const image = decodePng(bytes);
  for (const background of ['dark', 'light'] as const) {
    expect(difference(image, 'normal', background, await previewPixels(page, background))).toBeLessThanOrEqual(3);
  }
});

test('the contract version is chosen by what the effect needs, and never lowered in silence', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
  await openEditor(page);
  const dialog = page.getByRole('dialog');
  const json = async (bytes: Buffer, name: string) => {
    const files = await readZip(new Uint8Array(bytes), { entries: 200, totalBytes: 1e8 });
    return JSON.parse(new TextDecoder().decode([...files].find(([path]) => path.endsWith(name))![1])) as Record<string, unknown>;
  };

  await openPreset(page, 'Explosão energética');
  await button(page, 'Exportar…').click();
  await dialog.getByRole('button', { name: 'Receita' }).click();
  await expect(dialog.getByText(/^Contrato v1/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Fechar' }).click();

  await openProject(page, example('impacto-energetico'));
  await button(page, 'Exportar…').click();
  await dialog.getByRole('button', { name: 'Publicação' }).click();
  await expect(dialog.getByText(/^Contrato v2/)).toBeVisible();
  await dialog.getByLabel('Versão do contrato').selectOption('1');
  await expect(dialog.getByText(/^A versão 1 não representa/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Exportar', exact: true })).toBeDisabled();
  await dialog.getByLabel('Versão do contrato').selectOption('auto');

  for (const [label, value] of [['Identificador do efeito', 'impacto'], ['Programa que vai usar', 'demonstracao']] as const) {
    await dialog.getByLabel(label).fill(value);
  }
  const { bytes } = await runExport(page);
  expect(await json(bytes, 'publication.json')).toMatchObject({ formatVersion: 2, revision: 1 });
  await dialog.getByRole('button', { name: 'Fechar' }).click();

  // The identity is remembered outside the project, and can be forgotten.
  await expect(page.getByText('Sem alterações pendentes')).toBeVisible();
  await button(page, 'Exportar…').click();
  await dialog.getByRole('button', { name: 'Publicação' }).click();
  await expect(dialog.getByLabel('Revisão ativa lá')).toHaveValue('1');
  await expect(dialog.getByLabel('Nova revisão')).toHaveValue('2');
  await dialog.getByRole('button', { name: 'Esquecer' }).click();
  await expect(dialog.getByText(/^Última publicação/)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('vfx-studio.publications'))).not.toContain('demonstracao');
});
