import type { EmitterLayer } from '../../model/project';
import { clamp01, lerp, lerpColor, parseColor } from '../curves/interpolate';
import { createStream, type RandomStream } from '../random/prng';
import type { ParticlesSnapshot } from '../simulation/snapshot';
import { createWindow, localStep } from '../simulation/window';

const DEG_TO_RAD = Math.PI / 180;

/**
 * Particle emitter with a fixed-capacity structure of arrays, kept in birth order
 * (oldest first) so the draw order is stable.
 *
 * Order inside a step: age and expire → integrate velocity, then position
 * (semi-implicit Euler) → emit. New particles therefore appear with age 0.
 */
export class Emitter {
  /** Particles not emitted since the last reset because the limit was reached. */
  discarded = 0;
  count = 0;

  private readonly window;
  private readonly dt: number;
  private random: RandomStream;
  private readonly x: Float64Array;
  private readonly y: Float64Array;
  private readonly vx: Float64Array;
  private readonly vy: Float64Array;
  /** Both in steps: whole ages never accumulate the rounding error of 1000/120 ms. */
  private readonly age: Float64Array;
  private readonly life: Float64Array;
  private readonly scale: Float64Array;
  private readonly out;

  constructor(
    private readonly layer: EmitterLayer,
    private readonly seed: number,
    private readonly hz: number,
  ) {
    const capacity = layer.properties.maxParticles;
    this.dt = 1 / hz;
    this.window = createWindow(layer.startMs, layer.durationMs, hz);
    this.random = createStream(seed, layer.id);
    this.x = new Float64Array(capacity);
    this.y = new Float64Array(capacity);
    this.vx = new Float64Array(capacity);
    this.vy = new Float64Array(capacity);
    this.age = new Float64Array(capacity);
    this.life = new Float64Array(capacity);
    this.scale = new Float64Array(capacity);
    this.out = {
      size: new Float64Array(capacity),
      rotation: new Float64Array(capacity),
      alpha: new Float64Array(capacity),
      color: new Uint32Array(capacity),
    };
  }

  reset(): void {
    this.random = createStream(this.seed, this.layer.id);
    this.count = 0;
    this.discarded = 0;
  }

  /** Advances to `step`, the 1-based index of the step being computed. */
  advance(step: number): void {
    this.integrate();
    const local = localStep(this.window, step);
    if (local > 0) this.emit(this.emissionCount(local));
  }

  private integrate(): void {
    const { accelXPxPerS2, accelYPxPerS2 } = this.layer.properties;
    const { x, y, vx, vy, age, life, scale, dt } = this;
    let kept = 0;
    for (let i = 0; i < this.count; i++) {
      const nextAge = age[i]! + 1;
      if (nextAge >= life[i]!) continue;
      const nextVx = vx[i]! + accelXPxPerS2 * dt;
      const nextVy = vy[i]! + accelYPxPerS2 * dt;
      age[kept] = nextAge;
      vx[kept] = nextVx;
      vy[kept] = nextVy;
      x[kept] = x[i]! + nextVx * dt;
      y[kept] = y[i]! + nextVy * dt;
      life[kept] = life[i]!;
      scale[kept] = scale[i]!;
      kept++;
    }
    this.count = kept;
  }

  /** Derived from the step index, so fractional rates never accumulate rounding error. */
  private emissionCount(local: number): number {
    const { emissionMode, burstCount, ratePerSecond } = this.layer.properties;
    if (emissionMode === 'burst') return local === 1 ? burstCount : 0;
    return Math.floor((local * ratePerSecond) / this.hz) - Math.floor(((local - 1) * ratePerSecond) / this.hz);
  }

  private emit(requested: number): void {
    const accepted = Math.min(requested, this.layer.properties.maxParticles - this.count);
    // Newest are dropped, without consuming random numbers.
    this.discarded += requested - accepted;
    for (let i = 0; i < accepted; i++) this.spawn();
  }

  /** Always draws six numbers in this order: angle, speed, life, size, spawn angle, spawn radius. */
  private spawn(): void {
    const p = this.layer.properties;
    const angle = (p.directionDeg + (this.random.next() - 0.5) * p.spreadDeg) * DEG_TO_RAD;
    const speed = this.vary(p.speedPxPerS, p.speedVariation);
    const life = this.vary(p.lifeMs, p.lifeVariation);
    const scale = this.vary(1, p.sizeVariation);
    const spawnAngle = this.random.next() * 2 * Math.PI;
    // sqrt spreads the points evenly over the disc's area.
    const spawnRadius = Math.sqrt(this.random.next()) * p.spawnRadiusPx;

    const i = this.count++;
    this.x[i] = this.layer.x + Math.cos(spawnAngle) * spawnRadius;
    this.y[i] = this.layer.y + Math.sin(spawnAngle) * spawnRadius;
    this.vx[i] = Math.cos(angle) * speed;
    this.vy[i] = Math.sin(angle) * speed;
    this.age[i] = 0;
    this.life[i] = Math.max(1, (life * this.hz) / 1000);
    this.scale[i] = scale;
  }

  private vary(base: number, variation: number): number {
    return base * (1 + variation * (2 * this.random.next() - 1));
  }

  snapshot(): ParticlesSnapshot {
    const p = this.layer.properties;
    const { size, rotation, alpha, color } = this.out;
    const colorStart = parseColor(p.colorStart);
    const colorEnd = parseColor(p.colorEnd);
    const followsVelocity = p.shape === 'spark';
    for (let i = 0; i < this.count; i++) {
      const t = clamp01(this.age[i]! / this.life[i]!);
      size[i] = lerp(p.sizeStartPx, p.sizeEndPx, t) * this.scale[i]!;
      alpha[i] = lerp(p.opacityStart, p.opacityEnd, t);
      color[i] = lerpColor(colorStart, colorEnd, t);
      rotation[i] = followsVelocity ? Math.atan2(this.vy[i]!, this.vx[i]!) : 0;
    }
    return {
      kind: 'particles',
      layerId: this.layer.id,
      shape: p.shape,
      blend: this.layer.blend,
      capacity: p.maxParticles,
      count: this.count,
      x: this.x,
      y: this.y,
      size,
      rotation,
      alpha,
      color,
    };
  }
}
