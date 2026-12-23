import type { EmitterLayer } from '../../model/project';
import { createCurve, createRamp } from '../curves/curve';
import { clamp01 } from '../curves/interpolate';
import { createStream, type RandomStream } from '../random/prng';
import { DEG_TO_RAD, layerTransform, type LayerTransform, type ParticlesSnapshot } from '../simulation/snapshot';
import { createWindow, localStep } from '../simulation/window';
import { TrailBuilder, type LifeLook } from './trails';

/**
 * Particle emitter with a fixed-capacity structure of arrays, kept in birth order
 * (oldest first) so the draw order is stable. Coordinates are local to the layer.
 *
 * Order inside a step: age and expire → integrate velocity, then position
 * (semi-implicit Euler) → emit. New particles therefore appear with age 0.
 */
export class Emitter {
  /** Particles not emitted since the last reset because the limit was reached. */
  discarded = 0;
  /** Living particles, without the dead ones whose trail is still fading. */
  alive = 0;
  /** Occupied slots. */
  private count = 0;

  private readonly window;
  private readonly dt: number;
  private readonly transform: LayerTransform;
  private readonly look: LifeLook;
  private readonly trails: TrailBuilder | null;
  /** Steps a dead particle keeps its slot while the trail fades. */
  private readonly linger: number;
  private random!: RandomStream;
  /** Separate streams: these features never shift the numbers used for the motion. */
  private rotationRandom!: RandomStream;
  private frameRandom!: RandomStream;
  private readonly x: Float64Array;
  private readonly y: Float64Array;
  private readonly vx: Float64Array;
  private readonly vy: Float64Array;
  /** Both in steps: whole ages never accumulate the rounding error of 1000/120 ms. */
  private readonly age: Float64Array;
  private readonly life: Float64Array;
  private readonly scale: Float64Array;
  /** Initial angle in radians and spin in radians per step. */
  private readonly angle: Float64Array;
  private readonly spin: Float64Array;
  /** Uniform in [0, 1): picks the frame in `random` mode. */
  private readonly framePick: Float64Array;
  private readonly out;

  /** `assetFrames` is the number of frames of the layer's image, 1 for shapes. */
  constructor(
    private readonly layer: EmitterLayer,
    private readonly seed: number,
    private readonly hz: number,
    private readonly assetFrames = 1,
  ) {
    const { properties: p } = layer;
    const capacity = p.maxParticles;
    this.dt = 1 / hz;
    this.window = createWindow(layer.startMs, layer.durationMs, hz);
    this.transform = layerTransform(layer);
    this.look = {
      size: createCurve(p.sizeOverLife),
      opacity: createCurve(p.opacityOverLife),
      color: createRamp(p.colorOverLife),
    };
    this.trails = p.trailEnabled ? new TrailBuilder(p, this.look, this.dt, hz) : null;
    this.linger = this.trails?.persistence ?? 0;
    this.x = new Float64Array(capacity);
    this.y = new Float64Array(capacity);
    this.vx = new Float64Array(capacity);
    this.vy = new Float64Array(capacity);
    this.age = new Float64Array(capacity);
    this.life = new Float64Array(capacity);
    this.scale = new Float64Array(capacity);
    this.angle = new Float64Array(capacity);
    this.spin = new Float64Array(capacity);
    this.framePick = new Float64Array(capacity);
    this.out = {
      size: new Float64Array(capacity),
      rotation: new Float64Array(capacity),
      alpha: new Float64Array(capacity),
      color: new Uint32Array(capacity),
      frame: new Uint16Array(capacity),
    };
    this.reset();
  }

  reset(): void {
    const { id } = this.layer;
    this.random = createStream(this.seed, id);
    // Layer IDs cannot contain ":", so these names never collide with another layer.
    this.rotationRandom = createStream(this.seed, `${id}:rotation`);
    this.frameRandom = createStream(this.seed, `${id}:frame`);
    this.count = 0;
    this.alive = 0;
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
    const { x, y, vx, vy, age, life, scale, angle, spin, framePick, dt, linger } = this;
    let kept = 0;
    let alive = 0;
    for (let i = 0; i < this.count; i++) {
      const nextAge = age[i]! + 1;
      if (nextAge >= life[i]! + linger) continue;
      if (nextAge < life[i]!) alive++;
      // Dead particles keep moving, unseen: their trail is computed back from here.
      const nextVx = vx[i]! + accelXPxPerS2 * dt;
      const nextVy = vy[i]! + accelYPxPerS2 * dt;
      age[kept] = nextAge;
      vx[kept] = nextVx;
      vy[kept] = nextVy;
      x[kept] = x[i]! + nextVx * dt;
      y[kept] = y[i]! + nextVy * dt;
      life[kept] = life[i]!;
      scale[kept] = scale[i]!;
      angle[kept] = angle[i]!;
      spin[kept] = spin[i]!;
      framePick[kept] = framePick[i]!;
      kept++;
    }
    this.count = kept;
    this.alive = alive;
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
    this.alive += accepted;
  }

