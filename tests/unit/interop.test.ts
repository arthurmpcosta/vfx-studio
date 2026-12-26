import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHAPES, shapePixels } from '../../src/core/shapes/coverage';
import { Simulation, type SimulationInput } from '../../src/core/simulation/simulation';
import { packPublication, PUBLICATION_LIMITS, unpackPublication } from '../../src/export/publication';
import { effectRecipe } from '../../src/export/recipe';
import { checkConformance, simulationState, type ConformanceDocument } from '../../src/interop/conformance';
import { checkIdentity, readPublication } from '../../src/interop/publication';
import { readRecipe, recipeImagePath } from '../../src/interop/recipe';
import { pngFromBase64, toBase64 } from '../../src/model/png';
import { LIMITS, usedAssets, type ParticleShape, type Project } from '../../src/model/project';
import { bytesFromBase64 } from '../../src/persistence/base64';
import { sha256, type Bytes } from '../../src/persistence/bytes';
import { packProjectV2, unpackProject } from '../../src/persistence/projectPackage';
import { readPublishedFiles } from '../../src/persistence/publishedFiles';
import { ZipWriter } from '../../src/persistence/zip';
import { PRESETS } from '../../src/presets/presets';
import {
  conformanceText,
  consumerFiles,
  FIXTURE_DATE,
  FIXTURE_IDENTITY,
  FIXTURE_PROJECT,
  FIXTURES,
  fixtureFiles,
  VECTORS,
} from '../fixtures/interop';
import { emitterLayer, haloLayer, project, sheetAsset, spriteLayer } from '../fixtures/projects';

const { folder: FIXTURE_FOLDER, zip: FIXTURE_ZIP } = FIXTURES[1];
type Mutable = Record<string, any>;

const text = (value: string): Bytes => new TextEncoder().encode(value);
const json = (value: unknown): Bytes => text(JSON.stringify(value));
const parse = (bytes: Uint8Array): Mutable => JSON.parse(new TextDecoder().decode(bytes));
const read = async (blob: Blob): Promise<Bytes> => new Uint8Array(await blob.arrayBuffer());
const imagesOf = (source: Project) => new Map(usedAssets(source).map(({ id, data }) => [recipeImagePath(id), bytesFromBase64(data)]));
const recipeOf = (source: Project): Mutable => JSON.parse(JSON.stringify(effectRecipe(source, 1)));

/** One layer of each type, each emitter variant and an image. */
const composition = (): Project =>
  project({
    assets: [sheetAsset({ author: 'Autora', license: 'CC0' }), sheetAsset({ id: 'sem-uso' })],
    layers: [
      emitterLayer({ trailEnabled: true }),
      emitterLayer({ shape: 'image', assetId: 'folha', frameMode: 'fps', emissionMode: 'burst' }, { id: 'imagens' }),
      haloLayer(),
      spriteLayer(),
      haloLayer({}, { id: 'oculta', visible: false }),
    ],
  });

