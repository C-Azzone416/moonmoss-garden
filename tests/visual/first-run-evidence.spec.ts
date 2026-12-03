// @ts-expect-error Node types are not included in the browser-focused tsconfig.
import { mkdir } from 'node:fs/promises';
import { test } from '@playwright/test';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const VIEWPORTS = [{ width: 2722, height: 1534 }, { width: 1280, height: 800 }, { width: 390, height: 844 }];

// Saves original-size plain-URL screenshots to ignored test-results for design review.
test('first-run evidence screenshots', async ({ page, browserName }) => {
  test.skip(!env.FIRST_RUN_EVIDENCE, 'Set FIRST_RUN_EVIDENCE=1 to capture.');
  const dir = 'test-results/first-run-evidence';
  await mkdir(dir, { recursive: true });
  for (const v of VIEWPORTS) {
    await page.setViewportSize(v);
    await page.goto('/');
    await page.locator('.pod-card').first().waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/after-${browserName}-${v.width}x${v.height}.png` });
  }
});
