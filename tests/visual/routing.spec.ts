import { test, expect } from '@playwright/test';

const LEFTOVERS = ['/?size=large&seed=17&island=quiet-hollow', '/?debug=1&seed=0', '/', '/?evening=play', '/?evening=legal', '/?board=critters', '/?perf=1&x=1', '/?debug=0&evening=play', '/#evening=play', '/?evening=play&board=critters#debug=1', '/?debug=true&evening=legal'];

for (const url of LEFTOVERS) test(`${url} shows Start screen only`, async ({ page }) => {
  await page.goto(url);
  await expect(page.getByRole('button', { name: 'Tutorial' })).toBeVisible();
  await expect(page.locator('.drift-tray')).toHaveCount(0);
  await expect(page.locator('.fixture-label')).toHaveCount(0);
  await expect(page.getByText('Development fixture')).toHaveCount(0);
  await expect(page.locator('[aria-label="Development evening fixture"]')).toHaveCount(0);
});

test('query size, seed and debug values cannot override the chosen garden', async ({ page }) => {
  const { pinSeeds, readSeed } = await import('./garden-open');
  await pinSeeds(page, [17]);
  await page.goto('/?debug=1&size=large&seed=99&island=quiet-hollow');
  await page.getByRole('button', { name: 'Small · 4 visitors', exact: true }).click();
  await expect(page.locator('.first-run-shell h1')).toHaveText('Small Garden');
  await expect(page.locator('.night-counter')).toContainText('Night 1 of 4');
  expect(await readSeed(page)).toBe(17);
});
