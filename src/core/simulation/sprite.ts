import type { SpriteLayer, SpriteProperties } from '../../model/project';
import { lerpColor, parseColor } from '../curves/interpolate';
import type { LayerPose } from './pose';
import type { SpriteSnapshot } from './snapshot';
import { windowFade } from './window';

/** Frame shown after `elapsedSeconds`, limited to the frames the asset really has. */
export function spriteFrame(p: SpriteProperties, elapsedSeconds: number, assetFrames: number): number {
  const first = Math.min(p.firstFrame, assetFrames - 1);
  const count = Math.max(1, Math.min(p.lastFrame, assetFrames - 1) - first + 1);
  const played = Math.floor(elapsedSeconds * p.framesPerSecond + 1e-9);
  switch (p.playback) {
    case 'once':
      return first + Math.min(played, count - 1);
    case 'loop':
      return first + (played % count);
    case 'pingpong': {
      const position = played % Math.max(1, 2 * count - 2);
      return first + (position < count ? position : 2 * count - 2 - position);
    }
  }
}

/** Like a halo, a sprite is a pure function of the step. */
export function spriteSnapshot(
  layer: SpriteLayer,
  { placement, opacity }: LayerPose,
  step: number,
  hz: number,
  assetFrames: number,
): SpriteSnapshot {
  const p = layer.properties;
  const { local, fade } = windowFade(layer, p, step, hz);
  const tint = parseColor(p.tint);
  return {
    kind: 'sprite',
    layerId: layer.id,
    blend: layer.blend,
    ...placement,
    assetId: p.assetId,
    // The first visible step shows the first frame.
    frame: spriteFrame(p, Math.max(0, local - 1) / hz, assetFrames),
    anchorX: p.anchorX,
    anchorY: p.anchorY,
    alpha: p.opacity * fade * opacity,
    color: lerpColor(tint, tint, 0),
  };
}
