// Drawings of the Starter Library, from formulas only. Every pixel is [grey, alpha], each 0–1:
// the layers of the presets give the colour. Used by scripts/make-assets.mjs.

const TAU = Math.PI * 2;
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const mix = (a, b, t) => a + (b - a) * t;
const step = (from, to, v) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Fixed pseudo-random value for whole numbers, always the same on every machine. */
function hash(x, y = 0, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

/** Value noise that repeats every `px` × `py` cells, so animations and tubes have no seam. */
function noise(x, y, px, py, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const wrap = (v, period) => ((v % period) + period) % period;
  const at = (dx, dy) => hash(wrap(ix + dx, px), wrap(iy + dy, py), seed);
  const sx = step(0, 1, x - ix);
  const sy = step(0, 1, y - iy);
  return mix(mix(at(0, 0), at(1, 0), sx), mix(at(0, 1), at(1, 1), sx), sy);
}

function fbm(x, y, px, py, seed) {
  return (
    noise(x, y, px, py, seed) * 0.55 +
    noise(x * 2, y * 2, px * 2, py * 2, seed + 1) * 0.3 +
    noise(x * 4, y * 4, px * 4, py * 4, seed + 2) * 0.15
  );
}

/** Fades to nothing at the borders of a frame, so neighbours never bleed. */
const vignette = (x, y, from = 0.86) => step(1, from, Math.abs(x)) * step(1, from, Math.abs(y));

/** Distance from a point to a segment, and how far along the segment it falls. */
function segment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return { distance: Math.hypot(px - ax - dx * t, py - ay - dy * t), t };
}

/** Jagged line between two points: midpoints pushed sideways, less at each level. */
function jagged(from, to, sway, levels, seed) {
  let points = [from, to];
  for (let level = 0; level < levels; level++) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      const push = (hash(i, level, seed) - 0.5) * sway * 0.58 ** level;
      const length = Math.hypot(bx - ax, by - ay) || 1;
      next.push([(ax + bx) / 2 - ((by - ay) / length) * push, (ay + by) / 2 + ((bx - ax) / length) * push], points[i]);
    }
    points = next;
  }
  return points;
}

/** Bright core with a soft glow around a set of lines of decreasing width. */
function electric(px, py, lines, core) {
  let light = 0;
  for (const { points, width, fade } of lines) {
    for (let i = 1; i < points.length; i++) {
      const { distance, t } = segment(px, py, points[i - 1], points[i]);
      const along = (i - 1 + t) / (points.length - 1);
      const size = core * width * (1 - fade * along);
      const value = Math.max(step(size * 1.5, size * 0.5, distance), 0.42 * Math.exp(-((distance / (size * 4.5)) ** 2)));
      light = Math.max(light, value * (1 - fade * 0.6 * along));
    }
  }
  return light;
}

// ── Blades ────────────────────────────────────────────────────────────────────────────

/** A crescent swept by a blade: the head runs ahead, the tail follows and breaks apart. */
function sweep({ frames, from, to, radius, thick, torn, seed }) {
  return (x, y, frame) => {
    const r = Math.hypot(x, y);
    const angle = (Math.atan2(y, x) / TAU + 1.25) % 1; // 0 at the top, clockwise
    const u = (angle - from) / (to - from);
    const time = (frame + 1) / frames;
    const head = 1 - (1 - clamp(time * 1.9)) ** 2;
    const tail = clamp((time - 0.38) / 0.75) ** 1.4 * 0.9;
    const s = (u - tail) / (head - tail);
    if (s <= 0 || s >= 1) return [1, 0];
    const body = Math.sin(Math.PI * s ** 1.25) ** 0.8;
    const ragged = torn * (noise(u * 26, 0, 64, 1, seed) - 0.35) * 0.5;
    const width = thick * body * (1 - 0.45 * step(0.45, 1, time)) * (1 + ragged);
    const depth = (radius * (1 - torn * 0.05 * noise(u * 34, 3, 64, 8, seed + 5)) - r) / width;
    if (!(depth > -0.1 && depth < 1)) return [1, 0];
    const streaks = 0.5 + 0.5 * step(0.25, 0.75, noise(u * 3, r * (22 + 14 * torn), 64, 64, seed + 9));
    const edge = step(-0.03 / thick, 0.03 / thick, depth);
    const erode = step(0, 0.3, fbm(u * 9, r * 12, 64, 64, seed + 3) + 0.15 - 1.05 * step(0.4, 1.1, time));
    return [1, edge * (1 - depth) ** 1.15 * mix(1, streaks, clamp(depth * 2.4)) * erode * vignette(x, y, 0.95)];
  };
}
const slash = { columns: 3, rows: 2, width: 192, height: 192, draw: sweep({ frames: 6, from: 0.02, to: 0.56, radius: 0.93, thick: 0.24, torn: 0, seed: 11 }) };
const cleave = { columns: 4, rows: 2, width: 192, height: 192, draw: sweep({ frames: 8, from: 0.0, to: 0.66, radius: 0.94, thick: 0.6, torn: 1, seed: 42 }) };

