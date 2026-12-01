import { defineConfig } from '@playwright/test';
import e2e from './playwright.config';

export default defineConfig({
  ...e2e,
  testDir: './tests/future',
  outputDir: './test-results/future',
});