describe('recipe reader', () => {
  it.each(PRESETS)('$name runs from its recipe exactly as from its project', ({ project: preset }) => {
    const result = readRecipe(recipeOf(preset), imagesOf(preset));
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    const [original, copy] = [new Simulation(preset), new Simulation(result.effect)];
    expect(copy.durationSteps).toBe(original.durationSteps);
    // Comparing text is much faster than structural equality, and as strict.
    const states = (simulation: Simulation<SimulationInput>) => createHash('sha256').update(JSON.stringify(simulationState(simulation, 1))).digest('hex');
    do {
      if (states(copy) !== states(original)) expect(simulationState(copy, 1)).toEqual(simulationState(original, 1));
    } while (original.step() && copy.step());
    expect(copy.stepIndex).toBe(original.stepIndex);
  });

  it('reads recipes written before the reader existed', () => {
    const folder = 'examples/v0.1c/chama-arcana-recipe';
    const files = new Map(readdirSync(`${folder}/images`).map((name) => [`images/${name}`, new Uint8Array(readFileSync(`${folder}/images/${name}`))]));
    expect(readRecipe(JSON.parse(readFileSync(`${folder}/recipe.json`, 'utf8')), files)).toMatchObject({
      ok: true,
      effect: { name: 'Chama arcana' },
    });
  });

  it('describes images and hides what is not for the consumer', () => {
    const result = readRecipe(recipeOf(composition()), imagesOf(composition()));
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.effect).toMatchObject({ id: 'teste', name: 'Teste', seed: 7, canvas: { width: 128, height: 128 } });
    expect(result.effect.assets).toEqual([
      expect.objectContaining({ id: 'folha', file: 'images/folha.png', filter: 'nearest', author: 'Autora', license: 'CC0' }),
    ]);
    expect(result.effect.assets[0]).not.toHaveProperty('data');
    expect(result.effect).not.toHaveProperty('loop');
    expect(result.effect.layers.map(({ id }) => id)).toEqual(['emissor', 'imagens', 'halo', 'sprite']);
  });

  it('keeps layers independent of the visual seed chosen by the consumer', () => {
    const result = readRecipe(recipeOf(BURST), new Map());
    if (!result.ok) throw new Error();
    const state = (seed: number) => {
      const simulation = new Simulation({ ...result.effect, seed });
      simulation.seek(10);
      return simulationState(simulation, 1);
    };
    expect(state(7)).toEqual(state(7));
    expect(state(7)).not.toEqual(state(8));
  });

  const change = (edit: (recipe: Mutable) => void, files = imagesOf(composition())) => {
    const recipe = recipeOf(composition());
    edit(recipe);
    const result = readRecipe(recipe, files);
    return result.ok ? 'ok' : result.issues.map(({ path, message }) => `${path}: ${message}`).join('\n');
  };

  it.each<[string, (recipe: Mutable) => void, string]>([
    ['another format', (r) => (r.format = 'x'), 'format: '],
    ['a newer version', (r) => (r.formatVersion = 3), 'formatVersion: versão não suportada'],
    ['another random algorithm', (r) => (r.simulation.random = 'sfc32/2'), 'simulation.random: não suportado'],
    ['another integration', (r) => (r.simulation.integration = 'verlet/1'), 'simulation.integration: não suportado'],
    ['another colour interpolation', (r) => (r.simulation.colorInterpolation = 'oklab'), 'simulation.colorInterpolation: não suportado'],
    ['another step rate', (r) => (r.simulation.stepsPerSecond = 60), 'simulation.stepsPerSecond: não suportado'],
    ['other conventions', (r) => (r.conventions.yAxis = 'up'), 'conventions.yAxis: não suportado'],
    ['another emission area', (r) => (r.layers[0].emitter.emission.area.shape = 'ring'), 'layers[0].emitter.emission.area.shape: não'],
    ['an unknown layer type', (r) => (r.layers[2].type = 'path'), 'layers[2].type: tipo de camada desconhecido'],
    ['a type from the prototype', (r) => (r.layers[2].type = 'constructor'), 'layers[2].type: tipo de camada desconhecido'],
    ['an unknown field at the root', (r) => (r.extra = 1), 'extra: campo desconhecido'],
    ['an unknown field deep inside', (r) => (r.layers[0].emitter.motion.drag = 1), 'layers[0].emitter.motion.drag: campo desconhecido'],
    ['content of another type', (r) => (r.layers[2].sprite = {}), 'layers[2].sprite: campo desconhecido'],
    ['settings of the inactive mode', (r) => (r.layers[0].emitter.emission.count = 3), 'layers[0].emitter.emission.count: campo'],
    ['a missing field', (r) => delete r.layers[0].emitter.life.variation, 'layers[0].emitter.life.variation: campo obrigatório'],
    ['a missing block', (r) => delete r.layers[3].sprite.anchor, 'layers[3].sprite.anchor: '],
    ['a block that is not an object', (r) => (r.layers[3].transform = []), 'layers[3].transform: deve ser um objeto'],
    ['a trail that is missing rather than null', (r) => delete r.layers[0].emitter.trail, 'layers[0].emitter.trail: '],
    ['an infinite number', (r) => (r.layers[0].emitter.motion.speedPxPerS = Infinity), 'layers[0].emitter.motion.speedPxPerS: deve ser um número'],
    ['a value past its limit', (r) => (r.layers[0].emitter.life.durationMs = 1e6), 'layers[0].emitter.life.durationMs: deve estar entre'],
    ['a value past its limit in an image emitter', (r) => (r.layers[1].emitter.appearance.visual.frames.framesPerSecond = 121), 'layers[1].emitter.appearance.visual.frames.framesPerSecond: deve estar'],
    ['a broken curve', (r) => (r.layers[0].emitter.appearance.sizePx.keys[1].t = 0.5), 'layers[0].emitter.appearance.sizePx: '],
    ['an invalid colour', (r) => (r.layers[2].halo.color = 'red'), 'layers[2].halo.color: '],
    ['an unknown shape', (r) => (r.layers[0].emitter.appearance.visual.shape = 'image'), 'layers[0].emitter.appearance.visual.shape: '],
    ['an unknown blend', (r) => (r.layers[0].blend = 'multiply'), 'layers[0].blend: '],
    ['an invalid seed', (r) => (r.simulation.seed = -1), 'simulation.seed: '],
    ['an invalid duration', (r) => (r.timeline.durationMs = 0), 'timeline.durationMs: '],
    ['an invalid canvas', (r) => (r.canvas.width = 0), 'canvas.width: '],
    ['an invalid identifier', (r) => (r.effect.id = '../x'), 'effect.id: '],
    ['repeated layers', (r) => (r.layers[1].id = r.layers[0].id), 'layers[1].id: identificador repetido'],
    ['no layers', (r) => (r.layers = []), 'layers: '],
    ['too many layers', (r) => (r.layers = Array(17).fill(r.layers[2])), 'layers: '],
    ['too many particles', (r) => (r.layers[0].emitter.emission.maxParticles = 9999), 'layers: a soma'],
    ['a reference to an image that is not listed', (r) => (r.layers[3].sprite.image = 'outra'), 'layers[3].sprite.image: indica um recurso'],
    ['an image emitter without image', (r) => (r.layers[1].emitter.appearance.visual.image = null), 'layers[1].emitter.appearance.visual.image: '],
    ['a remote image', (r) => (r.images[0].file = 'https://example.com/a.png'), 'images[0].file: deve ser images/<id>.png'],
    ['a path outside the folder', (r) => (r.images[0].file = '../folha.png'), 'images[0].file: deve ser images/<id>.png'],
    ['repeated images', (r) => r.images.push(r.images[0]), 'images[1].id: identificador repetido'],
    ['too many images', (r) => (r.images = Array(33).fill(r.images[0])), 'images: '],
    ['wrong dimensions', (r) => (r.images[0].height = 9), 'images[0].file: as dimensões'],
    ['a frame outside the image', (r) => (r.images[0].frames[3].x = 25), 'images[0].frames[3]: o frame passa'],
  ])('refuses %s', (_name, edit, message) => expect(change(edit)).toContain(message));

  it('refuses images that are missing, too large or not PNG', () => {
    const file = 'images/folha.png';
    expect(change(() => {}, new Map())).toBe(`${file.slice(0, 6)}[0].file: a imagem “${file}” não foi encontrada`);
    expect(change(() => {}, new Map([[file, text('<svg onload="alert(1)">'.repeat(9))]]))).toContain('images[0].file: deve ser um arquivo PNG');
    expect(change(() => {}, new Map([[file, new Uint8Array(LIMITS.assetBytes + 1)]]))).toContain('images[0].file: o PNG passa de 4 MB');
    expect(change(() => {})).toBe('ok');
  });

  it.each([null, 1, 'x', [], {}])('refuses %j without throwing', (value) => {
    expect(readRecipe(value, new Map())).toMatchObject({ ok: false });
  });

  it('converts images to the text the validator reads', () => {
    for (let length = 0; length < 9; length++) {
      const bytes = Uint8Array.from({ length }, (_, i) => 255 - i * 37);
      expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
    }
    const large = Uint8Array.from({ length: 100_001 }, (_, i) => (i * i) >> 3);
    expect(toBase64(large)).toBe(Buffer.from(large).toString('base64'));
    const { data } = sheetAsset();
    expect(Buffer.from(pngFromBase64(data)!).toString('base64')).toBe(data);
    expect(pngFromBase64('AAAA')).toBeNull();
  });
});

