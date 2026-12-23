import { clamp01 } from '../curves/interpolate';

/** Converts ms to whole simulation steps, rounding to the nearest one. */
export function msToSteps(ms: number, hz: number): number {
  return Math.round((ms * hz) / 1000);
}

/** A layer's active window expressed in steps. */
export interface StepWindow {
  readonly start: number;
  readonly length: number;
}

export function createWindow(startMs: number, durationMs: number, hz: number): StepWindow {
  return { start: msToSteps(startMs, hz), length: Math.max(1, msToSteps(durationMs, hz)) };
}

/** 1-based step index inside the window, or 0 when outside. Step 0 is always empty. */
export function localStep(window: StepWindow, step: number): number {
  const local = step - window.start;
  return local >= 1 && local <= window.length ? local : 0;
}

/** Position inside a layer's window and its fade factor, 0 when outside the window. */
export function windowFade(
  layer: { readonly startMs: number; readonly durationMs: number },
  fades: { readonly fadeInMs: number; readonly fadeOutMs: number },
  step: number,
  hz: number,
): { readonly local: number; readonly elapsedMs: number; readonly totalMs: number; readonly fade: number } {
  const window = createWindow(layer.startMs, layer.durationMs, hz);
  const local = localStep(window, step);
  const elapsedMs = (local * 1000) / hz;
  const totalMs = (window.length * 1000) / hz;
  if (local === 0) return { local, elapsedMs, totalMs, fade: 0 };
  const fadeIn = fades.fadeInMs > 0 ? clamp01(elapsedMs / fades.fadeInMs) : 1;
  const fadeOut = fades.fadeOutMs > 0 ? clamp01((totalMs - elapsedMs) / fades.fadeOutMs) : 1;
  return { local, elapsedMs, totalMs, fade: fadeIn * fadeOut };
}
