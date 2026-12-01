import { test as base, expect } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export { expect };

const dir = process.env.TENSIA_COVERAGE_DIR;
const suite = process.env.TENSIA_COVERAGE_SUITE;
type Snapshot = Record<string, unknown>;

export const test = !dir || !suite ? base : base.extend<{ collectCoverage: void }>({
  collectCoverage: [async ({ context, browser }, use) => {
    const snapshots: Snapshot[] = [];
    const contexts: BrowserContext[] = [];

    async function save(page: Page) {
      const snapshot = await page.evaluate(() => (globalThis as typeof globalThis & {
        __coverage__?: Snapshot;
      }).__coverage__).catch(() => undefined);
      if (snapshot && Object.keys(snapshot).length) snapshots.push(snapshot);
    }

    function patch(page: Page) {
      const { reload, goto, close } = page;
      page.reload = async (...args) => { await save(page); return reload.apply(page, args); };
      page.goto = async (...args) => { await save(page); return goto.apply(page, args); };
      page.close = async (...args) => { await save(page); return close.apply(page, args); };
    }

    async function collect(ctx: BrowserContext) {
      contexts.push(ctx);
      ctx.pages().forEach(patch);
      ctx.on('page', patch);
      ctx.on('console', message => {
        const text = message.text();
        if (text.startsWith('__TENSIA_COVERAGE__')) {
          snapshots.push(JSON.parse(text.slice('__TENSIA_COVERAGE__'.length)));
        }
      });
      await ctx.addInitScript(() => {
        addEventListener('pagehide', () => {
          const snapshot = (globalThis as typeof globalThis & { __coverage__?: Snapshot }).__coverage__;
          if (snapshot) console.debug('__TENSIA_COVERAGE__' + JSON.stringify(snapshot));
        });
      });
      const { close } = ctx;
      ctx.close = async (...args) => {
        await Promise.all(ctx.pages().map(save));
        return close.apply(ctx, args);
      };
      return ctx;
    }

    await collect(context);
    const original = browser.newContext;
    browser.newContext = async (...args) => collect(await original.apply(browser, args));
    try {
      await use();
    } finally {
      browser.newContext = original;
      for (const ctx of contexts) await Promise.all(ctx.pages().map(save));
      for (const snapshot of snapshots) {
        writeFileSync(resolve(dir, `${suite}-${randomUUID()}.json`), JSON.stringify(snapshot));
      }
    }
  }, { auto: true }],
});
