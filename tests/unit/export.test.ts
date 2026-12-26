import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../src/core/simulation/snapshot';
import { blendingOf, framesMetadata } from '../../src/export/metadata';
import {
  frameSize,
  layoutSheets,
  placeFrame,
  planRaster,
  sampleFrames,
  type ExportSettings,
  type SheetOptions,
} from '../../src/export/plan';
import { encodePng as encodeExport } from '../../src/export/png';
import { effectRecipe } from '../../src/export/recipe';
import { exportRaster, exportRecipe, type ExportProgress, type FrameSource } from '../../src/export/runExport';
import type { Project } from '../../src/model/project';
import { serializeProject } from '../../src/persistence/projectJson';
import { readZip } from '../../src/persistence/zip';
import { PRESETS } from '../../src/presets/presets';
import { decodePng } from '../fixtures/png';
import { emitterLayer, haloLayer, project, sheetAsset, spriteLayer } from '../fixtures/projects';

const settings = (overrides: Partial<ExportSettings> = {}): ExportSettings => ({
  kind: 'sequence',
  contract: 'auto',
  scale: 1,
  smoothing: false,
  background: null,
  fps: 30,
  startMs: 0,
  endMs: 1000,
  columns: 0,
  rows: 0,
  spacing: 0,
  padding: 0,
  order: 'rows',
  maxSidePx: 4096,
  prefix: 'efeito',
  firstNumber: 0,
  digits: 4,
  publication: { effectId: '', consumer: '', baseRevision: '0', revision: '1' },
  ...overrides,
});

describe('frame sampling', () => {
  const steps = (fps: number, startMs = 0, endMs = 2000) =>
    sampleFrames(project(), { fps, startMs, endMs }).map((sample) => sample.step);

  it('shows every step once at the simulation rate, without the empty step 0', () => {
    expect(steps(120)).toEqual(Array.from({ length: 240 }, (_, i) => i + 1));
  });

  it('gives ceil(duration × fps) frames at t = i / fps', () => {
    expect(steps(30, 0, 200)).toEqual([1, 5, 9, 13, 17, 21]);
    expect(steps(24, 0, 100)).toEqual([1, 6, 11]);
    expect(steps(50, 0, 100)).toEqual([1, 3, 5, 8, 10]);
    expect(steps(7, 0, 1000)).toHaveLength(7);
    expect(steps(7, 0, 1001)).toHaveLength(7);
    expect(steps(7, 0, 1100)).toHaveLength(8);
    expect(sampleFrames(project(), { fps: 8, startMs: 500, endMs: 1000 }).map((s) => s.timeMs)).toEqual([0, 125, 250, 375]);
  });

  it('continues a range where the previous one ended, and stops with the project', () => {
    expect([...steps(60, 0, 1000), ...steps(60, 1000, 2000)]).toEqual(steps(60));
    expect(steps(60, 0, 30_000)).toEqual(steps(60));
    for (const fps of [1, 7, 24, 25, 59, 60, 119, 120]) expect(Math.max(...steps(fps))).toBeLessThanOrEqual(240);
  });

  it.each([
    [0, 0, 1000],
    [121, 0, 1000],
    [29.97, 0, 1000],
    [Number.NaN, 0, 1000],
    [30, 1000, 1000],
    [30, 5000, 6000],
  ])('refuses fps %d from %d to %d', (fps, startMs, endMs) => {
    expect(() => sampleFrames(project(), { fps, startMs, endMs })).toThrow();
  });
});

