import { test, expect } from '@playwright/test';
import { CERTIFICATES } from '../data/quiet-hollow-deals';
import { pointAt } from './board-point';

const tutorial = [
  { take: 'moss-bank', anchor: { q: 0, r: -2 }, direction: 5 },
  { take: 'still-water', anchor: { q: 1, r: -2 }, direction: 0 },
  { take: 'chiming-flowers', anchor: { q: -1, r: -1 }, direction: 4 },
];

for (const hollow of [false, true]) {
  const name = hollow ? 'Quiet Hollow' : 'Tutorial';
  const start = hollow ? 'Start Quiet Hollow' : 'Tutorial';
  test(`${name} recovers keyboard aim after the pointer moves into the sky`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByRole('button', { name: start, exact: true }).click();
    const tray = page.locator('.drift-tray'), status = page.locator('.drift-status');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await expect(status).toContainText('This pod fits');
    await page.mouse.move(30, 360);
    await expect(status).toContainText('both halves must stay on the island');
    await page.keyboard.press('Enter');
    await expect(tray).toHaveAttribute('data-locked', 'false');
    for (let i = 0; i < 5; i++) await page.keyboard.press('r');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('canvas')).toBeFocused();
    await expect(status).toContainText('This pod fits');
    await expect(tray).toHaveAttribute('data-selected', '0');
    await expect(tray).toHaveAttribute('data-direction', '5');
    await expect(tray).toHaveAttribute('data-locked', 'false');
    await page.keyboard.press('Enter');
    await expect(tray).toHaveAttribute('data-locked', 'true');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(tray).toHaveAttribute('data-locked', 'false');
  });

  test(`${name} recovers off-island aim after clicking a pod or Rotate`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByRole('button', { name: start, exact: true }).click();
    const tray = page.locator('.drift-tray'), status = page.locator('.drift-status');
    const canvas = page.locator('canvas'), card = page.locator('.pod-card').first();
    const rotate = page.getByRole('button', { name: 'Rotate', exact: true });
    await expect(card).toBeVisible();
    const ground = await pointAt(page, hollow, 0, -1);
    for (const turns of [0, 5]) {
      await card.click();
      for (let i = 0; i < turns; i++) await rotate.click();
      await page.keyboard.press('ArrowDown');
      await expect(canvas).not.toBeFocused();
      await page.mouse.move(ground.x, ground.y);
      await page.mouse.move(30, 360);
      await expect(status).toContainText('both halves must stay on the island');
      await page.keyboard.press('Shift+ArrowRight');
      await expect(canvas).not.toBeFocused();
      await expect(status).toContainText('both halves must stay on the island');
      await page.keyboard.press(turns ? 'ArrowRight' : 'ArrowDown');
      await expect(canvas).toBeFocused();
      await expect(status).toContainText('This pod fits');
      await expect(tray).toHaveAttribute('data-selected', '0');
      await expect(tray).toHaveAttribute('data-direction', String(turns));
      await expect(tray).toHaveAttribute('data-locked', 'false');
      await page.keyboard.press('Enter');
      await expect(tray).toHaveAttribute('data-locked', 'true');
      await page.getByRole('button', { name: 'Undo' }).click();
    }
  });

  test(`${name} fits a 640×360 viewport through Dawn and restores desktop hit targets`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 640, height: 360 });
    await page.goto('/');
    const button = (label: string) => page.getByRole('button', { name: label, exact: true });
    await expect(button(start)).toBeInViewport({ ratio: 1 });
    await button(start).click();
    const slot = page.locator('.board-slot'), status = page.locator('.drift-status');
    const board = (await slot.boundingBox())!;
    expect(board.width).toBeGreaterThan(175);
    expect(board.height).toBeGreaterThan(175);
    const shell = page.locator('.first-run-shell'), visitors = page.locator('.visitor-panel');
    await expect(shell).toHaveAttribute('tabindex', '0');
    await expect(visitors).toHaveAttribute('tabindex', '0');
    await button('Skip animations: off').click();
    const moves = hollow ? CERTIFICATES[0].route : tutorial;
    for (const [i, move] of moves.entries()) {
      const { x, y } = await pointAt(page, hollow, move.anchor.q, move.anchor.r);
      const plant = async () => {
        await page.locator(`[data-pod-id="${move.take}"]`).click();
        for (let turn = 0; turn < move.direction; turn++) await button('Rotate').click();
        await page.mouse.move(x, y);
        await expect(status).toContainText('This pod fits');
        await expect(status).toBeInViewport({ ratio: 1 });
        expect(await slot.boundingBox()).toEqual(board);
        if (i === 0 || move.take === 'chiming-flowers') {
          await expect(shell.locator('.hint')).toBeInViewport({ ratio: 1 });
          await expect(visitors.getByText(/^Garden hearts:/)).toBeInViewport({ ratio: 1 });
          await page.screenshot({ path: info.outputPath(`preview-${i + 1}.png`) });
        }
        await page.mouse.click(x, y);
        await expect(button('Nightfall')).toBeInViewport({ ratio: 1 });
      };
      await plant();
      if (i === 0) {
        await page.screenshot({ path: info.outputPath('planted.png') });
        await button('Undo').click();
        await plant();
      }
      await button('Nightfall').click();
    }
    await expect(page.getByRole('dialog')).toContainText(`Total ${hollow ? 20 : 9}`);
    for (const action of await page.getByRole('dialog').getByRole('button').all()) {
      await expect(action).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: info.outputPath('dawn.png') });
    await button('Restart').click();
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect.poll(async () => (await slot.boundingBox())!.height).toBe(296);
    await expect(page.locator('.first-run-shell')).not.toHaveAttribute('tabindex');
    await page.locator('.pod-card').first().click();
    const blocked = await pointAt(page, hollow, -1, 0);
    await page.mouse.move(blocked.x, blocked.y);
    await expect(status).toContainText('overlaps planted');
    const fits = await pointAt(page, hollow, -2, 0);
    await page.mouse.click(fits.x, fits.y);
    await expect(button('Nightfall')).toBeVisible();
  });
}