// ── Hits ──────────────────────────────────────────────────────────────────────────────

/** Four uneven stars: a hot centre and long, thin spikes. */
const star = {
  columns: 2, rows: 2, width: 128, height: 128,
  draw(x, y, variant) {
    const r = Math.hypot(x, y);
    const spikes = 11 + variant;
    let light = Math.exp(-((r / 0.2) ** 2));
    for (let i = 0; i < spikes; i++) {
      const angle = ((i + 0.7 * (hash(i, 1, variant) - 0.5)) / spikes) * TAU;
      const reach = i % 3 === 0 ? 0.78 + 0.2 * hash(i, 2, variant) : 0.34 + 0.32 * hash(i, 3, variant);
      const along = (x * Math.cos(angle) + y * Math.sin(angle)) / reach;
      const across = Math.abs(-x * Math.sin(angle) + y * Math.cos(angle));
      if (along > 0 && along < 1) light = Math.max(light, step(1, 0.25, across / (0.085 * (1 - along) ** 1.2)));
    }
    return [1, clamp(light)];
  },
};

/** Radial speed lines: shrinking they gather energy, growing they burst. */
const rays = {
  columns: 1, rows: 1, width: 256, height: 256,
  draw(x, y) {
    const r = Math.hypot(x, y);
    const count = 44;
    const turn = ((Math.atan2(y, x) / TAU + 1) % 1) * count;
    const cell = Math.floor(turn);
    const inner = 0.3 + 0.38 * hash(cell, 0, 7);
    const outer = 0.72 + 0.26 * hash(cell, 1, 7);
    const across = Math.abs(turn - cell - 0.5) * 2;
    const along = (r - inner) / (outer - inner);
    if (along <= 0 || along >= 1 || hash(cell, 2, 7) < 0.25) return [1, 0];
    const width = (0.18 + 0.4 * hash(cell, 3, 7)) * Math.sin(Math.PI * along ** 0.7);
    return [1, step(width, width * 0.35, across) * (0.45 + 0.55 * along)];
  },
};

/** Broken ground seen from above; flattened by the layer. */
const CRACKS = Array.from({ length: 9 }, (_, i) => {
  const angle = ((i + 0.6 * (hash(i, 5) - 0.5)) / 9) * TAU;
  const reach = 0.6 + 0.34 * hash(i, 6);
  const end = [Math.cos(angle) * reach, Math.sin(angle) * reach];
  const main = jagged([Math.cos(angle) * 0.06, Math.sin(angle) * 0.06], end, 0.34, 3, 60 + i);
  const fork = main[3 + (i % 3)];
  const turn = angle + (i % 2 ? 0.75 : -0.75);
  const branch = jagged(fork, [fork[0] + Math.cos(turn) * 0.27, fork[1] + Math.sin(turn) * 0.27], 0.12, 2, 90 + i);
  return [{ points: main, width: 1 }, { points: branch, width: 0.55 }];
}).flat();
const crack = {
  columns: 1, rows: 1, width: 256, height: 256,
  draw(x, y) {
    let cover = step(0.13, 0.08, Math.hypot(x, y) + 0.05 * noise(x * 14 + 20, y * 14 + 20, 64, 64, 4));
    for (const { points, width } of CRACKS) {
      for (let i = 1; i < points.length; i++) {
        const { distance, t } = segment(x, y, points[i - 1], points[i]);
        const size = 0.034 * width * (1 - (i - 1 + t) / (points.length - 1)) + 0.002;
        cover = Math.max(cover, step(size + 0.007, size - 0.003, distance));
      }
    }
    return [1, cover];
  },
};

