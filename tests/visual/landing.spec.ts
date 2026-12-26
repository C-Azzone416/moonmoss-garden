import { expect, test, type Page } from '@playwright/test';
import { CRITTER_ART } from '../../src/game/critter-art';
import { PALETTE } from '../../src/game/palette';
import { isLegalPlacement, legalPlacements, podFootprint, preview as rulesPreview, type Direction } from '../../src/rules';
import { pointAt } from './board-point';
import { routeFor, start } from './v7-oracle';
import { finishNight, replayRoute } from './v7-route';
import { sampleDiscs, shoot } from './render-evidence';

test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });

// Check what Pixi drew in each cell, independently of the DOM prediction.
async function presence(page: Page, probes: { x: number; y: number; color: number }[]) {
  const counts = await sampleDiscs(page, await shoot(page), probes.map(p => ({ ...p, r: 34 })), PALETTE.ink, PALETTE.cream);
  return counts.map(s => s.match > 15);
}

const DIRECTIONS = ['east', 'northeast', 'northwest', 'west', 'southwest', 'southeast'];
const selectDeal = async (page: Page, id: string) => {
  await page.goto('/');
  await page.getByLabel('Quiet Hollow deal').selectOption(id);
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
};

test('Chime & Quiet 11 predicts the best home for Ringo, draws the pod chime, and keeps both through Undo and Nightfall', async ({ page }) => {
  const g = start('chime-first');
  const index = g.drift.pods.findIndex(p => [...p.halves, ...(p.extension ? [p.extension.cell] : [])].some(c => c.chime));
  expect(index, 'night 1 offers a chime pod').toBeGreaterThanOrEqual(0);
  const pod = g.drift.pods[index];
  const placement = legalPlacements(g.board, pod).find(p => rulesPreview(g, index, p).visitor.status === 'settled')!;
  const forecast = rulesPreview(g, index, placement);
  const home = (forecast.visitor as { at: { q: number; r: number } }).at;
  const foot = podFootprint(placement)!, chime = foot.find(f => f.cell.chime)!.hex, plain = foot.find(f => !f.cell.chime)?.hex;
  await selectDeal(page, 'chime-first');
  await page.locator(`[data-pod-id="${pod.id}"]`).click();
  for (let i = 0; i < placement.direction; i++) await page.keyboard.press('r');
  const panel = page.locator('.visitor-panel > div[aria-live]');
  const aim = await pointAt(page, true, placement.anchor.q, placement.anchor.r);
  const at = (h: { q: number; r: number }) => pointAt(page, true, h.q, h.r);
  const spots = [await at(home), await at(chime), ...(plain ? [await at(plain)] : [])];
  const marks = () => presence(page, [
    { ...spots[0], color: CRITTER_ART['goat-kid'].backing }, { ...spots[1], color: PALETTE.chime },
    ...(spots[2] ? [{ ...spots[2], color: PALETTE.chime }] : []),
  ]);
  const shown = [true, true, ...(plain ? [false] : [])], planted = [false, true, ...(plain ? [false] : [])], clear = [false, false, ...(plain ? [false] : [])];
  // A chime pod's own hex can be the home: the visitor probe is separate from the chime probe, so both stay meaningful.
  await page.mouse.move(aim.x, aim.y);
  await expect(page.locator('canvas')).toHaveAccessibleDescription(/This pod fits/);
  await expect(panel).toContainText(/Ringo would settle at .+ with \d hearts?\./);
  await expect.poll(marks).toEqual(shown);
  await page.mouse.click(aim.x, aim.y);
  await expect.poll(marks).toEqual(planted); // planted: the critter waits for its chosen home, the chime stays drawn
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(marks).toEqual(clear);
  await expect(page.locator('canvas')).toHaveAccessibleDescription(/Placement undone/);
  // Undo deliberately reselects the pod facing east: turn it back to the exact placement before aiming again.
  for (let i = 0; i < placement.direction; i++) await page.keyboard.press('r');
  await page.mouse.move(aim.x, aim.y);
  await expect.poll(marks).toEqual(shown);
  await page.mouse.click(aim.x, aim.y);
  await finishNight(page, { take: pod.id, home });
  await expect(panel).toContainText(/Ringo settled with \d hearts?/);
  await expect.poll(marks).toEqual(shown);
});

