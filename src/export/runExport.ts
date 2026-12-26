import { Simulation } from '../core/simulation/simulation';
import type { Snapshot } from '../core/simulation/snapshot';
import type { PublicationIdentity } from '../interop/publication';
import { recipeImagePath, type RecipeVersion } from '../interop/recipe';
import { usedAssets, type Project } from '../model/project';
import { bytesFromBase64 } from '../persistence/base64';
import { jsonBytes } from '../persistence/bytes';
import type { OutputFile } from '../persistence/projectFiles';
import { ZipWriter } from '../persistence/zip';
import type { FrameFormat } from '../renderer/frameRenderer';
import { framesMetadata } from './metadata';
import { placeFrame, type RasterPlan, type SheetLayout } from './plan';
import { encodePng, type PixelImage } from './png';
import { packPublication } from './publication';
import { effectRecipe } from './recipe';

/** The part of the frame renderer that an export needs. */
export interface FrameSource {
  setProject(project: Project): void;
  draw(snapshot: Snapshot, format: FrameFormat): PixelImage;
}

export interface ExportProgress {
  readonly done: number;
  readonly total: number;
}

export interface ExportControl {
  readonly signal: AbortSignal;
  readonly onProgress: (progress: ExportProgress) => void;
}

/** Longest stretch of work before the page can handle input and paint. */
const SLICE_MS = 12;

/** Unlike timers, messages are not delayed when the tab is in the background. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/** Yields to the page when due; throws once the export was cancelled. */
function createPause(signal: AbortSignal): () => Promise<void> {
  let resumed = performance.now();
  return async () => {
    signal.throwIfAborted();
    if (performance.now() - resumed < SLICE_MS) return;
    await nextTask();
    resumed = performance.now();
    signal.throwIfAborted();
  };
}

export function frameFormat({ frame, settings }: Pick<RasterPlan, 'frame' | 'settings'>): FrameFormat {
  return { ...frame, smoothing: settings.smoothing, background: settings.background };
}

/** Pixels of one sheet, reused for all of them. */
class SheetBuffer implements PixelImage {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
  private readonly words: Uint32Array;

  constructor(
    { width, height }: SheetLayout,
    private readonly background: string | null,
  ) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8ClampedArray(width * height * 4);
    this.words = new Uint32Array(this.pixels.buffer);
    this.clear();
  }

  /** Gaps and empty cells look like the background of the frames. */
  clear(): void {
    if (!this.background) return void this.words.fill(0);
    const rgb = Number.parseInt(this.background.slice(1), 16);
    const pixel = new Uint8Array([rgb >> 16, (rgb >> 8) & 0xff, rgb & 0xff, 255]);
    this.words.fill(new Uint32Array(pixel.buffer)[0]!);
  }

  draw(image: PixelImage, x: number, y: number): void {
    const stride = image.width * 4;
    for (let row = 0; row < image.height; row++) {
      const from = row * stride;
      this.pixels.set(image.pixels.subarray(from, from + stride), ((y + row) * this.width + x) * 4);
    }
  }
}

/**
 * Draws the planned frames, always from the simulation clock and never from the playback.
 * Holds one frame and one sheet at a time, besides the finished PNG files. Nothing is
 * returned if it fails or is cancelled.
 */
export async function exportRaster(plan: RasterPlan, source: FrameSource, control: ExportControl): Promise<OutputFile> {
  const { project, settings, samples, frame, layout, files } = plan;
  const pause = createPause(control.signal);
  const format = frameFormat(plan);
  const simulation = new Simulation(project);
  source.setProject(project);
  const total = samples.length;
  const drawFrame = (index: number) => {
    simulation.seek(samples[index]!.step);
    return source.draw(simulation.snapshot(), format);
  };
  control.onProgress({ done: 0, total });
  await nextTask(); // shows the progress before the first long step

  if (plan.kind === 'image') {
    const png = await encodePng(drawFrame(0), pause);
    control.onProgress({ done: 1, total });
    return { name: files[0]!, data: new Blob([png], { type: 'image/png' }), description: 'Imagem PNG' };
  }

  const zip = new ZipWriter();
  await zip.add({ name: `${settings.prefix}.json`, data: jsonBytes(framesMetadata(plan)), compress: true });
  const sheet = layout && new SheetBuffer(layout, settings.background);
  for (let index = 0; index < total; index++) {
    const image = drawFrame(index);
    if (!sheet) await zip.add({ name: files[index]!, data: await encodePng(image, pause) });
    else {
      const place = placeFrame(index, frame, layout, settings);
      sheet.draw(image, place.x, place.y);
      if (index + 1 === total || placeFrame(index + 1, frame, layout, settings).sheet !== place.sheet) {
        await zip.add({ name: files[place.sheet]!, data: await encodePng(sheet, pause) });
        sheet.clear();
      }
    }
    control.onProgress({ done: index + 1, total });
    await pause();
  }
  const suffix = layout ? 'spritesheet' : 'frames';
  return { name: `${settings.prefix}-${suffix}.zip`, data: zip.finish(), description: 'Pacote ZIP' };
}

export async function exportRecipe(project: Project, prefix: string, version: RecipeVersion): Promise<OutputFile> {
  const zip = new ZipWriter();
  await zip.add({ name: 'recipe.json', data: jsonBytes(effectRecipe(project, version)), compress: true });
  for (const { id, data } of usedAssets(project)) {
    await zip.add({ name: recipeImagePath(id), data: bytesFromBase64(data) });
  }
  return { name: `${prefix}-recipe.zip`, data: zip.finish(), description: 'Pacote ZIP' };
}

export async function exportPublication(
  project: Project,
  identity: PublicationIdentity,
  version: RecipeVersion,
): Promise<OutputFile> {
  const data = await packPublication(project, identity, new Date().toISOString(), version);
  return { name: `${identity.effectId}-r${identity.revision}-publication.zip`, data, description: 'Pacote ZIP' };
}
