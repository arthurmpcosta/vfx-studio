import { describe, expect, it } from 'vitest';
import { multiply, transformMatrix } from '../../src/core/simulation/pose';
import { Simulation } from '../../src/core/simulation/simulation';
import { DEG_TO_RAD, type HaloSnapshot, type LayerSnapshot, type Matrix, type ParticlesSnapshot } from '../../src/core/simulation/snapshot';
import { applyCommand, type Command } from '../../src/editor/commands';
import { createGroup, duplicateCommand } from '../../src/editor/composition';
import { possibleParents, treeRows } from '../../src/editor/layerTree';
import { EditorStore } from '../../src/editor/store';
import { groupExtent, layerStretch } from '../../src/model/hierarchy';
import { visibleLayers, type Layer, type Project } from '../../src/model/project';
import { validateProject } from '../../src/model/validate';
import { emitterLayer, groupLayer, haloLayer, project, shapeLayer } from '../fixtures/projects';

const halo = (id: string, common: Partial<Layer> = {}) => haloLayer({ radiusStartPx: 10, radiusEndPx: 10 }, { id, name: id, ...(common as object) });
const group = (id: string, common: object = {}) => groupLayer({ id, name: id, ...common });
/** a, G(b, H(c)), d */
const nested = (common: Record<string, object> = {}) =>
  project({
    layers: [
      halo('a', common.a),
      group('G', common.G),
      halo('b', { parentId: 'G', ...common.b }),
      group('H', { parentId: 'G', ...common.H }),
      halo('c', { parentId: 'H', ...common.c }),
      halo('d', common.d),
    ],
  });

const snapshotAt = (source: Project, step: number) => {
  const simulation = new Simulation(source);
  simulation.seek(step);
  return simulation.snapshot().layers;
};
const at = (layers: readonly LayerSnapshot[], id: string) => layers.find((layer) => layer.layerId === id)!;
const apply = ([a, b, c, d, tx, ty]: Matrix, x: number, y: number) => [a * x + c * y + tx, b * x + d * y + ty];
const order = (source: Project) => source.layers.map((layer) => `${layer.parentId ?? ''}/${layer.id}`).join(' ');

function run(source: Project, command: Command): Project {
  const result = applyCommand(source, command);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.project;
}
const refusal = (source: Project, command: Command) => {
  const result = applyCommand(source, command);
  return result.ok ? null : result.issues[0]!.message;
};

describe('inherited transforms', () => {
  it('apply every group from the closest outwards, with rotation and uneven scale', () => {
    const source = nested({
      G: { x: 10, y: 5, rotationDeg: 30, scaleX: 2 },
      H: { x: -3, scaleY: 0.5, rotationDeg: 45 },
      c: { x: 4, y: 1, scaleX: 3 },
    });
    const { matrix, transform } = at(snapshotAt(source, 5), 'c');
    // By hand: scale, rotate and move the point three times.
    let point = [2, 7];
    for (const { x, y, rotationDeg, scaleX, scaleY } of ['c', 'H', 'G'].map((id) => source.layers.find((l) => l.id === id)!)) {
      const [cos, sin] = [Math.cos(rotationDeg * DEG_TO_RAD), Math.sin(rotationDeg * DEG_TO_RAD)];
      const [px, py] = [point[0]! * scaleX, point[1]! * scaleY];
      point = [cos * px - sin * py + x, sin * px + cos * py + y];
    }
    const result = apply(matrix, 2, 7);
    expect(result[0]).toBeCloseTo(point[0]!, 9);
    expect(result[1]).toBeCloseTo(point[1]!, 9);
    // The columns are no longer perpendicular: this shear has no position, angle and scale.
    expect(Math.abs(matrix[0] * matrix[2] + matrix[1] * matrix[3])).toBeGreaterThan(0.1);
    expect(transform).toMatchObject({ x: 4, y: 1, scaleX: 3 });
  });

  it('match the matrix of the layer itself outside groups', () => {
    const { matrix, transform } = at(snapshotAt(nested({ a: { x: 3, rotationDeg: 20, scaleX: -1 } }), 5), 'a');
    expect(matrix).toEqual(transformMatrix(transform));
    expect(multiply([1, 0, 0, 1, 0, 0], matrix)).toEqual(matrix);
  });

  it('multiply opacity, for particles, trails and shapes too', () => {
    const faint = nested({ G: { opacity: 0.5 }, H: { opacity: 0.5 }, c: { opacity: 0.5 } });
    expect((at(snapshotAt(faint, 5), 'c') as HaloSnapshot).alpha).toBeCloseTo(0.125 * (at(snapshotAt(nested(), 5), 'c') as HaloSnapshot).alpha);
    const particles = (opacity: number) =>
      snapshotAt(project({ layers: [group('G', { opacity }), emitterLayer({ trailEnabled: true }, { parentId: 'G' })] }), 40)[0] as ParticlesSnapshot;
    const [full, half] = [particles(1), particles(0.5)];
    expect(half.alpha[3]).toBeCloseTo(full.alpha[3]! / 2);
    expect(half.trails!.alpha[14]).toBeCloseTo(full.trails!.alpha[14]! / 2);
    expect([...half.x.slice(0, 5)]).toEqual([...full.x.slice(0, 5)]);
  });

  it('carry the animation of a group and the composition point of the outermost', () => {
    const source = nested({
      G: { properties: { slot: 'luz' }, animation: [{ property: 'x', keys: [{ timeMs: 0, value: 0, easing: 'linear' }, { timeMs: 500, value: 60, easing: 'linear' }] }] },
    });
    const layers = snapshotAt(source, 31);
    expect(at(layers, 'c').matrix[4]).toBeCloseTo(30);
    expect(layers.map((layer) => layer.slot)).toEqual([null, 'luz', 'luz', null]);
  });

  it('leave what emitters do inside a group unchanged', () => {
    const emitter = emitterLayer({ speedVariation: 1, spreadDeg: 360 });
    const alone = snapshotAt(project({ layers: [emitter] }), 50)[0] as ParticlesSnapshot;
    const inside = snapshotAt(project({ layers: [group('G', { rotationDeg: 90 }), { ...emitter, parentId: 'G' }] }), 50)[0] as ParticlesSnapshot;
    expect(inside.x).toEqual(alone.x);
  });

  it('hide what is in a hidden group', () => {
    const source = nested({ G: { visible: false } });
    expect(visibleLayers(source.layers).map((layer) => layer.id)).toEqual(['a', 'd']);
    expect(snapshotAt(source, 5).map((layer) => layer.layerId)).toEqual(['a', 'd']);
  });
});

