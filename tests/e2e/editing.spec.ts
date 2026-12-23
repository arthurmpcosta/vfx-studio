import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { currentProject, expect, goToStep, openEditor, openText, readEffect, selectLayer, test } from './support';
import { packProject, unpackProject } from '../../src/persistence/projectPackage';

const dirty = (page: Page) => page.getByTestId('dirty');
const undo = (page: Page) => page.getByRole('button', { name: 'Desfazer' });
const redo = (page: Page) => page.getByRole('button', { name: 'Refazer' });

test('a slider drag changes the effect and undoes as one step', async ({ page }) => {
  await openEditor(page);
  await selectLayer(page, 'Filamentos');
  await goToStep(page, 100);
  const before = await readEffect(page);
  const number = page.getByLabel('Velocidade px/s');
  await expect(number).toHaveValue('190');

  const slider = page.getByRole('slider', { name: 'Velocidade' });
  const box = (await slider.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.25, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, y, { steps: 12 });
  await page.mouse.up();

  const dragged = await number.inputValue();
  expect(Number(dragged)).toBeGreaterThan(500);
  expect(await slider.inputValue()).toBe(dragged);
  expect((await readEffect(page)).hash).not.toBe(before.hash);
  await expect(dirty(page)).toContainText('Alterações não salvas');

  await undo(page).click();
  await expect(number).toHaveValue('190');
  await expect(undo(page)).toBeDisabled();
  await expect(dirty(page)).toHaveText('Sem alterações pendentes');
  expect((await readEffect(page)).hash).toBe(before.hash);
  await redo(page).click();
  await expect(number).toHaveValue(dragged);
});

test('number boxes validate, revert and use the keyboard history', async ({ page }) => {
  await openEditor(page);
  await selectLayer(page, 'Filamentos');
  const life = page.getByLabel('Vida útil ms');

  await life.fill('abc');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Use um valor entre 10 e 10000.');
  await expect(life).toHaveAttribute('aria-invalid', 'true');
  await expect(dirty(page)).toHaveText('Sem alterações pendentes');
  await page.keyboard.press('Escape');
  await expect(life).toHaveValue('620');

  await life.fill('812,5');
  await page.keyboard.press('Enter');
  await expect(life).toBeFocused();
  await expect(life).toHaveValue('812,5');
  await page.keyboard.press('Control+z');
  await expect(life).toHaveValue('620');
  await page.keyboard.press('Control+Shift+z');
  await expect(life).toHaveValue('812,5');
});

test('edits options, colours and layers independently', async ({ page }) => {
  await openEditor(page);
  await selectLayer(page, 'Corpo de plasma');
  await page.getByLabel('Mistura').selectOption('normal');
  await page.getByLabel('Emissão').selectOption('burst');
  await page.getByLabel('Cor', { exact: true }).fill('#ff8800');
  await page.getByLabel('Nome da camada').fill('Massa');
  await page.keyboard.press('Enter');
  const { layers } = await currentProject(page);
  expect(layers[1]).toMatchObject({
    name: 'Massa',
    blend: 'normal',
    properties: { emissionMode: 'burst', colorOverLife: { keys: [{ t: 0, color: '#ff8800' }, {}] } },
  });
  expect(layers[2]).toMatchObject({ name: 'Filamentos', blend: 'add' });
  for (let i = 0; i < 4; i++) await undo(page).click();
  await expect(dirty(page)).toHaveText('Sem alterações pendentes');
  await expect(undo(page)).toBeDisabled();
});

