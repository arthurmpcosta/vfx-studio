import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hashString } from '../../src/core/random/prng';
import { Simulation } from '../../src/core/simulation/simulation';
import type { LayerSnapshot } from '../../src/core/simulation/snapshot';
import { parseProject, serializeProject } from '../../src/persistence/projectJson';
import { PRESETS } from '../../src/presets/presets';

const read = (name: string) => readFileSync(`tests/fixtures/v0.1a/${name}`, 'utf8');
/** States computed by the V0.1A code itself, before schema v2 existed. */
const reference = JSON.parse(read('reference.json')) as Record<string, Record<string, string[]>>;

/** Same summary the V0.1A code wrote: canvas coordinates, six decimals. */
function summarise(layer: LayerSnapshot): string {
  const n = (value: number) => (Math.round(value * 1e6) / 1e6 + 0).toFixed(6);
  const { x, y } = layer.transform;
  if (layer.kind === 'sprite' || layer.kind === 'shape') throw new Error(`V0.1A had no ${layer.kind}`);
  const rows =
    layer.kind === 'halo'
      ? [[x, y, layer.radius, layer.alpha, layer.color].map(n).join()]
      : Array.from({ length: layer.count }, (_, i) =>
          [x + layer.x[i]!, y + layer.y[i]!, layer.size[i]!, layer.rotation[i]!, layer.alpha[i]!, layer.color[i]!]
            .map(n)
            .join(),
        );
  return `${layer.layerId}:${layer.kind === 'halo' ? 1 : layer.count}:${hashString(rows.join(';')).toString(16)}`;
}

describe('V0.1A projects', () => {
  it.each(['plasma', 'impacto', 'legado'])('%s opens, migrates and simulates exactly as before', (name) => {
    const result = parseProject(read(`${name}.vfx.json`));
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.migratedFrom).toBe(1);
    const simulation = new Simulation(result.project);
    for (const [step, layers] of Object.entries(reference[name]!)) {
      simulation.seek(Number(step));
      expect(simulation.snapshot().layers.map(summarise), `step ${step}`).toEqual(layers);
    }
    // The migrated project is an ordinary current one.
    const reopened = parseProject(serializeProject(result.project));
    expect(reopened).toEqual({ ok: true, project: result.project });
  });

  it.each([['plasma', 0], ['impacto', 1]] as const)('%s migrates to the preset of today', (name, index) => {
    const result = parseProject(read(`${name}.vfx.json`));
    expect(result.ok && result.project).toEqual(PRESETS[index]!.project);
  });

  it('is still validated by the rules of v1', () => {
    const paths = (change: (data: any) => void) => {
      const data = JSON.parse(read('legado.vfx.json'));
      change(data);
      const result = parseProject(JSON.stringify(data));
      return result.ok ? [] : result.issues.map((issue) => issue.path);
    };
    expect(paths(() => {})).toEqual([]);
    expect(paths((d) => delete d.layers[0].properties.sizeStartPx)).toEqual(['layers[0].properties.sizeStartPx']);
    expect(paths((d) => (d.layers[0].properties.opacityEnd = 2))).toEqual(['layers[0].properties.opacityEnd']);
    // Fields of v2 are unknown in a v1 file.
    expect(paths((d) => (d.layers[0].visible = true))).toEqual(['layers[0].visible']);
    expect(paths((d) => (d.assets = []))).toEqual(['assets']);
    expect(paths((d) => (d.layers[0].type = 'sprite'))).toEqual(['layers[0].type']);
    expect(paths((d) => (d.layers[0].properties.shape = 'image'))).toEqual(['layers[0].properties.shape']);
  });
});
