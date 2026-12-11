import { test, expect, type Page } from '@playwright/test';

const ZERO = [{ id: 'pond-bank', q: 0, r: -2, d: 5 }, { id: 'moss-bank', q: 1, r: -2, d: 0 }, { id: 'chiming-flowers', q: 1, r: -1, d: 0 }];

async function pointAt(page: Page, q: number, r: number) {
  return page.evaluate(async ({ q, r }) => {
    const geometry = '/src/game/geometry.ts', presentation = '/src/game/critter-presentation.ts';
    const content = '/src/content/first-playable.ts', module = await import(/* @vite-ignore */ content);
    const { hexCenter } = await import(/* @vite-ignore */ geometry);
    const { BOARD_HEX_SIZE: size } = await import(/* @vite-ignore */ presentation);
    const centers = module.FIRST_PLAYABLE_ISLAND.shape.hexes.map((h: { q: number; r: number }) => hexCenter(h, size));
    const xs = centers.map((p: { x: number }) => p.x), ys = centers.map((p: { y: number }) => p.y);
    const minX = Math.min(...xs) - size, maxX = Math.max(...xs) + size, minY = Math.min(...ys) - size, maxY = Math.max(...ys) + size;
    const slot = document.querySelector('.board-slot')!.getBoundingClientRect();
    const scale = Math.min(slot.width / (maxX - minX), slot.height / (maxY - minY), 3), p = hexCenter({ q, r }, size);
    return { x: slot.left + slot.width / 2 + (p.x - (minX + maxX) / 2) * scale, y: slot.top + slot.height / 2 + (p.y - (minY + maxY) / 2) * scale, scale };
  }, { q, r });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await expect(page.locator('.night-counter')).toHaveText('Night 1 of 3');
});

test('invalid ghost X is dark with a pale halo on occupied, ordinary and off-island tiles', async ({ page }) => {
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  const darkness = async (q: number, r: number) => {
    await page.locator('[data-pod-id=moss-bank]').click();
    const p = await pointAt(page, q, r);
    await page.mouse.move(p.x, p.y);
    await expect(page.locator('.drift-status')).not.toContainText('This pod fits');
    await page.mouse.move(p.x + 400, p.y + 400); await page.mouse.move(p.x, p.y);
    const shot = await page.screenshot({ clip: { x: p.x - 20 * p.scale, y: p.y - 20 * p.scale, width: 40 * p.scale, height: 40 * p.scale } });
    return page.evaluate(async b64 => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let dark = 0, pale = 0;
      for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; if (l < 80) dark++; else if (l > 235) pale++; }
      return { dark, pale };
    }, shot.toString('base64'));
  };
  // (0,0) is planted/occupied after the first move; (1,-1) is ordinary ground; (4,4)-ish is beyond the island edge.
  for (const [q, r] of [[0, 0], [1, 1], [-3, 3]]) {
    const r1 = await darkness(q, r);
    expect(r1.dark, `dark pixels at ${q},${r}`).toBeGreaterThan(60);
    expect(r1.pale, `halo pixels at ${q},${r}`).toBeGreaterThan(30);
  }
});

test('Dawn dialog Tab and Shift+Tab cycle at the boundary and never leave the actions', async ({ page, browserName }) => {
  test.setTimeout(120_000);
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  for (const step of ZERO) {
    await page.locator(`[data-pod-id="${step.id}"]`).click();
    for (let i = 0; i < step.d; i++) await page.keyboard.press('r');
    const p = await pointAt(page, step.q, step.r);
    await page.mouse.move(p.x, p.y);
    await expect(page.locator('.drift-status')).toContainText('This pod fits');
    await page.mouse.click(p.x, p.y);
    await page.getByRole('button', { name: 'Nightfall' }).click();
  }
  const dialog = page.getByRole('dialog', { name: 'Dawn in Tutorial' });
  await expect(dialog).toBeVisible();
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const names = ['Restart', 'Next Level', 'Close'];
  await expect(dialog.getByRole('button', { name: 'Next Level' })).toBeFocused();
  const focused = () => page.evaluate(() => document.activeElement?.textContent);
  for (const expected of ['Close', 'Restart', 'Next Level', 'Close', 'Restart']) { await page.keyboard.press(tab); expect(await focused()).toBe(expected); }
  for (const expected of ['Close', 'Next Level', 'Restart', 'Close', 'Next Level']) { await page.keyboard.press(`Shift+${tab}`); expect(await focused()).toBe(expected); }
  expect(names).toContain(await focused());
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.game-hud').getByRole('button', { name: 'Dawn results' })).toBeFocused();
});