const BURST = project({ layers: [emitterLayer({ emissionMode: 'burst', spreadDeg: 360 })] });

describe('publication manifest', () => {
  const manifest = (): Mutable => JSON.parse(readFileSync(`${FIXTURE_FOLDER}/publication.json`, 'utf8'));

  it('accepts the documented example and returns only known fields', () => {
    expect(readPublication(manifest())).toEqual({ ok: true, publication: manifest() });
  });

  it.each<[string, (m: Mutable) => void, string]>([
    ['another format', (m) => (m.format = 'x'), 'format'],
    ['a newer version', (m) => (m.formatVersion = 3), 'formatVersion'],
    ['an unknown field', (m) => (m.anchor = 'x'), 'anchor'],
    ['a missing field', (m) => delete m.consumer, 'consumer'],
    ['an effect ID with a path', (m) => (m.effectId = '../x'), 'effectId'],
    ['an effect ID in upper case', (m) => (m.effectId = 'Impacto'), 'effectId'],
    ['an empty consumer', (m) => (m.consumer = ''), 'consumer'],
    ['revision zero', (m) => (m.revision = 0), 'revision'],
    ['a fractional revision', (m) => (m.revision = 1.5), 'revision'],
    ['a revision that is not newer than its base', (m) => (m.baseRevision = 1), 'revision'],
    ['a negative base', (m) => (m.baseRevision = -1), 'baseRevision'],
    ['a local date', (m) => (m.publishedAt = '2026-12-24T00:00:00-03:00'), 'publishedAt'],
    ['a day that does not exist', (m) => (m.publishedAt = '2026-02-30T00:00:00Z'), 'publishedAt'],
    ['an unknown playback', (m) => (m.playback = 'loop'), 'playback'],
    ['another source file', (m) => (m.source.file = '/etc/passwd'), 'source.file'],
    ['another recipe file', (m) => (m.recipe.file = 'https://example.com/recipe.json'), 'recipe.file'],
    ['another recipe version', (m) => (m.recipe.formatVersion = 2), 'recipe.formatVersion'],
    ['a malformed hash', (m) => (m.recipe.sha256 = 'abc'), 'recipe.sha256'],
    ['a resource outside images', (m) => (m.resources[0].file = 'images/../x.png'), 'resources[0].file'],
    ['a resource that is not PNG', (m) => (m.resources[0].file = 'images/x.js'), 'resources[0].file'],
    ['repeated resources, ignoring case', (m) => m.resources.push({ ...m.resources[0], file: 'images/PARTICULA.png' }), 'resources[1].file'],
    ['a resource past the limit', (m) => (m.resources[0].bytes = LIMITS.assetBytes + 1), 'resources[0].bytes'],
    ['too many resources', (m) => (m.resources = Array(33).fill(m.resources[0])), 'resources'],
    ['an unknown required capability', (m) => m.compatibility.requires.push('layer-keyframes/1'), 'compatibility.requires[0]'],
    ['a capability list that is not a list', (m) => (m.compatibility.requires = 'x'), 'compatibility.requires'],
    ['another algorithm', (m) => (m.compatibility.random = 'x'), 'compatibility.random'],
  ])('refuses %s', (_name, edit, path) => {
    const changed = manifest();
    edit(changed);
    const result = readPublication(changed);
    expect(result.ok ? [] : result.issues.map((issue) => issue.path)).toContain(path);
  });

  it('limits the total size of the images', () => {
    const changed = manifest();
    changed.resources = [0, 1, 2, 3].map((i) => ({ ...changed.resources[0], file: `images/${i}.png`, bytes: LIMITS.assetBytes }));
    expect(readPublication(changed)).toMatchObject({ ok: false, issues: [{ path: 'resources' }] });
  });

  it('lets a new revision start from any earlier one, as after a rollback', () => {
    expect(checkIdentity({ ...FIXTURE_IDENTITY, revision: 6, baseRevision: 2 })).toEqual([]);
  });
});

