import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, openEditor, openText, test } from '../e2e/support';

/*
 * Headless comparison between versions of the editor, with the real GPU:
 *   BENCH_PROJECTS=<folder> BENCH_OUTPUT=<file> npx playwright test \
 *     --config playwright.evidence.config.ts bench --project chrome
 * The folder comes from `npm run bench -- --projects`. Frame pacing is not measured, since
 * it means nothing without a window: only CPU time, draw calls, resources and pixels.
 */
const { BENCH_PROJECTS: folder, BENCH_OUTPUT: output } = process.env;
test.skip(!folder || !output, 'só para comparar versões');
test.setTimeout(600_000);

test('draw calls, CPU time, resources and pixels', async ({ page }) => {
  await page.addInitScript(() => {
    const counter = { calls: 0 };
    Object.assign(window, { __CALLS__: counter });
    const target = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const original = target[name]!;
      target[name] = function (this: unknown, ...args: unknown[]) {
        counter.calls++;
        return original.apply(this, args);
      };
    }
  });
  await openEditor(page);
  await page.getByLabel('Fundo').first().selectOption('dark');
  const report: Record<string, unknown> = {};
  for (const file of readdirSync(folder!).filter((name) => name.endsWith('.json')).sort()) {
    const text = readFileSync(`${folder}/${file}`, 'utf8');
    const { projectId } = JSON.parse(text) as { projectId: string };
    await openText(page, file, text);
    await page.waitForFunction(
      (id) => window.__VFX_DEBUG__.store.getState().project.projectId === id,
      projectId,
    );
    report[file.replace('.vfx.json', '')] = await page.evaluate(async (long) => {
      const { playback, renderer } = window.__VFX_DEBUG__;
      const counter = (window as unknown as { __CALLS__: { calls: number } }).__CALLS__;
      const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      playback.pause();
      playback.reset();
      const total = playback.getState().durationSteps;
      const count = 12;
      const hashes: string[] = [];
      const calls: number[] = [];
      const render: number[] = [];
      for (let i = 1; i <= count; i++) {
        const goal = Math.max(1, Math.round((Math.min(total, long ? 1200 : total) * i) / (count + 1)));
        playback.stepBy(goal - playback.getState().step);
        await drawn();
        const before = counter.calls;
        playback.onFrame = ({ renderMs }) => render.push(renderMs);
        playback.invalidate();
        await drawn();
        playback.onFrame = null;
        calls.push(counter.calls - before);
        const { pixels } = renderer!.readPixels()!;
        const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(pixels));
        hashes.push(Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join(''));
      }
      const { managedTextures, layerViews } = renderer!.stats();
      return {
        drawCallsPerFrame: Math.max(...calls),
        renderCpuMs: Number((render.reduce((a, b) => a + b, 0) / render.length).toFixed(3)),
        managedTextures,
        layerViews,
        hashes,
      };
    }, file.startsWith('extremo') || file.startsWith('particulas') || file.startsWith('composicao'));
    await page.evaluate(() => window.__VFX_DEBUG__.store.markSaved(window.__VFX_DEBUG__.store.getState().project));
  }
  writeFileSync(output!, `${JSON.stringify(report, null, 2)}\n`);
  expect(Object.keys(report).length).toBeGreaterThan(0);
});