describe('sheet layout', () => {
  const frame = { width: 100, height: 50 };
  const layout = (count: number, options: Partial<SheetOptions> = {}) => layoutSheets(count, frame, settings(options));

  it('finds a compact grid on its own', () => {
    expect(layout(8)).toEqual({ columns: 2, rows: 4, width: 200, height: 200, sheets: 1 });
    expect(layout(1)).toMatchObject({ columns: 1, rows: 1 });
    const { columns, rows } = layoutSheets(17, { width: 64, height: 64 }, settings());
    expect(columns * rows).toBeGreaterThanOrEqual(17);
    expect(Math.max(columns, rows)).toBe(5);
  });

  it('keeps what was asked and derives the rest', () => {
    expect(layout(10, { columns: 4 })).toMatchObject({ columns: 4, rows: 3, sheets: 1 });
    expect(layout(10, { rows: 2 })).toMatchObject({ columns: 5, rows: 2, sheets: 1 });
    expect(layout(10, { columns: 5, spacing: 3, padding: 7 })).toMatchObject({ width: 526, height: 117 });
  });

  it('splits into equal sheets when the grid or the size is exceeded', () => {
    expect(layout(10, { columns: 2, rows: 2 })).toMatchObject({ width: 200, height: 100, sheets: 3 });
    const split = layoutSheets(100, { width: 512, height: 512 }, settings({ maxSidePx: 2048 }));
    expect(split).toEqual({ columns: 4, rows: 4, width: 2048, height: 2048, sheets: 7 });
  });

  it('refuses what cannot fit', () => {
    expect(() => layoutSheets(1, { width: 2000, height: 10 }, settings({ maxSidePx: 1024 }))).toThrow('não cabe');
    expect(() => layout(10, { columns: 11, maxSidePx: 1024 })).toThrow('10 colunas');
    expect(() => layout(10, { rows: 21, maxSidePx: 1024 })).toThrow('20 linhas');
  });

  it.each(['rows', 'columns'] as const)('places frames by %s inside the sheet and without overlap', (order) => {
    const options = settings({ columns: 3, rows: 2, spacing: 5, padding: 9, order });
    const grid = layoutSheets(13, frame, options);
    const places = Array.from({ length: 13 }, (_, i) => placeFrame(i, frame, grid, options));
    expect(places[1]).toEqual(order === 'rows' ? { sheet: 0, x: 114, y: 9 } : { sheet: 0, x: 9, y: 64 });
    expect(places[6]).toEqual({ sheet: 1, x: 9, y: 9 });
    expect(new Set(places.map((place) => JSON.stringify(place))).size).toBe(13);
    for (const { x, y } of places) {
      expect(x + frame.width + 9).toBeLessThanOrEqual(grid.width);
      expect(y + frame.height + 9).toBeLessThanOrEqual(grid.height);
    }
  });
});

describe('plan', () => {
  it('scales the canvas and refuses extreme sizes', () => {
    expect(frameSize({ width: 100, height: 33 }, 0.5)).toEqual({ width: 50, height: 17 });
    expect(() => frameSize({ width: 1024, height: 16 }, 8)).toThrow('4096 px');
    expect(() => frameSize({ width: 16, height: 16 }, 0)).toThrow();
    expect(() => frameSize({ width: 16, height: 16 }, Number.NaN)).toThrow();
  });

  it('names files and estimates memory', () => {
    const sequence = planRaster(project(), settings({ endMs: 100, firstNumber: 9, digits: 2 }), 0);
    expect(sequence.files).toEqual(['efeito_09.png', 'efeito_10.png', 'efeito_11.png']);
    expect([sequence.totalBytes, sequence.peakBytes]).toEqual([3 * 65536, 65536]);
    const sheets = planRaster(project(), settings({ kind: 'sheet', columns: 2, rows: 1, endMs: 100 }), 0);
    expect(sheets.files).toEqual(['efeito_01.png', 'efeito_02.png']);
    expect([sheets.totalBytes, sheets.peakBytes]).toEqual([4 * 65536, 3 * 65536]);
    expect(planRaster(project(), settings({ kind: 'image' }), 77).samples).toEqual([{ timeMs: 0, step: 77 }]);
  });

  it('refuses unsafe names and exports beyond the limits', () => {
    for (const prefix of ['', '../x', 'a b', 'ação', 'x'.repeat(65)]) {
      expect(() => planRaster(project(), settings({ prefix }), 0)).toThrow('nome');
    }
    const long = project({ durationMs: 30_000 });
    expect(() => planRaster(long, settings({ fps: 120, endMs: 30_000, scale: 8 }), 0)).toThrow('4 GB');
  });
});

