import { test, expect } from '@playwright/test';

test('drift controls expose oriented, marked offers and a usable rotate target', async ({ page }) => {
  await page.goto('/?debug=1&evening=play');
  const cards = page.locator('.pod-card');
  await expect(cards).toHaveCount(3);
  await expect(page.locator('.drift-tray .pod-half path')).toHaveCount(6);
  const rotate = page.getByRole('button', { name: 'Rotate', exact: true });
  const box = await rotate.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await cards.nth(2).click();
  for (let d = 0; d < 6; d++) {
    await expect(page.locator('.drift-status')).toContainText(`Direction ${d + 1} of 6`);
    await expect(cards.nth(2).locator('.pod-pair')).toHaveAttribute('style', `transform: rotate(${d ? -d * 60 : 0}deg);`);
    await rotate.click();
  }
});
