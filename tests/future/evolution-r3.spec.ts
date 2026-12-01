import { expect, test } from '../coverage/fixture';
import type { Page } from '@playwright/test';
import { readStoredReadings } from '../e2e/helpers/indexedDb';
import { isolatePhotoRequests, selectSyntheticPhoto } from '../e2e/helpers/photo-evolution';

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

const image = (page: Page) => page.getByRole('img', { name: 'Foto del tensiómetro' });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function readIndexedDb(page: Page) {
  return page.evaluate(async () => {
    function result<T>(request: IDBRequest<T>): Promise<T> {
      return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }

    const names = (await indexedDB.databases()).flatMap(({ name }) => name ? [name] : []).sort();
    return Promise.all(names.map(async name => {
      const db = await result(indexedDB.open(name));
      try {
        const stores = await Promise.all(Array.from(db.objectStoreNames, async store => [
          store, await result(db.transaction(store).objectStore(store).getAll()),
        ] as const));
        return { name, stores: Object.fromEntries(stores) };
      } finally {
        db.close();
      }
    }));
  });
}

async function startFromEmptyHistory(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-23T10:59:00Z'));
  await page.goto('/');
  expect(await readStoredReadings(page)).toEqual([]);
  await expect(page.getByText('No hay tomas registradas.')).toBeVisible();
  return readIndexedDb(page);
}

async function openLocalPhoto(page: Page) {
  await page.getByRole('button', { name: 'Foto sin conexión', exact: true }).click();
  await selectSyntheticPhoto(page);
  await expect(image(page)).toBeVisible();
  await expect.poll(() => image(page).evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(480);
}

test('sin red ni clave se puede ampliar una foto y cancelarla sin persistir nada', async ({ page, context, baseURL }) => {
  const requests = await isolatePhotoRequests(context, baseURL!);
  const initial = await startFromEmptyHistory(page);
  await context.setOffline(true);
  await openLocalPhoto(page);

  const width = async () => (await image(page).boundingBox())?.width ?? 0;
  const initialWidth = await width();
  await page.getByRole('button', { name: 'Ampliar foto', exact: true }).click();
  await expect.poll(width).toBeGreaterThan(initialWidth);
  expect(await readIndexedDb(page)).toEqual(initial);

  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(image(page)).toBeHidden();
  await expect(page.getByText('No hay tomas registradas.')).toBeVisible();
  expect(await readIndexedDb(page)).toEqual(initial);
  expect(requests.external).toEqual([]);
});

test('la foto local solo añade la lectura tecleada al pulsar Guardar', async ({ page, context, baseURL }) => {
  const requests = await isolatePhotoRequests(context, baseURL!);
  const initial = await startFromEmptyHistory(page);
  await context.setOffline(true);
  await openLocalPhoto(page);

  for (const name of ['Sistólica', 'Diastólica', 'Pulso']) {
    await expect(field(page, name)).toHaveValue('');
  }
  await field(page, 'Sistólica').fill('132');
  await field(page, 'Diastólica').fill('81');
  await field(page, 'Pulso').fill('64');
  await field(page, 'Notas').fill('Copia manual de foto');
  expect(await readIndexedDb(page)).toEqual(initial);

  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('132/81', { exact: true }).filter({ visible: true })).toBeVisible();

  expect(await readIndexedDb(page)).toEqual(initial.map(db => db.name !== 'TensiaDatabase' ? db : {
    ...db,
    stores: { ...db.stores, readings: [{
      id: expect.any(Number), systolic: 132, diastolic: 81, pulse: 64, notes: 'Copia manual de foto',
      timestamp: '2026-11-23T10:59:00.000Z', period: 'Mañana',
    }] },
  }));
  expect(requests.external).toEqual([]);
});
