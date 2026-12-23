/**
 * Turns irregular frame times into whole simulation steps. Time beyond
 * `maxFrameMs` in one frame (hidden tab, stall) is dropped: playback slows down
 * instead of running an unbounded catch-up.
 */
export class FixedStepClock {
  private accumulated = 0;

  constructor(
    private readonly hz: number,
    private readonly maxFrameMs = 100,
  ) {}

  reset(): void {
    this.accumulated = 0;
  }

  /** Number of steps due after `elapsedMs`; the remainder is carried over. */
  advance(elapsedMs: number): number {
    // Accumulating in ms·Hz keeps typical values exact and avoids 1000/hz rounding.
    this.accumulated += Math.min(Math.max(0, elapsedMs), this.maxFrameMs) * this.hz;
    const steps = Math.floor(this.accumulated / 1000);
    this.accumulated -= steps * 1000;
    return steps;
  }
}
