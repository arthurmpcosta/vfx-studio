import { layerAssetId, type Asset, type BlendMode, type Project } from '../model/project';
import { placeFrame, type RasterPlan } from './plan';

/** See docs/formats/frames.md. Raise the version when a field changes meaning or goes away. */
export const FRAMES_FORMAT = 'vfx-studio-frames';
export const FRAMES_VERSION = 1;

/** Images drawn by visible layers. */
export function usedAssets({ layers, assets }: Project): readonly Asset[] {
  const used = new Set(layers.filter((layer) => layer.visible).map(layerAssetId));
  return assets.filter((asset) => used.has(asset.id));
}

export interface Blending {
  /** Blend modes of the visible layers. */
  readonly layers: BlendMode | 'mixed';
  /** How to draw the images over a scene. */
  readonly recommended: BlendMode;
  /** Whether drawing them so repeats the preview over any background, apart from rounding. */
  readonly exact: boolean;
}

/**
 * An image with ordinary transparency can say "cover" or "add", not both at once.
 * Effects whose layers all agree survive if drawn that way; mixed ones only
 * approximately, more so over light backgrounds.
 */
export function blendingOf(project: Project, opaque: boolean): Blending {
  const modes = new Set(project.layers.filter((layer) => layer.visible).map((layer) => layer.blend));
  const layers = modes.size > 1 ? 'mixed' : ([...modes][0] ?? 'normal');
  if (opaque) return { layers, recommended: 'normal', exact: false };
  return { layers, recommended: layers === 'add' ? 'add' : 'normal', exact: layers !== 'mixed' };
}

export function framesMetadata(plan: RasterPlan): object {
  const { project, settings, frame, samples, layout, files } = plan;
  const { fps, scale, smoothing, background } = settings;
  const image = layout ?? frame;
  return {
    format: FRAMES_FORMAT,
    formatVersion: FRAMES_VERSION,
    generator: 'VFX Studio',
    kind: layout ? 'spritesheet' : 'sequence',
    effect: { id: project.projectId, name: project.metadata.name, author: project.metadata.author },
    fps,
    frameCount: samples.length,
    durationMs: (samples.length * 1000) / fps,
    loop: project.loop,
    frameSize: frame,
    // The effect's origin, at the same place in every frame.
    anchor: { x: frame.width / 2, y: frame.height / 2, normalizedX: 0.5, normalizedY: 0.5 },
    alpha: background ? 'opaque' : 'straight',
    blending: blendingOf(project, background !== null),
    images: files.map((file) => ({ file, width: image.width, height: image.height })),
    sheet: layout && {
      columns: layout.columns,
      rows: layout.rows,
      spacing: settings.spacing,
      padding: settings.padding,
      order: settings.order,
    },
    frames: samples.map(({ timeMs, step }, index) => {
      const place = layout ? placeFrame(index, frame, layout, settings) : { sheet: index, x: 0, y: 0 };
      return {
        index,
        image: place.sheet,
        x: place.x,
        y: place.y,
        width: frame.width,
        height: frame.height,
        timeMs,
        durationMs: 1000 / fps,
        step,
      };
    }),
    source: {
      schemaVersion: project.schemaVersion,
      canvas: project.canvas,
      projectDurationMs: project.durationMs,
      startMs: settings.startMs,
      endMs: Math.min(settings.endMs, project.durationMs),
      seed: project.seed,
      simulationHz: project.simulationHz,
      scale,
      scaling: smoothing ? 'linear' : 'nearest',
      background,
    },
    credits: usedAssets(project)
      .filter(({ author, license }) => author || license)
      .map(({ name, author, license }) => ({ name, author, license })),
  };
}
