import { test, expect, type Page } from '@playwright/test';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const NIB_LEFT = 'Nib left because there was no open Pond tile when he arrived.';
// Real seeded routes: Quiet Hollow's Nib floats on Night 1 (0 stars); the tutorial Nib settles with 0 hearts.
const FLOAT = [{ id: 'stone-bank', q: 0, r: -2, d: 5 }, { id: 'still-water', q: 1, r: -2, d: 0 }, { id: 'pond-bank', q: 1, r: 0, d: 1 }, { id: 'chiming-flowers', q: -1, r: -1, d: 4 }, { id: 'still-water-ripple', q: -1, r: 0, d: 4 }];
const ZERO = [{ id: 'pond-bank', q: 0, r: -2, d: 5 }, { id: 'moss-bank', q: 1, r: -2, d: 0 }, { id: 'chiming-flowers', q: 1, r: -1, d: 0 }];

async function evidence(page: Page, label: string) {
  if (env.DAWN_POLISH_EVIDENCE) await page.screenshot({ path: `${env.DAWN_POLISH_EVIDENCE}/${test.info().project.name}-${page.viewportSize()!.width}-${label}.png` });
}

/** Board-slot projection of a hex centre, as in quiet-hollow.spec.ts. */
async function pointAt(page: Page, hollow: boolean, q: number, r: number) {
  return page.evaluate(async ({ hollow, q, r }) => {
    const geometry = '/src/game/geometry.ts', presentation = '/src/game/critter-presentation.ts';
    const module = await import(/* @vite-ignore */ hollow ? '/src/content/quiet-hollow.ts' : '/src/content/first-playable.ts');
    const { hexCenter } = await import(/* @vite-ignore */ geometry);
    const { BOARD_HEX_SIZE: size } = await import(/* @vite-ignore */ presentation);
    const centers = (module.QUIET_HOLLOW_ISLAND ?? module.FIRST_PLAYABLE_ISLAND).shape.hexes.map((h: { q: number; r: number }) => hexCenter(h, size));
    const xs = centers.map((p: { x: number }) => p.x), ys = centers.map((p: { y: number }) => p.y);
    const minX = Math.min(...xs) - size, maxX = Math.max(...xs) + size, minY = Math.min(...ys) - size, maxY = Math.max(...ys) + size;
    const slot = document.querySelector('.board-slot')!.getBoundingClientRect();
    const scale = Math.min(slot.width / (maxX - minX), slot.height / (maxY - minY), 3), p = hexCenter({ q, r }, size);
    return { x: slot.left + slot.width / 2 + (p.x - (minX + maxX) / 2) * scale, y: slot.top + slot.height / 2 + (p.y - (minY + maxY) / 2) * scale };
  }, { hollow, q, r });
}

async function plant(page: Page, hollow: boolean, step: typeof FLOAT[number]) {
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

test('Quiet Hollow: early Nib clue, lasting float reason, zero-star Dawn dialog, keyboard close/reopen and Garden picker', async ({ page, browserName }) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  await fresh(page, 'Quiet Hollow');
  const panel = page.locator('.visitor-panel'), nib = page.locator('.visitor-entry[data-kind=axolotl]');
  await expect(nib.locator('.visitor-pref')).toHaveText(['Needs a free Pond tile to settle.', 'Earns a heart for each adjacent Pond, up to 3.']);
  expect((await page.locator('.visitor-entry').allTextContents()).join(' ')).not.toMatch(/Axolotl|Tortoise|Goat kid/i);
  await expect(page.locator('.visitor-entry').getByRole('img')).toHaveCount(0);
  for (const row of await panel.locator('h3, p').all()) await expect(row).toBeInViewport({ ratio: 1 });
  await evidence(page, 'hollow-night1-cards');
  await page.getByRole('button', { name: 'Skip animations: off' }).click();

  await plant(page, true, FLOAT[0]);
  await expect(panel).not.toContainText('left because'); // planted, not yet Nightfall
  await page.getByRole('button', { name: 'Nightfall' }).click();
  await expect(panel.getByText(NIB_LEFT)).toBeInViewport({ ratio: 1 });
  await expect(panel.locator('.plan-clue')).toContainText('Visitors keep their chosen spots.');
  await expect(panel.locator('.plan-clue')).not.toContainText('Nib');
  const water = page.locator('[data-pod-id=still-water]');
  await expect(water.locator('.pod-name small')).toHaveText('Helps Ripple');
  await expect(water).toHaveAccessibleName(/^Pod 1: pond and pond\. Helps Ripple\.$/);
  await water.click();
  await page.mouse.move(...Object.values(await pointAt(page, true, 1, -2)) as [number, number]);
  await expect(panel).toContainText('If you plant here');
  await expect(panel.getByText(NIB_LEFT)).toBeInViewport({ ratio: 1 });
  await page.locator('.how-to-play summary').click();
  await expect(panel.getByText(NIB_LEFT)).toBeInViewport({ ratio: 1 });
  await page.locator('.how-to-play summary').click();
  await plant(page, true, FLOAT[1]);
  await expect(panel).toContainText(NIB_LEFT);
  await page.getByRole('button', { name: 'Nightfall' }).click();
  await expect(panel).toContainText(NIB_LEFT);
  await plant(page, true, FLOAT[2]);
  await page.getByRole('button', { name: 'Nightfall' }).click();
  for (const step of FLOAT.slice(3)) {
    await plant(page, true, step);
    await page.getByRole('button', { name: 'Nightfall' }).click();
  }
  const dialog = page.getByRole('dialog', { name: 'Dawn in Quiet Hollow' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription('0 of 3 stars · Total 2');
  await expect(dialog).toContainText('Score 2 = 1 heart + 1 for your biggest moss patch.');
  await expect(dialog).toContainText('Full Moon: not earned');
  await expect(dialog).toContainText(NIB_LEFT);
  await expect(dialog.getByRole('button')).toHaveText(['Restart', 'Garden picker', 'Close']);
  await expect(dialog.getByRole('button', { name: 'Garden picker' })).toBeFocused();
  for (const button of await dialog.getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 });
  await evidence(page, 'hollow-dawn-zero-stars');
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
  await expect(page.locator('.game-hud')).toContainText('Stars: 0 of 3');
  await expect(panel).toContainText(NIB_LEFT);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(results).toBeFocused();
  await page.locator('.how-to-play summary').click();
  await expect(page.getByRole('dialog')).toHaveCount(0); // shown automatically once per run
  await results.click();
  await dialog.getByRole('button', { name: 'Garden picker' }).click();
  await expect(page.locator('.start-screen')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tutorial' })).toBeFocused();
  for (const [selector, count] of [['.play-composition', 0], ['dialog', 0], ['canvas', 1], ['.start-screen', 1]] as const) await expect(page.locator(selector)).toHaveCount(count);
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  await fresh(page, 'Quiet Hollow');
  await expect(page.locator('.plan-clue')).toContainText('Nib and Ripple');
  expect(errors).toEqual([]);
});

test('tutorial: Nib clue, real 0-heart settle, one card chip through rotation and locking, Next Level', async ({ page, browserName }) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await fresh(page, 'Tutorial');
  const panel = page.locator('.visitor-panel'), badges = page.locator('.drift-tray .chime-key');
  await expect(page.locator('.visitor-entry h3')).toHaveText(['Pip · Night 1 · Tonight', 'Nib · Night 2']);
  await expect(page.locator('.visitor-entry[data-kind=axolotl]')).toContainText('Needs a free Pond tile to settle.');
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
