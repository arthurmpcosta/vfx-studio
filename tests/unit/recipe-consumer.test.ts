import { expect, it } from 'vitest';
import { Simulation } from '../../src/core/simulation/simulation';
import { effectRecipe } from '../../src/export/recipe';
import { PRESETS } from '../../src/presets/presets';

/**
 * A second implementation of docs/formats/recipe.md, which only sees the JSON and shares
 * no code with the simulation: proof that recipe and document are enough for others.
 */
interface Curve { interpolation: string; keys: { t: number; value: number }[] }

const imul = Math.imul;

function stream(seed: number, name: string): () => number {
  const splitmix = (state: number) => () => {
    state = (state + 0x9e3779b9) | 0;
    let z = imul(state ^ (state >>> 16), 0x21f0aaad);
    z = imul(z ^ (z >>> 15), 0x735a2d97);
    return z ^ (z >>> 15);
  };
  const fromSeed = splitmix(seed);
  const fromName = splitmix([...name].reduce((h, char) => imul(h ^ char.charCodeAt(0), 0x01000193), 0x811c9dc5));
  let [a, b, c, n] = [fromSeed(), fromName(), fromSeed() ^ fromName(), 1];
  const next = () => {
    const t = (a + b + n++) | 0;
    [a, b, c] = [b ^ (b >>> 9), (c + (c << 3)) | 0, (((c << 21) | (c >>> 11)) + t) | 0];
    return (t >>> 0) / 2 ** 32;
  };
  for (let i = 0; i < 12; i++) next();
  return next;
}

function sample({ interpolation, keys }: Curve, t: number): number {
  const right = Math.max(1, keys.findIndex((key) => key.t > t) < 0 ? keys.length - 1 : keys.findIndex((key) => key.t > t));
  const [from, to] = [keys[right - 1]!, keys[right]!];
  const x = (t - from.t) / (to.t - from.t);
  const eased = interpolation === 'linear' ? x : interpolation === 'smooth' ? x * x * (3 - 2 * x) : x >= 1 ? 1 : 0;
  return from.value + (to.value - from.value) * eased;
}

const steps = (ms: number) => Math.round((ms * 120) / 1000);
const radians = (degrees: number) => (degrees * Math.PI) / 180;
const vary = (value: number, variation: number, u: number) => value * (1 + variation * (2 * u - 1));

function particlesAt(seed: number, layer: any, frames: number, step: number) {
  const { emission, motion, life, appearance, rotation, trail } = layer.emitter;
  const [main, turn, pick] = ['', ':rotation', ':frame'].map((suffix) => stream(seed, layer.id + suffix));
  const linger = trail ? Math.max(1, steps(trail.persistenceMs)) : 0;
  const acceleration = motion.accelerationPxPerS2;
  let particles: any[] = [];
  for (let n = 1; n <= step; n++) {
    particles = particles.filter((p) => ++p.age < p.life + linger);
    for (const p of particles) {
      p.vx += acceleration.x / 120;
      p.vy += acceleration.y / 120;
      p.x += p.vx / 120;
      p.y += p.vy / 120;
    }
    const k = n - steps(layer.startMs);
    if (k < 1 || k > Math.max(1, steps(layer.durationMs))) continue;
    const due = (at: number) => Math.floor((at * emission.ratePerSecond) / 120);
    const wanted = emission.mode === 'burst' ? (k === 1 ? emission.count : 0) : due(k) - due(k - 1);
    for (let i = Math.min(wanted, emission.maxParticles - particles.length); i > 0; i--) {
      const direction = radians(motion.directionDeg + (main!() - 0.5) * motion.spreadDeg);
      const speed = vary(motion.speedPxPerS, motion.speedVariation, main!());
      const lifeMs = vary(life.durationMs, life.variation, main!());
      const scale = vary(1, appearance.sizeVariation, main!());
      const angle = main!() * 2 * Math.PI;
      const radius = Math.sqrt(main!()) * emission.area.radiusPx;
      particles.push({
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        vx: Math.cos(direction) * speed,
        vy: Math.sin(direction) * speed,
        age: 0,
        life: Math.max(1, (lifeMs * 120) / 1000),
        scale,
        angle: radians(rotation.initialDeg + (turn!() - 0.5) * rotation.initialVariationDeg),
        spin: radians(vary(rotation.spinDegPerS, rotation.spinVariation, turn!())),
        frame: pick!(),
      });
    }
  }
  const mode = appearance.visual.frames?.mode;
  return particles.map((p) => {
    const dead = p.age >= p.life;
    const t = Math.min(1, p.age / p.life);
    let frame = 0;
    if (mode === 'life') frame = Math.min(frames - 1, Math.floor(t * frames));
    if (mode === 'random') frame = Math.floor(p.frame * frames);
    if (mode === 'fps') frame = Math.floor((p.age / 120) * appearance.visual.frames.framesPerSecond + 1e-9) % frames;
    return [
      p.x,
      p.y,
      dead ? 0 : sample(appearance.sizePx, t) * p.scale,
      dead ? 0 : sample(appearance.opacity, t),
      p.angle + (p.spin * p.age) / 120 + (rotation.orientation === 'velocity' ? Math.atan2(p.vy, p.vx) : 0),
      frame,
    ];
  });
}

it.each(PRESETS.map(({ name, project }) => [name, project] as const))('%s can be rebuilt from its recipe alone', (_, project) => {
  const recipe = JSON.parse(JSON.stringify(effectRecipe(project, 1)));
  const simulation = new Simulation(project);
  let compared = 0;
  for (const step of [1, 30, 100, 200]) {
    simulation.seek(step);
    const snapshot = simulation.snapshot();
    expect(recipe.layers.map((layer: any) => layer.id)).toEqual(snapshot.layers.map((layer) => layer.layerId));
    snapshot.layers.forEach((expected, index) => {
      if (expected.kind !== 'particles') return;
      const layer = recipe.layers[index];
      const image = recipe.images.find(({ id }: any) => id === layer.emitter.appearance.visual.image);
      const rebuilt = particlesAt(recipe.simulation.seed, layer, image?.frames.length ?? 1, simulation.stepIndex);
      expect(rebuilt).toHaveLength(expected.count);
      rebuilt.forEach((values, i) => {
        const { x, y, size, alpha, rotation, frame } = expected;
        [x, y, size, alpha, rotation, frame].forEach((list, field) => expect(values[field]).toBeCloseTo(list[i]!, 6));
        compared++;
      });
    });
  }
  expect(compared).toBeGreaterThan(0);
});