describe('hierarchy rules', () => {
  const issues = (layers: readonly Layer[]) => {
    const result = validateProject(project({ layers }));
    return result.ok ? [] : result.issues;
  };

  it.each<[string, readonly Layer[]]>([
    ['a group that does not exist', [halo('a', { parentId: 'nada' })]],
    ['a layer before its group', [halo('a', { parentId: 'G' }), group('G')]],
    ['a parent that is not a group', [halo('a'), halo('b', { parentId: 'a' })]],
    ['a group inside itself', [group('G', { parentId: 'G' })]],
    ['layers of a group apart', [group('G'), halo('a', { parentId: 'G' }), halo('b'), halo('c', { parentId: 'G' })]],
    ['a composition point inside another group', [group('G'), group('H', { parentId: 'G', properties: { slot: 'luz' } }), halo('a', { parentId: 'H' })]],
    ['a composition point with other characters', [group('G', { properties: { slot: 'Luz 1' } }), halo('a', { parentId: 'G' })]],
  ])('refuse %s', (_, layers) => expect(issues(layers)).not.toEqual([]));

  it('allow four groups one inside the other, not five', () => {
    const deep = (levels: number): Layer[] => [
      ...Array.from({ length: levels }, (_, i) => group(`g${i}`, { parentId: i === 0 ? null : `g${i - 1}` })),
      halo('folha', { parentId: `g${levels - 1}` }),
    ];
    expect(issues(deep(4))).toEqual([]);
    expect(issues(deep(5))).not.toEqual([]);
  });

  it('find what a group contains and when it plays', () => {
    const { layers } = nested({ b: { startMs: 200, durationMs: 100 }, c: { startMs: 50, durationMs: 700 } });
    expect(layerStretch(layers, 'G')).toEqual({ start: 1, end: 5 });
    expect(groupExtent(layers, 'G')).toEqual({ startMs: 50, endMs: 750 });
    expect(groupExtent([group('vazio')], 'vazio')).toBeNull();
  });
});

