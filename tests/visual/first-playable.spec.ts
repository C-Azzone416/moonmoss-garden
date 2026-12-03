import { test, expect, type Page } from '@playwright/test';

const VIEWPORTS = [{ width: 1280, height: 720 }, { width: 2722, height: 1534 }];

/** Sweep the board outward from the island centre with real mouse input until tonight's pod plants. */
async function plantSelected(page: Page) {
  const tray = page.locator('.drift-tray');
  const area = await page.evaluate(() => {
    const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    return { left: r('.play-panels').right, right: innerWidth, top: r('.first-run-shell').bottom, bottom: r('.drift-tray').top };
  });
  const cx = (area.left + area.right) / 2, cy = (area.top + area.bottom) / 2;
  const step = Math.max(12, (area.bottom - area.top) / 40);
  const points: Array<[number, number]> = [];
  for (let y = area.top + step; y < area.bottom; y += step) for (let x = area.left + step; x < area.right; x += step) points.push([x, y]);
  points.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  for (const [x, y] of points) {
    await page.mouse.move(x, y);
    const panel = (await page.locator('.visitor-panel').textContent())!;
    if (!panel.includes('would')) continue;
    expect(panel).not.toMatch(/\(-?\d+, -?\d+\)/); // no axial coordinates in player copy
    await page.mouse.down(); await page.mouse.up();
    if (await tray.getAttribute('data-locked') === 'true') return;
  }
  throw new Error('No legal placement found');
}

for (const viewport of VIEWPORTS) test(`plays Start → three nights → Dawn → Restart at ${viewport.width}x${viewport.height}`, async ({ page, browserName }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize(viewport);
  await page.goto('/');
  // Start screen only: title, one-line goal, Start Garden.
  await expect(page.getByRole('heading', { name: 'Moonmoss Garden' })).toBeVisible();
  await expect(page.locator('.start-screen p')).toHaveText(/three nights/);
  await expect(page.locator('.drift-tray')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/Development|fixture/i);
  await page.screenshot({ path: `test-results/first-playable-start-${browserName}-${viewport.width}.png` });
  await page.getByRole('button', { name: 'Start Garden' }).click();
  await expect(page.locator('.start-screen')).toHaveCount(0);

  const hud = page.locator('.game-hud'), visitors = page.locator('.visitor-panel');
  const play = async () => {
    await expect(page.locator('.night-counter')).toHaveText('Night 1 of 3');
    await expect(page.locator('.night-counter')).toHaveCount(1);
    await expect(hud).toContainText('Hearts: 0');
    await expect(hud).toContainText('R = Roly-poly (Pip)');
    await expect(hud).toContainText('At dawn: total hearts + your largest Moss patch = score. Stars at 2 / 4 / 6 points.');
    await expect(hud.getByRole('button', { name: 'Restart' })).toBeHidden();
    await expect(visitors).toContainText('Tonight: Pip (Roly-poly)');
    // One R press rotates exactly once: no duplicated window listeners.
    await page.locator('.pod-card').first().click();
    await page.keyboard.press('r');
    await expect(page.locator('.drift-status')).toHaveText('Pod 1 selected. Direction 2 of 6.');
    for (let night = 1; night <= 3; night++) {
      await expect(page.locator('.night-counter')).toHaveText(`Night ${night} of 3`);
      if (night > 1) await page.locator('.pod-card').first().click();
      await plantSelected(page);
      await expect(visitors).toContainText('Pod planted. Press Nightfall to see if');
      await expect(visitors).not.toContainText('Place a pod to preview');
      // Undo then replant proves Undo is wired into the same run.
      await page.getByRole('button', { name: 'Undo' }).click();
      await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'false');
      await page.locator('.pod-card').first().click();
      await plantSelected(page);
      await page.getByRole('button', { name: 'Nightfall' }).click();
      await expect(visitors).toContainText(/settled with \d hearts?\.|floated away/);
    }
    await expect(page.locator('.night-counter')).toHaveText('Night 3 of 3 · Dawn');
    await expect(hud).toHaveAttribute('data-phase', 'dawn');
    await expect(hud.locator('h2')).toHaveText('Dawn — game complete!');
    const total = Number((await hud.getByText(/^Total: \d+$/).textContent())!.split(': ')[1]);
    const stars = [2, 4, 6].filter(t => total >= t).length;
    await expect(hud).toContainText(`Stars: ${stars} of 3`);
    await expect(hud).toContainText(new RegExp(`= ${total}\\.`));
    return total;
  };
  const first = await play();
  await page.screenshot({ path: `test-results/first-playable-dawn-${browserName}-${viewport.width}.png` });
  await hud.getByRole('button', { name: 'Restart' }).click();
  await expect(page.locator('.drift-tray')).toHaveCount(1);
  await expect(page.locator('.game-hud')).toHaveCount(1);
  await expect(page.locator('.visitor-panel')).toHaveCount(1);
  await expect(page.locator('.first-run-shell')).toHaveCount(1);
  // The replay is deterministic: same input, same score.
  expect(await play()).toBe(first);
  expect(errors).toEqual([]);
});
