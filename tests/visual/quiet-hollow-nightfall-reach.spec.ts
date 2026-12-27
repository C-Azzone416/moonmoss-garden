import { expect, test } from '@playwright/test';
import { routeFor } from './garden-oracle';
import { openGarden } from './garden-open';
import { homePicker, pickerNightfall, plantOffered, replayRoute } from './garden-route';

// #91: raw mouse events must reach Nightfall even with long home lists and scaled desktop controls.
for (const viewport of [{ width: 1366, height: 657 }, { width: 1280, height: 720 }, { width: 1920, height: 960 }, { width: 2722, height: 1534 }]) {
  test(`long home list retains real Nightfall hit target at ${viewport.width}x${viewport.height}`, async ({ page }, info) => {
    test.slow();
    const route = routeFor('large', 17);
    const index = route.nights.reduce((best, night, i, nights) => night.homes.length > nights[best].homes.length ? i : best, 0);
    expect(route.nights[index].homes.length).toBeGreaterThanOrEqual(9);
    await page.setViewportSize(viewport);
    await openGarden(page, 'large');
    await replayRoute(page, route.steps.slice(0, index), {}, undefined, 8);
    await plantOffered(page, route.steps[index]);
    const radios = homePicker(page).locator('input[type=radio]');
    await expect(radios).toHaveCount(route.nights[index].homes.length);
    const click = async (target: typeof radios) => {
      const box = (await target.boundingBox())!;
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      expect(await target.evaluate((el, p) => { const hit = document.elementFromPoint(p.x, p.y); return hit === el || el.contains(hit); }, point)).toBe(true);
      await page.mouse.click(point.x, point.y);
    };
    await click(radios.first());
    await expect(radios.first()).toBeChecked();
    const options = homePicker(page).locator('.home-picker-options');
    const list = (await options.boundingBox())!;
    await page.mouse.move(list.x + list.width / 2, list.y + list.height / 2);
    await page.mouse.wheel(0, 4000);
    await expect.poll(() => options.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1);
    await click(radios.last());
    await expect(radios.last()).toBeChecked();
    const panel = (await page.locator('.visitor-panel').boundingBox())!;
    await page.mouse.move(panel.x + panel.width - 4, panel.y + panel.height / 2);
    await page.mouse.wheel(0, 4000);
    // wheel() returns before WebKit completes scrolling: do not aim until the scroll settles.
    await expect.poll(() => page.locator('.visitor-panel').evaluate(panel => panel.scrollHeight - panel.clientHeight - panel.scrollTop)).toBeLessThanOrEqual(1);
    await expect(pickerNightfall(page)).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport();
    await page.screenshot({ path: info.outputPath('long-homes-desktop.png') });
    await click(pickerNightfall(page));
    if (index === 7) await expect(page.getByRole('dialog')).toBeVisible();
    else await expect(page.locator('.night-counter')).toContainText(`Night ${index + 2} of 8`);
  });
}
