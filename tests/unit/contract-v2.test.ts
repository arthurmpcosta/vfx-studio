import { describe, expect, it } from 'vitest';
import { Simulation } from '../../src/core/simulation/simulation';
import { contractVersion } from '../../src/export/plan';
import { packPublication, publicationV1Blockers, unpackPublication } from '../../src/export/publication';
import { effectRecipe, recipeV1Blockers } from '../../src/export/recipe';
import { simulationState } from '../../src/interop/conformance';
import { readRecipe, recipeImagePath } from '../../src/interop/recipe';
import { openProject, toSchemaV2 } from '../../src/model/migrate';
import { usedAssets, type Project } from '../../src/model/project';
import { bytesFromBase64 } from '../../src/persistence/base64';
import { canonicalProject } from '../../src/persistence/projectJson';
import { PRESETS } from '../../src/presets/presets';
import { FIXTURE_V2_PROJECT } from '../fixtures/interop';
import { emitterLayer, groupLayer, haloLayer, project, shapeLayer } from '../fixtures/projects';

type Mutable = Record<string, any>;
const imagesOf = (source: Project) => new Map(usedAssets(source).map(({ id, data }) => [recipeImagePath(id), bytesFromBase64(data)]));
const recipeOf = (source: Project): Mutable => JSON.parse(JSON.stringify(effectRecipe(source, 2)));
const identity = { effectId: 'efeito', consumer: 'exemplo', revision: 1, baseRevision: 0 };
const pack = (source: Project, version: 1 | 2) => packPublication(source, identity, '2026-12-26T00:00:00.000Z', version);
const states = (input: ConstructorParameters<typeof Simulation>[0], every = 1) => {
  const simulation = new Simulation(input);
  const list: object[] = [];
  for (let step = 0; step <= simulation.durationSteps; step += every) {
    simulation.seek(step);
    list.push(simulationState(simulation as never, 2));
  }
  return list;
};