test('playback keeps focus, unfinished typing and scroll position', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 620 });
  await openEditor(page);
  await selectLayer(page, 'Filamentos');
  await page.getByRole('button', { name: 'Avançado' }).click();
  const field = page.getByLabel('Variação do tamanho 0–1');
  await field.fill('0,7');
  const scroller = page.getByTestId('inspector-scroll');
  const scroll = () => scroller.evaluate((element) => element.scrollTop);
  const start = await scroll();
  expect(start).toBeGreaterThan(50);

  const step = page.getByTestId('step');
  const text = await step.textContent();
  await page.waitForTimeout(1500);
  expect(await step.textContent()).not.toBe(text); // it really was playing
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('0,7');
  expect(await scroll()).toBe(start);
  expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);

  await page.keyboard.press('Enter');
  await expect(field).toBeFocused();
  expect(await scroll()).toBe(start);
});

test('warns when the particle limit discards particles', async ({ page }) => {
  await openEditor(page);
  await selectLayer(page, 'Filamentos');
  await page.getByRole('button', { name: 'Avançado' }).click();
  await page.getByLabel('Limite de partículas', { exact: true }).fill('10');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/descartadas pelo limite/)).toBeVisible();
  // The shared limit is reported on the field instead of silently clamped.
  await page.getByLabel('Limite de partículas', { exact: true }).fill('9999');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('soma dos limites');
});

test('saves by download and reopens an equivalent project', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
  await openEditor(page);
  await selectLayer(page, 'Filamentos');
  await page.getByLabel('Dispersão °').fill('90');
  await page.keyboard.press('Enter');
  const saved = await currentProject(page);
  await goToStep(page, 100);
  const image = await readEffect(page);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Salvar JSON' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('plasma.vfx.json');
  const text = await readFile(await download.path(), 'utf8');
  expect(JSON.parse(text)).toEqual(saved);
  await expect(dirty(page)).toHaveText('Sem alterações pendentes');

  await page.getByRole('button', { name: 'Impacto', exact: true }).click();
  await expect(page.getByTestId('project-name')).toHaveText('Impacto');
  await openText(page, 'plasma.vfx.json', text);
  await expect(page.getByTestId('project-name')).toHaveText('Plasma');
  expect(await currentProject(page)).toEqual(saved);
  await goToStep(page, 100);
  expect((await readEffect(page)).hash).toBe(image.hash);
});

test('saves a package by download and reopens it, for the project and for B', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'showSaveFilePicker'));
  await openEditor(page);
  await page.getByRole('button', { name: 'Chama arcana', exact: true }).click();
  await selectLayer(page, 'Chama');
  await page.getByLabel('Nome da camada').fill('Chama alterada');
  await page.keyboard.press('Enter');
  const saved = await currentProject(page);
  await goToStep(page, 100);
  const image = await readEffect(page);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Salvar', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('chama-arcana.vfxproj');
  const bytes = await readFile(await download.path());
  await expect(dirty(page)).toHaveText('Sem alterações pendentes');

  await page.getByRole('button', { name: 'Impacto', exact: true }).click();
  await expect(page.getByTestId('project-name')).toHaveText('Impacto');
  // The content decides the format, not the name.
  const file = { name: 'renomeado.zip', mimeType: 'application/zip', buffer: bytes };
  await page.getByTestId('reference-input').setInputFiles(file);
  await expect(page.getByText('B · Chama arcana')).toBeVisible();
  await page.getByTestId('file-input').setInputFiles(file);
  await expect(page.getByTestId('project-name')).toHaveText('Chama arcana');
  expect(await currentProject(page)).toEqual(saved);
  await goToStep(page, 100);
  expect((await readEffect(page)).hash).toBe(image.hash);
});

test('refuses a damaged package without touching the open project', async ({ page }) => {
  await openEditor(page);
  await page.getByLabel('Nome da camada').fill('Minha aura');
  await page.keyboard.press('Enter');
  const before = await currentProject(page);
  const good = Buffer.from(await (await packProject(before)).arrayBuffer());
  const open = (name: string, buffer: Buffer) =>
    page.getByTestId('file-input').setInputFiles({ name, mimeType: 'application/zip', buffer });

  await open('cortado.vfxproj', good.subarray(0, good.length - 30));
  await expect(page.getByRole('alert')).toContainText('incompleto ou danificado');
  const changed = Buffer.from(good);
  changed[good.indexOf('project.json') + 60]! ^= 0xff;
  await open('alterado.vfxproj', changed);
  await expect(page.getByRole('alert')).toContainText('alterado.vfxproj não foi aberto');

  expect(await currentProject(page)).toEqual(before);
  await expect(dirty(page)).toContainText('Alterações não salvas');
  await undo(page).click();
  await expect(page.getByLabel('Nome da camada')).toHaveValue('Aura');
});

