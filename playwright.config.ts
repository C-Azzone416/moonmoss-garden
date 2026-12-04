import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.PW_PORT ?? 4173);
const ORIGIN = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/visual',
  outputDir: 'test-results',
  reporter: 'list',
  // Keep the pre-push verify hook within the shared heavy-job budget too.
  workers: 1,
  use: { baseURL: ORIGIN, deviceScaleFactor: 1 },
  // v1 is desktop-browser only (docs/decisions.md); phone projects are deferred.
  projects: [
    { name: 'chromium-desktop', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
    { name: 'webkit-desktop', use: { browserName: 'webkit', viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort`, url: ORIGIN, reuseExistingServer: false },
});
