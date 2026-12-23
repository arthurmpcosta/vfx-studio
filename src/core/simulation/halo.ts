import type { HaloLayer } from '../../model/project';
import { clamp01, lerp, lerpColor, parseColor } from '../curves/interpolate';
import { layerTransform, type HaloSnapshot } from './snapshot';
import { windowFade } from './window';

/** A halo has no state or randomness: it is a pure function of the step. */
export function haloSnapshot(layer: HaloLayer, step: number, hz: number): HaloSnapshot {
  const p = layer.properties;
  const { fade, elapsedMs, totalMs } = windowFade(layer, p, step, hz);
  const color = parseColor(p.color);
  const wave = 0.5 - 0.5 * Math.cos((2 * Math.PI * p.pulseHz * elapsedMs) / 1000);
  return {
    kind: 'halo',
    layerId: layer.id,
    blend: layer.blend,
    transform: layerTransform(layer),
    radius: lerp(p.radiusStartPx, p.radiusEndPx, clamp01(elapsedMs / totalMs)),
    alpha: fade === 0 ? 0 : p.opacity * fade * (1 - p.pulseAmount * wave),
    color: lerpColor(color, color, 0),
  };
}
