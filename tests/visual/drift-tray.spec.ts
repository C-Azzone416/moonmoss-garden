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

test('only an unmodified game rotation consumes R', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutorial' }).click();
  const tray = page.locator('.drift-tray');
  const consumed = (modifiers: Pick<KeyboardEventInit, 'metaKey' | 'ctrlKey' | 'altKey' | 'repeat' | 'isComposing'>) => page.evaluate(init =>
    !document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'r', bubbles: true, cancelable: true, ...init,
    })), modifiers);
  expect(await consumed({})).toBe(false);
  await page.locator('.pod-card').first().click();
  for (const modifier of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { repeat: true }, { isComposing: true }]) {
    expect(await consumed(modifier)).toBe(false);
    await expect(tray).toHaveAttribute('data-direction', '0');
  }
  await page.evaluate(() => {
    const editor = document.createElement('div');
    editor.contentEditable = 'true';
    document.body.append(editor);
    editor.focus();
  });
  expect(await consumed({})).toBe(false);
  await page.locator('canvas').focus();
  expect(await consumed({})).toBe(true);
  await expect(tray).toHaveAttribute('data-direction', '1');
});
