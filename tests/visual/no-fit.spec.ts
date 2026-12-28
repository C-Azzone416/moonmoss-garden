import { expect, test, type Page } from '@playwright/test';
import type { GardenSize } from '../../src/content/certified-garden';
import { PALETTE } from '../../src/game/palette';
import { hex, type Direction, type Hex } from '../../src/rules';
import { pointAt } from './board-point';
import { enlargeText, openGarden, pinSeeds } from './garden-open';
import { replaySteps } from './garden-oracle';
import { expectHomes, homeRadio, keyboardHomeAndNightfall, pickerNightfall, replayRoute, traversalKey, type GardenMove } from './garden-route';
import { sampleDiscs } from './render-evidence';

// Real moves in seeded gardens. Only the seed is pinned. replaySteps rejects a skip if any pod fits.
const plant = (slot: number, q: number, r: number, direction: Direction, home?: Hex): GardenMove =>
  ({ slot, anchor: hex(q, r), direction, home });

async function reachNoFit(page: Page, size: GardenSize, seed: number, steps: GardenMove[]) {
  const route = replaySteps(size, seed, steps);
  const index = steps.findIndex(s => s.slot === null);
  await pinSeeds(page, [seed]);
  await openGarden(page, size, false);
  await replayRoute(page, steps.slice(0, index), undefined, steps.length);
  await expect(page.locator('.night-counter')).toContainText(`Night ${index + 1} of ${steps.length}`);
  await expectHomes(page, route.nights[index].homes);
  await expect(page.locator('.pod-card:disabled')).toHaveCount(3);
  await expect(page.locator('.pod-card[aria-pressed=true]')).toHaveCount(0);
  await expect(page.locator('.rotate')).toBeDisabled();
  await expect(page.locator('.rotate-hint')).toBeHidden();
  const status = page.locator('.drift-status');
  await expect(status).toHaveAttribute('role', 'status');
  await expect(status).toBeInViewport({ ratio: 1 });
  await expect(status).toContainText('No pod fits tonight.');
  await expect(pickerNightfall(page)).toHaveAccessibleDescription(await status.innerText());
  return route;
}

const pebbleHome = hex(0, -2);
const reachPebble = (page: Page) => reachNoFit(page, 'medium', 167, [
  plant(1, 1, 1, 3, hex(1, 1)), plant(1, -2, 0, 0, hex(0, 1)),
  plant(2, 1, 0, 1, hex(2, -1)), plant(2, 1, -2, 3, hex(-1, 0)),
  { slot: null, home: pebbleHome }, { slot: null, home: hex(0, -1) },
]);

test('the left home stays visible and clickable above the stacked panels', async ({ page }, info) => {
  test.slow();
  await page.setViewportSize({ width: 500, height: 800 });
  await reachPebble(page);
  await expect(pickerNightfall(page)).toBeInViewport({ ratio: 1 });
  const left = hex(-1, -1);
  const p = await pointAt(page, left.q, left.r);
  // A clipped canvas still accepts a click. Check the rendered home as well.
  const png = await page.screenshot({ path: info.outputPath('narrow-pebble.png'), scale: 'css' });
  const [moss] = await sampleDiscs(page, png, [{ ...p, r: 16, color: PALETTE.moss }], PALETTE.ink, PALETTE.cream);
  expect(moss.match).toBeGreaterThan(moss.total / 2);
  await page.mouse.click(p.x, p.y);
  await expect(homeRadio(page, left)).toBeChecked();
  await expect(pickerNightfall(page)).toBeEnabled();
  await pickerNightfall(page).click();
  await expect(page.locator('.night-counter')).toHaveText('Night 6 of 6');
});

test('a scrolling inspector leaves the board painted above stacked panels', async ({ page }, info) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 760 });
  await reachPebble(page);
  await homeRadio(page, pebbleHome).check();
  const pip = await pointAt(page, 0, 1);
  await page.mouse.click(pip.x, pip.y);
  await expect(page.locator('.resident-inspector h2')).toHaveText('Pip · 3 hearts');
  await expect(page.locator('.resident-mark')).toHaveCount(8);
  // The overlay can still accept clicks if the canvas underneath is clipped. Sample the
  // upper-right Moss and the ink of Nib's portrait, both previously hidden by the clip.
  const png = await page.screenshot({ path: info.outputPath('stacked-inspector.png'), scale: 'css' });
  const [moss, nib] = await sampleDiscs(page, png, [
    { ...await pointAt(page, 2, -2), r: 10, color: PALETTE.moss },
    { ...await pointAt(page, 2, -1), r: 12 },
  ], PALETTE.ink, PALETTE.cream);
  expect(moss.match).toBeGreaterThan(moss.total / 2);
  expect(nib.ink).toBeGreaterThan(5);
  await expect(homeRadio(page, pebbleHome)).toBeChecked();
  await pickerNightfall(page).click();
  await expect(page.locator('.night-counter')).toHaveText('Night 6 of 6');
});

test('wrapped no-fit instructions stay above the cards with enlarged text', async ({ page }, info) => {
  test.slow();
  await reachPebble(page);
  await page.setViewportSize({ width: 640, height: 360 });
  await enlargeText(page);
  const status = page.locator('.drift-status');
  await expect(status).toBeInViewport({ ratio: 1 });
  expect(await status.evaluate(el => {
    const text = document.createRange();
    text.selectNodeContents(el);
    const cards = document.querySelector('.drift-offers')!.getBoundingClientRect();
    return el.scrollHeight <= el.clientHeight && text.getBoundingClientRect().bottom <= cards.top;
  })).toBe(true);
  await page.screenshot({ path: info.outputPath('no-fit-large-text.png') });
});

