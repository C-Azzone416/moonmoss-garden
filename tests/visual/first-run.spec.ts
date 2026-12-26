import { PALETTE } from '../../src/game/palette';
import { pointAt } from './board-point';
import { sampleDiscs, shoot } from './render-evidence';
import { test, expect, type Page } from '@playwright/test';

// v1 is desktop-only (docs/decisions.md).
const VIEWPORTS = [{ width: 2722, height: 1534 }, { width: 1280, height: 800 }];

/** The plain URL opens on the Start screen; the game mounts after Tutorial is picked. */
async function startGarden(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutorial' }).click();
}

test('plain URL is the labeled, playable game', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await startGarden(page);
  await expect(page.getByRole('heading', { name: 'Tutorial' })).toBeVisible();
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
  await expect(page.locator('.hint')).toContainText('must touch your planted garden');
  await page.keyboard.press('r');
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-direction', '1');
  await expect(page.locator('canvas')).toBeFocused();
  await expect(page.locator('.drift-status')).toContainText('both halves must stay on the island');
  // Touch/click placement on the island: scan board for a legal drop, then Nightfall updates the counter.
  const canvas = (await page.locator('canvas').boundingBox())!;
  let planted = false;
  for (let y = 0.2; y < 0.8 && !planted; y += 0.05) for (let x = 0.2; x < 0.8 && !planted; x += 0.05) {
    await page.mouse.move(canvas.x + canvas.width * x, canvas.y + canvas.height * y);
    await page.mouse.down(); await page.mouse.up();
    planted = (await page.locator('.drift-tray').getAttribute('data-locked')) === 'true';
  }
  expect(planted).toBe(true);
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  await page.getByRole('button', { name: 'Nightfall' }).click();
  await expect(page.locator('.night-counter')).toHaveText('Night 2 of 3');
  await expect(page.locator('.hint')).toHaveText('Choose a pod below for tonight.');
  expect(errors).toEqual([]);
});

test('explicit debug routes still work behind debug=1', async ({ page }) => {
  await page.goto('/?debug=1&evening=legal');
  await expect(page.locator('.fixture-label')).toHaveAttribute('data-fixture', 'legal');
  await expect(page.locator('.first-run-shell')).toHaveCount(0);
  await page.goto('/?debug=1&evening=play');
  await expect(page.locator('.pod-card')).toHaveCount(3);
});

for (const viewport of VIEWPORTS) test(`shell, tray and board stay on screen at ${viewport.width}x${viewport.height}`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await startGarden(page);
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
  await expect(page.locator('.critter-cue')).toHaveCount(0);
  const visitors = page.locator('.visitor-panel');
  // Tonight's visitor states its wishes once; Nib's wait for his own night.
  await expect(visitors).not.toContainText('Pond tile');
  for (const wish of ['+1 heart per 2 hexes in its moss patch']) {
    await expect(visitors.getByText(wish)).toBeVisible();
    await expect(visitors.getByText(wish)).toBeInViewport({ ratio: 1 });
  }
  const center = await pointAt(page, false, 0, 0);
  const outer = await pointAt(page, false, 0, -2);
  const radius = (center.y - outer.y) / 6;
  const [stone, paper] = await sampleDiscs(page, await shoot(page), [
    { ...center, r: radius, color: PALETTE.stone },
    { ...outer, r: radius, color: PALETTE.cream },
  ], PALETTE.ink, PALETTE.cream);
  expect(stone.match / stone.total).toBeGreaterThan(0.7);
  expect(paper.match / paper.total).toBeGreaterThan(0.9);
});

