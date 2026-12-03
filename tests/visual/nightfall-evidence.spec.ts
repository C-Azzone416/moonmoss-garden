import { test, expect } from '@playwright/test';
import { setupNightfallEvidence } from './nightfall-evidence-harness';

// Deterministic headless evidence: the injected clock advances instantly, while the
// production animation spans one second. Images remain Playwright artifacts.
test('integrated settled nightfall gallery', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?debug=1&evening=play');
  await page.locator('#stage canvas').waitFor();
  await setupNightfallEvidence(page);
  const snap = () => page.evaluate(() => (window as any).nightfallEvidence.snapshot());
  const run = (action: string) => page.evaluate(a => (window as any).nightfallEvidence[a](), action);
  const tick = (t: number) => page.evaluate(n => (window as any).nightfallEvidence.tick(n), t);
  const names = ['placed-controls', 'visitor-start', 'visitor-mid-hop', 'resident-badge-pop', 'final-board'];
  const frames: number[] = [];
  const shot = async (name: string) => { const frame = await run('render'); expect(frame.colors).toBeGreaterThan(20); frames.push(frame.hash); await page.screenshot({ path: info.outputPath(`${name}.png`) }); };
  const before = await snap();
  expect(before.plan).toEqual({ visitor: { status: 'settled', at: { q: 0, r: -1 }, hearts: 0, path: [{ q: 0, r: 0 }, { q: 0, r: -1 }] }, residents: [{ id: 'resident', before: 3, after: 2 }] });
  expect(before.target[0][0]).not.toBe(before.target[1][0]); expect(before.target[0][1]).not.toBe(before.target[1][1]);
  const nightfall = page.locator('.nightfall'), skip = page.locator('.skip-motion');
  await expect(nightfall).toBeVisible(); await expect(nightfall).toBeEnabled();
  await expect(skip).toHaveAttribute('aria-pressed', 'false');
  for (const locator of [nightfall, skip, page.locator('.drift-tray')]) {
    const r = (await locator.boundingBox())!;
    expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(before.viewport[0]); expect(r.y + r.height).toBeLessThanOrEqual(before.viewport[1]);
  }
  for (const locator of [nightfall, skip]) { const r = (await locator.boundingBox())!; expect(r.width).toBeGreaterThanOrEqual(44); expect(r.height).toBeGreaterThanOrEqual(44); }
  const fit = (r: number[]) => { expect(r[0]).toBeGreaterThanOrEqual(5); expect(r[1]).toBeGreaterThanOrEqual(5); expect(r[2]).toBeLessThanOrEqual(before.viewport[0] - 5); expect(r[3]).toBeLessThanOrEqual(before.viewport[1] - 5); };
  fit(before.boardRect); await shot(names[0]);
  await nightfall.click();
  await expect(nightfall).toBeDisabled(); await expect(page.locator('.undo')).toBeDisabled(); await expect(page.locator('.pod-card').first()).toBeDisabled();
  let state = await snap(); expect(state.requests).toBe(1); expect(state.children).toBe(3);
  expect(state.token).toEqual([state.target[0][0], state.target[0][1], 1, 1, 1]); fit(state.boardRect); await shot(names[1]);
  await tick(500); state = await snap();
  expect(state.token[0]).toBeCloseTo((state.target[0][0] + state.target[1][0]) / 2);
  expect(state.token[1]).toBeCloseTo((state.target[0][1] + state.target[1][1]) / 2 - 18);
  expect(state.token.slice(2)).toEqual([1, 1, 1]); fit(state.boardRect); await shot(names[2]);
  await tick(750); state = await snap();
  expect(state.token[0]).toBeCloseTo(state.target[0][0] * .25 + state.target[1][0] * .75);
  expect(state.token[1]).toBeCloseTo(state.target[0][1] * .25 + state.target[1][1] * .75 - 18 * Math.sin(Math.PI * .75));
  expect(state.badge[0]).toBe(0); expect(state.badge[1]).toBe(20.5); expect(state.badge[2]).toBeCloseTo(1.15); expect(state.badge[3]).toBeCloseTo(1.15);
  expect(state.badge[4]).toBe(`♥ ${state.plan.residents[0].after}`); fit(state.boardRect); await shot(names[3]);
  await tick(1000); state = await snap(); expect(state.final).toBe(true); expect(state.children).toBe(2); expect(state.residents).toEqual([{ id: 'resident', kind: 'tortoise', hex: { q: 0, r: 0 } }, { id: 'visitor-0', kind: 'goat-kid', hex: { q: 0, r: -1 } }]); expect(state.hearts).toEqual([['resident', 2], ['visitor-0', 0]]); expect(state.cells).toEqual(before.cells); fit(state.boardRect);
  await expect(nightfall).toBeHidden(); await expect(skip).toBeEnabled(); await shot(names[4]);
  await run('stale'); expect(await snap()).toEqual(state);
  expect(await page.evaluate(() => (window as any).nightfallEvidence.destroyActive())).toBe(true);
  await run('destroy'); await run('stale');
  const fsPath = 'node:fs/promises'; const { stat, readFile } = await import(fsPath);
  for (const name of names) expect((await stat(info.outputPath(`${name}.png`))).size).toBeGreaterThan(1000);
  expect(new Set(frames).size).toBe(names.length);
  const images = await Promise.all(names.map(name => readFile(info.outputPath(`${name}.png`))));
  for (let i = 1; i < images.length; i++) expect(images[i].equals(images[i - 1])).toBe(false);
  expect(errors).toEqual([]);
});