for (const method of ['board', 'list', 'keyboard']) {
  test(`Medium night 5: choose Pebble’s home by ${method} when three isolated hexes remain`, async ({ page, browserName }, info) => {
    test.setTimeout(180_000);
    const home = pebbleHome;
    const { steps, nights, score } = await reachPebble(page);
    const tray = page.locator('.drift-tray'), status = page.locator('.drift-status');
    await expect(page.locator('.fill-readout')).toContainText('13 of 16');
    const offers = JSON.stringify(nights[4].before.drift.pods.map(p => p.id));
    await expect(tray).toHaveAttribute('data-offers', offers);
    await expect(status).toContainText(/hex.*listed home.*Pebble.*Nightfall/);
    await expect(homeRadio(page, home)).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.home-picker-note')).toHaveText('Choose a home to enable Nightfall.');
    await expect(pickerNightfall(page)).toBeDisabled();
    if (method === 'keyboard') {
      await keyboardHomeAndNightfall(page, { home }, traversalKey(browserName));
    } else {
      // A real click on Pod 2 and the rotation shortcut must leave the choice untouched.
      const box = (await page.locator('.pod-card').nth(1).boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.keyboard.press('r');
      await expect(tray).toHaveAttribute('data-selected', 'none');
      await expect(tray).toHaveAttribute('data-direction', 'none');
      // The tray can hide a stale selection. A live one also intercepts right-click to rotate.
      const menuAllowed = await page.locator('canvas').evaluate(canvas =>
        canvas.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
      expect(menuAllowed).toBe(true);
      await expect(pickerNightfall(page)).toBeDisabled();
      if (method === 'board') {
        await page.screenshot({ path: info.outputPath('pebble-no-fit.png') });
        // Two goat kids keep separate identities. Neither click takes Pebble's turn.
        const inspector = page.locator('.resident-inspector');
        for (const [name, q, r] of [['Ringo', 1, 1], ['Bell', -1, 0]] as const) {
          const resident = await pointAt(page, q, r);
          await page.mouse.click(resident.x, resident.y);
          await expect(inspector.locator('h2')).toContainText(name);
          await expect(inspector).toContainText('Goat kid');
          await expectHomes(page, nights[4].homes);
          await expect(pickerNightfall(page)).toBeDisabled();
          await expect(pickerNightfall(page)).toBeInViewport({ ratio: 1 });
        }
        const empty = await pointAt(page, 1, -1);
        await page.mouse.click(empty.x, empty.y);
        await expect(inspector).toBeHidden();
        await expect(pickerNightfall(page)).toBeDisabled();
        const p = await pointAt(page, home.q, home.r);
        await page.mouse.move(p.x, p.y);
        await expect(page.locator('canvas')).toHaveCSS('cursor', 'pointer');
        await page.mouse.click(p.x, p.y);
      } else await page.getByRole('radio', { name: 'Row 1, spot 1 · 3 hearts' }).click();
      await expect(homeRadio(page, home)).toBeChecked();
      await expect(status).toContainText('Home picked for Pebble. Press Nightfall.');
      await expect(page.locator('.home-picker-note')).toBeHidden();
      await pickerNightfall(page).click();
    }
    await expect(page.locator('.night-counter')).toHaveText('Night 6 of 6');
    await expect(tray).toHaveAttribute('data-offers', offers);
    await expectHomes(page, nights[5].homes);
    await expect(pickerNightfall(page)).toBeDisabled();
    await expect(status).toContainText(/No pod fits tonight.*Pick.*Dew/);
    if (method === 'keyboard') await expect(page.getByRole('radio').first()).toBeFocused();
    await keyboardHomeAndNightfall(page, steps[5], traversalKey(browserName));
    await expect(page.getByRole('dialog')).toHaveAccessibleDescription(`${score.stars} of 3 stars · Total ${score.total}`);
  });
}

test('Small last night: no pod and no home, Nightfall goes straight to dawn', async ({ page }) => {
  test.slow();
  const { score } = await reachNoFit(page, 'small', 0, [
    plant(1, 1, -1, 3, hex(0, -1)), plant(2, 0, 1, 3, hex(0, 1)), plant(2, 1, -2, 3, hex(1, -1)), { slot: null },
  ]);
  await expect(page.locator('.drift-status')).toContainText(/Ripple.*float away.*Press Nightfall/);
  await expect(pickerNightfall(page)).toBeEnabled();
  await pickerNightfall(page).click();
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(`${score.stars} of 3 stars · Total ${score.total}`);
  await expect(page.getByRole('dialog')).toContainText('Ripple left because');
});

test('Large: a no-home departure can be followed by a required home on the same board', async ({ page, browserName }) => {
  test.setTimeout(180_000);
  const { nights, steps } = await reachNoFit(page, 'large', 1, [
    plant(1, 0, 1, 4), plant(0, 1, 1, 1, hex(1, 1)), plant(2, -1, 1, 2, hex(0, 1)),
    plant(0, 1, -1, 5, hex(-1, 2)), plant(1, 1, -2, 3, hex(2, -1)), plant(2, -2, 2, 2, hex(0, -2)),
    { slot: null }, { slot: null, home: hex(1, 0) },
  ]);
  await expect(page.locator('.drift-status')).toContainText(/Brook.*float away.*Press Nightfall/);
  await expect(pickerNightfall(page)).toBeEnabled();
  await keyboardHomeAndNightfall(page, steps[6], traversalKey(browserName));
  await expect(page.locator('.night-counter')).toHaveText('Night 8 of 8');
  await expect(page.locator('.visitor-panel')).toContainText('Brook left because');
  await expectHomes(page, nights[7].homes);
  await expect(pickerNightfall(page)).toBeDisabled();
  await expect(page.locator('.drift-status')).toContainText(/Pick.*Dew/);
});