  /** Always draws six numbers in this order: angle, speed, life, size, spawn angle, spawn radius. */
  private spawn(): void {
    const p = this.layer.properties;
    const direction = (p.directionDeg + (this.random.next() - 0.5) * p.spreadDeg) * DEG_TO_RAD;
    const speed = vary(p.speedPxPerS, p.speedVariation, this.random);
    const life = vary(p.lifeMs, p.lifeVariation, this.random);
    const scale = vary(1, p.sizeVariation, this.random);
    const spawnAngle = this.random.next() * 2 * Math.PI;
    // sqrt spreads the points evenly over the disc's area.
    const spawnRadius = Math.sqrt(this.random.next()) * p.spawnRadiusPx;

    const i = this.count++;
    this.x[i] = Math.cos(spawnAngle) * spawnRadius;
    this.y[i] = Math.sin(spawnAngle) * spawnRadius;
    this.vx[i] = Math.cos(direction) * speed;
    this.vy[i] = Math.sin(direction) * speed;
    this.age[i] = 0;
    this.life[i] = Math.max(1, (life * this.hz) / 1000);
    this.scale[i] = scale;
    this.angle[i] = (p.rotationDeg + (this.rotationRandom.next() - 0.5) * p.rotationVariationDeg) * DEG_TO_RAD;
    this.spin[i] = vary(p.spinDegPerS, p.spinVariation, this.rotationRandom) * DEG_TO_RAD * this.dt;
    this.framePick[i] = this.frameRandom.next();
  }

  private frameAt(i: number, t: number): number {
    const { frameMode, framesPerSecond } = this.layer.properties;
    const frames = this.assetFrames;
    switch (frameMode) {
      case 'life':
        return Math.min(frames - 1, Math.floor(t * frames));
      case 'fps':
        return Math.floor(this.age[i]! * this.dt * framesPerSecond + 1e-9) % frames;
      case 'random':
        return Math.floor(this.framePick[i]! * frames);
    }
  }

  snapshot(): ParticlesSnapshot {
    const p = this.layer.properties;
    const { size, rotation, alpha, color, frame } = this.out;
    const { x, y, vx, vy, age, life, scale, look, trails } = this;
    const followsVelocity = p.orientation === 'velocity';
    for (let i = 0; i < this.count; i++) {
      const dead = age[i]! >= life[i]!;
      const t = clamp01(age[i]! / life[i]!);
      size[i] = dead ? 0 : look.size(t) * scale[i]!;
      alpha[i] = dead ? 0 : look.opacity(t);
      color[i] = look.color(t);
      rotation[i] =
        (followsVelocity ? Math.atan2(vy[i]!, vx[i]!) : 0) + this.angle[i]! + this.spin[i]! * age[i]!;
      frame[i] = this.assetFrames > 1 ? this.frameAt(i, t) : 0;
      trails?.write(i, {
        x: x[i]!,
        y: y[i]!,
        vx: vx[i]!,
        vy: vy[i]!,
        age: age[i]!,
        life: life[i]!,
        scale: scale[i]!,
      });
    }
    return {
      kind: 'particles',
      layerId: this.layer.id,
      shape: p.shape,
      assetId: p.shape === 'image' ? p.assetId : null,
      blend: this.layer.blend,
      transform: this.transform,
      capacity: p.maxParticles,
      count: this.count,
      x,
      y,
      size,
      rotation,
      alpha,
      color,
      frame,
      trails: trails?.snapshot ?? null,
    };
  }
}

/** Scales `base` by a uniform factor in [1 − variation, 1 + variation). */
function vary(base: number, variation: number, random: RandomStream): number {
  return base * (1 + variation * (2 * random.next() - 1));
}
