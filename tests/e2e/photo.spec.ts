import { expect, test } from '../coverage/fixture';
import type { Page } from '@playwright/test';
import { readStoredReadings } from './helpers/indexedDb';

import { configureSyntheticGeminiKey } from './helpers/photo-evolution';

const key = 'clave-sintética';
const extracted = { systolic: 132, diastolic: 81, pulse: 64 };
const photoButton = (page: Page) => page.getByRole('button', { name: 'Foto y listo', exact: true });
const photoPicker = (page: Page) => page.getByRole('heading', { name: 'Foto del Tensiómetro' });
const keyInput = (page: Page) => page.getByLabel('Clave de API', { exact: true });

async function routeGemini(page: Page, result: () => { status: number; json: object }) {
  const images: { mime_type: string; data: string }[] = [];
  let requests = 0;
  await page.route('https://generativelanguage.googleapis.com/**', route => {
    requests++;
    const parts = route.request().postDataJSON().contents[0].parts;
    const image = parts.find((part: { inline_data?: unknown }) => part.inline_data)?.inline_data;
    if (image) images.push(image);
    return route.fulfill(result());
  });
  return { images, requestCount: () => requests };
}

const success = (reading = extracted) => ({ status: 200, json: {
  candidates: [{ content: { parts: [{ text: JSON.stringify(reading) }] } }],
} });
const denied = () => ({ status: 403, json: { error: { message: 'Clave rechazada en prueba' } } });

async function configureKey(page: Page) {
  await photoButton(page).click();
  await keyInput(page).fill(key);
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Clave API Gemini' })).toBeHidden();
}

async function choosePhoto(page: Page, source: 'cámara' | 'galería', valid = true, size?: [number, number]) {
  const input = source === 'cámara' ? 'Hacer Foto con Cámara' : 'Seleccionar de la Galería';
  const png = valid ? await page.evaluate(([width, height]) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fc0';
    ctx.fillRect(1, 1, 400, 300);
    return canvas.toDataURL('image/png').split(',')[1];
  }, size ?? (source === 'cámara' ? [800, 1600] : [1600, 800])) : null;
  const pending = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: input, exact: true }).click();
  const chooser = await pending;
  expect(await chooser.element().getAttribute('capture')).toBe(source === 'cámara' ? 'environment' : null);
  await chooser.setFiles({ name: 'sintetica.png', mimeType: 'image/png', buffer: png ? Buffer.from(png, 'base64') : Buffer.from('no es PNG') });
}

async function acceptPrivacy(page: Page) {
  await photoButton(page).click();
  await page.getByRole('button', { name: 'Aceptar y Continuar' }).click();
  await expect(photoPicker(page)).toBeVisible();
}

test('permite probar, guardar y borrar la clave, y probarla no la guarda', async ({ page }) => {
  let response = denied();
  const gemini = await routeGemini(page, () => response);
  await page.goto('/');
  await photoButton(page).click();
  await expect(page.getByRole('heading', { name: 'Clave API Gemini' })).toBeVisible();
  expect(gemini.requestCount()).toBe(0);
  await expect(page.getByRole('button', { name: 'Probar' })).toBeDisabled();
  await keyInput(page).fill(` ${key} `);
  await expect(keyInput(page)).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Mostrar clave' }).click();
  await expect(keyInput(page)).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ocultar clave' }).click();
  await expect(keyInput(page)).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Probar' }).click();
  await expect(page.getByText('Clave rechazada en prueba')).toBeVisible();
  response = { status: 200, json: { candidates: [{ content: { parts: [{ text: 'OK' }] } }] } };
  await page.getByRole('button', { name: 'Probar' }).click();
  await expect(page.getByText('¡Clave de API válida!')).toBeVisible();
  expect(gemini.requestCount()).toBe(2);
  expect(gemini.images).toEqual([]);
  await page.reload();
  await photoButton(page).click();
  await expect(keyInput(page)).toHaveValue('');
  await keyInput(page).fill(` ${key} `);
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Clave API Gemini' })).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: 'Configurar Clave API de Gemini' }).click();
  await expect(keyInput(page)).toHaveValue(key);
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Borrar' }).click();
  await expect(keyInput(page)).toHaveValue(key);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Borrar' }).click();
  await expect(keyInput(page)).toHaveValue('');
  await page.reload();
  await photoButton(page).click();
  await expect(keyInput(page)).toHaveValue('');
  expect(gemini.requestCount()).toBe(2);
});