// ── Solids ────────────────────────────────────────────────────────────────────────────

/** Six angular stones, each a convex shape with flat faces lit from the upper left. */
const rock = {
  columns: 3, rows: 2, width: 48, height: 48,
  draw(x, y, variant) {
    const sides = 6 + (variant % 3);
    const corner = (i) => {
      const angle = ((i + 0.55 * (hash(i % sides, 0, 300 + variant) - 0.5)) / sides) * TAU;
      const reach = 0.62 + 0.32 * hash(i % sides, 1, 300 + variant);
      return [Math.cos(angle) * reach, Math.sin(angle) * reach];
    };
    const peak = [0.3 * (hash(1, 2, 300 + variant) - 0.7), 0.3 * (hash(2, 2, 300 + variant) - 0.7)];
    for (let i = 0; i < sides; i++) {
      const [a, b] = [corner(i), corner(i + 1)];
      const cross = ([px, py], [qx, qy]) => (qx - px) * (y - py) - (qy - py) * (x - px);
      if (cross(peak, a) < 0 || cross(b, peak) < 0) continue;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const inside = cross(a, b) / length;
      const facing = Math.atan2(a[1] + b[1], a[0] + b[0]);
      const light = 0.62 + 0.36 * Math.cos(facing + 2.2) + 0.07 * (hash(i, 9, variant) - 0.5);
      return [clamp(light - 0.12 * step(0.07, 0, inside)), step(-0.02, 0.03, inside)];
    }
    return [1, 0];
  },
};

/** Four crystal shards pointing to +x, with a bright ridge and one dark face. */
const SHARDS = [
  { shoulder: 0.42, upper: 0.92, lower: 0.62, ridge: -0.1, base: -0.96, foot: 0.45 },
  { shoulder: 0.05, upper: 0.6, lower: 0.88, ridge: 0.12, base: -0.8, foot: 0.3 },
  { shoulder: 0.62, upper: 0.56, lower: 0.5, ridge: 0.02, base: -0.96, foot: 0.7 },
  { shoulder: -0.25, upper: 0.94, lower: 0.8, ridge: -0.2, base: -0.72, foot: 0.12 },
];
const crystal = {
  columns: 2, rows: 2, width: 128, height: 48,
  draw(x, y, variant) {
    const { shoulder, upper, lower, ridge, base, foot } = SHARDS[variant];
    const tip = 0.97;
    if (x < base || x > tip) return [1, 0];
    const profile = x > shoulder ? (tip - x) / (tip - shoulder) : mix(foot, 1, (x - base) / (shoulder - base));
    const below = y > ridge;
    const limit = below ? ridge + (lower - ridge) * profile : ridge - (upper + ridge) * profile;
    if (below ? y > limit : y < limit) return [1, 0];
    const inside = Math.abs(limit - y);
    let light = below ? 0.46 : 0.8;
    if (x > shoulder) light += below ? -0.1 : 0.12;
    // A second cut across the body.
    if (Math.abs(x - shoulder - (y - ridge) * 0.55 + 0.42) < 0.03) light += 0.2;
    light = Math.max(light, step(0.09, 0.02, Math.abs(y - ridge)));
    light = Math.max(light, 0.95 * step(0.12, 0.03, inside));
    return [clamp(light), step(0, 0.06, inside) * step(base, base + 0.02, x)];
  },
};