describe('metadata', () => {
  const source = project({
    loop: true,
    assets: [sheetAsset({ author: 'Autora', license: 'CC BY 4.0' }), sheetAsset({ id: 'livre' }), sheetAsset({ id: 'sem-uso', author: 'X' })],
    layers: [spriteLayer(), spriteLayer({ assetId: 'livre' }, { id: 'b' }), spriteLayer({ assetId: 'sem-uso' }, { id: 'c', visible: false })],
  });

  it('describes a spritesheet completely', () => {
    const options = settings({ kind: 'sheet', columns: 2, rows: 1, endMs: 100, scale: 0.5, spacing: 1, padding: 2 });
    expect(framesMetadata(planRaster(source, options, 0))).toEqual({
      format: 'vfx-studio-frames',
      formatVersion: 1,
      generator: 'VFX Studio',
      kind: 'spritesheet',
      effect: { id: 'teste', name: 'Teste', author: '' },
      fps: 30,
      frameCount: 3,
      durationMs: 100,
      loop: true,
      frameSize: { width: 64, height: 64 },
      anchor: { x: 32, y: 32, normalizedX: 0.5, normalizedY: 0.5 },
      alpha: 'straight',
      blending: { layers: 'normal', recommended: 'normal', exact: true },
      images: [1, 2].map((n) => ({ file: `efeito_0${n}.png`, width: 133, height: 68 })),
      sheet: { columns: 2, rows: 1, spacing: 1, padding: 2, order: 'rows' },
      frames: [
        { index: 0, image: 0, x: 2, y: 2, width: 64, height: 64, timeMs: 0, durationMs: 1000 / 30, step: 1 },
        { index: 1, image: 0, x: 67, y: 2, width: 64, height: 64, timeMs: 1000 / 30, durationMs: 1000 / 30, step: 5 },
        { index: 2, image: 1, x: 2, y: 2, width: 64, height: 64, timeMs: 2000 / 30, durationMs: 1000 / 30, step: 9 },
      ],
      source: {
        schemaVersion: 3,
        canvas: { width: 128, height: 128 },
        projectDurationMs: 2000,
        startMs: 0,
        endMs: 100,
        seed: 7,
        simulationHz: 120,
        scale: 0.5,
        scaling: 'nearest',
        background: null,
      },
      credits: [{ name: 'Folha de teste', author: 'Autora', license: 'CC BY 4.0' }],
    });
  });

  it('recommends a blend from the visible layers only', () => {
    const add = haloLayer();
    const normal = emitterLayer();
    expect(blendingOf(project({ layers: [add] }), false)).toEqual({ layers: 'add', recommended: 'add', exact: true });
    expect(blendingOf(project({ layers: [add, normal] }), false)).toEqual({ layers: 'mixed', recommended: 'normal', exact: false });
    expect(blendingOf(project({ layers: [add, { ...normal, visible: false }] }), false).layers).toBe('add');
    expect(blendingOf(project({ layers: [add] }), true)).toMatchObject({ recommended: 'normal', exact: false });
  });
});