test('el consentimiento se recuerda; cámara y galería envían JPEG redimensionado y solo Guardar crea una toma', async ({ page }) => {
  const gemini = await routeGemini(page, () => success());
  await page.clock.setFixedTime(new Date('2026-11-23T10:59:00Z'));
  await page.goto('/');
  await configureKey(page);
  await photoButton(page).click();
  await expect(page.getByRole('heading', { name: 'Aviso de Privacidad (IA)' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(photoPicker(page)).toBeHidden();
  expect(gemini.requestCount()).toBe(0);
  await acceptPrivacy(page);
  await page.reload();
  await photoButton(page).click();
  await expect(photoPicker(page)).toBeVisible();
  await choosePhoto(page, 'cámara');
  await expect(page.getByLabel('Sistólica', { exact: true })).toHaveValue('132');
  await expect(page.getByLabel('Diastólica', { exact: true })).toHaveValue('81');
  await expect(page.getByLabel('Pulso', { exact: true })).toHaveValue('64');
  await expect(page.getByLabel('Fecha y Hora')).toHaveValue('2026-11-23T11:59');
  await expect(page.getByLabel('Notas')).toHaveValue('Capturado con foto y Gemini AI');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  expect(await readStoredReadings(page)).toEqual([]);

  await photoButton(page).click();
  await choosePhoto(page, 'galería');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('132/81', { exact: true }).filter({ visible: true })).toBeVisible();
  expect(gemini.requestCount()).toBe(2);
  expect(gemini.images.map(image => image.mime_type)).toEqual(['image/jpeg', 'image/jpeg']);
  for (const [index, { data }] of gemini.images.entries()) {
    expect(Buffer.from(data, 'base64').subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    const dimensions = await page.evaluate(async encoded => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${encoded}`;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, data);
    expect(dimensions).toEqual(index === 0 ? [512, 1024] : [1024, 512]);
  }
  expect(await readStoredReadings(page)).toEqual([{
    id: expect.any(Number), ...extracted, timestamp: '2026-11-23T10:59:00.000Z', period: 'Mañana', notes: 'Capturado con foto y Gemini AI',
  }]);
  const settings = await page.evaluate(async moduleUrl => {
    const { db } = await import(moduleUrl) as typeof import('../../src/services/db');
    return db.settings.toArray();
  }, '/src/services/db.ts');
  expect(settings).toEqual([{ key: 'gemini_api_key', value: key }]);
});

test('una imagen inválida no se envía y un error de Gemini permite volver al registro manual', async ({ page }) => {
  const gemini = await routeGemini(page, denied);
  await page.goto('/');
  await configureKey(page);
  await acceptPrivacy(page);
  await choosePhoto(page, 'galería', false);
  await expect(page.getByText('Error al analizar la imagen con Gemini.')).toBeVisible();
  expect(gemini.requestCount()).toBe(0);
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await photoButton(page).click();
  await choosePhoto(page, 'galería');
  await expect(page.getByText('Clave rechazada en prueba')).toBeVisible();
  expect(gemini.requestCount()).toBe(1);
  expect(await readStoredReadings(page)).toEqual([]);
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Registrar Toma' }).click();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('120/80', { exact: true }).filter({ visible: true })).toBeVisible();
  expect(gemini.requestCount()).toBe(1);
});

test('una sugerencia fuera de rango no se puede guardar', async ({ page }) => {
  await routeGemini(page, () => success({ ...extracted, systolic: 251 }));
  await page.goto('/');
  await configureKey(page);
  await acceptPrivacy(page);
  await choosePhoto(page, 'galería');
  await expect(page.getByLabel('Sistólica', { exact: true })).toHaveValue('251');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nueva Toma' })).toBeVisible();
  expect(await readStoredReadings(page)).toEqual([]);
});

test('la carga inicial no puede sobrescribir una edición de la clave', async ({ page }) => {
  await page.goto('/');
  await configureSyntheticGeminiKey(page);
  await page.evaluate(async url => {
    const { db } = await import(url) as typeof import('../../src/services/db');
    const get = db.settings.get;
    const pending = new Promise<void>(resolve => window.addEventListener('test:load-key', () => resolve(), { once: true }));
    Reflect.set(db.settings, 'get', async (key: string) => {
      await pending;
      return get.call(db.settings, key);
    });
  }, '/src/services/db.ts');
  await page.getByRole('button', { name: 'Configurar Clave API de Gemini' }).click();
  await expect(keyInput(page)).toBeDisabled();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Configurar Clave API de Gemini' }).click();
  await expect(keyInput(page)).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new Event('test:load-key')));
  await expect(keyInput(page)).toHaveValue('clave-sintetica-evolucion');
  await expect(keyInput(page)).toBeEnabled();
});

test('si falla leer la clave no arranca un análisis y ofrece configuración', async ({ page }) => {
  const gemini = await routeGemini(page, denied);
  await page.goto('/');
  await configureSyntheticGeminiKey(page);
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (...args: Parameters<typeof get>) {
      if (this.name === 'settings' && args[0] === 'gemini_api_key') throw new Error('Lectura no disponible');
      return get.apply(this, args);
    };
  });
  await photoButton(page).click();
  await expect(page.getByRole('heading', { name: 'Clave API Gemini' })).toBeVisible();
  await expect(photoPicker(page)).toBeHidden();
  expect(gemini.requestCount()).toBe(0);
});

test('si falla guardar o borrar la clave, IndexedDB conserva la anterior', async ({ page }) => {
  const gemini = await routeGemini(page, denied);
  await page.goto('/');
  await configureSyntheticGeminiKey(page);
  await page.getByRole('button', { name: 'Configurar Clave API de Gemini' }).click();
  await expect(keyInput(page)).toHaveValue('clave-sintetica-evolucion');
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    const remove = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if (this.name === 'settings' && args[0]?.key === 'gemini_api_key') throw new Error('Escritura no disponible');
      return put.apply(this, args);
    };
    IDBObjectStore.prototype.delete = function (...args: Parameters<typeof remove>) {
      if (this.name === 'settings' && args[0] === 'gemini_api_key') {
        console.debug('__BORRADO__');
        throw new Error('Borrado no disponible');
      }
      return remove.apply(this, args);
    };
  });
  await keyInput(page).fill('clave-sintética-no-guardada');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Error al guardar.')).toBeVisible();
  const attemptedDelete = page.waitForEvent('console', {
    predicate: message => message.text() === '__BORRADO__',
  });
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Borrar' }).click();
  await attemptedDelete;
  await page.reload();
  await page.getByRole('button', { name: 'Configurar Clave API de Gemini' }).click();
  await expect(keyInput(page)).toHaveValue('clave-sintetica-evolucion');
  expect(gemini.requestCount()).toBe(0);
});

test('un fallo sin detalle al probar la clave muestra el mensaje de recuperación', async ({ page }) => {
  await page.goto('/');
  await configureSyntheticGeminiKey(page);
  await page.evaluate(() => {
    const fetch = window.fetch;
    window.fetch = (input, init) => typeof input === 'string' && input.startsWith('https://generativelanguage.googleapis.com/')
      ? Promise.reject(new Error(''))
      : fetch.call(window, input, init);
  });
  await page.getByRole('button', { name: 'Configurar Clave API de Gemini' }).click();
  await page.getByRole('button', { name: 'Probar' }).click();
  await expect(page.getByText('Error al verificar.')).toBeVisible();
});

test('la compresión conserva las dimensiones de una foto vertical pequeña', async ({ page }) => {
  const gemini = await routeGemini(page, () => success());
  await page.goto('/');
  await configureSyntheticGeminiKey(page);
  await acceptPrivacy(page);
  await choosePhoto(page, 'cámara', true, [32, 48]);
  await expect(page.getByLabel('Sistólica', { exact: true })).toHaveValue('132');
  expect(gemini.images).toHaveLength(1);
  const dimensions = await page.evaluate(async data => {
    const img = new Image();
    img.src = 'data:image/jpeg;base64,' + data;
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  }, gemini.images[0].data);
  expect(dimensions).toEqual([32, 48]);
});

const compressionFailures = [
  { at: 'canvas', expected: 'Could not get canvas 2d context' },
  { at: 'blob', expected: 'Canvas to Blob conversion failed' },
  { at: 'input', expected: 'Error al analizar la imagen con Gemini.' },
  { at: 'output', expected: 'Error al analizar la imagen con Gemini.' },
] as const;

for (const { at, expected } of compressionFailures) {
  test(`si falla la compresión (${at}), no envía la foto`, async ({ page }) => {
    const gemini = await routeGemini(page, denied);
    await page.goto('/');
    await configureSyntheticGeminiKey(page);
    await acceptPrivacy(page);
    const png = await page.evaluate(at => {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 8;
      const encoded = canvas.toDataURL('image/png').split(',')[1];
      if (at === 'canvas') Reflect.set(HTMLCanvasElement.prototype, 'getContext', () => null);
      if (at === 'blob') HTMLCanvasElement.prototype.toBlob = callback => callback(null);
      if (at === 'input' || at === 'output') {
        const read = FileReader.prototype.readAsDataURL;
        FileReader.prototype.readAsDataURL = function (blob) {
          if (blob.type === (at === 'input' ? 'image/png' : 'image/jpeg')) {
            this.dispatchEvent(new Event('error'));
          } else {
            read.call(this, blob);
          }
        };
      }
      return encoded;
    }, at);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Seleccionar de la Galería' }).click();
    await (await chooser).setFiles({
      name: 'tensiometro.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
    });
    await expect(page.getByText(expected)).toBeVisible();
    expect(gemini.requestCount()).toBe(0);
    expect(await readStoredReadings(page)).toEqual([]);
  });
}

test('cancelar el selector no envía y perder la clave antes de abrir un archivo vuelve a configuración', async ({ page }) => {
  const gemini = await routeGemini(page, denied);
  await page.goto('/');
  await configureSyntheticGeminiKey(page);
  await acceptPrivacy(page);
  await page.locator('input[accept="image/*"]:not([capture])').dispatchEvent('change');
  await expect(photoPicker(page)).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(photoPicker(page)).toBeHidden();
  expect(gemini.requestCount()).toBe(0);

  await photoButton(page).click();
  await expect(photoPicker(page)).toBeVisible();
  await page.evaluate(async url => {
    const { removeGeminiApiKey } = await import(url) as typeof import('../../src/services/settingsService');
    await removeGeminiApiKey();
  }, '/src/services/settingsService.ts');
  await choosePhoto(page, 'galería');
  await expect(page.getByRole('heading', { name: 'Clave API Gemini' })).toBeVisible();
  expect(gemini.requestCount()).toBe(0);
});