/** Ice stakes bursting out of the ground, drawn at six heights. The base is the bottom edge. */
const STAKES = [
  { x: 0.3, lean: 0.42, height: 0.62, half: 0.13, delay: 0.3 },
  { x: -0.34, lean: -0.46, height: 0.7, half: 0.14, delay: 0.24 },
  { x: 0.5, lean: 0.75, height: 0.36, half: 0.1, delay: 0.4 },
  { x: -0.55, lean: -0.8, height: 0.32, half: 0.1, delay: 0.4 },
  { x: 0.13, lean: 0.17, height: 0.98, half: 0.16, delay: 0.1 },
  { x: -0.13, lean: -0.13, height: 1.3, half: 0.19, delay: 0 },
  { x: 0.03, lean: 0.06, height: 0.56, half: 0.13, delay: 0.32 },
];
const stakes = {
  columns: 3, rows: 2, width: 128, height: 128,
  draw(x, y, frame) {
    const up = (1 - y) * 0.72;
    let result = [1, 0];
    for (const { x: foot, lean, height, half, delay } of STAKES) {
      const grown = height * step(delay, delay + 0.6, (frame + 1) / 6) ** 0.6;
      if (up >= grown) continue;
      const along = up / grown;
      const width = half * (along < 0.62 ? mix(0.8, 1, along / 0.62) : (1 - along) / 0.38);
      const across = (x - foot * 0.9 - lean * 0.55 * up) / width;
      if (Math.abs(across) >= 1) continue;
      const ridge = 0.18;
      const lines = Math.max(step(0.14, 0.03, Math.abs(across - ridge)), step(0.82, 0.96, Math.abs(across)));
      const face = across < ridge ? 0.84 : 0.5;
      result = [clamp(Math.max(face - 0.16 * (1 - along) + 0.08, lines * 0.95)), step(1, 0.9, Math.abs(across)) * step(0, 0.06, up)];
    }
    return result;
  },
};

const snowflake = {
  columns: 1, rows: 1, width: 64, height: 64,
  draw(x, y) {
    const r = Math.hypot(x, y);
    const sector = TAU / 6;
    const angle = Math.abs(((Math.atan2(y, x) + TAU + sector / 2) % sector) - sector / 2);
    const px = r * Math.cos(angle);
    const py = r * Math.sin(angle);
    let distance = segment(px, py, [0, 0], [0.9, 0]).distance;
    for (const [at, size] of [[0.36, 0.2], [0.6, 0.24]]) {
      distance = Math.min(distance, segment(px, py, [at, 0], [at + size * 0.7, size * 0.75]).distance);
    }
    return [1, step(0.075, 0.03, distance)];
  },
};

// ── Fire and smoke ────────────────────────────────────────────────────────────────────

/** A lick of fire that is eaten away from the outside in, over eight frames. */
const blaze = {
  columns: 4, rows: 2, width: 80, height: 80,
  draw(x, y, frame) {
    const life = frame / 7;
    const r = Math.hypot(x, y);
    const angle = Math.atan2(y, x) / TAU + 1;
    // Curls around the centre: the noise turns with the distance.
    const curl = fbm(angle * 7 + r * 1.6, r * 2.6 - life * 1.4 + 8, 7, 64, 77);
    const body = 1 - r / (0.8 + 0.1 * life) + (curl - 0.5) * (0.9 + 0.7 * life);
    const eaten = body - 0.8 * life ** 1.3 * (0.35 + curl);
    const cover = step(0.02, 0.26, eaten) * vignette(x, y, 0.82);
    return [0.5 + 0.5 * step(0.1, 0.62, eaten + 0.25 * (curl - 0.5)), cover];
  },
};

/** Four billows of smoke, lit from above. */
const smoke = {
  columns: 2, rows: 2, width: 96, height: 96,
  draw(x, y, variant) {
    const wisps = fbm(x * 3 + 9, y * 3 + 9, 64, 64, 50 + variant * 5);
    let height = 0;
    let light = 0;
    let weight = 0;
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.399963 + variant * 1.3;
      const reach = 0.42 * Math.sqrt(i / 7);
      const cx = Math.cos(angle) * reach;
      const cy = Math.sin(angle) * reach;
      const size = 0.38 + 0.14 * hash(i, variant, 33);
      const inside = 1 - Math.hypot(x - cx, y - cy) / size + (wisps - 0.5) * 0.7;
      if (inside <= 0) continue;
      const share = Math.exp(inside * 9);
      light += share * clamp(0.66 - ((y - cy) / size) * 0.5 - ((x - cx) / size) * 0.2);
      weight += share;
      height = Math.max(height, inside);
    }
    if (weight === 0) return [1, 0];
    return [clamp(0.42 + 0.58 * (light / weight)), step(0, 0.55, height) * vignette(x, y, 0.8)];
  },
};

