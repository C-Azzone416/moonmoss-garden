import { test, expect, type Page } from '@playwright/test';
import { pointAt } from './board-point';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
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
  await expect(page.locator('.night-counter')).toHaveText('Night 1 of 3');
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

test('tutorial: Nib clue, real 0-heart settle, one card chip through rotation and locking, Garden picker', async ({ page, browserName }) => {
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
  await expect(dialog.getByRole('button')).toHaveText(['Restart', 'Garden picker', 'Close']);
  await expect(dialog.getByRole('button', { name: 'Garden picker' })).toBeFocused();
  await evidence(page, 'tutorial-dawn');
  // Every Tab step cycles Restart, Garden picker, Close; plain Tab in both engines, Option+Tab too in WebKit.
  for (const key of browserName === 'webkit' ? ['Tab', 'Alt+Tab'] : ['Tab']) {
    for (const [press, expected] of [[key, 'Close'], [key, 'Restart'], [key, 'Garden picker'], [key, 'Close'], [`Shift+${key}`, 'Garden picker'], [`Shift+${key}`, 'Restart'], [`Shift+${key}`, 'Close'], [`Shift+${key}`, 'Garden picker']]) {
      await page.keyboard.press(press);
      await expect(dialog.getByRole('button', { name: expected, exact: true })).toBeFocused();
    }
  }
  await page.keyboard.press('Enter');
  await expect(page.locator('.start-screen')).toBeVisible();
  expect(errors).toEqual([]);
});
