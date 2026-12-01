import { expect, test } from '../coverage/fixture';
import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { seedReadings } from './helpers/indexedDb';
import type { TimePeriod } from '../../src/services/db';

const readings = [
  { timestamp: '2026-11-16T08:00:00Z', period: 'Mañana' as TimePeriod },
  { timestamp: '2026-11-23T13:00:00Z', period: 'Tarde' as TimePeriod },
].map(r => ({ ...r, systolic: 138, diastolic: 80, pulse: 65 }));

async function openReport(page: Page) {
  await page.getByRole('button', { name: 'Registro AMPA', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Informe semanal AMPA' });
  await expect(dialog.getByLabel('Franjas incluidas')).toBeEnabled();
  return dialog;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00Z'));
  await page.goto('/');
  const dialog = await openReport(page);
  await expect(dialog.getByText('No hay lecturas para las franjas seleccionadas.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
});

test('restaura preferencias y descarga un único PDF antes de cerrar el formulario', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-25T12:00:00Z') });
  await seedReadings(page, readings);
  await page.reload();
  let dialog = await openReport(page);
  await expect(dialog.getByLabel('Semana del informe')).toHaveValue('2026-11-23');
  await dialog.getByLabel('Franjas incluidas').selectOption('morning-night');
  await expect(dialog.getByLabel('Semana del informe')).toHaveValue('2026-11-16');

  const values = [['Nombre', 'Fernando'], ['Fecha de nacimiento', '1971-11-30'],
    ['Medicación', 'Enalapril 10'], ['Tensiómetro', 'AILE']];
  for (const [label, value] of values) await dialog.getByLabel(label, { exact: true }).fill(value);
  await dialog.getByLabel('Brazo usado').selectOption('Izquierdo');
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await page.reload();

  dialog = await openReport(page);
  for (const [label, value] of values) await expect(dialog.getByLabel(label, { exact: true })).toHaveValue(value);
  await expect(dialog.getByLabel('Brazo usado')).toHaveValue('Izquierdo');
  await expect(dialog.getByLabel('Franjas incluidas')).toHaveValue('morning-night');
  await expect(dialog.getByLabel('Semana del informe')).toHaveValue('2026-11-16');
  const downloads: string[] = [];
  page.on('download', file => downloads.push(file.suggestedFilename()));
  await page.evaluate(() => {
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = url => {
      revoke.call(URL, url);
      console.debug('__PDF_LIBERADO__', url);
    };
  });
  const cleanup = page.waitForEvent('console', { predicate: msg => msg.text().startsWith('__PDF_LIBERADO__ blob:') });
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Generar y descargar PDF' }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('AMPA_2026-11-16_2026-11-22.pdf');
  const pdf = await readFile(await download.path(), 'latin1');
  expect(pdf).toMatch(/^%PDF-/);
  expect(pdf).toContain('Franjas: Solo mañana y noche');
  expect(pdf).toContain('(Fernando)');
  await expect(dialog).toHaveCount(0);
  expect(downloads).toEqual(['AMPA_2026-11-16_2026-11-22.pdf']);
  await page.clock.fastForward(30_100);
  expect((await cleanup).text()).toMatch(/^__PDF_LIBERADO__ blob:/);
  await expect(page.getByRole('button', { name: 'Compartir', exact: true })).toHaveCount(1);
});

test('mantiene abierto el formulario sin datos, con campos incompletos o si falla la descarga', async ({ page }) => {
  await seedReadings(page, readings.slice(1));
  await page.reload();
  const dialog = await openReport(page);
  const generate = dialog.getByRole('button', { name: 'Generar y descargar PDF' });
  await dialog.getByLabel('Franjas incluidas').selectOption('morning-night');
  await expect(generate).toBeDisabled();
  await expect(dialog.getByText('No hay lecturas para las franjas seleccionadas.')).toBeVisible();
  await dialog.getByLabel('Franjas incluidas').selectOption('all');
  await generate.click();
  await expect(dialog.getByText('Completa los datos de cabecera.', { exact: false })).toBeVisible();

  await dialog.getByLabel('Nombre', { exact: true }).fill('Fernando');
  await dialog.getByLabel('Fecha de nacimiento').fill('1971-11-30');
  await dialog.getByLabel('Medicación').fill('Sin medicación');
  await dialog.getByLabel('Tensiómetro').fill('AILE');
  await dialog.getByLabel('Brazo usado').selectOption('Izquierdo');
  await dialog.getByLabel('Franjas incluidas').selectOption('morning-night');
  await expect(generate).toBeDisabled();
  await generate.evaluate(button => (button as HTMLButtonElement).form!.requestSubmit());
  await expect(dialog.getByText('No hay lecturas para la semana y las franjas seleccionadas.')).toBeVisible();
  await dialog.getByLabel('Franjas incluidas').selectOption('all');
  await page.evaluate(() => {
    URL.createObjectURL = () => { throw new Error('Fallo de descarga simulado'); };
  });
  await generate.click();
  await expect(dialog.getByText('No se pudo preparar el informe. Inténtalo de nuevo.')).toBeVisible();
  await expect(dialog).toBeVisible();
});

test('ordena los accesos directos', async ({ page }) => {
  const shortcuts = page.getByRole('group', { name: 'Accesos directos' });
  await expect(shortcuts.getByRole('button')).toHaveText(['Registro AMPA', 'PDF', 'Compartir', 'Backup']);
});

test('PDF general propone el intervalo completo y comparte el perfil con AMPA', async ({ page }) => {
  await seedReadings(page, readings);
  await page.reload();
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Informe de lecturas de presión arterial' });
  await expect(dialog.getByLabel('Desde')).toHaveValue('2026-11-16');
  await expect(dialog.getByLabel('Hasta')).toHaveValue('2026-11-23');
  for (const [label, value] of [['Nombre', 'Fernando'], ['Fecha de nacimiento', '1971-11-30'],
    ['Medicación', 'Sin medicación'], ['Tensiómetro', 'AILE']]) {
    await dialog.getByLabel(label, { exact: true }).fill(value);
  }
  await dialog.getByLabel('Brazo usado').selectOption('Izquierdo');
  const generate = dialog.getByRole('button', { name: 'Generar y descargar PDF' });
  await dialog.getByLabel('Hasta').fill('2026-11-15');
  await generate.click();
  await expect(dialog.getByText(/Indica un intervalo válido/)).toBeVisible();
  await dialog.getByLabel('Hasta').fill('2026-11-16');
  const pending = page.waitForEvent('download');
  await generate.click();
  expect((await pending).suggestedFilename()).toBe('Tensia-Informe_2026-11-16_2026-11-16.pdf');
  await expect(dialog).toHaveCount(0);

  await page.reload();
  const ampa = await openReport(page);
  await expect(ampa.getByLabel('Nombre', { exact: true })).toHaveValue('Fernando');
  await ampa.getByLabel('Nombre', { exact: true }).fill('Fernando Pérez');
  await ampa.getByRole('button', { name: 'Cerrar' }).click();
  await page.getByRole('button', { name: 'Más opciones', exact: true }).click();
  await page.getByRole('button', { name: 'Exportar PDF', exact: true }).click();
  await expect(dialog.getByLabel('Nombre', { exact: true })).toHaveValue('Fernando Pérez');
  await expect(dialog.getByLabel('Medicación')).toHaveValue('Sin medicación');
  await expect(dialog.getByLabel('Desde')).toHaveValue('2026-11-16');
  await expect(dialog.getByLabel('Hasta')).toHaveValue('2026-11-23');

  const downloads: string[] = [];
  page.on('download', file => downloads.push(file.suggestedFilename()));
  await dialog.getByLabel('Desde').fill('2026-11-17');
  await dialog.getByLabel('Hasta').fill('2026-11-22');
  await dialog.getByRole('button', { name: 'Generar y descargar PDF' }).click();
  await expect(dialog.getByText('No hay lecturas en el intervalo seleccionado.')).toBeVisible();
  await expect(dialog).toBeVisible();
  expect(downloads).toEqual([]);
});

test('conserva las franjas pero no la semana seleccionada al reabrir el informe AMPA', async ({ page }) => {
  await seedReadings(page, [...readings, { ...readings[0], timestamp: '2026-11-24T08:00:00.000Z' }]);
  await page.reload();
  const dialog = await openReport(page);
  const periods = dialog.getByLabel('Franjas incluidas');
  const week = dialog.getByLabel('Semana del informe');
  await periods.selectOption('morning-night');
  await expect(week).toHaveValue('2026-11-23');
  await week.selectOption('2026-11-16');
  await expect(week).toHaveValue('2026-11-16');
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await openReport(page);
  await expect(periods).toHaveValue('morning-night');
  await expect(week).toHaveValue('2026-11-23');
});