/** Column of fire. The pattern climbs one whole period in eight frames, so it loops. */
const column = {
  columns: 8, rows: 1, width: 80, height: 192,
  draw(x, y, frame) {
    const up = (1 - y) / 2;
    const climb = (frame / 8) * 5;
    const sway = 0.34 * up * (noise(1.5, up * 2.5 - climb, 4, 5, 13) - 0.5);
    const licks = fbm((x + 1) * 2.6, up * 5 - climb, 32, 5, 88);
    const half = (0.7 + 0.16 * step(0.16, 0, up)) * (1 - 0.34 * up);
    const side = Math.abs(x + sway) / half;
    const body = 1 - side ** 1.5 + (licks - 0.5) * (1.3 + 1.7 * up) - 1.5 * step(0.42, 1, up);
    const cover = step(0, 0.3, body) * step(0, 0.03, up) * vignette(x, 0, 0.84) * step(1, 0.95, up);
    return [0.45 + 0.55 * step(0.15, 0.9, body), cover];
  },
};

// ── Energy ────────────────────────────────────────────────────────────────────────────

/** Six whole bolts from the top to the bottom edge, each with its own branches. */
const BOLTS = Array.from({ length: 6 }, (_, v) => {
  const main = jagged([0.5 * (hash(v, 0, 70) - 0.5), -2.1], [0, 2], 0.95, 5, 400 + v * 17);
  const branches = [6, 12, 17, 22].map((at, i) => {
    const [x, y] = main[at + (hash(v, i, 71) > 0.5 ? 1 : 0)];
    const side = (i + v) % 2 ? 1 : -1;
    const reach = 0.36 + 0.3 * hash(v, i, 72);
    return { points: jagged([x, y], [clamp(x + side * reach, -0.86, 0.86), y + 0.45 + 0.35 * hash(v, i, 73)], 0.3, 3, 500 + v * 9 + i), width: 0.5, fade: 0.85 };
  });
  return [{ points: main, width: 1, fade: 0 }, ...branches];
});
const bolt = {
  columns: 6, rows: 1, width: 112, height: 224,
  draw: (x, y, variant) => [1, electric(x, y * 2, BOLTS[variant], 0.05) * vignette(x, 0, 0.85) * step(1, 0.97, y) * step(-1, -0.72, y)],
};

/** Six short arcs along x, tapering at both ends. */
const ARCS = Array.from({ length: 6 }, (_, v) => {
  const main = jagged([-1.85, 0.1], [1.85, -0.1], 0.95, 5, 800 + v * 13);
  const at = 14 + v;
  const [x, y] = main[at];
  const twig = jagged([x, y], [x + 0.6, clamp(y + (v % 2 ? 0.6 : -0.6), -0.8, 0.8)], 0.3, 3, 900 + v);
  return [{ points: main, width: 1, fade: 0 }, { points: twig, width: 0.6, fade: 0.9 }];
});
const arc = {
  columns: 2, rows: 3, width: 160, height: 80,
  draw: (x, y, variant) => [1, electric(x * 2, y, ARCS[variant], 0.052) * step(1, 0.6, Math.abs(x)) * vignette(0, y, 0.85)],
};

/** Stream of energy to +x. It moves one period in six frames, so it loops. */
const beam = {
  columns: 1, rows: 6, width: 320, height: 64,
  draw(x, y, frame) {
    const along = (x + 1) / 2;
    const flow = along * 8 - (frame / 6) * 8;
    const ripple = 0.13 * (noise(flow, 2, 8, 8, 5) - 0.5) + 0.07 * (noise(flow * 2, 7, 16, 16, 6) - 0.5);
    const side = Math.abs(y) / (0.66 + ripple * 2);
    const core = step(0.52, 0.18, side);
    const strands = step(0.45, 0.85, fbm(flow * 0.5, (y + 1) * 7, 4, 32, 15));
    const envelope = step(1, 0.35, side);
    const light = Math.max(core, envelope * (0.32 + 0.6 * strands));
    return [1, light * step(1, 0.86, Math.abs(y)) * step(0, 0.05, along) * step(1, 0.9, along)];
  },
};

