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
