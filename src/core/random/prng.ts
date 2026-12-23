/** Isolated 32-bit pseudo random stream. Never shared between emitters. */
export interface RandomStream {
  /** Uniform value in [0, 1). */
  next(): number;
}

/** FNV-1a over UTF-16 code units; IDs are ASCII by contract. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return hash >>> 0;
}

function splitMix32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    return (z ^ (z >>> 15)) | 0;
  };
}

/**
 * sfc32 seeded from the project seed and a stream name (the layer ID). Editing one
 * layer therefore never shifts the random numbers seen by another one.
 */
export function createStream(seed: number, streamId: string): RandomStream {
  const fromSeed = splitMix32(seed);
  const fromId = splitMix32(hashString(streamId));
  let a = fromSeed();
  let b = fromId();
  let c = fromSeed() ^ fromId();
  let counter = 1;

  const next = (): number => {
    const t = (((a + b) | 0) + counter) | 0;
    counter = (counter + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 0x1_0000_0000;
  };
  for (let i = 0; i < 12; i++) next();
  return { next };
}
