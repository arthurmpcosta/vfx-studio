import type { HaloLayer } from '../../model/project';
import { clamp01, lerp, lerpColor, parseColor } from '../curves/interpolate';
import type { HaloSnapshot } from './snapshot';
import { createWindow, localStep } from './window';

/** A halo has no state or randomness: it is a pure function of the step. */
export function haloSnapshot(layer: HaloLayer, step: number, hz: number): HaloSnapshot {
  const p = layer.properties;
  const window = createWindow(layer.startMs, layer.durationMs, hz);
  const local = localStep(window, step);
  const elapsedMs = (local * 1000) / hz;
  const totalMs = (window.length * 1000) / hz;
  const color = parseColor(p.color);

  let alpha = 0;
  if (local > 0) {
    const fadeIn = p.fadeInMs > 0 ? clamp01(elapsedMs / p.fadeInMs) : 1;
    const fadeOut = p.fadeOutMs > 0 ? clamp01((totalMs - elapsedMs) / p.fadeOutMs) : 1;
    const wave = 0.5 - 0.5 * Math.cos((2 * Math.PI * p.pulseHz * elapsedMs) / 1000);
    alpha = p.opacity * fadeIn * fadeOut * (1 - p.pulseAmount * wave);
  }
  return {
    kind: 'halo',
    layerId: layer.id,
    blend: layer.blend,
    x: layer.x,
    y: layer.y,
    radius: lerp(p.radiusStartPx, p.radiusEndPx, clamp01(elapsedMs / totalMs)),
    alpha,
    color: lerpColor(color, color, 0),
  };
}