describe('publication package', () => {
  const identity = { effectId: 'teste-a', consumer: 'exemplo', revision: 3, baseRevision: 2 };
  const pack = async (source = composition()) => read(await packPublication(source, identity, FIXTURE_DATE, 1));

  it('keeps the source, the recipe made from it and the images together', async () => {
    const source = composition();
    const before = JSON.stringify(source);
    const result = await unpackPublication(await pack(source));
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(JSON.stringify(source)).toBe(before);
    expect([...result.files.keys()]).toEqual(['publication.json', 'recipe.json', 'source.vfxproj', 'images/folha.png']);
    // Also what the recipe leaves out: hidden layers, unused images and inactive settings.
    expect(result.project).toEqual(source);
    expect(await unpackProject(result.files.get('source.vfxproj')!)).toEqual({ ok: true, project: source, migratedFrom: 2 });
    expect(parse(result.files.get('recipe.json')!)).toEqual(recipeOf(source));
    expect(result.publication).toMatchObject({ ...identity, publishedAt: FIXTURE_DATE, source: { schemaVersion: 2 } });
    // The effect's identity is the consumer's, not the project's.
    expect(JSON.stringify(result.publication)).not.toContain(source.projectId + '"');
  });

  it('publishes one shot even when the preview repeats', async () => {
    const result = await unpackPublication(await pack({ ...composition(), loop: true }));
    expect(result).toMatchObject({ ok: true, publication: { playback: 'oneShot' }, project: { loop: true } });
  });

  it('gives equal bytes for equal content', async () => expect(await pack()).toEqual(await pack()));

  it.each(PRESETS)('$name can be published and read back', async ({ project: preset }) => {
    const result = await unpackPublication(await pack(preset));
    expect(result.ok && result.project).toEqual(preset);
  });

  it('refuses to pack what a consumer would refuse', async () => {
    const attempt = (source: Project, change: object = {}, date = FIXTURE_DATE) => packPublication(source, { ...identity, ...change }, date, 1);
    await expect(attempt(composition(), { effectId: 'Com Espaço' })).rejects.toThrow('effectId');
    await expect(attempt(composition(), { baseRevision: 3 })).rejects.toThrow('revision');
    await expect(attempt(composition(), {}, 'ontem')).rejects.toThrow('publishedAt');
    await expect(attempt(project({ layers: [haloLayer({}, { visible: false })] }))).rejects.toThrow('nenhuma camada visível');
    await expect(attempt(project({ seed: -1 }))).rejects.toThrow('seed');
    const upper = [sheetAsset({ id: 'a' }), sheetAsset({ id: 'A' })];
    const both = [spriteLayer({ assetId: 'a' }), spriteLayer({ assetId: 'A' }, { id: 'b' })];
    await expect(attempt(project({ assets: upper, layers: both }))).rejects.toThrow('dois arquivos chamados');
  });

  /** Changes the files; unless told otherwise the manifest keeps the original hashes. */
  async function altered(change: (files: Map<string, Bytes>) => void | Promise<void>, rehash = false): Promise<string> {
    const original = await unpackPublication(await pack());
    if (!original.ok) throw new Error();
    const files = new Map(original.files);
    await change(files);
    if (rehash) {
      const manifest = parse(files.get('publication.json')!);
      manifest.recipe.sha256 = await sha256(files.get('recipe.json')!);
      for (const resource of manifest.resources) {
        const data = files.get(resource.file)!;
        Object.assign(resource, { bytes: data.length, sha256: await sha256(data) });
      }
      files.set('publication.json', json(manifest));
    }
    const zip = new ZipWriter();
    for (const [name, data] of files) await zip.add({ name, data });
    const result = await unpackPublication(await read(zip.finish()));
    return result.ok ? 'ok' : result.issues.map(({ path, message }) => `${path}: ${message}`).join('\n');
  }
  const edit = (files: Map<string, Bytes>, name: string, change: (data: Mutable) => void) => {
    const data = parse(files.get(name)!);
    change(data);
    files.set(name, json(data));
  };
  const otherSource = async () => read(await packProjectV2({ ...composition(), seed: 8 }));

  it.each<[string, (files: Map<string, Bytes>) => void | Promise<void>, string, boolean?]>([
    ['nothing', () => {}, 'ok'],
    ['nothing, with new hashes', () => {}, 'ok', true],
    ['a changed image', (f) => void f.set('images/folha.png', f.get('images/folha.png')!.slice(1)), 'images/folha.png: o conteúdo'],
    ['a changed recipe', (f) => edit(f, 'recipe.json', (r) => (r.simulation.seed = 8)), 'recipe.json: o conteúdo'],
    ['a changed source', async (f) => void f.set('source.vfxproj', await otherSource()), 'source.vfxproj: o conteúdo'],
    ['a recipe that is not from this source', (f) => edit(f, 'recipe.json', (r) => (r.simulation.seed = 8)), 'recipe.json: a receita não corresponde', true],
    ['a wrong hash in the manifest', (f) => edit(f, 'publication.json', (m) => (m.recipe.sha256 = '0'.repeat(64))), 'recipe.json: o conteúdo'],
    ['a wrong source hash', (f) => edit(f, 'publication.json', (m) => (m.source.contentSha256 = '0'.repeat(64))), 'source.vfxproj: o conteúdo'],
    ['another source schema', (f) => edit(f, 'publication.json', (m) => (m.source.schemaVersion = 1)), 'source.vfxproj: o conteúdo'],
    ['a missing manifest', (f) => void f.delete('publication.json'), 'publication.json: arquivo ausente'],
    ['a missing recipe', (f) => void f.delete('recipe.json'), 'recipe.json: arquivo ausente'],
    ['a missing source', (f) => void f.delete('source.vfxproj'), 'source.vfxproj: arquivo ausente'],
    ['a missing image', (f) => void f.delete('images/folha.png'), 'images/folha.png: arquivo ausente'],
    ['a file that is not declared', (f) => void f.set('images/x.js', text('alert(1)')), 'images/x.js: arquivo não declarado'],
    ['a resource the recipe does not use', async (f) => {
      f.set('images/x.png', f.get('images/folha.png')!);
      edit(f, 'publication.json', (m) => m.resources.push({ ...m.resources[0], file: 'images/x.png' }));
    }, 'images/x.png: a receita não usa'],
    ['a resource the manifest omits', (f) => {
      f.delete('images/folha.png');
      edit(f, 'publication.json', (m) => (m.resources = []));
    }, 'recipe.json#images[0].file'],
    ['an invalid recipe with the right hash', (f) => edit(f, 'recipe.json', (r) => (r.layers[0].blend = 'x')), 'recipe.json#layers[0].blend', true],
    ['an unknown capability', (f) => edit(f, 'publication.json', (m) => m.compatibility.requires.push('x/1')), 'publication.json#compatibility.requires[0]'],
    ['a manifest that is not JSON', (f) => void f.set('publication.json', text('{')), 'publication.json: não contém JSON'],
    ['text that is not UTF-8', (f) => void f.set('publication.json', new Uint8Array([0xff, 0xfe])), 'publication.json: não contém JSON'],
    ['a source that is not a project', (f) => void f.set('source.vfxproj', text('x')), 'source.vfxproj: '],
    ['a path outside the package', (f) => void f.set('../x', text('x')), ': o pacote tem um caminho de arquivo inseguro'],
    ['a name that differs only in case', (f) => void f.set('RECIPE.JSON', text('x')), ': o pacote tem dois arquivos'],
  ])('checks %s', async (_name, change, message, rehash) => {
    const result = await altered(change, rehash);
    if (message === 'ok') expect(result).toBe('ok');
    else expect(result.startsWith(message)).toBe(true);
  });

  it('refuses packages past the limits, before and while extracting', async () => {
    expect(await unpackPublication(new Uint8Array(PUBLICATION_LIMITS.fileBytes + 1))).toMatchObject({
      ok: false, issues: [{ message: 'o arquivo passa de 32 MB' }],
    });
    const bomb = new ZipWriter();
    const zeros = new Uint8Array(33 * 1024 * 1024);
    for (const name of ['a', 'b']) await bomb.add({ name, data: zeros, compress: true });
    expect(await unpackPublication(await read(bomb.finish()))).toMatchObject({
      ok: false, issues: [{ message: 'o conteúdo do pacote passa de 64 MB' }],
    });
    const many = new ZipWriter();
    for (let i = 0; i <= PUBLICATION_LIMITS.entries; i++) await many.add({ name: `${i}`, data: text('x') });
    expect(await unpackPublication(await read(many.finish()))).toMatchObject({ ok: false });
  });

  it('plays from the files alone, without the source', async () => {
    const files = new Map([...(await fixtureFiles(1))].filter(([name]) => name !== FIXTURE_ZIP && !name.endsWith('.vfxproj'))
      .map(([name, data]) => [name.slice(FIXTURE_FOLDER.length + 1), data as Bytes]));
    expect(await readPublishedFiles(files)).toMatchObject({ ok: true, effect: { id: FIXTURE_PROJECT.projectId } });
  });
});

