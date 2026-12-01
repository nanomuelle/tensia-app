import { expect, test } from '../coverage/fixture';
import type { Page } from '@playwright/test';
import type { mountFixture } from './helpers/component-harness';
import { readStoredReadings } from './helpers/indexedDb';

async function mount(page: Page, scenario: Parameters<typeof mountFixture>[0]) {
  await page.route('**/src/main.tsx', route => route.fulfill({
    contentType: 'text/javascript', body: 'export {};',
  }));
  await page.goto('/');
  await page.evaluate(async ({ path, scenario }) => {
    const { mountFixture } = await import(path) as typeof import('./helpers/component-harness');
    mountFixture(scenario);
  }, { path: '/tests/e2e/helpers/component-harness.tsx', scenario });
}

test('el distintivo solo muestra una categoría explícita o calculable', async ({ page }) => {
  await mount(page, 'badge');
  await expect(page.getByRole('region', { name: 'Categoría explícita' })).toHaveText('Categoría sintética');
  await expect(page.getByRole('region', { name: 'Sin cifras' })).toBeEmpty();
});

test('la confirmación del hook sin análisis ni filas es inocua', async ({ page }) => {
  await mount(page, 'backup');
  await page.getByLabel('Copia').dispatchEvent('change');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByRole('status')).toHaveText('Sin importación');
  expect(await readStoredReadings(page)).toEqual([]);
});

test('el aviso informativo se conserva cuando el permiso todavía se desconoce', async ({ page }) => {
  await mount(page, 'storage');
  await expect(page.getByRole('status')).toHaveText('Estado de prueba');
  await expect(page.getByRole('button', { name: 'Activar' })).toBeHidden();
});

test('el historial no edita ni borra una lectura que todavía no tiene ID', async ({ page }) => {
  await mount(page, 'unsaved-reading');
  await page.getByRole('button', { name: 'Editar medición' }).first().click();
  await page.getByRole('button', { name: 'Eliminar medición' }).first().click();
  await expect(page.getByRole('status')).toHaveText('Sin acción');
  expect(await readStoredReadings(page)).toEqual([]);
});

test('el formulario PDF sin historial informa por qué no permite descargar', async ({ page }) => {
  await mount(page, 'empty-history');
  await expect(page.getByText('No hay lecturas disponibles.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Generar y descargar PDF' })).toBeDisabled();
});
