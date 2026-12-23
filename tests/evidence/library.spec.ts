import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Page } from '@playwright/test';
import { readZip } from '../../src/persistence/zip';
import { groupByFamily, type Preset } from '../../src/presets/catalog';
import { STARTER_LIBRARY } from '../../src/presets/library/index';
import { PRESETS } from '../../src/presets/presets';
import { goToStep, openEditor, openPreset, runExport, test } from '../e2e/support';
import { THUMBNAIL_HASHES, thumbnailHash } from '../fixtures/libraryHashes';

/**
 * Everything here is drawn by the production build of the app: thumbnails read from its
 * preview, animations from the PNG sequences it exports. ffmpeg only packs the frames.
 */
const EVIDENCE = 'docs/evidence/v0.2a';
const slug = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

const stepAt = ({ project }: Preset, ms: number) => Math.max(1, Math.round((ms * project.simulationHz) / 1000));

async function saveDataUrl(path: string, url: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
}

/** Keeps the current frame of the preview, over a plain backdrop, for the pictures below. */
async function grab(page: Page, key: string, preset: Preset, ms: number, background: 'dark' | 'light'): Promise<void> {
  await page.getByLabel('Fundo').selectOption(background);
  await goToStep(page, stepAt(preset, ms));
  await page.evaluate((name) => {
    const { pixels, width, height } = window.__VFX_DEBUG__.renderer!.readPixels()!;
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
    ((window as unknown as { grabs?: Record<string, HTMLCanvasElement> }).grabs ??= {})[name] = canvas;
  }, key);
}

test('thumbnails and family sheets', async ({ page }, info) => {
  test.skip(info.project.name !== 'chrome');
  test.setTimeout(300_000);
  await openEditor(page);
  const hashes: Record<string, string> = {};
  for (const preset of PRESETS) {
    await openPreset(page, preset.name);
    await grab(page, 'thumbnail', preset, preset.thumbnailMs, 'dark');
    const url = await page.evaluate(() => {
      const source = (window as unknown as { grabs: Record<string, HTMLCanvasElement> }).grabs.thumbnail!;
      const { width, height } = source;
      const { data } = source.getContext('2d')!.getImageData(0, 0, width, height);
      let [left, top, right, bottom] = [width, height, 0, 0];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          if (data[i]! + data[i + 1]! + data[i + 2]! < 90) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
      // The lit part with some air around it, in the proportion of the cards.
      const w = Math.max((right - left) * 1.15, (bottom - top) * 1.15 * 1.6);
      const h = w / 1.6;
      const target = Object.assign(document.createElement('canvas'), { width: 320, height: 200 });
      const context = target.getContext('2d')!;
      context.fillStyle = '#07090c';
      context.fillRect(0, 0, 320, 200);
      context.imageSmoothingEnabled = w > 320;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, (left + right - w) / 2, (top + bottom - h) / 2, w, h, 0, 0, 320, 200);
      return target.toDataURL('image/webp', 0.82);
    });
    await saveDataUrl(`public/presets/${preset.id}.webp`, url);
    hashes[preset.id] = thumbnailHash(preset);
  }
  await writeFile(THUMBNAIL_HASHES, `${JSON.stringify(hashes, null, 2)}\n`);

  for (const { family, presets } of groupByFamily(STARTER_LIBRARY)) {
    const rows: { name: string; width: number; height: number; keys: string[]; labels: string[] }[] = [];
    for (const preset of presets) {
      await openPreset(page, preset.name);
      const { durationMs, canvas } = preset.project;
      // Seven instants on dark, ending before the last fade, and the thumbnail on light.
      const instants = Array.from({ length: 7 }, (_, i) => Math.round(durationMs * (0.04 + (i * 0.76) / 6)));
      const keys: string[] = [];
      for (const [i, ms] of [...instants, preset.thumbnailMs].entries()) {
        const key = `${preset.id}-${i}`;
        await grab(page, key, preset, ms, i === 7 ? 'light' : 'dark');
        keys.push(key);
      }
      rows.push({
        name: `${preset.name} · ${preset.nameEn}`,
        ...canvas,
        keys,
        labels: [...instants, preset.thumbnailMs].map((ms) => `${ms} ms`),
      });
    }
    const url = await page.evaluate((lines) => {
      const { grabs } = window as unknown as { grabs: Record<string, HTMLCanvasElement> };
      const [tile, gap, header] = [204, 4, 26];
      const heights = lines.map(({ width, height }) => Math.round((tile * height) / width));
      const sheet = Object.assign(document.createElement('canvas'), {
        width: 8 * (tile + gap) + gap,
        height: heights.reduce((sum, height) => sum + height + header + gap, gap),
      });
      const context = sheet.getContext('2d')!;
      context.fillStyle = '#1a2027';
      context.fillRect(0, 0, sheet.width, sheet.height);
      context.imageSmoothingQuality = 'high';
      let y = 0;
      lines.forEach(({ name, keys, labels }, row) => {
        context.fillStyle = '#e4ebf3';
        context.font = '600 14px system-ui, sans-serif';
        context.fillText(name, gap + 2, y + 18);
        y += header;
        keys.forEach((key, column) => {
          const x = gap + column * (tile + gap);
          context.drawImage(grabs[key]!, x, y, tile, heights[row]!);
          context.fillStyle = column === 7 ? '#4a5561' : '#9dabb9';
          context.font = '11px system-ui, sans-serif';
          context.fillText(labels[column]!, x + 5, y + 14);
          delete grabs[key];
        });
        y += heights[row]! + gap;
      });
      return sheet.toDataURL('image/webp', 0.88);
    }, rows);
    await saveDataUrl(`${EVIDENCE}/familias/${slug(family)}.webp`, url);
  }
});

for (const half of [0, 1]) test(`animations from exported sequences ${half + 1}/2`, async ({ page }, info) => {
  test.skip(info.project.name !== 'chrome');
  test.setTimeout(300_000);
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
  await openEditor(page);
  const dialog = page.getByRole('dialog');
  const fill = async (label: string, value: string) => {
    await dialog.getByLabel(label, { exact: true }).fill(value);
    await page.keyboard.press('Enter');
  };
  await mkdir(`${EVIDENCE}/animacoes`, { recursive: true });
  for (const preset of STARTER_LIBRARY.filter((_, i) => i % 2 === half)) {
    await openPreset(page, preset.name);
    await page.getByRole('button', { name: 'Exportar…' }).click();
    await dialog.getByRole('button', { name: 'Sequência' }).click();
    await fill('Quadros por segundo fps', '20');
    await fill('Largura px', '320');
    await dialog.getByLabel('Ampliação').selectOption('linear');
    await dialog.getByLabel('Fundo', { exact: true }).selectOption('solid');
    const { bytes } = await runExport(page);
    await dialog.getByRole('button', { name: 'Fechar' }).click();

    const frames = info.outputPath(preset.id);
    await mkdir(frames, { recursive: true });
    const files = await readZip(new Uint8Array(bytes), { entries: 1000, totalBytes: 1e9 });
    const images = [...files.keys()].filter((name) => name.endsWith('.png')).sort();
    for (const [i, name] of images.entries()) await writeFile(join(frames, `${i}.png`), files.get(name)!);
    execFileSync('ffmpeg', [
      '-v', 'error', '-y', '-framerate', '20', '-i', join(frames, '%d.png'),
      '-c:v', 'libwebp_anim', '-quality', '70', '-compression_level', '6', '-loop', '0',
      `${EVIDENCE}/animacoes/${preset.id}.webp`,
    ]);
    await rm(frames, { recursive: true });
  }
});
