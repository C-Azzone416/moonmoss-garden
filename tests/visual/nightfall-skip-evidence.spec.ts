import { test, expect } from '@playwright/test';
import { setupNightfallEvidence } from './nightfall-evidence-harness';

test('skip and reduced motion gallery', async ({ page }, info) => {
  const fsPath = 'node:fs/promises'; const { stat, readFile } = await import(fsPath);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const snap = () => page.evaluate(() => (window as any).nightfallEvidence.snapshot());
  const run = (action: string) => page.evaluate(a => (window as any).nightfallEvidence[a](), action);
  const setup = async (reduced = false) => {
    await page.goto('/?debug=1&evening=play');
    await page.locator('#stage canvas').waitFor();
    await setupNightfallEvidence(page, 'settled', reduced);
  };
  const shot = async (name: string) => {
    const frame = await run('render'); expect(frame.colors).toBeGreaterThan(20);
    const path = info.outputPath(`${name}.png`);
    await page.screenshot({ path });
    expect((await stat(path)).size).toBeGreaterThan(1000);
    const png = await readFile(path);
    const viewport = page.viewportSize()!;
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([viewport.width, viewport.height]);
    return frame.hash;
  };
  const verify = async (before: any, requests: number) => {
    const state = await snap();
    expect(state.final).toBe(true); expect(state.children).toBe(2); expect(state.requests).toBe(requests);
    expect(state.cells).toEqual(before.cells);
    expect(state.residents).toEqual([{ id: 'resident', kind: 'tortoise', hex: { q: 0, r: 0 } }, { id: 'visitor-0', kind: 'goat-kid', hex: { q: 0, r: -1 } }]);
    expect(state.rendered).toHaveLength(2); expect(state.rendered).toEqual(state.expected);
    const visitor = state.rendered[1], resident = state.rendered[0];
    expect([visitor.x, visitor.y]).toEqual(state.target.at(-1));
    expect(resident.hearts).not.toBe(before.rendered[0].hearts); expect(resident.hearts).toBe(`♥ ${state.hearts.find(([id]: any) => id === 'resident')![1]}`);
    await run('stale'); expect(await snap()).toEqual(state);
    const hash = await run('render'); await run('stale'); expect(await run('render')).toEqual(hash);
  };
  await setup();
  let before = await snap();
  for (const selector of ['.nightfall', '.skip-motion', '.drift-tray']) {
    const r = (await page.locator(selector).boundingBox())!;
    expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(before.viewport[0]); expect(r.y + r.height).toBeLessThanOrEqual(before.viewport[1]);
    if (selector !== '.drift-tray') { expect(r.width).toBeGreaterThanOrEqual(44); expect(r.height).toBeGreaterThanOrEqual(44); }
  }
  expect(before.boardRect[0]).toBeGreaterThanOrEqual(5); expect(before.boardRect[1]).toBeGreaterThanOrEqual(5);
  expect(before.boardRect[2]).toBeLessThanOrEqual(before.viewport[0] - 5); expect(before.boardRect[3]).toBeLessThanOrEqual(before.viewport[1] - 5);
  const skip = page.locator('.skip-motion');
  await page.locator('.nightfall').click();
  await page.evaluate(() => (window as any).nightfallEvidence.tick(500));
  expect((await snap()).token).toBeTruthy();
  const mid = await shot('active-skip-mid');
  await skip.click(); await expect(skip).toHaveAttribute('aria-pressed', 'true'); await expect(skip).toHaveText('Skip animations: on');
  await verify(before, 2); const final = await shot('active-skip-final'); expect(final).not.toBe(mid);
  await run('destroy'); await run('stale');
  await setup(); before = await snap();
  await page.locator('.skip-motion').click(); await page.locator('.nightfall').click();
  await verify(before, 0); await shot('preselected-skip-final'); await run('destroy');
  await setup(true); before = await snap();
  await page.locator('.nightfall').click(); await verify(before, 0);
  await expect(page.locator('.skip-motion')).toHaveAttribute('aria-pressed', 'false');
  await shot('reduced-motion-final'); await run('destroy');
  await setup(); before = await snap();
  await page.locator('.skip-motion').click(); await page.locator('.skip-motion').click();
  await expect(page.locator('.skip-motion')).toHaveAttribute('aria-pressed', 'false'); await expect(page.locator('.skip-motion')).toHaveText('Skip animations: off');
  await page.locator('.nightfall').click(); expect((await snap()).requests).toBe(1);
  await page.evaluate(() => (window as any).nightfallEvidence.tick(1000));
  await verify(before, 1); expect(await run('destroyActive')).toBe(true); await run('destroy'); await run('stale');
  expect(errors).toEqual([]);
});
