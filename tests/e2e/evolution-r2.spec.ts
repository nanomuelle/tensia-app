import { expect, test } from '../coverage/fixture';
import type { Page } from '@playwright/test';
import { readStoredReadings, seedReadings } from './helpers/indexedDb';
import { configureSyntheticGeminiKey, isolatePhotoRequests, selectSyntheticPhoto } from './helpers/photo-evolution';

test.use({ serviceWorkers: 'block' });

const original = {
  id: 21, systolic: 142, diastolic: 92, pulse: 77, notes: 'Toma original',
  timestamp: '2026-11-22T09:00:00.000Z', period: 'Mañana',
} as const;
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

test('un fallo de Gemini tras cancelar una edición permite guardar una toma nueva sin alterar la anterior', async ({ page, context, baseURL }) => {
  const requests = await isolatePhotoRequests(context, baseURL!, {
    status: 403, json: { error: { message: 'Clave rechazada en prueba' } },
  });
  await page.clock.setFixedTime(new Date('2026-11-23T10:59:00Z'));
  await page.goto('/');
  await seedReadings(page, [original]);
  await page.reload();
  await configureSyntheticGeminiKey(page);

  await page.getByRole('button', { name: 'Editar medición' }).filter({ visible: true }).click();
  await expect(page.getByRole('heading', { name: 'Editar', exact: true })).toBeVisible();
  await expect(field(page, 'Sistólica')).toHaveValue('142');
  await field(page, 'Sistólica').fill('149');
  await field(page, 'Notas').fill('Edición sin guardar');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  expect(await readStoredReadings(page)).toEqual([original]);

  await page.getByRole('button', { name: 'Foto y listo', exact: true }).click();
  await page.getByRole('button', { name: 'Aceptar y Continuar' }).click();
  await selectSyntheticPhoto(page);
  await expect(page.getByText('Clave rechazada en prueba', { exact: true })).toBeVisible();
  expect(requests.geminiBodies).toHaveLength(1);
  await expect(page.getByRole('heading', { name: 'Nueva Toma', exact: true })).toBeVisible();
  for (const name of ['Sistólica', 'Diastólica', 'Pulso']) {
    await expect(field(page, name)).toHaveValue('');
  }
  await expect(field(page, 'Fecha y Hora')).toHaveValue('2026-11-23T11:59');
  await expect(field(page, 'Notas')).not.toHaveValue(/Toma original|Edición sin guardar/);
  expect(await readStoredReadings(page)).toEqual([original]);

  await field(page, 'Sistólica').fill('132');
  await field(page, 'Diastólica').fill('81');
  await field(page, 'Pulso').fill('64');
  await field(page, 'Notas').fill('Toma nueva manual');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nueva Toma', exact: true })).toBeHidden();
  await page.reload();
  expect(await readStoredReadings(page)).toEqual([original, {
    id: expect.any(Number), systolic: 132, diastolic: 81, pulse: 64, notes: 'Toma nueva manual',
    timestamp: '2026-11-23T10:59:00.000Z', period: 'Mañana',
  }]);
});
