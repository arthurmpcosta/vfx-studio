import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/model/project';
import { parseProject, projectFileName, serializeProject } from '../../src/persistence/projectJson';
import { PRESETS } from '../../src/presets/presets';
import type { Asset } from '../../src/model/project';
import { encodePng } from '../fixtures/png';
import { emitterLayer, haloLayer, project, sheetAsset, spriteLayer } from '../fixtures/projects';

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

  it('gives every preset distinct names, seeds and layers', () => {
    expect(PRESETS.slice(0, 2).map((preset) => preset.name)).toEqual(['Plasma', 'Impacto']);
    const distinct = (values: unknown[]) => expect(new Set(values.map((v) => JSON.stringify(v))).size).toBe(PRESETS.length);
    distinct(PRESETS.map((preset) => preset.name));
    distinct(PRESETS.map((preset) => preset.project.seed));
    distinct(PRESETS.map((preset) => preset.project.layers));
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
    const paths = issuePaths(parseProject('{"schemaVersion": 3}'));
    expect(paths).toHaveLength(9);
    expect(new Set(paths).size).toBe(9);
  });

  it('reports only the version when it is unsupported', () => {
    const result = broken((data) => {
      data.schemaVersion = 4;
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
    ['too many layers', (d) => (d.layers = Array(129).fill(d.layers[0])), 'layers'],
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

describe('curves', () => {
  const key = (t: number, value: number) => ({ t, value });
  const withKeys = (keys: unknown) =>
    issuePaths(broken((d) => (d.layers[0].properties.sizeOverLife = { interpolation: 'linear', keys })));
  const field = 'layers[0].properties.sizeOverLife';

  it.each<[string, unknown]>([
    ['one key', [key(0, 1)]],
    ['too many keys', Array.from({ length: 9 }, (_, i) => key(i / 8, 1))],
    ['out of order', [key(0, 1), key(0.6, 1), key(0.4, 1), key(1, 1)]],
    ['repeated position', [key(0, 1), key(0.5, 1), key(0.5, 2), key(1, 1)]],
    ['not starting at 0', [key(0.1, 1), key(1, 1)]],
    ['not ending at 1', [key(0, 1), key(0.9, 1)]],
    ['value out of range', [key(0, 1), key(1, 5000)]],
    ['missing value', [{ t: 0 }, key(1, 1)]],
    ['unknown key field', [{ t: 0, value: 1, ease: 'x' }, key(1, 1)]],
    ['not a list', 'x'],
  ])('refuses %s', (_name, keys) => expect(withKeys(keys)).toEqual([field]));

  it('accepts eight ordered keys and refuses an unknown interpolation', () => {
    expect(withKeys(Array.from({ length: 8 }, (_, i) => key(i / 7, i)))).toEqual([]);
    expect(issuePaths(broken((d) => (d.layers[0].properties.colorOverLife.interpolation = 'cubic')))).toEqual([
      'layers[0].properties.colorOverLife',
    ]);
  });
});

describe('images', () => {
  const source = (assets: Asset[] = [sheetAsset()]) =>
    project({ assets, layers: [spriteLayer(), emitterLayer({ shape: 'image', assetId: 'folha' })] });
  const paths = (change: (data: Mutable) => void) => {
    const data = JSON.parse(serializeProject(source())) as Mutable;
    change(data);
    return issuePaths(parseProject(JSON.stringify(data)));
  };

  it('keeps the original PNG bytes through a round trip', () => {
    const original = sheetAsset();
    const result = parseProject(serializeProject(source([original])));
    expect(result).toEqual({ ok: true, project: source([original]) });
    if (result.ok) expect(result.project.assets[0]!.data).toBe(original.data);
  });

  it.each<[string, (data: Mutable) => void, string]>([
    ['data that is not a PNG', (d) => (d.assets[0].data = Buffer.from('<svg/>'.repeat(20)).toString('base64')), 'assets[0].data'],
    ['a data URL', (d) => (d.assets[0].data = `data:image/png;base64,${d.assets[0].data}`), 'assets[0].data'],
    ['a remote address', (d) => (d.assets[0].data = 'https://example.com/a.png'), 'assets[0].data'],
    ['another media type', (d) => (d.assets[0].mime = 'image/svg+xml'), 'assets[0].mime'],
    ['wrong dimensions', (d) => (d.assets[0].width = 64), 'assets[0].data'],
    ['a frame outside the image', (d) => (d.assets[0].frames[3].x = 25), 'assets[0].frames[3]'],
    ['no frames', (d) => (d.assets[0].frames = []), 'assets[0].frames'],
    ['too many frames', (d) => (d.assets[0].frames = Array(257).fill(d.assets[0].frames[0])), 'assets[0].frames'],
    ['a repeated id', (d) => d.assets.push(d.assets[0]), 'assets[1].id'],
    ['a missing asset', (d) => (d.assets = []), 'layers[0].properties.assetId'],
    ['an image shape without asset', (d) => (d.layers[1].properties.assetId = null), 'layers[1].properties.assetId'],
    ['a sprite without asset', (d) => (d.layers[0].properties.assetId = null), 'layers[0].properties.assetId'],
  ])('refuses %s', (_name, change, path) => expect(paths(change)).toContain(path));

  it('limits image size, total pixels and trail particles', () => {
    const large = (id: string, width: number, height: number): Asset => {
      const png = encodePng(width, height, () => [0, 0, 0, 0]);
      return sheetAsset({ id, width, height, frames: [{ x: 0, y: 0, width: 1, height: 1 }], data: png.toString('base64') });
    };
    const refuse = (candidate: ReturnType<typeof project>) => issuePaths(parseProject(JSON.stringify(candidate)));
    expect(refuse(project({ assets: [large('a', 4097, 1)] }))).toContain('assets[0].width');
    expect(refuse(project({ assets: [large('a', 4096, 2048), large('b', 2048, 2049), large('c', 2048, 2048)] }))).toEqual(['assets']);
    const heavy = Buffer.concat([Buffer.from(sheetAsset().data, 'base64'), Buffer.alloc(LIMITS.assetBytes)]).toString('base64');
    expect(refuse(project({ assets: [sheetAsset({ data: heavy })] }))).toEqual(['assets[0].data']);
    const trails = ['a', 'b'].map((id) => emitterLayer({ maxParticles: 2500, trailEnabled: true }, { id }));
    expect(refuse(project({ layers: trails }))).toEqual(['layers']);
  });
});
