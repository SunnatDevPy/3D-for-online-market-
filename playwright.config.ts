import { defineConfig } from '@playwright/test';

/** Tests the production build in the installed Chrome, on the real graphics card. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  workers: 1,
  outputDir: 'test-results/e2e',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'chrome',
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] }
  },
  webServer: {
    command: 'npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    // products added by the tests must not get into the real shop
    env: { SHOP_DATA: 'test-results/e2e-data' },
    timeout: 120_000
  }
});
