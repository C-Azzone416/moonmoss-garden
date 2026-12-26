import { test, expect, type Page } from '@playwright/test';
import { legalPlacements } from '../../src/rules';
import { pointAt } from './board-point';
import { CHOOSE_PLAN_NOTE_COPY } from './v7-copy';
import { previewHeading, routeFor, scoreSentence } from './v7-oracle';
import { finishNight, plantOffered } from './v7-route';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const NIB_LEFT = 'Nib left because there was no open Pond tile when he arrived.';
// Quiet Hollow's Nib floats on Night 1 in a derived v7 route; the tutorial Nib settles with 0 hearts (classic, unchanged).
const ZERO = [{ id: 'pond-bank', q: 0, r: -2, d: 5 }, { id: 'moss-bank', q: 1, r: -2, d: 0 }, { id: 'chiming-flowers', q: 1, r: -1, d: 0 }];

async function evidence(page: Page, label: string) {
  if (env.DAWN_POLISH_EVIDENCE) await page.screenshot({ path: `${env.DAWN_POLISH_EVIDENCE}/${test.info().project.name}-${page.viewportSize()!.width}-${label}.png` });
}

async function plant(page: Page, hollow: boolean, step: { id: string; q: number; r: number; d: number }) {
  await page.locator(`[data-pod-id="${step.id}"]`).click();
  for (let i = 0; i < step.d; i++) await page.keyboard.press('r');
  const point = await pointAt(page, hollow, step.q, step.r);
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('.drift-status')).toContainText('This pod fits');
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
}

async function fresh(page: Page, garden: string) {
  await expect(page.locator('.first-run-shell h1')).toHaveText(garden);
  await expect(page.locator('.night-counter')).toHaveText(`Night 1 of ${garden === 'Quiet Hollow' ? 5 : 3}`);
  for (const selector of ['canvas', '.play-composition', 'dialog']) await expect(page.locator(selector)).toHaveCount(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.pod-card').first()).toBeFocused();
  await expect(page.locator('.visitor-panel')).not.toContainText('left because');
}

/** The card carries one decorative chip as a direct child, outside the rotating pair, pinned top-right at any rotation. */
async function chipPinned(page: Page, id: string) {
  return page.locator(`[data-pod-id="${id}"]`).evaluate(card => {
    const chip = card.querySelector(':scope > .chime-key')!.getBoundingClientRect(), box = card.getBoundingClientRect();
    const pair = card.querySelector('.pod-pair')!, name = card.querySelector('.pod-name')!.getBoundingClientRect();
    const art = [...pair.querySelectorAll('.pod-half')].map(h => h.getBoundingClientRect());
    const clear = (r: DOMRect) => r.right <= chip.left || r.left >= chip.right || r.bottom <= chip.top || r.top >= chip.bottom;
    return { top: Math.round(chip.top - box.top), right: Math.round(box.right - chip.right), nested: pair.querySelector('.chime-key') !== null, clear: art.every(clear) && clear(name) };
  });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
});

