import { readFile } from 'node:fs/promises';
import { expect, test as base, type Page } from '@playwright/test';
import type { PlaybackController } from '../../src/editor/playback';
import type { EditorStore } from '../../src/editor/store';
import type { Project } from '../../src/model/project';
import { serializeProject } from '../../src/persistence/projectJson';
import type { DecodedPng } from '../fixtures/png';
import type { PreviewRenderer } from '../../src/renderer/previewRenderer';

declare global {
  interface Window {
    __VFX_DEBUG__: { store: EditorStore; playback: PlaybackController; renderer: PreviewRenderer | null };
  }
}

/** Fails any test that leaves an unexpected console error or uncaught exception. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function openEditor(page: Page): Promise<void> {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.__VFX_DEBUG__?.renderer);
}

export async function openText(page: Page, name: string, text: string): Promise<void> {
  await page.getByTestId('file-input').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
}

export async function openProject(page: Page, source: Project): Promise<void> {
  await openText(page, 'fixture.json', serializeProject(source));
  await expect(page.getByTestId('project-name')).toHaveText(source.metadata.name);
}

/** Opens the library and chooses an entry, leaving the window open. */
export async function chooseInLibrary(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Biblioteca…' }).click();
  await page.locator('.library-card').filter({ has: page.getByText(name, { exact: true }) }).click();
  await expect(page.getByTestId('library-name')).toContainText(name);
}

/** Opens a preset when there is nothing to discard. */
export async function openPreset(page: Page, name: string): Promise<void> {
  await chooseInLibrary(page, name);
  await page.getByRole('button', { name: 'Abrir preset' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('project-name')).toHaveText(name);
}

export async function selectLayer(page: Page, name: string): Promise<void> {
  await page.getByRole('list', { name: 'Camadas' }).locator('strong').getByText(name, { exact: true }).click();
}

/** Opens a collapsed group of the advanced inspector. */
export async function openGroup(page: Page, title: string): Promise<void> {
  const group = page.locator('details.field-group').filter({ has: page.getByText(title, { exact: true }) });
  if ((await group.getAttribute('open')) === null) await group.locator('summary').click();
}

/** Pauses at an exact step through the same controller the buttons use. */
export async function goToStep(page: Page, step: number): Promise<void> {
  await page.evaluate(async (target) => {
    const { playback } = window.__VFX_DEBUG__;
    playback.pause();
    playback.reset();
    playback.stepBy(target);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  }, step);
}

export interface PixelSummary {
  readonly hash: string;
  /** Pixels that differ clearly from the flat dark backdrop. */
  readonly lit: number;
  readonly width: number;
  readonly height: number;
  readonly centre: readonly number[];
}

/** Reads back what the GPU drew at logical resolution, over the plain dark backdrop. */
export async function readEffect(page: Page): Promise<PixelSummary> {
  await page.getByLabel('Fundo').selectOption('dark');
  return page.evaluate(async () => {
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const { pixels, width, height } = window.__VFX_DEBUG__.renderer!.readPixels()!;
    const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(pixels));
    let lit = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i]! + pixels[i + 1]! + pixels[i + 2]! > 80) lit++;
    }
    const middle = ((height >> 1) * width + (width >> 1)) * 4;
    return {
      hash: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(''),
      lit,
      width,
      height,
      centre: Array.from(pixels.slice(middle, middle + 3)),
    };
  });
}

/** Runs the open export dialog and returns the file, which Chrome and Edge download. */
export async function runExport(page: Page): Promise<{ name: string; bytes: Buffer }> {
  const dialog = page.getByRole('dialog');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await dialog.getByRole('button', { name: 'Exportar', exact: true }).click();
      // Long exports outlive the click: the browser then needs another one to save.
      const save = dialog.getByRole('button', { name: /Salvar arquivo/ });
      const done = dialog.getByText(/^Download de/);
      await expect(save.or(done)).toBeVisible();
      if (await save.isVisible()) await save.click();
    })(),
  ]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

/** What the preview shows, read back from the GPU, over one of its plain backdrops. */
export async function previewPixels(page: Page, background: 'dark' | 'light'): Promise<Buffer> {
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

export const BACKDROPS = { dark: [0x07, 0x09, 0x0c], light: [0xd9, 0xdd, 0xe2] } as const;

/** Largest difference per channel after drawing the image over a backdrop, as an engine would. */
export function difference(image: DecodedPng, blend: 'normal' | 'add', background: 'dark' | 'light', shown: Buffer): number {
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

export function currentProject(page: Page) {
  return page.evaluate(() => window.__VFX_DEBUG__.store.getState().project);
}

export function rendererStats(page: Page) {
  return page.evaluate(() => window.__VFX_DEBUG__.renderer!.stats());
}
