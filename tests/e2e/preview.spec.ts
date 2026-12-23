import { emitterLayer, haloLayer, project } from '../fixtures/projects';
import { serializeProject } from '../../src/persistence/projectJson';
import type { Project } from '../../src/model/project';
import type { Page } from '@playwright/test';
import { expect, goToStep, openEditor, readEffect, rendererStats, test } from './support';

async function openProject(page: Page, source: Project): Promise<void> {
  await page.getByTestId('file-input').setInputFiles({
    name: 'fixture.json',
    mimeType: 'application/json',
    buffer: Buffer.from(serializeProject(source)),
  });
  await expect(page.getByTestId('project-name')).toHaveText(source.metadata.name);
}

test('draws two different, animated presets with WebGL', async ({ page }, info) => {
  await openEditor(page);
  const { backend, gpu } = await rendererStats(page);
  info.annotations.push({ type: 'webgl', description: `${backend} · ${gpu}` });
  expect(backend).toMatch(/^WebGL/);
  // A software fallback would still draw: fail instead of validating the wrong backend.
  expect(gpu).not.toMatch(/SwiftShader|llvmpipe|Basic Render/i);

  await goToStep(page, 0);
  expect((await readEffect(page)).lit).toBe(0);
  await goToStep(page, 120);
  const plasma = await readEffect(page);
  await goToStep(page, 132);
  const later = await readEffect(page);
  expect(plasma.lit).toBeGreaterThan(5000);
  expect(later.hash).not.toBe(plasma.hash);

  await page.getByRole('button', { name: /^Impacto/ }).click();
  await goToStep(page, 14);
  const impact = await readEffect(page);
  expect(impact.lit).toBeGreaterThan(5000);
  expect(impact.hash).not.toBe(plasma.hash);
});

test('repeats the same image for the same seed and step, and changes with the seed', async ({ page }) => {
  await openEditor(page);
  await goToStep(page, 100);
  const first = await readEffect(page);
  await goToStep(page, 300);
  await goToStep(page, 100);
  expect((await readEffect(page)).hash).toBe(first.hash);

  await page.getByRole('button', { name: 'Projeto' }).click();
  await page.getByLabel('Seed', { exact: true }).fill('12345');
  await page.keyboard.press('Enter');
  expect((await readEffect(page)).hash).not.toBe(first.hash);
  await expect(page.getByTestId('step')).toHaveText('passo 100 de 720');
});

test('plays, pauses, steps and resets', async ({ page }) => {
  await openEditor(page);
  const step = page.getByTestId('step');
  const stepNumber = async () => Number(/\d+/.exec((await step.textContent())!)![0]);
  await expect.poll(stepNumber).toBeGreaterThan(20); // autoplay

  await page.getByRole('button', { name: 'Pausar' }).click();
  const paused = await stepNumber();
  await page.waitForTimeout(300);
  expect(await stepNumber()).toBe(paused);
  await page.getByRole('button', { name: 'Avançar 1 passo' }).click();
  expect(await stepNumber()).toBe(paused + 1);
  await page.getByRole('button', { name: 'Avançar 10 passos' }).click();
  expect(await stepNumber()).toBe(paused + 11);
  await page.getByRole('button', { name: 'Reiniciar' }).click();
  await expect(step).toHaveText('passo 0 de 720');
  await expect(page.getByTestId('alive')).toHaveText('0 partículas vivas');
  await page.getByTestId('preview-host').click();
  await page.keyboard.press('Space');
  await expect.poll(stepNumber).toBeGreaterThan(5);
});

test('normal and additive blending give the expected colours', async ({ page }) => {
  await openEditor(page);
  // Two overlapping flat squares: red below, green above.
  const square = (id: string, color: '#800000' | '#008000', blend: 'normal' | 'add') =>
    emitterLayer(
      { shape: 'square', emissionMode: 'burst', burstCount: 1, speedPxPerS: 0, lifeMs: 2000,
        sizeStartPx: 40, sizeEndPx: 40, colorStart: color, colorEnd: color, opacityEnd: 1 },
      { id, blend },
    );
  const centre = async (blend: 'normal' | 'add') => {
    await openProject(page, project({
      metadata: { name: `Mistura ${blend}`, author: '' },
      layers: [square('a', '#800000', 'normal'), square('b', '#008000', blend)],
    }));
    await goToStep(page, 10);
    return (await readEffect(page)).centre;
  };
  expect(await centre('normal')).toEqual([0, 128, 0]);
  expect(await centre('add')).toEqual([128, 128, 0]);
});