describe('recipe version 2', () => {
  it('plays the composed effect exactly as its project, at every step', () => {
    const read = readRecipe(recipeOf(FIXTURE_V2_PROJECT), imagesOf(FIXTURE_V2_PROJECT));
    if (!read.ok) throw new Error(JSON.stringify(read.issues));
    expect(states(read.effect as never)).toEqual(states(FIXTURE_V2_PROJECT));
  });

  it('says the same as version 1 for effects that fit it', () => {
    for (const { project: preset } of PRESETS) {
      const read = readRecipe(recipeOf(preset), imagesOf(preset));
      if (!read.ok) throw new Error(JSON.stringify(read.issues));
      expect(read.effect.requires).toEqual([]);
      expect(states(read.effect as never, 29)).toEqual(states(preset, 29));
    }
  });

  it.each<[string, (recipe: Mutable) => void, string]>([
    ['a capability the content does not need', (r) => (r.requires = []), 'requires: não corresponde ao conteúdo'],
    ['an unknown capability', (r) => r.requires.push('masks/1'), 'requires'],
    ['no list of capabilities', (r) => delete r.requires, 'requires: campo obrigatório'],
    ['another version of a capability', (r) => (r.requires[2] = 'shapes/2'), 'requires'],
    ['an unknown easing', (r) => (r.layers[0].animation[0].keys[0].easing = 'spring'), 'layers[0].animation[0].keys[0]'],
    ['an unknown field in a shape', (r) => (r.layers[1].shape.geometry.radiusPx = 3), 'layers[1].shape.geometry.radiusPx: campo desconhecido'],
    ['an unknown primitive', (r) => (r.layers[1].shape.geometry.type = 'blob'), 'layers[1].shape.geometry.type'],
    ['an outline that crosses itself', (r) => (r.layers[1].shape.geometry.vertices[2] = { x: -20, y: -30 }), 'layers[1].shape.geometry.vertices'],
    ['too many strands', (r) => (r.layers[4].emitter.trail.material.strands = Array(5).fill(r.layers[4].emitter.trail.material.strands[0])), 'layers[4].emitter.trail.material.strands'],
    ['an unknown trail field', (r) => (r.layers[4].emitter.trail.material.glow = 1), 'layers[4].emitter.trail.material.glow: campo desconhecido'],
    ['a parent that comes later', (r) => (r.layers[1].parent = 'luz'), 'layers[1].parent'],
    ['a blend in a group', (r) => (r.layers[0].blend = 'add'), 'layers[0].blend: campo desconhecido'],
    ['another geometry algorithm', (r) => (r.simulation.shapes = 'curves/9'), 'simulation.shapes'],
  ])('refuses %s', (_, edit, message) => {
    const recipe = recipeOf(FIXTURE_V2_PROJECT);
    edit(recipe);
    const result = readRecipe(recipe, imagesOf(FIXTURE_V2_PROJECT));
    expect(result.ok ? 'ok' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n')).toContain(message);
  });

  it('leaves out hidden layers, empty groups and keyframes without effect', () => {
    const inert = { property: 'sweepDeg', keys: [{ timeMs: 0, value: 1, easing: 'linear' }] } as const;
    const recipe = recipeOf(
      project({
        layers: [
          groupLayer({ id: 'vazio' }),
          groupLayer({ id: 'oculto', visible: false }),
          haloLayer({}, { id: 'dentro', parentId: 'oculto' }),
          shapeLayer({ primitive: 'circle' }, { animation: [inert] }),
        ],
      }),
    );
    expect(recipe.layers.map((layer: Mutable) => [layer.id, layer.animation])).toEqual([['forma', []]]);
    expect(recipe.requires).toEqual(['shapes/1']);
  });
});

describe('choice of the contract version', () => {
  const plain = project({ layers: [emitterLayer()] });

  it('is the oldest that loses nothing, unless another is asked for', () => {
    expect(contractVersion('auto', recipeV1Blockers(plain))).toBe(1);
    expect(contractVersion('auto', recipeV1Blockers(FIXTURE_V2_PROJECT))).toBe(2);
    expect(contractVersion(2, [])).toBe(2);
    expect(contractVersion(1, ['grupo'])).toBe(1);
  });

  it.each<[string, Project, string]>([
    ['groups', project({ layers: [groupLayer(), haloLayer({}, { parentId: 'grupo' })] }), '“Grupo”: grupo'],
    ['shapes', project({ layers: [shapeLayer()] }), '“Forma”: forma'],
    ['keyframes', project({ layers: [haloLayer({}, { animation: [{ property: 'x', keys: [{ timeMs: 0, value: 1, easing: 'hold' }] }] })] }), '“Halo”: keyframes'],
    ['layer opacity', project({ layers: [haloLayer({}, { opacity: 0.5 })] }), '“Halo”: opacidade da camada'],
    ['own trail material', project({ layers: [emitterLayer({ trailEnabled: true, trailMaterial: 'own' })] }), '“Emissor”: material próprio do rastro'],
    ['many layers', project({ layers: Array.from({ length: 17 }, (_, i) => haloLayer({}, { id: `h${i}` })) }), 'mais de 16 camadas (17)'],
  ])('names what %s need, and version 1 refuses them', async (_, source, reason) => {
    expect(recipeV1Blockers(source)).toEqual([reason]);
    expect(publicationV1Blockers(source)).toEqual([reason]);
    expect(() => effectRecipe(source, 1)).toThrow('a versão 1 não representa');
    await expect(pack(source, 1)).rejects.toThrow('a versão 1 não representa');
    const published = await unpackPublication(new Uint8Array(await (await pack(source, 2)).arrayBuffer()));
    expect(published).toMatchObject({ ok: true, project: source, publication: { formatVersion: 2, source: { schemaVersion: 3 } } });
  });

  it('counts for publications also what only the editable source holds', () => {
    const hidden = project({ layers: [emitterLayer(), shapeLayer({}, { visible: false })] });
    expect(recipeV1Blockers(hidden)).toEqual([]);
    expect(publicationV1Blockers(hidden)).toEqual(['“Forma”: forma']);
  });
});

describe('schema 2', () => {
  it('goes to schema 3 and back without any change', () => {
    for (const { project: preset } of PRESETS) {
      const source = canonicalProject(preset);
      const older = toSchemaV2(source);
      if (!older.ok) throw new Error(older.reasons.join());
      expect(older.document.schemaVersion).toBe(2);
      expect(openProject(older.document)).toEqual({ ok: true, project: source, migratedFrom: 2 });
    }
  });

  it('keeps its own limits and fields when opened', () => {
    const older = toSchemaV2(canonicalProject(project({ layers: [haloLayer()] })));
    const document = (older as { document: Mutable }).document;
    const with_ = (change: Mutable) => openProject({ ...document, ...change });
    expect(with_({ layers: Array.from({ length: 17 }, (_, i) => ({ ...document.layers[0], id: `h${i}` })) }).ok).toBe(false);
    expect(with_({ layers: [{ ...document.layers[0], opacity: 1 }] }).ok).toBe(false);
    expect(with_({ layers: [{ ...document.layers[0], type: 'shape' }] }).ok).toBe(false);
  });

  it('cannot hold a locked layer or a prepared trail material, which would be lost', () => {
    const reasons = (source: Project) => {
      const result = toSchemaV2(canonicalProject(source));
      return result.ok ? [] : result.reasons;
    };
    expect(reasons(project({ layers: [haloLayer({}, { locked: true })] }))).toEqual(['“Halo”: camada bloqueada']);
    expect(reasons(project({ layers: [emitterLayer({ trailWidthPx: 9 })] }))).toEqual(['“Emissor”: ajustes guardados do material próprio do rastro']);
  });
});