test('Original 3 describes six turns, shows the best home only for fitting turns, and clears the cue on invalid previews', async ({ page }) => {
  const g = start('original');
  // One anchor, six facings: the rules say which turns fit, and the canvas description, panel and marker must agree.
  const pod = g.drift.pods[0];
  const anchor = legalPlacements(g.board, pod)[0].anchor;
  await selectDeal(page, 'original');
  await page.locator(`[data-pod-id="${pod.id}"]`).press('Enter');
  const canvas = page.locator('canvas'), panel = page.locator('.visitor-panel > div[aria-live]');
  const p = await pointAt(page, true, anchor.q, anchor.r);
  await page.mouse.move(p.x, p.y);
  const kind = g.island.visitors[0].kind;
  const marker = async (home: { q: number; r: number } | null) => home ? presence(page, [{ ...(await pointAt(page, true, home.q, home.r)), color: CRITTER_ART[kind].backing }]) : [false];
  let fitting = 0;
  for (const [d, name] of DIRECTIONS.entries()) {
    if (d) await page.keyboard.press('r');
    await page.mouse.move(p.x, p.y);
    await expect(canvas).toHaveAccessibleDescription(new RegExp(`Facing ${name}`));
    const placement = { pod, anchor, direction: d as Direction };
    if (isLegalPlacement(g.board, placement)) {
      fitting++;
      const forecast = rulesPreview(g, 0, placement);
      await expect(canvas).toHaveAccessibleDescription(/This pod fits/);
      await expect(panel).toContainText(forecast.visitor.status === 'settled' ? /would settle at .+ with \d hearts?\./ : /would float away with 0 hearts\./);
      await expect.poll(() => marker(forecast.visitor.status === 'settled' ? forecast.visitor.at : null)).toEqual([forecast.visitor.status === 'settled']);
    } else {
      await expect(canvas).not.toHaveAccessibleDescription(/This pod fits/);
      await expect(panel).not.toContainText(/would settle|would float/);
      await expect(page.locator(`[data-pod-id="${pod.id}"]`)).toHaveAccessibleName(/Does not fit\.$/);
    }
  }
  expect(fitting).toBeGreaterThan(0); // turns that do not fit (if any) cleared the cue above; the off-island move clears it too
  await page.mouse.move(30, 360);
  await expect(panel).not.toContainText(/would settle|would float/);
  await expect.poll(() => marker(null)).toEqual([false]);
});

test('Chime & Quiet 11 keeps the projection, picker and Dawn in sync through rotation and Undo on the last night', async ({ page }, info) => {
  const route = routeFor('chime-first'), last = route.steps.length - 1, step = route.steps[last];
  await selectDeal(page, 'chime-first');
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  await replayRoute(page, route.steps.slice(0, last), {}, undefined, route.steps.length);
  const panel = page.locator('.visitor-panel > div[aria-live]');
  const before = route.nights[last].before, pod = before.drift.pods.find(p => p.id === step.take)!, index = before.drift.pods.indexOf(pod);
  const anchor = await pointAt(page, true, step.anchor!.q, step.anchor!.r);
  const card = page.locator(`[data-pod-id="${step.take}"]`);
  const projection = (direction: number) => {
    const placement = { pod, anchor: step.anchor!, direction: direction as Direction };
    if (!isLegalPlacement(before.board, placement)) return null;
    const { dawn } = rulesPreview(before, index, placement);
    return `Projected Dawn total ${dawn!.total} · ${dawn!.stars} ${dawn!.stars === 1 ? 'star' : 'stars'}`;
  };
  await card.click();
  let rotations = 0;
  for (let d = 0; d < 6; d++) {
    if (d) { await page.keyboard.press('r'); rotations++; }
    await page.mouse.move(anchor.x, anchor.y);
    const expected = projection(d);
    if (expected) await expect(panel).toContainText(expected);
    else await expect(panel).not.toContainText('Projected Dawn total');
  }
  // Return to the route's own facing, plant, and the picker (not the old prompt) owns the next step.
  for (; rotations % 6 !== (step.direction ?? 0); rotations++) await page.keyboard.press('r');
  await page.mouse.move(anchor.x, anchor.y);
  await expect(panel).toContainText(projection(step.direction ?? 0)!);
  await page.screenshot({ path: info.outputPath('before-plant.png') });
  await page.mouse.click(anchor.x, anchor.y);
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
  await expect(panel).not.toContainText(/would settle|Projected Dawn total|Place a pod to preview/);
  await expect(page.locator('.home-picker')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.home-picker')).toBeHidden();
  await expect(panel).not.toContainText(/Press Nightfall|Projected Dawn total/);
  // Undo reselects facing east; restore the route's own facing before aiming again.
  for (let i = 0; i < (step.direction ?? 0); i++) await page.keyboard.press('r');
  await page.mouse.move(anchor.x, anchor.y);
  await expect(panel).toContainText(projection(step.direction ?? 0)!);
  await page.mouse.click(anchor.x, anchor.y);
  await finishNight(page, step);
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(`${route.score.stars} of 3 stars · Total ${route.score.total}`);
});
