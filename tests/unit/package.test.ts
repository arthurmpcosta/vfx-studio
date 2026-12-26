import { describe, expect, it } from 'vitest';
import { LIMITS, type Project } from '../../src/model/project';
import { crc32, type Bytes } from '../../src/persistence/bytes';
import { packProject, PACKAGE_LIMITS, unpackProject } from '../../src/persistence/projectPackage';
import { readZip, ZipWriter, type ZipFile } from '../../src/persistence/zip';
import { PRESETS } from '../../src/presets/presets';
import { emitterLayer, haloLayer, project, sheetAsset, spriteLayer } from '../fixtures/projects';

type Mutable = Record<string, any>;

const text = (value: string) => new TextEncoder().encode(value);
const read = async (blob: Blob): Promise<Bytes> => new Uint8Array(await blob.arrayBuffer());

async function zip(files: readonly ZipFile[]): Promise<Bytes> {
  const writer = new ZipWriter();
  for (const file of files) await writer.add(file);
  return read(writer.finish());
}

const limits = { entries: 4, totalBytes: 100_000 };
const reading = (bytes: Bytes) => readZip(bytes, limits);

/** Positions of the first local and central records, to forge fields. */
function forge(bytes: Bytes, change: (view: DataView, central: number) => void): Bytes {
  const copy = bytes.slice();
  const view = new DataView(copy.buffer);
  change(view, view.getUint32(copy.length - 6, true));
  return copy;
}

describe('ZIP archives', () => {
  const files = [
    { name: 'a.txt', data: text('texto repetido '.repeat(500)), compress: true },
    { name: 'pasta/ação.bin', data: new Uint8Array([0, 1, 2, 255]) },
    { name: 'vazio', data: new Uint8Array(0), compress: true },
  ];

  it('checks CRC-32 against the standard value', () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
    expect(crc32(text('6789'), crc32(text('12345')))).toBe(0xcbf43926);
  });

  it('returns what was written, and equal content gives equal bytes', async () => {
    const bytes = await zip(files);
    expect(bytes.length).toBeLessThan(1000);
    expect([...(await reading(bytes))]).toEqual(files.map(({ name, data }) => [name, data]));
    expect(await zip(files)).toEqual(bytes);
  });

  it('ignores folder entries and a trailing comment', async () => {
    const bytes = await zip([{ name: 'assets/', data: new Uint8Array(0) }, files[0]!]);
    const commented = new Uint8Array(bytes.length + 3);
    commented.set(bytes);
    new DataView(commented.buffer).setUint16(bytes.length - 2, 3, true);
    expect([...(await reading(commented)).keys()]).toEqual(['a.txt']);
  });

  it.each(['../x', 'a/../../x', '/etc/x', 'C:/x', 'a\\b', './x', 'a//b', 'x\u0000.png', '..'])(
    'refuses the path %j',
    async (name) => {
      await expect(reading(await zip([{ name, data: text('x') }]))).rejects.toThrow('caminho de arquivo inseguro');
    },
  );

  it('refuses repeated names, also when only the case differs', async () => {
    await expect(reading(await zip([files[0]!, { ...files[0]!, name: 'A.TXT' }]))).rejects.toThrow('dois arquivos');
  });

  it('enforces the limits on count and total size', async () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ name: `${i}`, data: text('x') }));
    await expect(reading(await zip(many))).rejects.toThrow('mais de 4 arquivos');
    const half = new Uint8Array(60_000);
    const both = [{ name: 'a', data: half, compress: true }, { name: 'b', data: half, compress: true }];
    await expect(reading(await zip(both))).rejects.toThrow('conteúdo do pacote passa');
  });

  it('stops a bomb that lies about its size', async () => {
    const bomb = await zip([{ name: 'a', data: new Uint8Array(50_000_000), compress: true }]);
    expect(bomb.length).toBeLessThan(100_000);
    const lying = forge(bomb, (view, central) => view.setUint32(central + 24, 1000, true));
    await expect(reading(lying)).rejects.toThrow('maior que o declarado');
  });

  it('refuses damage, truncation, encryption and unknown compression', async () => {
    const bytes = await zip([files[1]!]);
    const flipped = bytes.slice();
    flipped[30 + text(files[1]!.name).length] = 9;
    await expect(reading(flipped)).rejects.toThrow('está danificado');
    const packed = await zip([files[0]!]);
    packed.fill(0xff, 36, 60);
    await expect(reading(packed)).rejects.toThrow(/danificado/);
    for (const length of [0, 2, 30, bytes.length - 1]) {
      await expect(reading(bytes.slice(0, length))).rejects.toThrow('incompleto ou danificado');
    }
    // The end of the file survives, but not what it points to.
    await expect(reading(bytes.slice(20))).rejects.toThrow('incompleto ou danificado');
    await expect(reading(forge(bytes, (v, c) => v.setUint16(c + 8, 1, true)))).rejects.toThrow('senha');
    await expect(reading(forge(bytes, (v, c) => v.setUint16(c + 10, 12, true)))).rejects.toThrow('compressão');
    await expect(reading(forge(bytes, (v, c) => v.setUint32(c + 42, 0xfffffff0, true)))).rejects.toThrow('danificado');
  });
});