/** Frozen: if one of these fails, the code broke version 1, and the files must not change. */
describe('interop/, version 1', () => {
  const vectors = () => JSON.parse(readFileSync('interop/conformance/vectors.json', 'utf8')) as ConformanceDocument;

  it('holds the vectors that the current code produces', () => {
    expect(conformanceText(1)).toBe(readFileSync('interop/conformance/vectors.json', 'utf8'));
    expect(checkConformance(vectors())).toEqual([]);
  });

  it('finds a difference in any part of a state', () => {
    const count = (edit: (state: Mutable) => void, name = 'rastros', at = 2) => {
      const document = vectors();
      edit(document.cases.find((item) => item.name === name)!.samples[at]!.state as Mutable);
      return checkConformance(document).length;
    };
    // Each state is visited twice: forwards and backwards.
    expect(count((s) => (s.layers[0].x[1] += 2e-6))).toBe(2);
    expect(count((s) => (s.layers[0].x[1] += 1e-9))).toBe(0);
    expect(count((s) => (s.layers[0].color[0] += 1))).toBe(2);
    expect(count((s) => (s.layers[0].trails.alpha[5] += 0.01))).toBe(2);
    expect(count((s) => s.layers[0].alpha.pop())).toBe(2);
    expect(count((s) => (s.layers[0].rotation[0] = null))).toBe(2);
    expect(count((s) => s.layers.reverse(), 'ordenacao', 1)).toBeGreaterThan(2);
    const broken = vectors();
    Object.assign(broken.cases[0]!.recipe, { formatVersion: 3 });
    expect(checkConformance(broken)).toEqual([expect.stringContaining('receita recusada em formatVersion')]);
  });

  it('holds the fixture that the current code publishes', async () => {
    const files = await fixtureFiles(1);
    for (const [path, data] of files) {
      expect(existsSync(path), path).toBe(true);
      if (path !== FIXTURE_ZIP && !path.endsWith('.vfxproj')) expect(Buffer.from(data).equals(readFileSync(path)), path).toBe(true);
    }
    const stored = await unpackPublication(new Uint8Array(readFileSync(FIXTURE_ZIP)));
    if (!stored.ok) throw new Error(JSON.stringify(stored.issues));
    expect(stored.project).toEqual(FIXTURE_PROJECT);
    for (const [name, data] of stored.files) expect(Buffer.from(data).equals(readFileSync(`${FIXTURE_FOLDER}/${name}`)), name).toBe(true);
  });

  it('has a fixture that is light, visible and gone before its end', () => {
    const simulation = new Simulation(FIXTURE_PROJECT);
    simulation.seek(1);
    expect(simulation.aliveCount).toBe(8);
    simulation.seek(simulation.durationSteps - 1);
    expect([simulation.aliveCount, simulation.discardedCount]).toEqual([0, 0]);
  });

  it('is byte for byte what was agreed', () => {
    const listed = JSON.parse(readFileSync('interop/consumer-files.json', 'utf8')) as Mutable;
    for (const { path, sha256: hash } of [listed.license, listed.conformance]) {
      expect(createHash('sha256').update(readFileSync(path)).digest('hex'), path).toBe(hash);
    }
    expect(createHash('sha256').update(readFileSync('interop/consumer-files.json')).digest('hex')).toBe(CONSUMER_FILES_V1);
  });
});

