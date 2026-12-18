import { expect, test, type Page } from '@playwright/test';
import { CRITTER_ART } from '../../src/game/critter-art';
import { PALETTE } from '../../src/game/palette';
import { CERTIFICATES } from '../data/quiet-hollow-deals';
import { pointAt } from './board-point';
import { sampleDiscs, shoot } from './render-evidence';

test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });

// Check what Pixi drew in each cell, independently of the DOM prediction.
async function presence(page: Page, probes: { x: number; y: number; color: number }[]) {
  const counts = await sampleDiscs(page, await shoot(page), probes.map(p => ({ ...p, r: 34 })), PALETTE.ink, PALETTE.cream);
  return counts.map(s => s.match > 15);
}

test('Chime & Quiet 11 predicts Ringo on the mooring, outside the pair, and keeps the planted key', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Quiet Hollow deal').selectOption('chime-first');
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  await page.locator('[data-pod-id=chiming-flowers]').click();
  const panel = page.locator('.visitor-panel [aria-live]');
  const left = await pointAt(page, true, 0, -1), right = await pointAt(page, true, 1, -1);
  const mooring = await pointAt(page, true, 0, 0);
  const marks = () => presence(page, [
    { ...mooring, color: CRITTER_ART['goat-kid'].backing },
    { ...left, color: PALETTE.chime }, { ...right, color: PALETTE.chime },
  ]);
  await page.mouse.move(left.x, left.y);
  await expect(page.locator('canvas')).toHaveAccessibleDescription(/This pod fits.*Facing east.*First half, moonflower with wind chime, row 2, spot 2.*Second half, moonflower, row 2, spot 3/);
  await expect(panel).toContainText('Ringo would settle at the mooring with 1 heart.');
  await expect.poll(marks).toEqual([true, true, false]);
  await page.mouse.click(left.x, left.y);
  await expect.poll(marks).toEqual([false, true, false]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(marks).toEqual([false, false, false]);
  await expect(page.locator('canvas')).toHaveAccessibleDescription(/Placement undone/);
  await page.mouse.move(left.x, left.y);
  await expect.poll(marks).toEqual([true, true, false]);
  await page.mouse.click(left.x, left.y);
  await page.getByRole('button', { name: 'Nightfall', exact: true }).click();
  await expect(panel).toContainText('Ringo settled with 1 heart');
  await expect.poll(marks).toEqual([true, true, false]);
});

test('Original 3 describes six turns, moves Nib to the second pond and clears the cue on invalid or floating previews', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  await page.locator('[data-pod-id=still-water]').press('Enter');
  await page.keyboard.press('ArrowRight');
  const canvas = page.locator('canvas'), panel = page.locator('.visitor-panel [aria-live]');
  const ponds = [await pointAt(page, true, 0, -1), await pointAt(page, true, 1, -1)];
  const nib = () => presence(page, ponds.map(p => ({ ...p, color: PALETTE.coral })));
  for (const [i, direction] of ['east', 'northeast', 'northwest', 'west', 'southwest', 'southeast'].entries()) {
    if (i) await page.keyboard.press('r');
    await expect(canvas).toHaveAccessibleDescription(new RegExp(`Facing ${direction}.*First half, pond, row 1, spot 2.*Second half, pond`));
    if (i >= 4) {
      await expect(canvas).toHaveAccessibleDescription(new RegExp(`This pod fits.*Second half, pond, row 2, spot ${i - 2}`));
      await expect(panel).toContainText(`Nib would settle at row 2, spot ${i - 2} with 1 heart.`);
      await expect.poll(nib).toEqual([i === 4, i === 5]);
    }
  }
  await page.mouse.move(ponds[0].x, ponds[0].y); // southeast now overlaps the mooring
  await expect(canvas).toHaveAccessibleDescription(/overlaps.*Second half, pond, the mooring/);
  await expect(panel).not.toContainText('would settle');
  await expect(page.locator('[data-pod-id=still-water]')).toHaveAccessibleName(/Does not fit\.$/);
  await expect.poll(nib).toEqual([false, false]);
  await page.locator('[data-pod-id=moss-bank]').click();
  await page.mouse.move(ponds[0].x, ponds[0].y);
  await expect(panel).toContainText('Nib would float away with 0 hearts.');
  await expect(page.locator('[data-pod-id=moss-bank]')).toHaveAccessibleName('Pod 2: moss and moss.');
  await expect.poll(nib).toEqual([false, false]);
});