test('saves through the file system API and honours cancel and failure', async ({ page, problems }) => {
  // The native dialog cannot be automated; the handle below is a real one, from the
  // browser's private file system.
  await page.addInitScript(() => {
    const outcomes = ['cancel', 'fail', 'write'];
    Object.assign(window, {
      showSaveFilePicker: async (options: { suggestedName: string }) => {
        const outcome = outcomes.shift();
        if (outcome === 'cancel') throw new DOMException('cancelado', 'AbortError');
        if (outcome === 'fail') throw new DOMException('negado', 'NotAllowedError');
        const root = await navigator.storage.getDirectory();
        return root.getFileHandle(options.suggestedName, { create: true });
      },
    });
  });
  await openEditor(page);
  await page.getByLabel('Nome da camada').fill('Alterada');
  await page.keyboard.press('Control+s'); // also applies the pending text
  await expect(dirty(page)).toContainText('Alterações não salvas'); // cancelled
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('alert')).toContainText('Não foi possível gravar');
  await expect(dirty(page)).toContainText('Alterações não salvas');
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('status').filter({ hasText: 'Projeto salvo' })).toBeVisible();
  await expect(dirty(page)).toHaveText('Sem alterações pendentes');
  const written = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const file = await (await root.getFileHandle('plasma.vfxproj')).getFile();
    return Array.from(new Uint8Array(await file.arrayBuffer()));
  });
  const reopened = await unpackProject(new Uint8Array(written));
  expect(reopened).toEqual({ ok: true, project: await currentProject(page) });
  expect(problems).toHaveLength(1);
  problems.length = 0; // the simulated failure is logged on purpose
});

test('rejects invalid files without touching the open project', async ({ page }) => {
  await openEditor(page);
  await page.getByLabel('Nome da camada').fill('Minha aura');
  await page.keyboard.press('Enter');
  const before = await currentProject(page);

  await openText(page, 'quebrado.json', '{ "schemaVersion": 1,');
  await expect(page.getByRole('alert')).toContainText('não contém JSON válido');
  await openText(page, 'futuro.json', JSON.stringify({ ...before, schemaVersion: 99 }));
  await expect(page.getByRole('alert')).toContainText('versão não suportada');
  await openText(page, 'invalido.json', JSON.stringify({ ...before, durationMs: -5, extra: true }));
  await expect(page.getByRole('alert')).toContainText('durationMs: deve estar entre');
  await expect(page.getByRole('alert')).toContainText('extra: campo desconhecido');

  expect(await currentProject(page)).toEqual(before);
  await expect(dirty(page)).toContainText('Alterações não salvas');
  await undo(page).click(); // history survived too
  await expect(page.getByLabel('Nome da camada')).toHaveValue('Aura');
});

test('asks before discarding unsaved changes', async ({ page }) => {
  await openEditor(page);
  await page.getByLabel('Nome da camada').fill('Minha aura');
  await page.keyboard.press('Enter');
  const preset = page.getByRole('button', { name: 'Impacto', exact: true });
  await preset.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Descartar alterações não salvas?');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel('Nome da camada')).toHaveValue('Minha aura');
  await preset.click();
  await dialog.getByRole('button', { name: 'Descartar e abrir' }).click();
  await expect(page.getByTestId('project-name')).toHaveText('Impacto');
  await expect(dirty(page)).toHaveText('Sem alterações pendentes');
});
