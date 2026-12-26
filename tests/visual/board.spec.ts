// @ts-expect-error Node types are not included in the browser-focused tsconfig.

import { writeFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { boardGeometry, darkenedPixels, sampleDiscs, shoot, type Probe } from './render-evidence';

test('board fixtures and hover evidence', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const fixture of ['default', 'empty', 'full', 'critters', 'critters-three']) {
    await page.goto(`/?debug=1&board=${fixture}`);
    await expect(page.locator('body')).not.toHaveAttribute('data-hollow-sky');
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: testInfo.outputPath(`${fixture}.png`) });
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


const SIZES = [{ width: 1280, height: 800 }, { width: 1000, height: 700 }];

// Targets come from the real island/layout geometry at each size; the island sways, so every probe is a
// generous disc well inside its hex rather than a pixel coordinate.
for (const size of SIZES) {
  const at = `${size.width}x${size.height}`;
  test(`rendered board pixels match fixture terrain at ${at}`, async ({ page }) => {
    await page.setViewportSize(size);
    for (const fixture of ['default', 'empty', 'full']) {
      await page.goto(`/?debug=1&board=${fixture}`);
      await expect(page.locator('canvas')).toBeVisible();
      await page.waitForTimeout(300);
      const geometry = await boardGeometry(page, fixture);
      const { palette } = geometry;
      const hexes = geometry.hexes.filter(h => h.key !== '0,0');
      const stats = await sampleDiscs(page, await shoot(page), hexes.map(h => ({ ...h, color: h.terrain ? palette[h.terrain] : palette.cream })), palette.ink, palette.cream);
      const planted = hexes.filter(h => h.terrain).length;
      expect(planted, `${fixture} planted hexes`).toBe(fixture === 'empty' ? 0 : fixture === 'full' ? hexes.length : 7);
      for (const [i, h] of hexes.entries()) {
        expect(stats[i].match / stats[i].total, `${fixture} hex ${h.key} (${h.terrain ?? 'unplanted'}) paper colour`).toBeGreaterThan(0.5);
      }
    }
  });

  test(`critter tokens and heart badges are rendered at ${at}`, async ({ page }) => {
    await page.setViewportSize(size);
    for (const fixture of ['critters', 'critters-three']) {
      await page.goto(`/?debug=1&board=${fixture}`);
      await expect(page.locator('canvas')).toBeVisible();
      await page.waitForTimeout(300);
      const { tokens, palette } = await boardGeometry(page, fixture);
      expect(tokens.length, `${fixture} tokens`).toBe(fixture === 'critters' ? 4 : 1);
      const png = await shoot(page);
      const art = await sampleDiscs(page, png, tokens.map(t => ({ ...t.art, color: t.backing })), palette.ink, palette.cream);
      const badge = await sampleDiscs(page, png, tokens.map(t => t.badge), palette.ink, palette.cream);
      for (const [i, t] of tokens.entries()) {
        // Paper backing disc of the critter art, which no terrain colour shares.
        expect(art[i].match / art[i].total, `${fixture} ${t.kind} art backing`).toBeGreaterThan(0.05);
        // Cream badge paper with ink text ("♥ n"); every fixture hex is planted, so cream can only be a badge.
        expect(badge[i].cream / badge[i].total, `${fixture} ${t.kind} badge paper`).toBeGreaterThan(0.3);
        expect(badge[i].ink, `${fixture} ${t.kind} badge ink`).toBeGreaterThan(3);
      }
      if (fixture === 'critters-three') expect(tokens[0].hearts).toBe(3);
    }
  });

  test(`hover highlights the hex under the pointer at ${at}`, async ({ page }, testInfo) => {
    await page.setViewportSize(size);
    // The evening route draws the same board view and hover code but never sways, so the pixel delta is exact.
    await page.goto('/?debug=1&evening=initial');
    await expect(page.locator('canvas')).toBeVisible();
    await page.waitForTimeout(300);
    const { hexes, hexSize } = await boardGeometry(page, 'evening:initial');
    const distance = (h: Probe) => Math.hypot(h.x - hexes[0].x, h.y - hexes[0].y);
    const centre = hexes.find(h => h.key === '0,0')!;
    const edge = hexes.reduce((a, b) => distance(b) > distance(a) ? b : a);
    expect(distance(edge)).toBeGreaterThan(hexSize * 2);
    const window = (h: Probe): Probe => ({ x: h.x, y: h.y, r: hexSize * 1.05 });
    await page.mouse.move(1, 1);
    await page.waitForTimeout(150);
    const rest = await shoot(page);
    for (const [name, target, other] of [['center', centre, edge], ['edge', edge, centre]] as const) {
      await page.mouse.move(target.x, target.y);
      await expect.poll(async () => darkenedPixels(page, rest, await shoot(page), window(target)), { message: `${name} highlight ring` }).toBeGreaterThan(40);
      const hovered = await page.screenshot({ scale: 'css', path: testInfo.outputPath(`hover-${name}.png`) });
      // The ring is local: a different hex stays quiet, and leaving the island clears it.
      expect(await darkenedPixels(page, rest, hovered, window(other))).toBeLessThan(15);
      await page.mouse.move(1, 1);
      await expect.poll(async () => darkenedPixels(page, rest, await shoot(page), window(target)), { message: `${name} cleared` }).toBeLessThan(15);
    }
  });
}
