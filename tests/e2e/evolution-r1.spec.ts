import { expect, test } from '../coverage/fixture';
import type { Page } from '@playwright/test';
import { readStoredReadings } from './helpers/indexedDb';
import { configureSyntheticGeminiKey, isolatePhotoRequests, selectSyntheticPhoto } from './helpers/photo-evolution';

test.use({ serviceWorkers: 'block' });

const photo = (page: Page) => page.getByRole('button', { name: 'Foto y listo', exact: true });
const selector = (page: Page) => page.getByRole('heading', { name: 'Foto del Tensiómetro' });
const notice = (page: Page) => page.getByRole('heading', { name: 'Aviso de Privacidad (IA)' });

test('el consentimiento anterior no autoriza el nuevo aviso ni el envío al cancelar', async ({ page, context, baseURL }) => {
  const requests = await isolatePhotoRequests(context, baseURL!);
  await page.goto('/');
  await configureSyntheticGeminiKey(page);
  await page.evaluate(() => localStorage.setItem('tensia_privacy_accepted', 'true'));
  await page.reload();

  await photo(page).click();
  await expect(notice(page)).toBeVisible();
  await expect(page.getByText(/\bGoogle\b/i).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/env[ií]|compart/i)
    .filter({ hasText: /\b(foto|imagen)\b/i, visible: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(notice(page)).toBeHidden();
  await expect(selector(page)).toBeHidden();
  expect(requests.external).toEqual([]);

  await photo(page).click();
  await expect(notice(page)).toBeVisible();
  expect(requests.external).toEqual([]);
});

test('aceptar el aviso habilita la foto y solo elegirla inicia el envío', async ({ page, context, baseURL }) => {
  const requests = await isolatePhotoRequests(context, baseURL!, {
    status: 200,
    json: { candidates: [{ content: { parts: [{ text: '{"systolic":132,"diastolic":81,"pulse":64}' }] } }] },
  });
  await page.goto('/');
  await configureSyntheticGeminiKey(page);

  await photo(page).click();
  await expect(notice(page)).toBeVisible();
  expect(requests.external).toEqual([]);
  await page.getByRole('button', { name: 'Aceptar y Continuar' }).click();
  await expect(selector(page)).toBeVisible();
  expect(requests.external).toEqual([]);

  await page.reload();
  await photo(page).click();
  await expect(selector(page)).toBeVisible();
  await expect(notice(page)).toBeHidden();
  await selectSyntheticPhoto(page);

  await expect(page.getByLabel('Sistólica', { exact: true })).toHaveValue('132');
  expect(requests.external).toEqual(['https://generativelanguage.googleapis.com']);
  expect(requests.geminiBodies).toHaveLength(1);
  expect(requests.geminiBodies[0]).toMatchObject({
    contents: [{ parts: [expect.any(Object), { inline_data: { mime_type: 'image/jpeg', data: expect.stringMatching(/^\/9j\//) } }] }],
  });
  expect(await readStoredReadings(page)).toEqual([]);
});
