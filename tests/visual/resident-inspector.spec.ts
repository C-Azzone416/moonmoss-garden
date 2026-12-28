import { expect, test } from '@playwright/test';
import { plantOffered, traversalKey } from './garden-route';

test('Tutorial residents have a keyboard disclosure that stays closed during Nightfall', async ({ page, browserName }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutorial' }).click();
  const wishes = await page.locator('.visitor-pref').allTextContents();
  expect(wishes).toHaveLength(2);
  await expect(page.locator('.how-to-play')).toContainText('Click a settled visitor');
  await plantOffered(page, { slot: 2, anchor: { q: 0, r: -2 }, direction: 5 });
  const nightfall = page.getByRole('button', { name: 'Nightfall', exact: true });
  await nightfall.click();
  const pip = page.getByRole('button', { name: /Inspect Pip, Roly-poly, row/ });
  const panel = page.getByRole('region', { name: 'Settled visitor' });
  await expect(pip).toBeEnabled();
  await page.locator('.pod-card').first().press('Enter');
  await expect(page.locator('canvas')).toBeFocused();
  await page.keyboard.press(traversalKey(browserName));
  await expect(pip).toBeFocused();
  await expect(panel).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(pip).toHaveAttribute('aria-expanded', 'true');
  await expect(pip).toHaveAccessibleDescription(/1 heart.*connected Moss hexes.*Marked tiles include row 1, spot 1/);
  for (const wish of wishes) await expect(panel).toContainText(wish);
  await expect(page.locator('.resident-mark')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(pip).toBeFocused();
  await expect(page.locator('.resident-mark')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(panel).toBeVisible();
  await page.keyboard.press('Space');
  await expect(panel).toBeHidden();
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-selected', '0');
  await plantOffered(page, { slot: 0, anchor: { q: 1, r: -2 }, direction: 0 });
  // Exercise even a forced click in the same task that starts the real animation.
  expect(await nightfall.evaluate((button: HTMLButtonElement) => {
    button.click();
    const token = document.querySelector<HTMLButtonElement>('.resident-token')!;
    token.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return [token.disabled, token.getAttribute('aria-expanded')];
  })).toEqual([true, 'false']);
  await expect(page.locator('.resident-token:enabled')).toHaveCount(2);
  await expect(panel).toBeHidden();
});
