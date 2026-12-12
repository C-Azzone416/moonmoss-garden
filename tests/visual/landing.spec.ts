import { expect, test, type Page } from '@playwright/test';
import { CRITTER_ART } from '../../src/game/critter-art';
import { PALETTE } from '../../src/game/palette';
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
  await expect.poll(nib).toEqual([false, false]);
  await page.locator('[data-pod-id=moss-bank]').click();
  await page.mouse.move(ponds[0].x, ponds[0].y);
  await expect(panel).toContainText('Nib would float away with 0 hearts.');
  await expect.poll(nib).toEqual([false, false]);
});