/** Of commit a69cd16. */
const CONSUMER_FILES_V1 = 'bc4f61788f49223c22f049e1100fedc179a56fa24b0b67d24211a7db3259e1ca';

/** Refresh with `npm run interop`. */
describe('interop/v2/', () => {
  it('holds the vectors that the current code produces', () => {
    const stored = readFileSync(VECTORS[2], 'utf8');
    expect(conformanceText(2)).toBe(stored);
    expect(checkConformance(JSON.parse(stored))).toEqual([]);
  });

  it('holds the fixture that the current code publishes', async () => {
    const { zip, folder, project: source } = FIXTURES[2];
    for (const [path, data] of await fixtureFiles(2)) {
      expect(existsSync(path), path).toBe(true);
      if (path !== zip && !path.endsWith('.vfxproj')) expect(Buffer.from(data).equals(readFileSync(path)), path).toBe(true);
    }
    const stored = await unpackPublication(new Uint8Array(readFileSync(zip)));
    if (!stored.ok) throw new Error(JSON.stringify(stored.issues));
    expect(stored.project).toEqual(source);
    expect(stored.publication.compatibility.requires).toEqual(['groups/1', 'layer-animation/1', 'shapes/1', 'trail-material/1']);
    for (const [name, data] of stored.files) expect(Buffer.from(data).equals(readFileSync(`${folder}/${name}`)), name).toBe(true);
  });

  it('lists every file a consumer copies, with its current hash', () => {
    const listed = JSON.parse(readFileSync('interop/v2/consumer-files.json', 'utf8')) as Mutable;
    expect(listed).toEqual(consumerFiles());
    const runtime = listed.runtime.files.map((file: Mutable) => file.path) as string[];
    expect(runtime.filter((path) => !/^src\/(core|interop|model)\//.test(path))).toEqual([]);
  });
});

/** Hashes of the pixels drawn before the formulas left the renderer (commit c179ebf). */
const SHAPE_HASHES: Readonly<Record<ParticleShape, string>> = {
  circle: '3f78abfa215b42a0d75dbccc0febf4f0a52a78c22c7c20dd4e3bb51888259234',
  square: '3b874d3ba46c638fc3094f8e92fb744ca974893873f8885f54e23760f9b6311b',
  diamond: 'f8e06246e7d983efb505d54becfe416f4bb4c2d408ce52d33ad41616d92bbd3b',
  spark: 'baa98136da02bd0b96cfca35b4d6775969f07fa07b3ec46cc4d4dbe3c5278319',
  ring: '094b0a7a06df8d08f8a65706d2c68cbde692ccb53f285858b71fb8a0915c17dd',
  glow: 'e9a7e79991bab596e494c25fed1de2a1988eed18ab4d919bdc9c4e79c94a5356',
};

it('shapes keep the pixels of the approved version', () => {
  for (const shape of Object.keys(SHAPES) as ParticleShape[]) {
    expect(createHash('sha256').update(shapePixels(shape).pixels).digest('hex'), shape).toBe(SHAPE_HASHES[shape]);
  }
});

