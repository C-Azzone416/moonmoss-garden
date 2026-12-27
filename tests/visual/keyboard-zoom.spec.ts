import { test, expect } from '@playwright/test';
import { pointAt } from './board-point';

const tutorial = [
  { take: 'moss-bank', anchor: { q: 0, r: -2 }, direction: 5 },
  { take: 'still-water', anchor: { q: 1, r: -2 }, direction: 0 },
  { take: 'chiming-flowers', anchor: { q: -1, r: -1 }, direction: 4 },
];

for (const hollow of [false]) {
  const name = 'Tutorial';
  const start = 'Tutorial';
  test(`${name} recovers keyboard aim after the pointer moves into the sky`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByRole('button', { name: start, exact: true }).click();
    const tray = page.locator('.drift-tray'), status = page.locator('.drift-status');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await expect(status).toContainText('This pod fits');
    await page.mouse.move(30, 360);
    await expect(status).toContainText(/must stay on the island/);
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
    // Choose islands hand keyboard focus to the home picker (a radio, or its Nightfall when no home is eligible).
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
      await expect(status).toContainText(/must stay on the island/);
      await page.keyboard.press('Shift+ArrowRight');
      await expect(canvas).not.toBeFocused();
      await expect(status).toContainText(/must stay on the island/);
      await page.keyboard.press(turns ? 'ArrowRight' : 'ArrowDown');
      await expect(canvas).toBeFocused();
      await expect(tray).toHaveAttribute('data-selected', '0');
      await expect(tray).toHaveAttribute('data-direction', String(turns));
      await expect(tray).toHaveAttribute('data-locked', 'false');
      // The generated offer is a trihex whose fit from the recovered anchor is not assumed; recovery is the contract here.
      if (hollow) continue;
      await expect(status).toContainText('This pod fits');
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
    const body = page.locator('body');
    if (hollow) {
      await expect(body).toHaveAttribute('data-hollow-sky', 'dusk');
      await expect(body).toHaveCSS('background-image', /rgb\(156, 155, 200\)/);
      await expect(page.locator('.play-panels')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    } else await expect(body).not.toHaveAttribute('data-hollow-sky');
    const slot = page.locator('.board-slot'), status = page.locator('.drift-status');
    const board = (await slot.boundingBox())!;
    expect(board.width).toBeGreaterThan(175);
    expect(board.height).toBeGreaterThan(175);
    const shell = page.locator('.first-run-shell'), visitors = page.locator('.visitor-panel');
    await expect(shell).toHaveAttribute('tabindex', '0');
    await expect(visitors).toHaveAttribute('tabindex', '0');
    await button('Skip animations: off').click();
    const moves = tutorial;
    const nightfall = async () => { await button('Nightfall').click(); };
    for (const [i, move] of moves.entries()) {
      const anchor = move.anchor!, direction = move.direction ?? 0;
      const { x, y } = await pointAt(page, hollow, anchor.q, anchor.r);
      const plant = async () => {
        await page.locator(`[data-pod-id="${move.take}"]`).click();
        for (let turn = 0; turn < direction; turn++) await button('Rotate').click();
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
      await nightfall();
    }
    if (hollow) {
      await expect(body).toHaveAttribute('data-hollow-sky', 'dawn');
      await expect(body).toHaveCSS('background-image', /radial-gradient/);
    } else await expect(body).not.toHaveAttribute('data-hollow-sky');
    await expect(page.getByRole('dialog')).toContainText(`Total 9`);
    for (const action of await page.getByRole('dialog').getByRole('button').all()) {
      await expect(action).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: info.outputPath('dawn.png') });
    await button('Restart').click();
    if (hollow) await expect(body).toHaveAttribute('data-hollow-sky', 'dusk');
    else await expect(body).not.toHaveAttribute('data-hollow-sky');
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect.poll(async () => (await slot.boundingBox())!.height).toBe(296);
    await expect(page.locator('.first-run-shell')).not.toHaveAttribute('tabindex');
    await page.locator('.pod-card').first().click();
    const blocked = await pointAt(page, hollow, -1, 0);
    await page.mouse.move(blocked.x, blocked.y);
    await expect(status).toContainText('overlaps planted');
    const target = { q: -2, r: 0 };
    const fits = await pointAt(page, hollow, target.q, target.r);
    await page.mouse.click(fits.x, fits.y);
    await expect(button('Nightfall')).toBeVisible();
  });
}
