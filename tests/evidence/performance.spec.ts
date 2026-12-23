import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import { serializeProject } from '../../src/persistence/projectJson';
import type { FrameTiming } from '../../src/editor/playback';
import { thousandParticles } from '../fixtures/projects';
import { expect, openEditor, test } from '../e2e/support';

const WARM_UP_MS = 3000;
const MEASURE_MS = 10_000;

function summary(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (q: number) => Number(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!.toFixed(2));
  return { p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) };
}

test('1,000 particles on a 512×512 canvas', async ({ page, headless }, info) => {
  // Frame pacing without a window says nothing about what the user sees.
  test.skip(headless, 'exige janela visível: npm run measure');
  await openEditor(page);
  await page.getByTestId('file-input').setInputFiles({
    name: 'medicao.json',
    mimeType: 'application/json',
    buffer: Buffer.from(serializeProject(thousandParticles())),
  });
  await page.waitForTimeout(WARM_UP_MS);
  const measured = await page.evaluate(async (duration) => {
    const { playback, renderer } = window.__VFX_DEBUG__;
    const frames: FrameTiming[] = [];
    playback.onFrame = (timing) => frames.push(timing);
    // Counts frames without the app: tells a browser or system stall from a slow app.
    let browserFrames = 0;
    let counting = true;
    const count = () => {
      browserFrames++;
      if (counting) requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
    await new Promise((done) => setTimeout(done, duration));
    counting = false;
    playback.onFrame = null;
    return {
      frames,
      browserFrames,
      visibility: document.visibilityState,
      userAgent: navigator.userAgent,
      pixelRatio: devicePixelRatio,
      renderer: renderer!.stats(),
    };
  }, MEASURE_MS);

  // Worst valid project: replaying all 30 s with 10,000 living particles, as one edit would.
  const worst = thousandParticles();
  const emitter = worst.layers[0]!;
  if (emitter.type !== 'emitter') throw new Error('fixture');
  const heavy = {
    ...worst,
    layers: [{ ...emitter, properties: { ...emitter.properties, ratePerSecond: 5000, maxParticles: 10_000 } }],
  };
  const worstReplayMs = await page.evaluate((source) => {
    const { store, playback } = window.__VFX_DEBUG__;
    store.load(source);
    playback.pause();
    playback.reset();
    const started = performance.now();
    playback.stepBy(3600);
    return performance.now() - started;
  }, heavy);

  const { frames } = measured;
  const alive = frames.map((frame) => frame.alive);
  const total = frames.reduce((sum, frame) => sum + frame.frameMs, 0);
  const report = {
    measuredAt: new Date().toISOString(),
    build: 'production (vite preview), visible window',
    machine: {
      cpu: os.cpus()[0]!.model.trim(),
      memoryGb: Math.round(os.totalmem() / 2 ** 30),
      os: `${os.type()} ${os.release()}`,
    },
    browser: { name: info.project.name, version: page.context().browser()!.version(), userAgent: measured.userAgent },
    backend: measured.renderer.backend,
    gpu: measured.renderer.gpu,
    pixelRatio: measured.pixelRatio,
    logicalCanvas: '512x512',
    warmUpMs: WARM_UP_MS,
    measuredMs: Math.round(total),
    frames: frames.length,
    independentBrowserFrames: measured.browserFrames,
    averageFps: Number(((frames.length * 1000) / total).toFixed(2)),
    aliveParticles: { min: Math.min(...alive), max: Math.max(...alive) },
    frameMs: summary(frames.map((frame) => frame.frameMs)),
    framesOver20Ms: frames.filter((frame) => frame.frameMs > 20).length,
    simulationCpuMs: summary(frames.map((frame) => frame.simulationMs)),
    renderSubmitCpuMs: summary(frames.map((frame) => frame.renderMs)),
    worstCaseReplayMs: Math.round(worstReplayMs),
    notes: [
      'worstCaseReplayMs: 3,600 steps with 10,000 living particles, the most one edit can replay.',
      'frameMs is the interval between animation frames and includes waiting for vsync.',
      'renderSubmitCpuMs is CPU time issuing WebGL calls; GPU time was not measured.',
      'Browser timers are rounded to 0.1 ms.',
    ],
  };
  await writeFile(`docs/evidence/performance-${info.project.name}.json`, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 1));
  // Validity of the measurement, not a performance gate: the target is only a candidate.
  expect(measured.visibility).toBe('visible');
  expect(Math.min(...alive)).toBeGreaterThanOrEqual(1000);
  expect(Math.max(...alive)).toBeLessThanOrEqual(1010);
  expect(frames.length).toBeGreaterThan(100);
});
