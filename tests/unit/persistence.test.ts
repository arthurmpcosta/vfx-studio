import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/model/project';
import { parseProject, projectFileName, serializeProject } from '../../src/persistence/projectJson';
import { PRESETS } from '../../src/presets/presets';
import { emitterLayer, haloLayer, project } from '../fixtures/projects';

type Mutable = Record<string, any>;

function broken(change: (data: Mutable) => void): ReturnType<typeof parseProject> {
  const data = JSON.parse(serializeProject(project({ layers: [emitterLayer(), haloLayer()] }))) as Mutable;
  change(data);
  return parseProject(JSON.stringify(data));
}

function issuePaths(result: ReturnType<typeof parseProject>): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.path);
}

describe('JSON round trip', () => {
  it.each(PRESETS)('preserves preset $name', ({ project: preset }) => {
    const text = serializeProject(preset);
    const result = parseProject(text);
    expect(result).toEqual({ ok: true, project: preset });
    if (result.ok) expect(serializeProject(result.project)).toBe(text);
  });

  it('gives both presets distinct content', () => {
    expect(PRESETS.map((preset) => preset.name)).toEqual(['Plasma', 'Impacto']);
    expect(PRESETS[0]!.project.layers).not.toEqual(PRESETS[1]!.project.layers);
  });

  it('builds safe file names', () => {
    const named = (name: string) => projectFileName(project({ metadata: { name, author: '' } }));
    expect(named('Explosão Ácida #2')).toBe('explosao-acida-2.vfx.json');
    expect(named('../..')).toBe('efeito.vfx.json');
  });
});

describe('rejection', () => {
  it.each(['', '{', 'null', '[]', '42', '"texto"'])('refuses %j', (text) => {
    expect(parseProject(text).ok).toBe(false);
  });

  it('refuses oversized documents before parsing', () => {
    expect(parseProject(' '.repeat(LIMITS.documentLength + 1)).ok).toBe(false);
  });

  it('reports each missing field once', () => {
    const paths = issuePaths(parseProject('{"schemaVersion": 1}'));
    expect(paths).toHaveLength(8);
    expect(new Set(paths).size).toBe(8);
  });

  it('reports only the version when it is unsupported', () => {
    const result = broken((data) => {
      data.schemaVersion = 2;
      data.layers = 'x';
    });
    expect(issuePaths(result)).toEqual(['schemaVersion']);
  });

  it.each<[string, (data: Mutable) => void, string]>([
    ['missing field', (d) => delete d.seed, 'seed'],
    ['unknown field', (d) => (d.script = 'alert(1)'), 'script'],
    ['unknown nested field', (d) => (d.layers[0].properties.expr = '1+1'), 'layers[0].properties.expr'],
    ['fractional seed', (d) => (d.seed = 1.5), 'seed'],
    ['out of range number', (d) => (d.layers[0].properties.lifeMs = 0), 'layers[0].properties.lifeMs'],
    ['null number (serialised NaN)', (d) => (d.durationMs = Number.NaN), 'durationMs'],
    ['numeric text', (d) => (d.canvas.width = '64'), 'canvas.width'],
    ['invalid colour', (d) => (d.layers[1].properties.color = 'red'), 'layers[1].properties.color'],
    ['invalid blend', (d) => (d.layers[0].blend = 'multiply'), 'layers[0].blend'],
    ['unknown layer type', (d) => (d.layers[0].type = 'shader'), 'layers[0].type'],
    ['duplicate id', (d) => (d.layers[1].id = d.layers[0].id), 'layers[1].id'],
    ['unsafe id', (d) => (d.projectId = '../x'), 'projectId'],
    ['other simulation rate', (d) => (d.simulationHz = 60), 'simulationHz'],
    ['no layers', (d) => (d.layers = []), 'layers'],
    ['too many layers', (d) => (d.layers = Array(17).fill(d.layers[0])), 'layers'],
    ['missing section', (d) => (d.metadata = null), 'metadata'],
  ])('refuses: %s', (_name, change, path) => {
    expect(issuePaths(broken(change))).toContain(path);
  });

  it('refuses numbers that overflow to Infinity', () => {
    const text = serializeProject(project()).replace('"durationMs": 2000', '"durationMs": 1e999');
    expect(issuePaths(parseProject(text))).toEqual(['durationMs']);
  });

  it('refuses a "__proto__" key without polluting prototypes', () => {
    const text = serializeProject(project()).replace('{', '{"__proto__": {"polluted": true},');
    expect(issuePaths(parseProject(text))).toEqual(['__proto__']);
    expect(({} as Mutable).polluted).toBeUndefined();
  });

  it('limits the sum of particle limits', () => {
    const layers = ['a', 'b'].map((id) => emitterLayer({ maxParticles: 6000 }, { id }));
    const tooMany = project({ layers });
    expect(issuePaths(parseProject(JSON.stringify(tooMany)))).toEqual(['layers']);
    expect(() => serializeProject(tooMany)).toThrow();
  });
});
