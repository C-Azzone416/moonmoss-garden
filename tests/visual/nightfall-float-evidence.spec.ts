import { test, expect } from '@playwright/test';
import { setupNightfallEvidence } from './nightfall-evidence-harness';

// The injected clock advances the real one-second animation deterministically.
test('integrated forced-float nightfall gallery', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?debug=1&evening=play');
  await page.locator('#stage canvas').waitFor();
  await setupNightfallEvidence(page, 'float');
  const snap = () => page.evaluate(() => (window as any).nightfallEvidence.snapshot());
  const run = (action: string) => page.evaluate(a => (window as any).nightfallEvidence[a](), action);
  const tick = (t: number) => page.evaluate(n => (window as any).nightfallEvidence.tick(n), t);
  const names = ['float-start', 'float-mid', 'float-final'];
  const hashes: number[] = [];
  const shot = async (name: string) => {
    const frame = await run('render');
    expect(frame.colors).toBeGreaterThan(20); hashes.push(frame.hash);
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  };
  const initial = await snap();
  expect(initial.kind).toBe('goat-kid');
  expect(initial.plan.visitor).toEqual({ status: 'floated', hearts: 0, path: [{ q: 0, r: 0 }] });
  const fit = (r: number[], margin = 0) => {
    expect(r[0]).toBeGreaterThanOrEqual(margin); expect(r[1]).toBeGreaterThanOrEqual(margin);
    expect(r[2]).toBeLessThanOrEqual(initial.viewport[0] - margin); expect(r[3]).toBeLessThanOrEqual(initial.viewport[1] - margin);
  };
  fit(initial.boardRect, 5);
  const nightfall = page.locator('.nightfall'), skip = page.locator('.skip-motion');
  for (const locator of [nightfall, skip, page.locator('.drift-tray')]) {
    await expect(locator).toBeVisible();
    const r = (await locator.boundingBox())!; fit([r.x, r.y, r.x + r.width, r.y + r.height]);
  }
  for (const locator of [nightfall, skip]) {
    const r = (await locator.boundingBox())!; expect(r.width).toBeGreaterThanOrEqual(44); expect(r.height).toBeGreaterThanOrEqual(44);
  }
  await expect(nightfall).toBeEnabled();
  await nightfall.click();
  let state = await snap();
  expect(state.requests).toBe(1); expect(state.children).toBe(3);
  expect(state.token).toEqual([state.target[0][0], state.target[0][1], 1, 1, 1]);
  await expect(page.locator('[role=status]')).toHaveText('Ringo found nowhere it liked');
  fit(state.tokenRect, 5); await shot(names[0]);
  await tick(500); state = await snap();
  expect(state.token).toEqual([state.target[0][0], state.target[0][1] - 15, .5, 1, 1]);
  fit(state.tokenRect, 5); await shot(names[1]);
  await tick(1000); state = await snap();
  expect(state.lastToken).toEqual([state.target[0][0], state.target[0][1] - 30, 0, 1, 1]);
  expect(state.final).toBe(true); expect(state.cells).toEqual(initial.cells); expect(state.residents).toEqual(initial.residents);
  expect(state.floated).toBe(initial.floated + 1); expect(state.children).toBe(2);
  expect(state.message).toBe('Ringo found nowhere it liked'); fit(state.boardRect, 5);
  await shot(names[2]);
  await run('stale'); expect(await snap()).toEqual(state);
  const staleFrame = await run('render'); expect(staleFrame.hash).toBe(hashes[2]);
  expect(await page.evaluate(() => (window as any).nightfallEvidence.destroyActive())).toBe(true);
  await run('destroy'); await run('stale');
  const fsPath = 'node:fs/promises'; const { stat, readFile } = await import(fsPath);
  for (const name of names) {
    const path = info.outputPath(`${name}.png`); expect((await stat(path)).size).toBeGreaterThan(1000);
    const png = await readFile(path); expect(png.readUInt32BE(16)).toBe(initial.viewport[0]); expect(png.readUInt32BE(20)).toBe(initial.viewport[1]);
  }
  expect(new Set(hashes).size).toBe(names.length); expect(errors).toEqual([]);
});