// One pod per night is intentional; after planting, the cards must be visibly unavailable, not silently inert.
test('multi-night play: cards lock after planting, unlock on Undo and Nightfall', async ({ page }) => {
  await startGarden(page);
  const cards = page.locator('.pod-card');
  const tray = page.locator('.drift-tray');
  const plantPod = async (slot: number, pointerType: 'mouse' | 'touch') => {
    await cards.nth(slot).click();
    const done = await page.evaluate(async (type) => {
      const canvas = document.querySelector('canvas')!, rect = canvas.getBoundingClientRect();
      const tray = document.querySelector('.drift-tray') as HTMLElement;
      for (let y = 0.2; y < 0.8; y += 0.05) for (let x = 0.2; x < 0.8; x += 0.05) {
        const init = { clientX: rect.left + rect.width * x, clientY: rect.top + rect.height * y, pointerId: 9, pointerType: type, button: 0, bubbles: true };
        canvas.dispatchEvent(new PointerEvent('pointermove', init));
        canvas.dispatchEvent(new PointerEvent('pointerdown', init));
        canvas.dispatchEvent(new PointerEvent('pointerup', init));
        if (tray.dataset.locked === 'true') return true;
      }
      return false;
    }, pointerType);
    expect(done).toBe(true);
  };
  const expectLocked = async () => {
    for (let i = 0; i < 3; i++) await expect(cards.nth(i)).toBeDisabled();
    await expect(page.locator('.drift-status')).toHaveText('Pod planted for tonight.');
    await expect(page.getByRole('button', { name: 'Nightfall' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Nightfall' })).toHaveClass(/primary/);
  };
  const expectOpen = async () => { for (let i = 0; i < 3; i++) await expect(cards.nth(i)).toBeEnabled(); await expect(tray).toHaveAttribute('data-locked', 'false'); };
  await expectOpen();
  for (const c of await cards.all()) await expect(c).toContainText(/^Pod \d(Moss|Pond|Moonflower|Stone)/);
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  const plan: Array<['mouse' | 'touch', number]> = [['mouse', 0], ['touch', 1], ['mouse', 2]];
  for (const [night, [type, slot]] of plan.entries()) {
    await expect(page.locator('.night-counter')).toHaveText(`Night ${night + 1} of 3`);
    await plantPod(slot, type);
    await expectLocked();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expectOpen();
    await plantPod(slot, type);
    await expectLocked();
    await page.getByRole('button', { name: 'Nightfall' }).click();
    if (night < 2) { await expect(page.locator('.night-counter')).toHaveText(`Night ${night + 2} of 3`); await expectOpen(); await expect(page.locator('.hint')).toHaveText('Choose a pod below for tonight.'); }
  }
  await expect(page.locator('.night-counter')).toContainText('Dawn');
  await expect(page.locator('.drift-status')).toHaveText('Dawn has arrived.');
  await expect(tray).toHaveAttribute('data-phase', 'dawn');
  for (let i = 0; i < 3; i++) {
    await expect(cards.nth(i)).toBeDisabled();
    await expect(cards.nth(i)).toHaveAttribute('aria-label', /Unavailable: the garden is complete at dawn\./);
    await expect(cards.nth(i)).toHaveAttribute('aria-pressed', 'false');
  }
  // Rotate and Skip animations are removed at dawn, not merely disabled.
  await expect(page.locator('.drift-tray .rotate')).toBeHidden();
  await expect(page.locator('.drift-tray .skip-motion')).toBeHidden();
  await expect(page.locator('.drift-tray .rotate-hint')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Nightfall' })).toBeHidden();
  // Clicks and keys cannot select a pod or change the terminal status.
  for (let i = 0; i < 3; i++) await cards.nth(i).dispatchEvent('click');
  await page.keyboard.press('r');
  await expect(tray).toHaveAttribute('data-selected', 'none');
  await expect(page.locator('.drift-status')).toHaveText('Dawn has arrived.');
  await expect(page.locator('.hint')).toHaveText('Dawn has arrived. Your garden is complete.');
  await expect(page.locator('.drift-title')).toHaveText('Garden complete');
  await expect(page.locator('.drift-title')).not.toContainText('Evening');
});