test('halo fades smoothly from the centre to its radius', async ({ page }) => {
  await openEditor(page);
  await openProject(page, project({
    metadata: { name: 'Só halo', author: '' },
    layers: [haloLayer({ color: '#ffffff', opacity: 0.8, radiusStartPx: 50, radiusEndPx: 50 })],
  }));
  await goToStep(page, 30);
  await readEffect(page);
  const row = await page.evaluate(() => {
    const { pixels, width, height } = window.__VFX_DEBUG__.renderer!.readPixels()!;
    return [0, 10, 20, 30, 40, 55].map((dx) => pixels[((height >> 1) * width + (width >> 1) + dx) * 4]!);
  });
  expect(row[0]).toBeGreaterThan(190);
  for (let i = 1; i < row.length; i++) expect(row[i]!).toBeLessThan(row[i - 1]!);
  expect(row.at(-1)).toBe(7); // untouched backdrop
});

test('zoom keeps the logical resolution; nearest neighbour keeps hard pixels', async ({ page }) => {
  await openEditor(page);
  await openProject(page, project({
    metadata: { name: 'Pixels', author: '' },
    canvas: { width: 32, height: 32 },
    layers: [emitterLayer({ shape: 'square', emissionMode: 'burst', burstCount: 1, speedPxPerS: 0, lifeMs: 2000,
      sizeStartPx: 8, sizeEndPx: 8, colorStart: '#ffffff', colorEnd: '#ffffff', opacityEnd: 1 })],
  }));
  await goToStep(page, 10);
  const before = await readEffect(page);
  expect([before.width, before.height]).toEqual([32, 32]);

  const zoomTo = async (label: string) => {
    while ((await page.getByTestId('zoom').textContent()) !== label) {
      await page.getByRole('button', { name: 'Diminuir zoom' }).click();
    }
  };
  /** Distinct colours across the on-screen edge of the square. */
  const colours = async () => {
    const image = await page.getByTestId('preview-host').locator('canvas').screenshot();
    return page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      const { data: line } = context.getImageData((bitmap.width >> 1) - 60, bitmap.height >> 1, 120, 1);
      return new Set(Array.from({ length: 120 }, (_, i) => line[i * 4])).size;
    }, image.toString('base64'));
  };
  await zoomTo('800%');
  expect(await colours()).toBe(2);
  await page.getByLabel('Suavizar').check();
  await goToStep(page, 10);
  expect(await colours()).toBeGreaterThan(4);
  await zoomTo('200%');
  const after = await readEffect(page);
  expect(after).toEqual(before);
});

test('replacing projects does not accumulate GPU resources', async ({ page }) => {
  await openEditor(page);
  const plasma = page.getByRole('button', { name: /^Plasma/ });
  const impact = page.getByRole('button', { name: /^Impacto/ });
  const visit = async () => {
    await impact.click();
    await goToStep(page, 20);
    await plasma.click();
    await goToStep(page, 200);
    return rendererStats(page);
  };
  const first = await visit();
  expect(first).toMatchObject({ layerViews: 4 });
  for (let i = 0; i < 10; i++) await visit();
  expect(await visit()).toEqual(first);
});

test('recovers the preview after the WebGL context is lost', async ({ page, problems }) => {
  await openEditor(page);
  await goToStep(page, 100);
  const before = await readEffect(page);
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    const extension = gl.getExtension('WEBGL_lose_context')!;
    extension.loseContext();
    setTimeout(() => extension.restoreContext(), 500);
  });
  await expect(page.getByRole('alert')).toContainText('interrompeu o WebGL');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await goToStep(page, 100);
  expect((await readEffect(page)).hash).toBe(before.hash);
  problems.length = 0; // browsers log the deliberate context loss
});

test('without WebGL it explains the problem and keeps editing available', async ({ page, problems }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.includes('webgl') ? null : Reflect.apply(original, this, [type, ...rest]);
    } as typeof original;
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('precisa de WebGL');
  await page.getByLabel('Nome da camada').fill('Outra');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('dirty')).toContainText('Alterações não salvas');
  problems.length = 0; // the failure is logged on purpose
});

test('respects reduced motion by not starting on its own', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openEditor(page);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('step')).toHaveText('passo 0 de 720');
  await expect(page.getByRole('status').filter({ hasText: 'Movimento reduzido' })).toBeVisible();
});
