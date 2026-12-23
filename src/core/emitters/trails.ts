import type { EmitterProperties } from '../../model/project';
import type { TrailsSnapshot } from '../simulation/snapshot';
import { msToSteps } from '../simulation/window';

/** Samples per ribbon. With the particle limits, this bounds the memory of a project. */
export const TRAIL_POINTS = 12;

/** State of one particle; ages and life in steps, velocity in px/s. */
export interface TrailSource {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly age: number;
  readonly life: number;
  readonly scale: number;
}

/** Appearance of a particle at normalised life `t`. */
export interface LifeLook {
  readonly size: (t: number) => number;
  readonly opacity: (t: number) => number;
  readonly color: (t: number) => number;
}

/**
 * Trails keep no history. Acceleration is constant, so the position k steps ago
 * follows from the present one by running the integrator backwards:
 *
 *   p(n − k) = p(n) − k·v(n)·dt + a·dt²·k(k − 1)/2
 *
 * That makes them exact after a seek and immune to growing memory. A particle that
 * moves in any other way (turbulence, collisions) would need stored positions.
 */
export class TrailBuilder {
  /** Steps a point of the path stays visible. */
  readonly persistence: number;
  readonly snapshot: TrailsSnapshot;

  constructor(
    private readonly properties: EmitterProperties,
    private readonly look: LifeLook,
    private readonly dt: number,
    hz: number,
  ) {
    const size = properties.maxParticles * TRAIL_POINTS;
    this.persistence = Math.max(1, msToSteps(properties.trailMs, hz));
    this.snapshot = {
      points: TRAIL_POINTS,
      x: new Float32Array(size),
      y: new Float32Array(size),
      width: new Float32Array(size),
      alpha: new Float32Array(size),
      color: new Uint32Array(size),
    };
  }

  write(index: number, particle: TrailSource): void {
    const { trailLengthPx, trailOpacity, trailWidth, trailTaper, trailFade, accelXPxPerS2, accelYPxPerS2 } =
      this.properties;
    const { x, y, width, alpha, color } = this.snapshot;
    const { age, life, vx, vy } = particle;
    const { dt, look } = this;
    // Seen from now: the path was laid from `age` steps ago until death, if it already came.
    const newest = Math.max(0, age - life);
    const oldest = Math.max(newest, Math.min(age, this.persistence));
    const stepsBetween = (oldest - newest) / (TRAIL_POINTS - 1);
    // Sparks are four times longer than thick.
    const thickness = (this.properties.shape === 'spark' ? 0.25 : 1) * trailWidth * particle.scale;

    let length = 0;
    let previousX = 0;
    let previousY = 0;
    let cut = false;
    for (let j = 0; j < TRAIL_POINTS; j++) {
      const at = index * TRAIL_POINTS + j;
      const ago = newest + stepsBetween * j;
      const bend = (dt * dt * ago * (ago - 1)) / 2;
      let pointX = particle.x - ago * vx * dt + accelXPxPerS2 * bend;
      let pointY = particle.y - ago * vy * dt + accelYPxPerS2 * bend;
      if (j > 0 && !cut) {
        const segment = Math.hypot(pointX - previousX, pointY - previousY);
        if (length + segment >= trailLengthPx) {
          const share = (trailLengthPx - length) / segment;
          pointX = previousX + (pointX - previousX) * share;
          pointY = previousY + (pointY - previousY) * share;
          length = trailLengthPx;
          cut = true;
        } else length += segment;
      } else if (cut) {
        // Past the maximum length: collapse onto the end of the ribbon.
        x[at] = previousX;
        y[at] = previousY;
        width[at] = 0;
        alpha[at] = 0;
        color[at] = color[at - 1]!;
        continue;
      }
      previousX = pointX;
      previousY = pointY;
      const laidAt = Math.min(1, Math.max(0, (age - ago) / life));
      const tail = Math.min(1, Math.max(ago / this.persistence, length / trailLengthPx));
      x[at] = pointX;
      y[at] = pointY;
      width[at] = look.size(laidAt) * thickness * (1 - trailTaper * tail);
      alpha[at] = look.opacity(laidAt) * trailOpacity * (1 - trailFade * tail);
      color[at] = look.color(laidAt);
    }
  }
}
