import { expect, test } from '@playwright/test';
import { pointAt } from './board-point';

type Move = [id: string, q: number, r: number, direction: number];
const tutorial: Move[] = [['moss-bank', 0, -2, 5], ['still-water', 1, -2, 0]];
const cases: { name: string; hollow: boolean; route: Move[]; total: number; stars: number; bonus: number }[] = [
  { name: 'Tutorial 3 pond', hollow: false, route: [...tutorial, ['pond-bank', 1, -1, 0]], total: 5, stars: 2, bonus: 0 },
  { name: 'Tutorial 3 chime', hollow: false, route: [...tutorial, ['chiming-flowers', 1, -1, 0]], total: 9, stars: 3, bonus: 4 },
  {
    name: 'Chime & Quiet 11 recovery', hollow: true, total: 19, stars: 3, bonus: 4,
    route: [['still-water', 0, -2, 5], ['chiming-flowers', -1, 0, 4], ['moss-bank', -1, 1, 0],
      ['pond-bank', 1, -2, 0], ['moss-bank-pocket', 2, -1, 4]],
  },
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
