import { expect, test } from '@playwright/test';
import { pointAt } from './board-point';

// Smoke for the moonlit backdrop: geometry untouched, reduced motion still, normal motion alive. Screenshots land in test-results/atmosphere/.
for (const size of [{ width: 1280, height: 720 }, { width: 900, height: 540 }]) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('backdrop leaves canvas geometry and board pointer alone, and reduced motion is still', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
      const box = await page.locator('canvas').boundingBox();
      expect(box).toMatchObject({ x: 0, y: 0, width: size.width, height: size.height });
      const p = await pointAt(page, true, 0, 0);
      await page.mouse.move(p.x, p.y);
      await expect(page.locator('canvas')).toHaveAccessibleDescription(/./);
      const a = await page.screenshot({ path: `test-results/atmosphere/still-${size.width}x${size.height}.png` });
      await page.waitForTimeout(700);
      expect((await page.screenshot()).equals(a)).toBe(true);
    });

    test('ambient layer animates when motion is allowed', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto('/');
      await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
      const a = await page.screenshot({ path: `test-results/atmosphere/moving-${size.width}x${size.height}.png` });
      await page.waitForTimeout(1200);
      expect((await page.screenshot()).equals(a)).toBe(false);
    });
  });
}
