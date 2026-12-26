import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyCommand } from '../../src/editor/commands';
import { addEffectCommand } from '../../src/editor/composition';
import { EditorStore } from '../../src/editor/store';
import { layerAssetId, type Project } from '../../src/model/project';
import { validateProject } from '../../src/model/validate';
import { CATEGORIES, groupByFamily, searchPresets } from '../../src/presets/catalog';
import { FIRST_PRESETS } from '../../src/presets/first';
import { STARTER_LIBRARY } from '../../src/presets/library/index';
import { PRESETS } from '../../src/presets/presets';
import { THUMBNAIL_HASHES, thumbnailHash } from '../fixtures/libraryHashes';

const ids = (query: string, category?: (typeof CATEGORIES)[number]) =>
  searchPresets(PRESETS, query, category).map((preset) => preset.id);

describe('catalog', () => {
  it('has 24 library entries, two per family, besides the first six', () => {
    expect(STARTER_LIBRARY).toHaveLength(24);
    const families = groupByFamily(STARTER_LIBRARY);
    expect(families).toHaveLength(12);
    for (const { presets } of families) {
      expect(presets).toHaveLength(2);
      expect(presets[0]!.category).toBe(presets[1]!.category);
    }
    expect(PRESETS.slice(0, 6)).toEqual(FIRST_PRESETS);
  });

  it('identifies every entry without ambiguity', () => {
    for (const key of ['id', 'name', 'nameEn'] as const) {
      expect(new Set(PRESETS.map((preset) => preset[key])).size).toBe(PRESETS.length);
    }
    expect(new Set(PRESETS.map(({ project }) => project.projectId)).size).toBe(PRESETS.length);
  });

  it.each(PRESETS)('$name is complete and valid', (preset) => {
    expect(validateProject(JSON.parse(JSON.stringify(preset.project)))).toMatchObject({ ok: true });
    expect(preset.id).toMatch(/^[a-z0-9-]+$/);
    expect(preset.project.metadata.name).toBe(preset.name);
    expect(CATEGORIES).toContain(preset.category);
    for (const text of [preset.family, preset.variation, preset.description, preset.construction, preset.provenance]) {
      expect(text.trim().length).toBeGreaterThan(2);
    }
    expect(preset.tags.length).toBeGreaterThan(2);
    expect(preset.version).toBeGreaterThanOrEqual(1);
    expect(preset.thumbnailMs).toBeGreaterThan(0);
    expect(preset.thumbnailMs).toBeLessThan(preset.project.durationMs);
    const layerNames = preset.project.layers.map((layer) => layer.name);
    expect(new Set(layerNames).size).toBe(layerNames.length);
  });

  it.each(STARTER_LIBRARY)('$name carries only images it uses, with authorship', ({ project }) => {
    const used = new Set(project.layers.map(layerAssetId).filter((id) => id !== null));
    expect(new Set(project.assets.map((asset) => asset.id))).toEqual(used);
    for (const asset of project.assets) expect(asset.author && asset.license).toBeTruthy();
  });

  it('tells the two variations apart by more than colour and seed', () => {
    for (const { family, presets } of groupByFamily(STARTER_LIBRARY)) {
      const [a, b] = presets.map(({ project }) => ({
        layers: project.layers.length,
        images: project.assets.map((asset) => asset.id).sort().join(),
        canvas: `${project.canvas.width}×${project.canvas.height}`,
        rhythm: Math.round(Math.log2(project.durationMs) * 4),
        types: project.layers.map((layer) => layer.type).join(),
      }));
      const different = (Object.keys(a!) as (keyof typeof a & string)[]).filter((key) => a![key] !== b![key]);
      expect(different.length, family).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('search', () => {
  it('ignores case and accents and finds both languages', () => {
    expect(ids('ricochete')).toEqual(['ricochete']);
    expect(ids('VORTICE')).toContain('vortice-de-vento');
    expect(ids('ultimate beam')).toEqual(['feixe-supremo']);
    expect(ids('  beam   ultimate ')).toEqual(['feixe-supremo']);
  });

  it('looks into family, category and tags, and requires every word', () => {
    expect(ids('auras')).toEqual(expect.arrayContaining(['aura-de-poder', 'aura-do-despertar']));
    expect(ids('martelo')).toContain('impacto-esmagador');
    expect(ids('martelo gelo')).toEqual([]);
    expect(ids('energia', 'strikes').every((id) => STARTER_LIBRARY.find((p) => p.id === id)?.category === 'strikes')).toBe(true);
  });

  it('lists everything without a query and only one category when asked', () => {
    expect(ids('')).toHaveLength(PRESETS.length);
    expect(CATEGORIES.map((category) => ids('', category).length)).toEqual([8, 10, 6, 6]);
  });
});

describe('thumbnails', () => {
  it('are up to date with every preset (npm run gallery)', () => {
    const hashes = JSON.parse(readFileSync(THUMBNAIL_HASHES, 'utf8'));
    expect(hashes).toEqual(Object.fromEntries(PRESETS.map((preset) => [preset.id, thumbnailHash(preset)])));
    expect(readdirSync('public/presets').sort()).toEqual(PRESETS.map(({ id }) => `${id}.webp`).sort());
  });
});

describe('adding an effect to a project', () => {
  const named = (id: string) => PRESETS.find((preset) => preset.id === id)!.project;
  const added = (base: Project, source: Project) => {
    const result = applyCommand(base, addEffectCommand(base, source));
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    return result.project;
  };

  it('keeps what was there and copies the rest under new IDs', () => {
    const base = named('corte-rapido');
    const source = named('faiscas-de-metal');
    const project = added(base, source);
    expect(project.layers.slice(0, base.layers.length)).toEqual(base.layers);
    expect(project).toMatchObject({ projectId: base.projectId, seed: base.seed, canvas: base.canvas });
    expect(project.durationMs).toBe(source.durationMs); // the longer of the two
    const copies = project.layers.slice(base.layers.length);
    expect(copies.map((layer) => ({ ...layer.properties, assetId: null }))).toEqual(
      source.layers.map((layer) => ({ ...layer.properties, assetId: null })),
    );
    for (const layer of copies) expect(source.layers.map(({ id }) => id)).not.toContain(layer.id);
    // Each copy still shows the image it showed before.
    const data = (from: Project, id: string | null) => from.assets.find((asset) => asset.id === id)?.data;
    copies.forEach((layer, i) => {
      expect(data(project, layerAssetId(layer))).toBe(data(source, layerAssetId(source.layers[i]!)));
    });
  });

  it('shares images, and names layers without repetition', () => {
    const base = named('impacto-leve');
    const twice = added(base, base);
    expect(twice.assets).toEqual(base.assets);
    expect(new Set(twice.layers.map((layer) => layer.name)).size).toBe(twice.layers.length);
    const sharper = { ...base, assets: base.assets.map((asset) => ({ ...asset, filter: 'nearest' as const })) };
    expect(added(base, sharper).assets).toHaveLength(base.assets.length * 2); // another setting, another image
  });

  it('is refused as a whole beyond the layer limit', () => {
    const base = named('onda-carregada');
    const [layer] = base.layers;
    const crowded = { ...base, layers: Array.from({ length: 120 }, (_, i) => ({ ...layer!, id: `c${i}`, visible: false })) };
    expect(applyCommand(crowded, addEffectCommand(crowded, base))).toEqual({
      ok: false,
      issues: [{ path: 'layers', message: 'o projeto ficaria com 132 camadas, e o limite é 128' }],
    });
  });

  it('is a single step in the history', () => {
    const base = named('impacto-leve');
    const store = new EditorStore(base);
    store.dispatch(addEffectCommand(base, named('ricochete')));
    expect(store.getState().selectedLayerId).toBe(store.getState().project.layers.at(-1)!.id);
    store.undo();
    expect(store.getState()).toMatchObject({ project: base, canUndo: false, dirty: false });
  });
});
