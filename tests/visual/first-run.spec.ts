import { test, expect } from '@playwright/test';

const VIEWPORTS = [{ width: 2722, height: 1534 }, { width: 1280, height: 800 }, { width: 390, height: 844 }];

test('plain URL is the labeled, playable game', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Moonmoss Garden' })).toBeVisible();
  await expect(page.getByText('Add a piece each night, then see which critters settle.', { exact: true })).toBeVisible();
  await expect(page.locator('.night-counter')).toHaveText('Night 1 of 3');
  await expect(page.locator('.hint')).toHaveText('First: choose a pod below.');
  await expect(page.locator('.legend li')).toHaveText(['Moss', 'Pond', 'Moonflower', 'Stone', /Chime/]);
  await expect(page.locator('.pod-card')).toHaveCount(3);
  await expect(page.locator('.drift-tray')).toHaveAttribute('aria-label', 'Pod tray');
  await expect(page.locator('body')).not.toContainText('Development fixture');
  // Keyboard: focus a pod, activate it, rotate with R.
  await page.locator('.pod-card').nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.hint')).toContainText('open spot');
  await page.keyboard.press('r');
  await expect(page.locator('.drift-status')).toContainText('Direction 2 of 6');
  // Touch/click placement on the island: scan board for a legal drop, then Nightfall updates the counter.
  const canvas = (await page.locator('canvas').boundingBox())!;
  let planted = false;
  for (let y = 0.2; y < 0.8 && !planted; y += 0.05) for (let x = 0.2; x < 0.8 && !planted; x += 0.05) {
    await page.mouse.move(canvas.x + canvas.width * x, canvas.y + canvas.height * y);
    await page.mouse.down(); await page.mouse.up();
    planted = (await page.locator('.hint').textContent())!.includes('Planted');
  }
  expect(planted).toBe(true);
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  await page.getByRole('button', { name: 'Nightfall' }).click();
  await expect(page.locator('.night-counter')).toHaveText('Night 2 of 3');
  await expect(page.locator('.hint')).toHaveText('Choose a pod below for tonight.');
  expect(errors).toEqual([]);
});

test('explicit debug routes still work', async ({ page }) => {
  await page.goto('/?evening=legal');
  await expect(page.locator('.fixture-label')).toHaveAttribute('data-fixture', 'legal');
  await expect(page.locator('.first-run-shell')).toHaveCount(0);
  await page.goto('/?evening=play');
  await expect(page.locator('.pod-card')).toHaveCount(3);
});

for (const viewport of VIEWPORTS) test(`shell, tray and board stay on screen at ${viewport.width}x${viewport.height}`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await page.goto('/');
  await expect(page.locator('.pod-card')).toHaveCount(3);
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const rect = (s: string) => { const b = document.querySelector(s)!.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
    return { w: innerWidth, h: innerHeight, shell: rect('.first-run-shell'), tray: rect('.drift-tray') };
  });
  for (const box of [r.shell, r.tray]) {
    expect(box.left).toBeGreaterThanOrEqual(0); expect(box.right).toBeLessThanOrEqual(r.w);
    expect(box.top).toBeGreaterThanOrEqual(0); expect(box.bottom).toBeLessThanOrEqual(r.h);
  }
  expect(r.shell.bottom).toBeLessThanOrEqual(r.tray.top);
  // Board pixels (non-sky) must appear in the gap between shell and tray.
  const shot = await page.screenshot({ clip: { x: 0, y: Math.ceil(r.shell.bottom), width: r.w, height: Math.floor(r.tray.top - r.shell.bottom) } });
  expect(shot.length).toBeGreaterThan(2000);
});
