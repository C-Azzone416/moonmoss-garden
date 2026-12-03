// @ts-expect-error Node types are not included in the browser-focused tsconfig.

import { writeFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

test('board fixtures and hover evidence', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const fixture of ['default', 'empty', 'full', 'critters', 'critters-three']) {
    await page.goto(`/?debug=1&board=${fixture}`);
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: testInfo.outputPath(`${fixture}.png`) });
  }
  // The island sways continuously; these positions stay safely inside the target tiles.
  await page.goto('/?debug=1&board=default');
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForTimeout(500);
  const phone = testInfo.project.name.endsWith('phone');
  const center = phone ? { x: 195, y: 262 } : { x: 474, y: 344 };
  const edge = phone ? { x: 112, y: 262 } : { x: 335, y: 344 };
  for (const [name, point] of [['center', center], ['edge', edge]] as const) {
    await page.mouse.move(point.x, point.y);
    await page.waitForTimeout(200);
    await page.screenshot({ path: testInfo.outputPath(`hover-${name}.png`) });
  }
  expect(errors).toEqual([]);
});


test('HEADLESS phone frame sampler', async ({ page, browserName }, testInfo) => {
  test.skip(!testInfo.project.name.endsWith('phone'));
  await page.goto('/?debug=1&board=critters');
  await expect(page.locator('canvas')).toBeVisible();
  const intervals = await page.evaluate(() => new Promise<number[]>(resolve => {
    const times: number[] = [];
    const start = performance.now();
    function frame(now: number) {
      times.push(now);
      if (now - start < 3000) requestAnimationFrame(frame);
      else resolve(times.slice(1).map((t, i) => t - times[i]));
    }
    requestAnimationFrame(frame);
  }));
  expect(intervals.length).toBeGreaterThan(10);
  expect(intervals.every(n => Number.isFinite(n) && n > 0)).toBeTruthy();
  const sorted = [...intervals].sort((a, b) => a - b);
  const average = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const evidence = { label: 'HEADLESS evidence', engine: browserName, viewport: page.viewportSize(), sampleDurationMs: intervals.reduce((a, b) => a + b, 0), sampleCount: intervals.length, averageMs: average, medianMs: sorted[Math.floor(sorted.length / 2)], p95Ms: sorted[Math.floor(sorted.length * 0.95)], derivedFps: 1000 / average };
  await writeFile(testInfo.outputPath('headless-performance.json'), JSON.stringify(evidence, null, 2));
});


test('dev FPS readout is opt-in and updates', async ({ page }) => {
  await page.goto('/?debug=1&board=critters&perf=1');
  await expect(page.getByLabel('Approximate live FPS')).toHaveText(/Approx\. live FPS: \d+/, { timeout: 10000 });
  await page.goto('/?debug=1&board=critters');
  await expect(page.getByLabel('Approximate live FPS')).toHaveCount(0);
});