const composition = (): Project =>
  project({
    assets: [sheetAsset({ author: 'Autora', license: 'CC0' }), sheetAsset({ id: 'outra', filter: 'linear' })],
    layers: [spriteLayer(), emitterLayer({ shape: 'image', assetId: 'outra' }), haloLayer()],
  });

/** Unpacks, changes files and packs again, keeping the manifest hashes unless told otherwise. */
async function altered(change: (files: Map<string, Bytes>) => void): Promise<string> {
  const files = await readZip(await read(await packProject(composition())), PACKAGE_LIMITS);
  change(files);
  const result = await unpackProject(await zip([...files].map(([name, data]) => ({ name, data }))));
  return result.ok ? 'ok' : result.issues.map((issue) => issue.message).join();
}
const editJson = (files: Map<string, Bytes>, name: string, change: (data: Mutable) => void) => {
  const data = JSON.parse(new TextDecoder().decode(files.get(name))) as Mutable;
  change(data);
  files.set(name, text(JSON.stringify(data)));
};

describe('.vfxproj packages', () => {
  it.each(PRESETS)('round trips preset $name', async ({ project: preset }) => {
    const blob = await packProject(preset);
    expect(await unpackProject(await read(blob))).toEqual({ ok: true, project: preset });
    expect(await read(await packProject(preset))).toEqual(await read(blob));
  });

  it('stores original images as files, listed in the manifest', async () => {
    const source = composition();
    const files = await readZip(await read(await packProject(source)), PACKAGE_LIMITS);
    expect([...files.keys()]).toEqual(['manifest.json', 'project.json', 'assets/folha.png', 'assets/outra.png']);
    expect(Buffer.from(files.get('assets/folha.png')!).toString('base64')).toBe(source.assets[0]!.data);
    const manifest = JSON.parse(new TextDecoder().decode(files.get('manifest.json'))) as Mutable;
    expect(manifest).toMatchObject({ format: 'vfx-studio-project', formatVersion: 1, schemaVersion: 3, projectId: 'teste' });
    expect(manifest.files.map((file: Mutable) => file.path)).toEqual([...files.keys()].slice(1));
    expect(new TextDecoder().decode(files.get('project.json'))).not.toContain('"data"');
    expect(await altered(() => {})).toBe('ok');
  });

  it('migrates a package that holds an older schema', async () => {
    const { readFileSync } = await import('node:fs');
    const { sha256 } = await import('../../src/persistence/bytes');
    const old = new Uint8Array(readFileSync('tests/fixtures/v0.1a/plasma.vfx.json'));
    const manifest = {
      format: 'vfx-studio-project',
      formatVersion: 1,
      files: [{ path: 'project.json', bytes: old.length, sha256: await sha256(old) }],
    };
    const result = await unpackProject(
      await zip([{ name: 'manifest.json', data: text(JSON.stringify(manifest)) }, { name: 'project.json', data: old }]),
    );
    expect(result).toEqual({ ok: true, project: PRESETS[0]!.project, migratedFrom: 1 });
  });

  it.each<[string, (files: Map<string, Bytes>) => void, string]>([
    ['an image changed after saving', (f) => f.set('assets/folha.png', f.get('assets/outra.png')!.slice(1)), 'foi alterado'],
    ['a project changed after saving', (f) => editJson(f, 'project.json', (d) => (d.seed = 1)), 'foi alterado'],
    ['a missing image', (f) => f.delete('assets/outra.png'), 'falta o arquivo “assets/outra.png”'],
    ['a missing manifest', (f) => f.delete('manifest.json'), 'falta o arquivo “manifest.json”'],
    ['an unlisted file', (f) => f.set('assets/script.js', text('alert(1)')), 'arquivo desconhecido'],
    ['a newer package version', (f) => editJson(f, 'manifest.json', (d) => (d.formatVersion = 2)), 'versão de pacote'],
    ['another kind of package', (f) => editJson(f, 'manifest.json', (d) => (d.format = 'x')), 'não é um projeto'],
    ['an invalid file list', (f) => editJson(f, 'manifest.json', (d) => (d.files = [{}])), 'lista de arquivos'],
    ['a list without the project', (f) => editJson(f, 'manifest.json', (d) => d.files.shift()), 'arquivo desconhecido'],
    ['a manifest that is not JSON', (f) => f.set('manifest.json', text('{')), 'JSON válido'],
  ])('refuses %s', async (_name, change, message) => expect(await altered(change)).toContain(message));

  /** Same, with a manifest that matches the forged content. */
  async function consistent(change: (data: Mutable) => void) {
    const { sha256 } = await import('../../src/persistence/bytes');
    const files = await readZip(await read(await packProject(composition())), PACKAGE_LIMITS);
    editJson(files, 'project.json', change);
    const data = files.get('project.json')!;
    const hash = await sha256(data);
    editJson(files, 'manifest.json', (d) => Object.assign(d.files[0], { bytes: data.length, sha256: hash }));
    const result = await unpackProject(await zip([...files].map(([name, bytes]) => ({ name, data: bytes }))));
    return result.ok ? [] : result.issues;
  }

  it('applies the project validation to the content', async () => {
    expect(await consistent(() => {})).toEqual([]);
    expect((await consistent((d) => (d.schemaVersion = 4)))[0]!.path).toBe('schemaVersion');
    expect((await consistent((d) => (d.durationMs = -1)))[0]!.path).toBe('durationMs');
    expect((await consistent((d) => (d.assets[0].width = 33)))[0]!.path).toBe('assets[0].data');
  });

  it('refuses references that are remote, repeated, unused or embedded', async () => {
    const message = async (change: (data: Mutable) => void) => (await consistent(change))[0]!.message;
    expect(await message((d) => (d.assets[0].file = 'https://example.com/a.png'))).toContain('não está no pacote');
    expect(await message((d) => (d.assets[1].file = d.assets[0].file))).toContain('mais de uma vez');
    expect(await message((d) => (d.assets[0].file = 'manifest.json'))).toContain('não está no pacote');
    expect(await message((d) => d.assets.pop())).toContain('nenhum recurso usa');
    expect(await message((d) => (d.assets[0].data = 'x'))).toContain('arquivos próprios');
    expect(await message((d) => (d.assets = Array(LIMITS.assets + 1).fill(d.assets[0])))).toContain('mais de 32');
  });
});