describe('recipe', () => {
  it('keeps every active setting and drops what only the editor needs', () => {
    const source = project({
      assets: [sheetAsset({ author: 'Autora' }), sheetAsset({ id: 'sem-uso' })],
      layers: [
        emitterLayer({ shape: 'image', assetId: 'folha', trailEnabled: true, trailMs: 123 }, { blend: 'add' }),
        emitterLayer({ emissionMode: 'burst', burstCount: 3 }, { id: 'b', scaleX: -2 }),
        haloLayer({ pulseHz: 3 }),
        haloLayer({}, { id: 'oculto', visible: false }),
        spriteLayer({ anchorY: 1 }),
      ],
    });
    const recipe = effectRecipe(source, 1) as any;
    expect(recipe).toMatchObject({
      format: 'vfx-studio-recipe',
      formatVersion: 1,
      canvas: { width: 128, height: 128 },
      timeline: { durationMs: 2000, loop: false },
      simulation: { stepsPerSecond: 120, seed: 7 },
    });
    expect(recipe.images).toHaveLength(1);
    expect(recipe.images[0]).toMatchObject({ id: 'folha', file: 'images/folha.png', author: 'Autora', filter: 'nearest' });
    expect(recipe.images[0]).not.toHaveProperty('data');
    expect(recipe.layers.map((layer: any) => [layer.id, layer.type, layer.blend])).toEqual([
      ['emissor', 'emitter', 'add'], ['b', 'emitter', 'normal'], ['halo', 'halo', 'add'], ['sprite', 'sprite', 'normal'],
    ]);
    const [first, second, halo, sprite] = recipe.layers;
    expect(first.emitter.appearance.visual).toEqual({ type: 'image', image: 'folha', frames: { mode: 'life' } });
    expect(first.emitter.appearance.color).toEqual((source.layers[0] as any).properties.colorOverLife);
    expect(first.emitter.emission).toEqual({ mode: 'continuous', ratePerSecond: 60, maxParticles: 500, area: { shape: 'disc', radiusPx: 0 } });
    expect(first.emitter.trail.persistenceMs).toBe(123);
    expect(second.emitter.emission).toMatchObject({ mode: 'burst', count: 3 });
    expect(second.emitter.trail).toBeNull();
    expect(second.transform.scaleX).toBe(-2);
    expect(halo.halo.pulse.frequencyHz).toBe(3);
    expect(sprite.sprite.anchor).toEqual({ x: 0.5, y: 1 });
  });

  /** Every value of the project must reach the recipe, so a new field is not forgotten. */
  it.each([1, 2] as const)('carries every emitter, halo and sprite field in version %i', (version) => {
    const numbers = (value: unknown): number[] =>
      typeof value === 'number' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(numbers) : [];
    let next = 1000;
    const marked = (properties: object) =>
      Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, typeof value === 'number' ? next++ : value]));
    const inactive = { burstCount: 0, framesPerSecond: 0, trailWidthPx: 0 };
    const layers = [emitterLayer({ trailEnabled: true }), haloLayer(), spriteLayer()].map((layer) => ({
      ...layer,
      properties: { ...marked(layer.properties), ...(layer.type === 'emitter' && inactive) },
    })) as unknown as Project['layers'];
    const written = new Set(numbers(effectRecipe(project({ layers }), version)));
    for (let value = 1000; value < next; value++) {
      const [layer, field] = layers.flatMap((l) => Object.entries(l.properties).filter(([, v]) => v === value).map(([k]) => [l.type, k]))[0] ?? [];
      if (field) expect(written, `${layer}.${field}`).toContain(value);
    }
  });

  it('packs the original images', async () => {
    const source = project({ assets: [sheetAsset()], layers: [spriteLayer()] });
    const file = await exportRecipe(source, 'teste', 1);
    expect(file.name).toBe('teste-recipe.zip');
    const files = await readZip(new Uint8Array(await file.data.arrayBuffer()), { entries: 9, totalBytes: 1e6 });
    expect([...files.keys()]).toEqual(['recipe.json', 'images/folha.png']);
    expect(Buffer.from(files.get('images/folha.png')!).toString('base64')).toBe(sheetAsset().data);
  });
});

describe('PNG encoder', () => {
  it('stores straight alpha that gives the original colours back', async () => {
    const [width, height] = [256, 200];
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const alpha = i % 256;
      const scale = (i >> 8) / (height - 1);
      pixels.set([alpha, Math.round(alpha * scale), 0, alpha], i * 4);
    }
    const file = await encodeExport({ width, height, pixels });
    const decoded = decodePng(file);
    expect([decoded.width, decoded.height]).toEqual([width, height]);
    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = decoded.rgba[i + 3]!;
      const again = [0, 1, 2].map((c) => Math.round((decoded.rgba[i + c]! * alpha) / 255));
      if (again.some((value, c) => value !== pixels[i + c]) || alpha !== pixels[i + 3]) {
        throw new Error(`pixel ${i / 4}: ${again},${alpha} ≠ ${pixels.slice(i, i + 4)}`);
      }
    }
    expect(decoded.at(0, 0)).toEqual([0, 0, 0, 0]);
    expect(await encodeExport({ width, height, pixels })).toEqual(file);
  });

  it('gives up when the pause throws', async () => {
    const image = { width: 1024, height: 1024, pixels: new Uint8ClampedArray(1024 * 1024 * 4) };
    await expect(encodeExport(image, () => Promise.reject(new Error('parar')))).rejects.toThrow('parar');
  });
});

/** Paints each frame with its simulation step, so files tell what they hold. */
function fakeSource() {
  const drawn: number[] = [];
  const source: FrameSource = {
    setProject: () => {},
    draw: ({ step }: Snapshot, { width, height }) => {
      drawn.push(step);
      const pixels = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < pixels.length; i += 4) pixels.set([step, 0, 0, 255], i);
      return { width, height, pixels };
    },
  };
  return { source, drawn };
}

