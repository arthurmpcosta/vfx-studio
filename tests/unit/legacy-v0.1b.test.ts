import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hashString } from '../../src/core/random/prng';
import { Simulation } from '../../src/core/simulation/simulation';
import type { Snapshot } from '../../src/core/simulation/snapshot';
import { packProject, unpackProject } from '../../src/persistence/projectPackage';
import { parseProject, serializeProject } from '../../src/persistence/projectJson';

const read = (name: string) => readFileSync(`tests/fixtures/v0.1b/${name}`, 'utf8').replace(/\r\n/g, '\n');

/** Whole visual state, with buffers cut to the living particles. */
function digest({ layers }: Snapshot): string {
  const plain = layers.map((layer) => {
    if (layer.kind !== 'particles') return layer;
    const { count, trails, capacity: _, ...rest } = layer;
    const cut = (values: object, length: number) =>
      Object.fromEntries(
        Object.entries(values).map(([key, value]) => [key, ArrayBuffer.isView(value) ? Array.from(value as Float64Array).slice(0, length) : value]),
      );
    return { count, ...cut(rest, count), trails: trails && cut(trails, count * trails.points) };
  });
  return hashString(JSON.stringify(plain)).toString(16);
}

describe('V0.1B projects', () => {
  it.each(['reator-de-plasma', 'chama-arcana'])('%s opens, simulates and saves exactly as before', async (name) => {
    const text = read(`${name}.vfx.json`);
    const result = parseProject(text);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.migratedFrom).toBeUndefined();
    // V0.1B can still open what is saved as JSON today: the same bytes.
    expect(serializeProject(result.project)).toBe(text);

    const simulation = new Simulation(result.project);
    const states = Object.fromEntries(
      [1, 60, 200, simulation.durationSteps].map((step) => {
        simulation.seek(step);
        return [step, digest(simulation.snapshot())];
      }),
    );
    // Recorded with the V0.1B code.
    await expect(`${JSON.stringify(states, null, 2)}\n`).toMatchFileSnapshot(`../fixtures/v0.1b/${name}.states.json`);

    const packed = await unpackProject(new Uint8Array(await (await packProject(result.project)).arrayBuffer()));
    expect(packed).toEqual({ ok: true, project: result.project });
  });
});
