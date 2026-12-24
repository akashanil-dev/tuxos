import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.', testMatch: '*.e2e.mjs', workers: 1, timeout: 600_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.TUXOS_TEST_URL || 'http://127.0.0.1:5186', viewport: { width: 1440, height: 1000 },
    launchOptions: process.env.TUXOS_CHROMIUM_PATH ? { executablePath: process.env.TUXOS_CHROMIUM_PATH } : {},
    screenshot: 'only-on-failure', trace: 'retain-on-failure',
  },
  webServer: process.env.TUXOS_TEST_URL ? undefined : {
    command: 'npm run preview --workspace @tuxos/web -- --host 127.0.0.1 --port 5186 --strictPort',
    url: 'http://127.0.0.1:5186', reuseExistingServer: false,
  },
});
