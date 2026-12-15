import { defineConfig } from '@playwright/test';

/** Ejecuta los recorridos reales contra la API local; Angular solo actúa como proxy. */
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:64862',
    channel: 'msedge',
    viewport: { width: 390, height: 844 },
    trace: 'off',
  },
  webServer: {
    command: 'npm start -- --port 64862',
    url: 'http://127.0.0.1:64862',
    reuseExistingServer: !process.env['CI'],
    timeout: 60000,
  },
});
