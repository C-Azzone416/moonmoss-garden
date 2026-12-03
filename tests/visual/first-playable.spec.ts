import { test, expect, type Page } from '@playwright/test';

const VIEWPORTS = [{ width: 1280, height: 720 }, { width: 2722, height: 1534 }];

// Certified Level 1 route, also exercised by first-playable-route.test.ts.
const ROUTE = [
  { slot: 2, anchor: { q: 0, r: -2 }, direction: 5 },
  { slot: 0, anchor: { q: 1, r: -2 }, direction: 0 },
  { slot: 1, anchor: { q: -1, r: -1 }, direction: 4 },
] as const;

async function plantSelected(page: Page, step: typeof ROUTE[number]) {
  await page.locator('.pod-card').nth(step.slot).click();
  for (let i = 0; i < step.direction; i++) await page.keyboard.press('r');
  const point = await page.evaluate(async anchor => {
    const contentPath = '/src/content/first-playable.ts', boardPath = '/src/game/board-view.ts';
    const rulesPath = '/src/rules/game.ts', geometryPath = '/src/game/geometry.ts';
    const { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } = await import(/* @vite-ignore */ contentPath);
    const { createBoardView } = await import(/* @vite-ignore */ boardPath);
    const { newGame } = await import(/* @vite-ignore */ rulesPath);
    const { hexCenter } = await import(/* @vite-ignore */ geometryPath);
    const board = createBoardView(newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED).board);
    const b = board.bounds;
    board.view.destroy({ children: true });
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const left = rect('.play-panels').right + 16, right = innerWidth - 16;
    const top = rect('.first-run-shell').bottom + 12, bottom = rect('.drift-tray').top - 12;
    const scale = Math.max(0.2, Math.min((right - left) / (b.maxX - b.minX), (bottom - top) / (b.maxY - b.minY), 3));
    const p = hexCenter(anchor, 40);
    return { x: (left + right) / 2 + (p.x - (b.minX + b.maxX) / 2) * scale,
      y: (top + bottom) / 2 + (p.y - (b.minY + b.maxY) / 2) * scale };
  }, step.anchor);
  await page.mouse.move(point.x, point.y);
  const visitors = page.locator('.visitor-panel');
  await expect(visitors).toContainText('would');
  await expect(visitors).not.toHaveText(/\(-?\d+, -?\d+\)/);
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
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
    // Critter key: icons with accessible names, names beside them, and no letter initials.
    const key = hud.getByRole('list', { name: 'Critter key' });
    await expect(key.getByRole('img')).toHaveCount(4);
    for (const label of ['Pip the roly-poly', 'Nib the axolotl', 'Ringo the goat kid', 'Pebble the tortoise']) await expect(key.getByRole('img', { name: label })).toBeVisible();
    await expect(key).toContainText('Pip (Roly-poly) Lives on Moss. +1 heart per 2 hexes in its moss patch, up to 3.');
    await expect(page.locator('#overlay')).not.toContainText(/\b[RAGT] = /);
    await expect(hud).toContainText('Dawn score = all hearts + size of your biggest moss patch, +4 Full Moon if all 3 visitors settle and keep a heart. Stars at 2 / 4 / 6.');
    await expect(hud.getByRole('button', { name: 'Restart' })).toBeHidden();
    await expect(visitors).toContainText('Tonight: Pip (Roly-poly)');
    await expect(visitors.getByRole('img', { name: 'Pip the roly-poly' })).toBeVisible();
    await expect(visitors.getByRole('img', { name: 'Nib the axolotl' })).toBeVisible();
    // One R press rotates exactly once: no duplicated window listeners.
    await page.locator('.pod-card').first().click();
    await page.keyboard.press('r');
    await expect(page.locator('.drift-status')).toHaveText('Pod 1 selected. Direction 2 of 6.');
    for (let night = 1; night <= 3; night++) {
      await expect(page.locator('.night-counter')).toHaveText(`Night ${night} of 3`);
      await plantSelected(page, ROUTE[night - 1]);
      await expect(visitors).toContainText('Pod planted. Press Nightfall to see if');
      await expect(visitors).not.toContainText('Place a pod to preview');
      // Undo then replant proves Undo is wired into the same run.
      await page.getByRole('button', { name: 'Undo' }).click();
      await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'false');
      await plantSelected(page, ROUTE[night - 1]);
      await page.getByRole('button', { name: 'Nightfall' }).click();
      await expect(visitors).toContainText(/settled with \d hearts? because|floated away/);
      await expect(visitors).toContainText(/Would have helped: |No pod on offer that night could|the most hearts a critter can have/);
    }
    await expect(page.locator('.night-counter')).toHaveText('Night 3 of 3 · Dawn');
    await expect(hud).toHaveAttribute('data-phase', 'dawn');
    await expect(hud.locator('h2')).toHaveText('Dawn — game complete!');
    const total = Number((await hud.getByText(/^Total: \d+$/).textContent())!.split(': ')[1]);
    const stars = [2, 4, 6].filter(t => total >= t).length;
    await expect(hud).toContainText(`Stars: ${stars} of 3`);
    await expect(hud).toContainText(new RegExp(`Score ${total} = \\d+ hearts? \\+ \\d+ for your biggest moss patch`));
    await expect(hud.locator('.dawn-tip')).toBeVisible();
    // Dawn: Rotate and Skip animations are removed, not just disabled; Undo and Nightfall stay hidden.
    for (const name of ['Rotate', 'Undo', 'Nightfall', /Skip animations/]) await expect(page.locator('.drift-tray').getByRole('button', { name })).toHaveCount(0);
    await expect(page.locator('.drift-tray .rotate-hint')).toBeHidden();
    return total;
  };
  const first = await play();
  expect(first).toBe(9);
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