test('Chime & Quiet 11 keeps the landing, selected advice and Dawn in sync through rotation and Undo', async ({ page }, info) => {
  const deal = CERTIFICATES.find(d => d.id === 'chime-first')!;
  await page.goto('/');
  await page.getByLabel('Quiet Hollow deal').selectOption(deal.id);
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  const nightfall = page.getByRole('button', { name: 'Nightfall', exact: true });
  for (const { take, anchor, direction } of deal.route.slice(0, 4)) {
    await page.locator(`[data-pod-id="${take}"]`).click();
    for (let i = 0; i < direction; i++) await page.keyboard.press('r');
    const p = await pointAt(page, true, anchor.q, anchor.r);
    await page.mouse.click(p.x, p.y);
    await nightfall.click();
  }
  const panel = page.locator('.visitor-panel [aria-live]');
  // This older two-heart landing is unchanged by Stone Bank.
  const stone = page.locator('[data-pod-id=stone-bank]');
  await stone.click();
  await page.keyboard.press('r');
  const edge = await pointAt(page, true, -2, 0);
  await page.mouse.move(edge.x, edge.y);
  await expect(panel).toContainText('Pebble would settle at row 4, spot 3 with 2 hearts.');
  await expect(stone.locator('small')).toHaveText('Stone + Moss');
  await expect(stone).toHaveAccessibleName('Pod 1: stone and moss.');
  await page.screenshot({ path: info.outputPath('unchanged-landing.png') });

  const card = page.locator('[data-pod-id=moss-bank-pocket]');
  const anchor = await pointAt(page, true, -1, 0);
  const spots = [await pointAt(page, true, -2, 1), await pointAt(page, true, -1, 1)];
  const markers = () => presence(page, spots.map(p => ({ ...p, color: CRITTER_ART.tortoise.backing })));
  // Cards stay terrain-only; what the aim does for visitors is in the panel lines.
  const advice = async () => {
    await expect(card.locator('small')).toHaveText('Moss + Moss');
    await expect(card).toHaveAccessibleName('Pod 2: moss and moss.');
  };
  const aim = async (direction: number) => {
    for (let i = 0; i < direction; i++) await page.keyboard.press('r');
    await page.mouse.move(anchor.x, anchor.y);
  };
  await card.click();
  await aim(4);
  await advice();
  await expect(panel).toContainText('Pebble would settle at row 4, spot 1 with 3 hearts.');
  await expect(panel).toContainText('Pip: 1 heart (no change).');
  await expect(panel).toContainText('Dawn total 16 · 2 stars');
  await expect.poll(markers).toEqual([true, false]);
  await page.screenshot({ path: info.outputPath('before-rotation.png') });

  await page.keyboard.press('r');
  await advice();
  await expect(panel).toContainText('Pebble would settle at row 4, spot 2 with 3 hearts.');
  await expect(panel).toContainText('Pip: 1 → 2 hearts (+1).');
  await expect(panel).toContainText('Dawn total 19 · 3 stars');
  await expect.poll(markers).toEqual([false, true]);
  await page.screenshot({ path: info.outputPath('after-rotation.png') });
  await page.mouse.click(anchor.x, anchor.y);
  await expect(page.locator('.pod-card[aria-label*="Unavailable"]')).toHaveCount(3);
  await expect(page.locator('.drift-status')).toHaveText('Pod planted for tonight.');
  await expect(panel).toContainText('Press Nightfall');
  await expect(panel).not.toContainText(/would settle|Dawn total/);
  await expect.poll(markers).toEqual([false, false]);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await advice();
  await expect(panel).not.toContainText(/Press Nightfall|would settle|Dawn total/);
  await expect.poll(markers).toEqual([false, false]);
  await aim(4);
  await advice();
  await expect(panel).toContainText('Dawn total 16 · 2 stars');
  await expect.poll(markers).toEqual([true, false]);
  await page.mouse.click(anchor.x, anchor.y);
  await nightfall.click();
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription('2 of 3 stars · Total 16');
});
