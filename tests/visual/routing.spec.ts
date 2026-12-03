import { test, expect } from '@playwright/test';

const LEFTOVERS = ['/', '/?evening=play', '/?evening=legal', '/?board=critters', '/?perf=1&x=1', '/?debug=0&evening=play', '/#evening=play', '/?evening=play&board=critters#debug=1', '/?debug=true&evening=legal'];

for (const url of LEFTOVERS) test(`${url} shows Start Garden only`, async ({ page }) => {
  await page.goto(url);
  await expect(page.getByRole('button', { name: 'Start Garden' })).toBeVisible();
  await expect(page.locator('.drift-tray')).toHaveCount(0);
  await expect(page.locator('.fixture-label')).toHaveCount(0);
  await expect(page.getByText('Development fixture')).toHaveCount(0);
  await expect(page.locator('[aria-label="Development evening fixture"]')).toHaveCount(0);
});
