import type { BrowserContext, Page } from '@playwright/test';

const geminiOrigin = 'https://generativelanguage.googleapis.com';

export async function isolatePhotoRequests(context: BrowserContext, baseURL: string, geminiReply?: {
  status: number;
  json: object;
}) {
  const localOrigin = new URL(baseURL).origin;
  const external: string[] = [];
  const geminiBodies: unknown[] = [];
  context.on('request', request => {
    const { origin, protocol } = new URL(request.url());
    if ((protocol === 'http:' || protocol === 'https:') && origin !== localOrigin) {
      external.push(origin);
    }
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin === localOrigin) {
      await route.continue();
    } else if (geminiReply && origin === geminiOrigin && pathname.endsWith(':generateContent') && request.method() === 'POST') {
      geminiBodies.push(request.postDataJSON());
      await route.fulfill(geminiReply);
    } else {
      await route.abort();
    }
  });
  return { external, geminiBodies };
}

export async function configureSyntheticGeminiKey(page: Page) {
  await page.evaluate(async url => {
    const { setGeminiApiKey } = await import(url) as typeof import('../../../src/services/settingsService');
    await setGeminiApiKey('clave-sintetica-evolucion');
  }, '/src/services/settingsService.ts');
}

export async function selectSyntheticPhoto(page: Page) {
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#d1dccd';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = '32px monospace';
    ctx.fillStyle = '#18251c';
    ['SYS 132', 'DIA 81', 'PUL 64'].forEach((line, i) => ctx.fillText(line, 120, 90 + i * 70));
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const pending = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Seleccionar de la Galería', exact: true }).click();
  await (await pending).setFiles({
    name: 'tensiometro-sintetico.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  });
}
