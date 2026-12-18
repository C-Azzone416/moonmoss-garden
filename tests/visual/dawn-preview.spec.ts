import { expect, test } from '@playwright/test';
import { pointAt } from './board-point';
import { BEST_HOME_HEADING } from './v7-copy';
import { routeFor, type DealId } from './v7-oracle';
import { preview as rulesPreview } from '../../src/rules';
import { finishNight } from './v7-route';

type Move = [id: string, q: number, r: number, direction: number];
const tutorial: Move[] = [['moss-bank', 0, -2, 5], ['still-water', 1, -2, 0]];
const cases: { name: string; hollow: false; route: Move[]; total: number; stars: number; bonus: number }[] = [
  { name: 'Tutorial 3 pond', hollow: false as const, route: [...tutorial, ['pond-bank', 1, -1, 0]], total: 5, stars: 2, bonus: 0 },
  { name: 'Tutorial 3 chime', hollow: false as const, route: [...tutorial, ['chiming-flowers', 1, -1, 0]], total: 9, stars: 3, bonus: 4 },
];

for (const { name, hollow, route, total, stars, bonus } of cases) {
  test(`${name} projects the actual Dawn result before planting and after Undo`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    if (hollow) await page.getByLabel('Quiet Hollow deal').selectOption('chime-first');
    await page.getByRole('button', { name: hollow ? 'Start Quiet Hollow' : 'Tutorial' }).click();
    await page.getByRole('button', { name: 'Skip animations: off' }).click();
    const panel = page.locator('.visitor-panel');
    const projection = panel.getByText(/^Dawn total /);
    for (const [i, [id, q, r, direction]] of route.entries()) {
      const last = i === route.length - 1;
      const point = await pointAt(page, hollow, q, r);
      for (let attempt = 0; attempt < (last ? 2 : 1); attempt++) {
        await page.locator(`[data-pod-id="${id}"]`).click();
        for (let d = 0; d < direction; d++) await page.keyboard.press('r');
        await page.mouse.move(point.x, point.y);
        await expect(page.locator('.drift-status')).toContainText('This pod fits');
        if (hollow && i === 1) await expect(panel).toContainText('Ringo: 0 → 1 hearts (+1).');
        if (last) {
          if (!hollow) {
            await expect(panel).toContainText('Garden hearts: 2 → 3 (+1).');
            await expect(panel).toContainText('Biggest moss patch: 2 (no change).');
          }
          await expect(projection).toHaveText(`Dawn total ${total} · ${stars} stars · Full Moon +${bonus}`);
          await expect(projection).toBeInViewport({ ratio: 1 });
          await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport({ ratio: 1 });
        } else await expect(projection).toHaveCount(0);
        await page.mouse.click(point.x, point.y);
        await expect(projection).toHaveCount(0);
        if (last && attempt === 0) await page.getByRole('button', { name: 'Undo' }).click();
      }
      await page.getByRole('button', { name: 'Nightfall' }).click();
      if (hollow && i === 0) await expect(panel).toContainText('Ringo settled with 0 hearts');
    }
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAccessibleDescription(`${stars} of 3 stars · Total ${total}`);
    await expect(dialog).toContainText(bonus ? 'Full Moon +4' : 'Full Moon: not earned');
    await expect(dialog).toContainText('here at Dawn with at least one heart');
  });
}

// Live v7: before planting the projection is the best available home's Dawn result (from the rules); the certified route
// then chooses its own home, and Dawn must show that certified score. Both hold before planting and again after Undo.
for (const id of ['original', 'chime-first', 'moss-first'] as DealId[]) test(`v7 ${id} projects the best-home Dawn result before planting and after Undo, then Dawn shows the certified chosen-home score`, async ({ page }) => {
  test.setTimeout(120_000);
  const route = routeFor(id);
  const { total, stars, fullMoon } = route.score; // the certified chosen-home result, shown at Dawn
  // The preview before planting shows the BEST available home's result, which the rules give for the last placement.
  const lastStep = route.steps[route.steps.length - 1], lastNight = route.nights[route.nights.length - 1].before;
  const lastPod = lastNight.drift.pods.find(p => p.id === lastStep.take)!;
  const projected = rulesPreview(lastNight, lastNight.drift.pods.indexOf(lastPod), { pod: lastPod, anchor: lastStep.anchor!, direction: lastStep.direction! }).dawn!;
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByLabel('Quiet Hollow deal').selectOption(id);
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  const panel = page.locator('.visitor-panel');
  const projection = panel.getByText(/^Projected Dawn total /);
  for (const [i, step] of route.steps.entries()) {
    const last = i === route.steps.length - 1;
    if (step.take === null) { await finishNight(page, step); continue; }
    for (let attempt = 0; attempt < (last ? 2 : 1); attempt++) {
      await page.locator(`[data-pod-id="${step.take}"]`).click();
      for (let d = 0; d < (step.direction ?? 0); d++) await page.keyboard.press('r');
      const point = await pointAt(page, true, step.anchor!.q, step.anchor!.r);
      await page.mouse.move(point.x, point.y);
      await expect(page.locator('.drift-status')).toContainText('This pod fits');
      await expect(panel).toContainText(BEST_HOME_HEADING);
      if (last) {
        await expect(projection).toHaveText(`Projected Dawn total ${projected.total} · ${projected.stars} ${projected.stars === 1 ? 'star' : 'stars'} · Full Moon +${projected.fullMoon}`);
        await expect(projection).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport({ ratio: 1 });
      } else await expect(projection).toHaveCount(0);
      await page.mouse.click(point.x, point.y);
      await expect(projection).toHaveCount(0); // planted: the picker owns the next step
      if (last && attempt === 0) {
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(page.locator('.home-picker')).toBeHidden();
      }
    }
    await finishNight(page, step);
  }
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleDescription(`${stars} of 3 stars · Total ${total}`);
  await expect(dialog).toContainText(fullMoon ? 'Full Moon +4' : 'Full Moon: not earned');
});