describe('group commands', () => {
  it('group layers where the topmost was, in their order, and undo it by ungrouping', () => {
    const source = project({ layers: [halo('a'), halo('b'), halo('c'), halo('d')] });
    const made = createGroup(source);
    const grouped = run(source, { type: 'group', layerIds: ['c', 'a'], group: made });
    expect(order(grouped)).toBe(`/b /${made.id} ${made.id}/a ${made.id}/c /d`);
    expect(order(run(grouped, { type: 'ungroup', layerId: made.id }))).toBe('/b /a /c /d');
  });

  it('only group layers that share the same group', () => {
    const source = nested();
    expect(refusal(source, { type: 'group', layerIds: ['a', 'b'], group: createGroup(source) })).toContain('mesmo grupo');
  });

  it('move, remove and copy a group with all it contains', () => {
    const source = nested();
    expect(order(run(source, { type: 'moveLayer', layerId: 'G', by: 1 }))).toBe('/a /d /G G/b G/H H/c');
    expect(order(run(source, { type: 'moveLayer', layerId: 'd', by: -1 }))).toBe('/a /d /G G/b G/H H/c');
    expect(order(run(source, { type: 'removeLayer', layerId: 'G' }))).toBe('/a /d');
    const copied = run(source, duplicateCommand(source, source.layers[1]!));
    const [copy, b, h, c] = copied.layers.slice(5, 9);
    expect([copy!.parentId, b!.parentId, h!.parentId, c!.parentId]).toEqual([null, copy!.id, copy!.id, h!.id]);
    expect(copy!.name).toBe('G cópia');
    expect(new Set(copied.layers.map((layer) => layer.id)).size).toBe(10);
  });

  it('take a layer into another group and out again', () => {
    const inside = run(nested(), { type: 'reparent', layerId: 'd', parentId: 'H' });
    expect(order(inside)).toBe('/a /G G/b G/H H/c H/d');
    expect(order(run(inside, { type: 'reparent', layerId: 'd', parentId: null }))).toBe('/a /G G/b G/H H/c /d');
    expect(refusal(nested(), { type: 'reparent', layerId: 'G', parentId: 'H' })).not.toBeNull();
  });

  it('move everything in a group in time by the same amount', () => {
    const source = nested({ b: { startMs: 200 }, H: { startMs: 100 }, c: { startMs: 300 } });
    const starts = (moved: Project) => moved.layers.map((layer) => layer.startMs);
    expect(starts(run(source, { type: 'moveGroup', layerId: 'G', startMs: 250 }))).toEqual([0, 50, 250, 150, 350, 0]);
    // The group itself starts at 0: nothing can go further back.
    expect(starts(run(source, { type: 'moveGroup', layerId: 'G', startMs: 0 }))).toEqual([0, 0, 200, 100, 300, 0]);
  });

  it('add layers inside the selected group, on top', () => {
    const added = run(nested(), { type: 'addLayer', layer: shapeLayer({}, { id: 'nova' }), aboveId: 'G' });
    expect(order(added)).toBe('/a /G G/b G/H H/c G/nova /d');
  });

  it('refuse to change what is locked, by itself or by a group, except to show, hide or unlock', () => {
    const source = nested({ G: { locked: true } });
    const patch = (layerId: string, change: object): Command => ({ type: 'layer', layerId, patch: change });
    for (const command of [
      patch('c', { x: 1 }),
      { type: 'layerProperties', layerId: 'b', patch: { opacity: 0 } },
      { type: 'track', layerId: 'b', property: 'x', keys: [] },
      { type: 'removeLayer', layerId: 'c' },
      { type: 'removeLayer', layerId: 'G' },
      { type: 'ungroup', layerId: 'G' },
      { type: 'reparent', layerId: 'a', parentId: 'H' },
      { type: 'reparent', layerId: 'c', parentId: null },
      { type: 'moveGroup', layerId: 'G', startMs: 10 },
      { type: 'addLayer', layer: halo('nova'), aboveId: 'b' },
    ] satisfies Command[]) {
      expect(refusal(source, command), JSON.stringify(command)).toContain('bloqueada');
    }
    expect(refusal(source, patch('c', { visible: false }))).toBeNull();
    expect(refusal(source, patch('G', { locked: false }))).toBeNull();
    expect(refusal(source, patch('a', { x: 1 }))).toBeNull();
  });

  it('never leave the project without layers', () => {
    const source = project({ layers: [group('G'), halo('a', { parentId: 'G' })] });
    expect(refusal(source, { type: 'removeLayer', layerId: 'G' })).toContain('pelo menos uma camada');
  });
});

describe('layer tree', () => {
  it('lists the top layer first and groups before what they contain', () => {
    const { layers } = nested();
    const list = (collapsed: string[], selected = 'a') =>
      treeRows(layers, new Set(collapsed), selected).map(({ layer, depth }) => `${depth}${layer.id}`).join(' ');
    expect(list([])).toBe('0d 0G 1H 2c 1b 0a');
    expect(list(['G'])).toBe('0d 0G 0a');
    // The groups around the selection stay open.
    expect(list(['G'], 'c')).toBe('0d 0G 1H 2c 1b 0a');
  });

  it('offers only groups a layer can go into', () => {
    const { layers } = nested();
    expect(possibleParents(layers, layers[1]!)).toEqual([]);
    expect(possibleParents(layers, layers[4]!).map((layer) => layer.id)).toEqual(['G']);
  });

  it('selects several layers and keeps one at all times', () => {
    const store = new EditorStore(nested());
    store.selectLayer('b', true);
    expect(store.getState()).toMatchObject({ selection: ['a', 'b'], selectedLayerId: 'b' });
    store.selectLayer('b', true);
    store.selectLayer('a', true);
    expect(store.getState()).toMatchObject({ selection: ['a'], selectedLayerId: 'a' });
    expect(store.getState()).toMatchObject({ dirty: false, canUndo: false });
  });
});
