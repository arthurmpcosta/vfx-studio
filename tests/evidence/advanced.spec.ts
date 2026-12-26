import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { serializeProject } from '../../src/persistence/projectJson';
import { readZip } from '../../src/persistence/zip';
import { goToStep, openEditor, openText, runExport, test } from '../e2e/support';
import { EXAMPLES, type Example } from '../fixtures/advanced';

/**
 * The gallery of V0.3, drawn by the production build: sheets read from the preview, over the
 * dark and the light backdrop, and animations from the PNG sequences it exports.
 */
const EVIDENCE = 'docs/evidence/v0.3';
const idOf = ({ project }: Example) => project.projectId.replace('exemplo-', '');

test('sheets', async ({ page }, info) => {
  test.skip(info.project.name !== 'chrome');
  test.setTimeout(180_000);
  await openEditor(page);
  await mkdir(`${EVIDENCE}/galeria`, { recursive: true });
  for (const example of EXAMPLES) {
    const { project, shownMs } = example;
    await openText(page, 'exemplo.vfx.json', serializeProject(project));
    await page.waitForFunction((id) => window.__VFX_DEBUG__.store.getState().project.projectId === id, project.projectId);
    for (const [row, background] of (['dark', 'light'] as const).entries()) {
      await page.getByLabel('Fundo').selectOption(background);
      for (const [column, ms] of shownMs.entries()) {
        await goToStep(page, Math.max(1, Math.round((ms * project.simulationHz) / 1000)));
        await page.evaluate(
          ([x, y, columns, label]) => {
            const { pixels, width, height } = window.__VFX_DEBUG__.renderer!.readPixels()!;
            const frame = Object.assign(document.createElement('canvas'), { width, height });
            frame.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
            const [w, h, gap] = [300, Math.round((300 * height) / width), 4];
            const holder = window as unknown as { sheet: HTMLCanvasElement };
            if (x === 0 && y === 0) {
              holder.sheet = Object.assign(document.createElement('canvas'), { width: columns * (w + gap) + gap, height: 2 * (h + gap) + gap });
            }
            const context = holder.sheet.getContext('2d')!;
            context.imageSmoothingQuality = 'high';
            context.drawImage(frame, gap + x * (w + gap), gap + y * (h + gap), w, h);
            context.fillStyle = y ? '#4a5561' : '#9dabb9';
            context.font = '12px system-ui, sans-serif';
            context.fillText(label, gap + x * (w + gap) + 6, gap + y * (h + gap) + 16);
          },
          [column, row, shownMs.length, `${ms} ms`] as const,
        );
      }
    }
    const url = await page.evaluate(() => (window as unknown as { sheet: HTMLCanvasElement }).sheet.toDataURL('image/webp', 0.88));
    const path = `${EVIDENCE}/galeria/${idOf(example)}.webp`;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  }
});

test('animations', async ({ page }, info) => {
  test.skip(info.project.name !== 'chrome');
  test.setTimeout(300_000);
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
  await openEditor(page);
  const dialog = page.getByRole('dialog');
  await mkdir(`${EVIDENCE}/animacoes`, { recursive: true });
  for (const example of EXAMPLES) {
    await openText(page, 'exemplo.vfx.json', serializeProject(example.project));
    await page.waitForFunction((id) => window.__VFX_DEBUG__.store.getState().project.projectId === id, example.project.projectId);
    await page.getByRole('button', { name: 'Exportar…' }).click();
    await dialog.getByRole('button', { name: 'Sequência' }).click();
    for (const [label, value] of [['Quadros por segundo fps', '30'], ['Largura px', '384']] as const) {
      await dialog.getByLabel(label, { exact: true }).fill(value);
      await page.keyboard.press('Enter');
    }
    await dialog.getByLabel('Ampliação').selectOption('linear');
    await dialog.getByLabel('Fundo', { exact: true }).selectOption('solid');
    const { bytes } = await runExport(page);
    await dialog.getByRole('button', { name: 'Fechar' }).click();

    const frames = info.outputPath(idOf(example));
    await mkdir(frames, { recursive: true });
    const files = await readZip(new Uint8Array(bytes), { entries: 1000, totalBytes: 1e9 });
    const images = [...files.keys()].filter((name) => name.endsWith('.png')).sort();
    for (const [i, name] of images.entries()) await writeFile(join(frames, `${i}.png`), files.get(name)!);
    execFileSync('ffmpeg', [
      '-v', 'error', '-y', '-framerate', '30', '-i', join(frames, '%d.png'),
      '-c:v', 'libwebp_anim', '-quality', '75', '-compression_level', '6', '-loop', '0',
      `${EVIDENCE}/animacoes/${idOf(example)}.webp`,
    ]);
    await rm(frames, { recursive: true });
  }
});