/** Crescent of energy moving to +x, with strands left behind. Six frames, seamless. */
const wave = {
  columns: 3, rows: 2, width: 160, height: 160,
  draw(x, y, frame) {
    const reach = 0.86;
    if (Math.abs(y) >= reach) return [1, 0];
    const front = 0.84 - 0.62 * (Math.abs(y) / reach) ** 2.1;
    const taper = Math.sqrt(1 - (y / reach) ** 2);
    const depth = (front - x) / (1.62 * taper ** 1.3 + 0.02);
    if (depth < -0.06 || depth > 1) return [1, 0];
    const blade = step(-0.05, 0.02, depth) * step(0.32, 0.05, depth);
    const flow = depth * 4 + (4 * frame) / 6;
    const strands = step(0.42, 0.78, noise((y + 1) * 8, 4 - (flow % 4), 32, 4, 25) * 0.75 + 0.25 * noise((y + 1) * 15, 4 - (flow % 4), 64, 4, 26));
    const tail = step(-0.02, 0.05, depth) * (1 - depth) ** 1.7 * (0.22 + 0.7 * strands);
    return [1, Math.max(blade, tail) * vignette(x, y, 0.94) * step(0, 0.35, taper)];
  },
};

/** Flame-like outline of power: hollow, with tongues rising from it. Eight frames, seamless. */
const aura = {
  columns: 4, rows: 2, width: 128, height: 176,
  draw(x, y, frame) {
    const up = (1 - y) / 2;
    const climb = (frame / 8) * 5;
    const mirror = x < 0 ? 40 : 10;
    // Slanted: the tongues lean outwards as they rise.
    const lane = Math.abs(x) * 5 - up * 2.2 + mirror;
    const tongues = noise(lane, up * 5 - climb, 64, 5, 61);
    const fine = noise(lane * 2.3, up * 10 - climb * 2, 64, 10, 62);
    const licks = tongues * 0.7 + fine * 0.3;
    const half = 0.34 + 0.36 * Math.sin(Math.PI * clamp(up * 0.95 + 0.12)) ** 0.8;
    const inside = 1 - Math.abs(x) / half + (licks - 0.55) * (0.5 + 1.1 * up) - 1.5 * step(0.55, 1, up) * (0.4 + Math.abs(x));
    const rim = step(0, 0.16, inside) * step(0.75, 0.12, inside);
    const veil = 0.14 * step(0, 0.3, inside);
    const light = Math.max(rim * (0.35 + 0.75 * step(0.3, 0.75, licks)), veil);
    return [1, light * step(0, 0.08, up) * step(1, 0.93, up) * vignette(x, 0, 0.86)];
  },
};

// ── Wind ──────────────────────────────────────────────────────────────────────────────

/** Two rings of curved strokes; spinning and flattened they become a whirl. */
const swirl = {
  columns: 2, rows: 1, width: 192, height: 192,
  draw(x, y, variant) {
    const r = Math.hypot(x, y);
    const angle = Math.atan2(y, x) / TAU + 1;
    let light = 0;
    for (let i = 0; i < 9; i++) {
      const radius = 0.5 + 0.44 * hash(i, 0, 140 + variant);
      const start = hash(i, 1, 140 + variant) + i / 9;
      const length = 0.2 + 0.3 * hash(i, 2, 140 + variant);
      const along = (((angle - start) % 1) + 1) % 1 / length;
      if (along >= 1) continue;
      const lane = radius - 0.07 * (1 - along);
      const width = (0.022 + 0.036 * hash(i, 3, 140 + variant)) * Math.sin(Math.PI * along ** 1.5) ** 0.7;
      light = Math.max(light, step(width * 1.6, width * 0.3, Math.abs(r - lane)) * (0.35 + 0.65 * along));
    }
    return [1, light * step(0.99, 0.95, r)];
  },
};

export const drawings = { slash, cleave, star, rays, crack, rock, crystal, stakes, snowflake, blaze, smoke, column, bolt, arc, beam, wave, aura, swirl };