describe('running an export', () => {
  const small = project({ canvas: { width: 16, height: 16 } });
  async function run(overrides: Partial<ExportSettings>, step = 0) {
    const { source, drawn } = fakeSource();
    const progress: ExportProgress[] = [];
    const plan = planRaster(small, settings({ endMs: 100, ...overrides }), step);
    const control = { signal: new AbortController().signal, onProgress: (value: ExportProgress) => progress.push(value) };
    const file = await exportRaster(plan, source, control);
    return { file, drawn, progress, bytes: new Uint8Array(await file.data.arrayBuffer()) };
  }
  const unzip = (bytes: Uint8Array<ArrayBuffer>) => readZip(bytes, { entries: 5000, totalBytes: 1e8 });

  it('exports the current step as a plain PNG', async () => {
    const { file, bytes } = await run({ kind: 'image' }, 42);
    expect([file.name, file.data.type]).toEqual(['efeito.png', 'image/png']);
    expect(decodePng(bytes).at(3, 3)).toEqual([42, 0, 0, 255]);
  });

  it('writes a sequence in time order, with metadata', async () => {
    const { file, bytes, progress, drawn } = await run({ kind: 'sequence' });
    expect(file.name).toBe('efeito-frames.zip');
    const files = await unzip(bytes);
    expect([...files.keys()]).toEqual(['efeito.json', 'efeito_0000.png', 'efeito_0001.png', 'efeito_0002.png']);
    const metadata = JSON.parse(new TextDecoder().decode(files.get('efeito.json')));
    expect(metadata.kind).toBe('sequence');
    for (const frame of metadata.frames) {
      const image = decodePng(files.get(metadata.images[frame.image].file)!);
      expect(image.at(0, 0)).toEqual([frame.step, 0, 0, 255]);
    }
    expect(drawn).toEqual([1, 5, 9]);
    expect(progress).toEqual([0, 1, 2, 3].map((done) => ({ done, total: 3 })));
    expect((await run({ kind: 'sequence' })).bytes).toEqual(bytes);
  });

  it.each([null, '#102030'] as const)('puts each frame of a sheet where the metadata says (background %s)', async (background) => {
    const { bytes } = await run({ kind: 'sheet', columns: 2, rows: 1, spacing: 3, padding: 2, background });
    const files = await unzip(bytes);
    const metadata = JSON.parse(new TextDecoder().decode(files.get('efeito.json')));
    expect(metadata.images).toHaveLength(2);
    const images = metadata.images.map(({ file }: { file: string }) => decodePng(files.get(file)!));
    const gap = background ? [16, 32, 48, 255] : [0, 0, 0, 0];
    for (const { image, x, y, width, height, step } of metadata.frames) {
      const sheet = images[image];
      expect(sheet.at(x, y)).toEqual([step, 0, 0, 255]);
      expect(sheet.at(x + width - 1, y + height - 1)).toEqual([step, 0, 0, 255]);
      expect(sheet.at(x - 1, y)).toEqual(gap);
      expect(sheet.at(x + width, y + height - 1)).toEqual(gap);
    }
    // The empty cell of the last sheet holds nothing of the previous one.
    expect(images[1].at(2 + 16 + 3, 2)).toEqual(gap);
  });

  it('stops when cancelled, without a file', async () => {
    const { source, drawn } = fakeSource();
    const abort = new AbortController();
    const plan = planRaster(small, settings({ endMs: 2000 }), 0);
    const onProgress = ({ done }: ExportProgress) => done === 3 && abort.abort();
    await expect(exportRaster(plan, source, { signal: abort.signal, onProgress })).rejects.toThrow(/abort/i);
    expect(drawn).toHaveLength(3);
  });

  it('never changes the project', async () => {
    const source = PRESETS[5]!.project;
    const before = serializeProject(source);
    const { source: frames } = fakeSource();
    const plan = planRaster(source, settings({ kind: 'sheet', endMs: 100 }), 0);
    await exportRaster(plan, frames, { signal: new AbortController().signal, onProgress: () => {} });
    await exportRecipe(source, 'x', 1);
    expect(serializeProject(source)).toBe(before);
  });
});
