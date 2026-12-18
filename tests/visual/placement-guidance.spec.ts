import { test, expect, type Page } from '@playwright/test';
import { hexKey, legalPlacements, podFootprint } from '../../src/rules';
import { pointAt } from './board-point';
import { start } from './v7-oracle';

// #70: before the first move the shell teaches adjacency and the existing rotation, in both desktop gardens at 1280x720.
async function open(page: Page, hollow: boolean) {
  await page.setViewportSize({ width: 1280, height: 720 });
  if (hollow) { await page.goto('/?island=quiet-hollow'); await page.getByRole('button', { name: 'Start Quiet Hollow', exact: true }).click(); }
  else { await page.goto('/'); await page.getByRole('button', { name: 'Tutorial', exact: true }).click(); }
  await expect(page.locator('.pod-card')).toHaveCount(3);
}

for (const hollow of [false, true]) test(`placement guidance teaches adjacency and rotation: ${hollow ? 'Quiet Hollow' : 'Tutorial'}`, async ({ page }, testInfo) => {
  await open(page, hollow);
  const hint = page.locator('.hint'), status = page.locator('.drift-status'), tray = page.locator('.drift-tray');
  await page.locator('.pod-card').nth(1).click();
  if (hollow) { // choose islands: the exact hint, with the selected pod's real tile count (pair or trio) from the rules
    const cells = start('original').drift.pods[1].extension ? 3 : 2;
    await expect(hint).toHaveText(`Cover ${cells} empty dashed spots; at least one must touch your planted garden. Rotate with R or right-click, click to plant.`);
  } else {
    await expect(hint).toContainText('Cover two empty dashed spots');
    await expect(hint).toContainText('One half must touch your planted garden');
    await expect(hint).toContainText('Use Rotate, R or right-click');
  }
  // Nothing clips: shell sits fully on screen above the tray.
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const rect = (s: string) => { const b = document.querySelector(s)!.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
    const h = document.querySelector('.hint') as HTMLElement;
    return { w: innerWidth, h: innerHeight, shell: rect('.first-run-shell'), tray: rect('.drift-tray'), hintFits: h.scrollWidth <= h.clientWidth, legend: rect('.legend') };
  });
  expect(r.shell.top).toBeGreaterThanOrEqual(0); expect(r.shell.left).toBeGreaterThanOrEqual(0); expect(r.shell.right).toBeLessThanOrEqual(r.w);
  expect(r.legend.bottom).toBeLessThanOrEqual(r.shell.bottom); expect(r.shell.bottom).toBeLessThanOrEqual(r.tray.top); expect(r.tray.bottom).toBeLessThanOrEqual(r.h); expect(r.hintFits).toBe(true);
  await expect(hint).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath(`selected-1280x720-${hollow ? 'quiet-hollow' : 'tutorial'}.png`) });
  // Mouse: right-click rotates; keyboard: R rotates; both change the pod direction.
  const dir = () => tray.getAttribute('data-direction');
  const before = await dir();
  await page.getByRole('button', { name: 'Rotate', exact: true }).click();
  expect(await dir()).not.toBe(before);
  const first = await dir();
  await page.mouse.click(640, 400, { button: 'right' });
  expect(await dir()).not.toBe(first);
  expect(await dir()).not.toBe(before);
  const mid = await dir();
  await page.keyboard.press('r');
  expect(await dir()).not.toBe(mid);
  // After three rotations (west): (1,-2)->(0,-2) is empty but disconnected; (2,-1)->(1,-1) is adjacent and valid.
  expect(await dir()).toBe('3');
  // Classic: (1,-2) is disconnected and (2,-1) touches the garden. Quiet Hollow: the same two roles, found by the rules
  // for the second offered pod facing west (both on the island, neither on the planted mooring).
  let loneAt = { q: 1, r: -2 }, goodAt = { q: 2, r: -1 };
  if (hollow) {
    const g = start('original'), pod = g.drift.pods[1], island = new Set(g.island.shape.hexes.map(hexKey)), legal = legalPlacements(g.board, pod).filter(p => p.direction === 3);
    const good = legal[0], isLegal = new Set(legal.map(p => hexKey(p.anchor)));
    const lone = g.island.shape.hexes.find(h => !isLegal.has(hexKey(h)) && podFootprint({ pod, anchor: h, direction: 3 })!.every(f => island.has(hexKey(f.hex)) && hexKey(f.hex) !== hexKey(g.island.shape.mooring)));
    expect(good && lone, 'derived a connected and a disconnected west aim').toBeTruthy();
    goodAt = good.anchor; loneAt = lone!;
  }
  const lone = await pointAt(page, hollow, loneAt.q, loneAt.r);
  await page.mouse.move(lone.x, lone.y);
  await expect(status).toContainText('must touch the planted garden');
  const good = await pointAt(page, hollow, goodAt.q, goodAt.r);
  await page.mouse.move(good.x, good.y);
  await expect(status).toContainText('This pod fits');
  await page.mouse.click(good.x, good.y);
  await expect(tray).toHaveAttribute('data-locked', 'true');
});
