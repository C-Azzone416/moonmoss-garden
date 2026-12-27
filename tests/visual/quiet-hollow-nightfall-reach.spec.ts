import { expect, test } from '@playwright/test';
import { routeFor } from './v7-oracle';
import { homePicker, pickerNightfall, plantOffered, replayRoute, type V7Step } from './v7-route';

// A long home list must never push the picker's only Nightfall button out of reach. Everything from the last plant
// on uses the real mouse: locator clicks and check() scroll programmatically, even where a player cannot.
const tenHomes: readonly V7Step[] = [
  { take: 'chiming-flowers', anchor: { q: 1, r: -1 }, direction: 3 },
  { take: 'flower-bank', anchor: { q: 2, r: -1 }, direction: 4 },
  { take: 'chime-bend', anchor: { q: -2, r: 0 }, direction: 5, home: { q: 0, r: 0 } },
  { take: 'moss-bend', anchor: { q: 0, r: -2 }, direction: 4, home: { q: -1, r: -1 } },
  { take: 'pond-bank', anchor: { q: 1, r: -2 }, direction: 0 },
];
const cases = [
  { name: 'nine homes', id: 'chime-first', steps: routeFor('chime-first').steps, homes: 9 },
  { name: 'ten homes', id: 'moss-first', steps: tenHomes, homes: 10 },
];

for (const { width, height } of [{ width: 1366, height: 657 }, { width: 1920, height: 960 }, { width: 1280, height: 720 }]) {
  for (const { name, id, steps, homes } of cases) {
    test(`Nightfall is reachable by mouse with ${name} at ${width}x${height}`, async ({ page }) => {
      test.slow(); // Five full nights on a software renderer can take over 30s on CI.
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.locator('.quiet-hollow-choice select').selectOption(id);
      await page.getByRole('button', { name: 'Start Quiet Hollow', exact: true }).click();
      await page.getByRole('button', { name: 'Skip animations: off' }).click();
      await replayRoute(page, steps.slice(0, 4), {}, undefined, 5);
      await plantOffered(page, steps[4]);
      const radios = homePicker(page).locator('input[type=radio]');
      await expect(radios).toHaveCount(homes);
      const click = async (target: typeof radios) => {
        const box = (await target.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      };
      await click(radios.first());
      await expect(radios.first()).toBeChecked();
      const panel = (await page.locator('.visitor-panel').boundingBox())!;
      await page.mouse.move(panel.x + panel.width / 2, panel.y + panel.height / 2);
      await page.mouse.wheel(0, 4000);
      // wheel() returns before WebKit finishes scrolling. Only aim once the list has stopped.
      await expect.poll(() => page.locator('.visitor-panel').evaluate(panel =>
        panel.scrollHeight - panel.clientHeight - panel.scrollTop)).toBeLessThanOrEqual(1);
      await expect(pickerNightfall(page)).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport();
      await click(pickerNightfall(page));
      await expect(page.getByRole('dialog', { name: 'Dawn in Quiet Hollow' })).toBeVisible();
    });
  }
}