test('Quiet Hollow: early Nib clue, lasting float reason, Dawn dialog with the float reason, keyboard close/reopen and Garden picker', async ({ page, browserName }) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  await fresh(page, 'Quiet Hollow');
  const panel = page.locator('.visitor-panel'), nib = page.locator('.visitor-entry[data-kind=axolotl]');
  await expect(nib.locator('.visitor-pref')).toHaveText(['Needs a free Pond tile to settle.', '+1 heart per Pond hex next to it, up to 3.']);
  expect((await page.locator('.visitor-entry').allTextContents()).join(' ')).not.toMatch(/Axolotl|Tortoise|Goat kid/i);
  await expect(page.locator('.visitor-entry').getByRole('img')).toHaveCount(0);
  for (const row of await panel.locator('h3, p').filter({ visible: true }).all()) await expect(row).toBeInViewport({ ratio: 1 });
  await evidence(page, 'hollow-night1-cards');
  await page.getByRole('button', { name: 'Skip animations: off' }).click();

  const route = routeFor('original', { firstNight: 'float' });
  expect(route.steps[0].home).toBeUndefined(); // Night 1 plants where no Pond is free: Nib has no eligible home
  await plantOffered(page, route.steps[0]);
  await expect(panel).not.toContainText('left because'); // planted, not yet Nightfall
  await expect(page.locator('.home-picker input[type=radio]')).toHaveCount(0);
  await expect(page.locator('.home-picker-nightfall')).toBeEnabled(); // floats: nothing to choose
  await finishNight(page, route.steps[0]);
  await expect(panel.getByText(NIB_LEFT)).toBeInViewport({ ratio: 1 });
  await expect(panel.locator('.plan-clue')).toHaveText(CHOOSE_PLAN_NOTE_COPY);
  await expect(panel.locator('.plan-clue')).not.toContainText('Nib');
  // Aiming a legal pod on Night 2 keeps the lasting reason visible, with the rules disclosure open too.
  const second = route.nights[1].before, aimPod = second.drift.pods.find(p => legalPlacements(second.board, p).length)!;
  await page.locator(`[data-pod-id="${aimPod.id}"]`).click();
  const legal = legalPlacements(second.board, aimPod)[0], aim = legal.anchor, aimPoint = await pointAt(page, true, aim.q, aim.r);
  for (let i = 0; i < legal.direction; i++) await page.keyboard.press('r'); // face the legal placement, not just its anchor
  await page.mouse.move(aimPoint.x, aimPoint.y);
  await expect(page.locator('.drift-status')).toContainText('This pod fits');
  await expect(panel).toContainText(previewHeading(second, { take: aimPod.id, anchor: aim, direction: legal.direction }));
  await expect(panel.getByText(NIB_LEFT)).toBeInViewport({ ratio: 1 });
  await page.locator('.how-to-play summary').click();
  await expect(panel.getByText(NIB_LEFT)).toBeInViewport({ ratio: 1 });
  await page.locator('.how-to-play summary').click();
  for (const step of route.steps.slice(1)) {
    if (step.take !== null) await plantOffered(page, step);
    await expect(panel).toContainText(NIB_LEFT);
    await finishNight(page, step);
    await expect(panel).toContainText(NIB_LEFT);
  }
  const dialog = page.getByRole('dialog', { name: 'Dawn in Quiet Hollow' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription(`${route.score.stars} of 3 stars · Total ${route.score.total}`);
  await expect(dialog).toContainText(scoreSentence(route.score));
  await expect(dialog).toContainText('Full Moon: not earned');
  await expect(dialog).toContainText(NIB_LEFT);
  await expect(dialog.getByRole('button')).toHaveText(['Restart', 'Garden picker', 'Close']);
  await expect(dialog.getByRole('button', { name: 'Garden picker' })).toBeFocused();
  for (const button of await dialog.getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 });
  await evidence(page, 'hollow-dawn-float');
  // Keyboard stays in the modal: Tab and Shift+Tab move between its buttons, with a solid focus ring.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'; // Safari's default button navigation uses Option+Tab.
  await page.keyboard.press(tab);
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press(`Shift+${tab}`); await page.keyboard.press(`Shift+${tab}`);
  await expect(dialog.getByRole('button', { name: 'Restart' })).toBeFocused();
  expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe('solid');
  // Escape closes; focus lands on the persistent Dawn results control, which reopens the same results.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const results = page.locator('.game-hud').getByRole('button', { name: 'Dawn results' });
  await expect(results).toBeFocused();
  await expect(page.locator('.game-hud')).toContainText(`Stars: ${route.score.stars} of 3`);
  await expect(panel).toContainText(NIB_LEFT);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(results).toBeFocused();
  await page.locator('.how-to-play summary').click();
  await expect(page.getByRole('dialog')).toHaveCount(0); // shown automatically once per run
  await results.click();
  await expect(page.locator('body')).toHaveAttribute('data-hollow-sky', 'dawn');
  await dialog.getByRole('button', { name: 'Garden picker' }).click();
  await expect(page.locator('body')).not.toHaveAttribute('data-hollow-sky');
  await expect(page.locator('.start-screen')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tutorial' })).toBeFocused();
  for (const [selector, count] of [['.play-composition', 0], ['dialog', 0], ['canvas', 1], ['.start-screen', 1]] as const) await expect(page.locator(selector)).toHaveCount(count);
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  await fresh(page, 'Quiet Hollow');
  await expect(page.locator('.plan-clue')).toHaveText(CHOOSE_PLAN_NOTE_COPY);
  expect(errors).toEqual([]);
});

test('tutorial: Nib clue, real 0-heart settle, one card chip through rotation and locking, Next Level', async ({ page, browserName }) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await fresh(page, 'Tutorial');
  const panel = page.locator('.visitor-panel'), badges = page.locator('.drift-tray .chime-key');
  await expect(page.locator('.visitor-entry h3')).toHaveText(['Pip · Night 1 · Tonight', 'Nib · Night 2']);
  await expect(page.locator('.visitor-entry[data-kind=axolotl]')).not.toContainText('Pond tile');
  await expect(badges).toHaveCount(0); // no chime pod on offer yet
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  await plant(page, false, ZERO[0]);
  await page.getByRole('button', { name: 'Nightfall' }).click();

  // Night 2 deals Chiming Flowers: one gold chip on the card.
  const chime = page.locator('[data-pod-id=chiming-flowers]');
  await expect(badges).toHaveCount(1);
  await expect(chime.locator('> .chime-key')).toHaveCount(1);
  await expect(chime.locator('.chime-key')).toHaveText('✦');
  expect(await chime.locator('.chime-key').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(242, 207, 99)');
  await expect(chime).toHaveAttribute('aria-label', /^Pod \d: moonflower with wind chime and moonflower\./);
  const pinned = await chipPinned(page, 'chiming-flowers');
  expect(pinned).toMatchObject({ nested: false, clear: true });
  expect(pinned.top).toBeGreaterThan(0); expect(pinned.right).toBeGreaterThan(0);
  await evidence(page, 'tutorial-tray-chime-unselected');
  await chime.click();
  for (let turn = 1; turn <= 5; turn++) {
    await page.keyboard.press('r');
    expect(await chipPinned(page, 'chiming-flowers')).toEqual(pinned); // same inset and no overlap at every rotation
  }
  await page.mouse.move(...Object.values(await pointAt(page, false, 1, -1)) as [number, number]);
  await evidence(page, 'tutorial-tray-chime-selected-ghost');
  // Opt-in evidence: invalid chime ghost (the centre hex is planted) and a plain pod's ghost, each with its status.
  if (env.DAWN_POLISH_EVIDENCE) {
    await page.mouse.move(...Object.values(await pointAt(page, false, 0, 0)) as [number, number]);
    await expect(page.locator('.drift-status')).not.toContainText('This pod fits');
    await evidence(page, 'tutorial-chime-ghost-invalid');
    await page.locator('[data-pod-id=moss-bank]').click();
    await page.mouse.move(...Object.values(await pointAt(page, false, 1, -1)) as [number, number]);
    await expect(page.locator('.drift-status')).toContainText('This pod fits');
    await evidence(page, 'tutorial-plain-ghost');
  }

  await plant(page, false, ZERO[1]);
  await expect(chime).toBeDisabled();
  await expect(badges).toHaveCount(1); // still offered while locked
  expect(await chipPinned(page, 'chiming-flowers')).toMatchObject({ nested: false, clear: true });
  await page.getByRole('button', { name: 'Nightfall' }).click();
  await expect(panel).toContainText('Nib settled with 0 hearts because no other Pond hex is next to it.');
  await expect(page.getByText('left because')).toHaveCount(0);

  await plant(page, false, ZERO[2]);
  await expect(badges).toHaveCount(0); // the replacement offer has no chime: no stale badge
  await page.getByRole('button', { name: 'Nightfall' }).click();
  const dialog = page.getByRole('dialog', { name: 'Dawn in Tutorial' });
  await expect(dialog).toHaveAccessibleDescription('2 of 3 stars · Total 5');
  await expect(dialog).not.toContainText('left because');
  await expect(dialog.getByRole('button')).toHaveText(['Restart', 'Next Level', 'Close']);
  await expect(dialog.getByRole('button', { name: 'Next Level' })).toBeFocused();
  await evidence(page, 'tutorial-dawn');
  // Every Tab step cycles Restart, Next Level, Close; plain Tab in both engines, Option+Tab too in WebKit.
  for (const key of browserName === 'webkit' ? ['Tab', 'Alt+Tab'] : ['Tab']) {
    for (const [press, expected] of [[key, 'Close'], [key, 'Restart'], [key, 'Next Level'], [key, 'Close'], [`Shift+${key}`, 'Next Level'], [`Shift+${key}`, 'Restart'], [`Shift+${key}`, 'Close'], [`Shift+${key}`, 'Next Level']]) {
      await page.keyboard.press(press);
      await expect(dialog.getByRole('button', { name: expected, exact: true })).toBeFocused();
    }
  }
  await page.keyboard.press('Enter');
  await fresh(page, 'Quiet Hollow');
  expect(errors).toEqual([]);
});
