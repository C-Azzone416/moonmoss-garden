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
    if (v.width === 1280) continue;
    await page.locator('.pod-card').first().click();
    const box = (await page.locator('canvas').boundingBox())!;
    for (let y = 0.2; y < 0.8; y += 0.05) for (let x = 0.2; x < 0.8; x += 0.05) {
      if (await page.locator('.drift-tray').getAttribute('data-locked') === 'true') continue;
      await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
      await page.mouse.down(); await page.mouse.up();
    }
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${dir}/planted-${browserName}-${v.width}x${v.height}.png` });
  }
});
