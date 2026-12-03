import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.PW_PORT ?? 4173);
const ORIGIN = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/visual',
  outputDir: 'test-results',
  reporter: 'list',
  use: { baseURL: ORIGIN, deviceScaleFactor: 1 },
  projects: [
    { name: 'chromium-desktop', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
    { name: 'chromium-phone', use: { browserName: 'chromium', viewport: { width: 390, height: 844 } } },
    { name: 'webkit-desktop', use: { browserName: 'webkit', viewport: { width: 1280, height: 800 } } },
    { name: 'webkit-phone', use: { browserName: 'webkit', viewport: { width: 390, height: 844 } } },
  ],
  webServer: { command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort`, url: ORIGIN, reuseExistingServer: false },
});
