import { test, expect, type Page } from '@playwright/test';
import { QUIET_HOLLOW_DEALS } from '../../src/content/quiet-hollow-deals';
import { newGame } from '../../src/rules/game';
import { CERTIFICATES } from '../data/quiet-hollow-deals';
import { pointAt } from './board-point';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const small = { width: 1280, height: 720 }, wide = { width: 2722, height: 1534 };
const captured = new Set<string>();
const l1 = [{ id: 'moss-bank', q: 0, r: -2, d: 5 }, { id: 'still-water', q: 1, r: -2, d: 0 }, { id: 'chiming-flowers', q: -1, r: -1, d: 4 }];
const l2 = [{ id: 'still-water', q: 0, r: -2, d: 5 }, { id: 'moss-bank', q: 1, r: -2, d: 0 }, { id: 'chiming-flowers', q: -2, r: 1, d: 0 }, { id: 'moss-bank-pocket', q: 2, r: -1, d: 4 }, { id: 'still-water-ripple', q: -1, r: -1, d: 5 }];

async function fresh(page: Page, hollow: boolean) {
  for (const selector of ['.play-composition', '.first-run-shell', '.drift-tray', '.visitor-panel', '.game-hud', 'canvas']) await expect(page.locator(selector)).toHaveCount(1);
  await expect(page.locator('.first-run-shell h1')).toHaveText(hollow ? 'Quiet Hollow' : 'Tutorial');
  await expect(page.locator('.night-counter')).toHaveText(`Night 1 of ${hollow ? 5 : 3}`);
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-selected', 'none');
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'false');
  await expect(page.locator('.game-hud').getByText('Hearts: 0', { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Skip animations: off' })).toBeVisible();
  await expect(page.locator('.how-to-play')).not.toHaveAttribute('open', '');
  await expect(page.locator('.visitor-panel')).not.toContainText(/settled with|would settle|Pod planted/);
  await expect(page.locator('canvas')).not.toHaveAttribute('tabindex');
  if (hollow) {
    await expect(page.locator('.drift-tray')).toHaveAttribute('data-offers', JSON.stringify(['still-water', 'moss-bank', 'stone-bank']));
    await expect(page.locator('.visitor-entry h3')).toHaveText(['Nib · Night 1 · Tonight']);
    await expect(page.locator('.upcoming-visitor')).toHaveText(['Pebble · Night 2 · space and quiet', 'Ringo · Night 3 · wind chimes', 'Pip · Night 4 · moss patch', 'Ripple · Night 5 · ponds']);
    await expect(page.getByText('Offered night 2: pond + moss · Offered night 3: moonflower with wind chime + moonflower', { exact: true })).toBeVisible();
    await expect(page.locator('.plan-clue')).toHaveText('Visitors keep their chosen spots. Keep ponds together for Nib and Ripple. Give Pebble a quiet pocket away from neighbours and chimes.');
    await expect(page.locator('[data-pod-id=moss-bank]')).toContainText('Helps Pip, Pebble');
    await expect(page.locator('[data-pod-id=still-water]')).toContainText('Helps Nib, Ripple');
    for (const entry of await page.locator('.visitor-entry, .plan-clue').all()) await expect(entry).toBeInViewport({ ratio: 1 });
  }
  if (hollow) await evidence(page, 'night1-lineup');
  for (const box of await page.locator('.first-run-shell, .board-slot, .drift-tray').all()) await expect(box).toBeInViewport({ ratio: 1 });
  expect(await page.locator('.first-run-shell, .drift-tray').evaluateAll(els => els.every(el => el.scrollHeight <= el.clientHeight))).toBe(true);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.pod-card').first()).toBeFocused();
  // One R press is one rotation after every mount, including Restart.
  await page.locator('.pod-card').first().click();
  await page.keyboard.press('r');
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-direction', '1');
}

async function evidence(page: Page, label: string) {
  const key = `${test.info().project.name}-${page.viewportSize()!.width}-${label}`;
  if (!env.QUIET_HOLLOW_EVIDENCE || captured.has(key)) return;
  captured.add(key);
  const geometry = await page.evaluate(() => [...document.querySelectorAll('.first-run-shell, .board-slot, .drift-tray, .play-panels, .visitor-panel p, .visitor-entry h3, .game-hud > p, .game-hud button')]
    .filter(el => el.getBoundingClientRect().height).map(el => {
      const r = el.getBoundingClientRect();
      return { selector: el.className || el.tagName, text: el.textContent, x: r.x, y: r.y, width: r.width, height: r.height, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
    }));
  await test.info().attach(`${label}-geometry`, { body: JSON.stringify(geometry, null, 2), contentType: 'application/json' });
  await page.screenshot({ path: `${env.QUIET_HOLLOW_EVIDENCE}/${test.info().project.name}-${page.viewportSize()!.width}-${label}.png` });
}

// Original, seed 3. A different legal choice must not advance the lineup or
// consume an offer until the player accepts it at Nightfall.
async function undoDetour(page: Page, night: 1 | 3) {
  const tray = page.locator('.drift-tray'), panel = page.locator('.visitor-panel');
  const forecast = panel.locator('.offer-forecast');
  const offers = await tray.getAttribute('data-offers'), before = await forecast.innerText();
  const heading = night === 1 ? 'Nib' : 'Ringo';
  const [id, q, r, d] = night === 1 ? ['stone-bank', 0, -2, 5] as const : ['chiming-flowers', 2, -1, 4] as const;
  await page.locator(`[data-pod-id="${id}"]`).click();
  for (let i = 0; i < d; i++) await page.keyboard.press('r');
  const at = await pointAt(page, true, q, r);
  await page.mouse.move(at.x, at.y);
  await expect(panel).toContainText(night === 1 ? 'Nib would float away' : 'Pebble: 3 → 2 hearts (−1)');
  await page.mouse.click(at.x, at.y);
  await expect(tray).toHaveAttribute('data-locked', 'true');
  await expect(forecast).toHaveText(before);
  await expect(panel.locator('h3')).toContainText(heading);
  await expect(panel).not.toContainText('Nib floated away');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(tray).toHaveAttribute('data-locked', 'false');
  await expect(tray).toHaveAttribute('data-offers', offers!);
  await expect(forecast).toHaveText(before);
  await expect(panel.locator('h3')).toContainText(heading);
  await expect(page.locator('.game-hud')).toContainText(night === 1 ? 'Hearts: 0' : 'Hearts: 4');
}

async function play(page: Page, hollow: boolean) {
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  for (const [i, step] of (hollow ? l2 : l1).entries()) {
    await expect(page.locator('.night-counter')).toHaveText(`Night ${i + 1} of ${hollow ? l2.length : l1.length}`);
    if (hollow && page.viewportSize()!.width === small.width && (i === 0 || i === 2)) {
      await undoDetour(page, i === 0 ? 1 : 3);
    }
    await page.locator(`[data-pod-id="${step.id}"]`).click();
    for (let j = 0; j < step.d; j++) await page.keyboard.press('r');
    const point = await pointAt(page, hollow, step.q, step.r);
    await page.mouse.move(point.x, point.y);
    await expect(page.locator('.drift-status')).toContainText('This pod fits');
    const panel = page.locator('.visitor-panel');
    await expect(panel).toContainText(new RegExp(`would settle at (?:the mooring|row [1-5], spot [1-5]) with ${hollow ? [1, 3, 1, 2, 3][i] : 1} heart`));
    if (hollow && i === 1) await expect(panel).toContainText('Pebble would settle at row 1, spot 3 with 3 hearts');
    await Promise.all((await panel.locator('p, h3').all()).map(row => expect(row).toBeInViewport({ ratio: 1 })));
    await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport({ ratio: 1 });
    if (hollow) {
      await expect(panel).toContainText('Garden hearts:');
      await expect(panel).toContainText('Biggest moss patch:');
      if (i === 4) await expect(panel).toContainText('Nib: 1 → 3 hearts (+2).');
      if (i === 2) await expect(panel).toContainText('Pebble: 3 hearts (no change).');
      // All live rows and Hearts also fit with the exact rules disclosure open.
      const slot = await page.locator('.board-slot').boundingBox();
      await page.locator('.how-to-play summary').click();
      expect(await page.locator('.board-slot').boundingBox()).toEqual(slot);
      await page.mouse.move(point.x, point.y);
      await expect(panel).toContainText('If you plant here, after tonight:');
      await expect(panel).toContainText('Garden hearts:');
      await expect(panel).toContainText('Biggest moss patch:');
      if (i === 4) await expect(panel).toContainText('Nib: 1 → 3 hearts (+2).');
      if (i === 2) {
        await expect(panel).toContainText('Pebble: 3 hearts (no change).');
        await expect(page.locator('[data-pod-id=chiming-flowers]')).toHaveAttribute('aria-label', /Ringo likes chimes · Pebble needs quiet/);
        expect(await page.locator('.pod-card').evaluateAll(els => els.every(el => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth))).toBe(true);
      }
      await expect(page.locator('.score-explanation')).toContainText('Stars at 10 / 15 / 19');
      await Promise.all((await panel.locator('p, h3').all()).map(row => expect(row).toBeInViewport({ ratio: 1 })));
      await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport({ ratio: 1 });
      await evidence(page, `night${i + 1}-preview`);
      await page.locator('.how-to-play summary').click();
      await page.mouse.move(point.x, point.y);
    }
    await page.mouse.click(point.x, point.y);
    await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
    await page.getByRole('button', { name: 'Nightfall', exact: true }).click();
    if (hollow) {
      if (i === 0) await expect(panel).toContainText('Nib settled with 1 heart');
      if (i < 3) await expect(panel.locator('.offer-forecast')).toHaveText(new RegExp(`^Offered night ${i + 3}:`));
      else await expect(panel.locator('.offer-forecast')).toHaveCount(0);
    }
  }
  await expect(page.locator('.night-counter')).toHaveText(`Night ${hollow ? l2.length : l1.length} of ${hollow ? l2.length : l1.length} · Dawn`);
  const sentence = hollow ? 'Score 20 = 12 hearts + 4 for your biggest moss patch + 4 Full Moon bonus.' : 'Score 9 = 3 hearts + 2 for your biggest moss patch + 4 Full Moon bonus.';
  await expect(page.locator('.game-hud').getByText(sentence, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Stars: 3 of 3', { exact: true })).toBeInViewport({ ratio: 1 });
  // Every Dawn, including after Restart, opens its results once, with exactly the clean actions.
  const dialog = page.getByRole('dialog', { name: `Dawn in ${hollow ? 'Quiet Hollow' : 'Tutorial'}` });
  await expect(dialog).toHaveAccessibleDescription(hollow ? '3 of 3 stars · Total 20' : '3 of 3 stars · Total 9');
  await expect(dialog.getByText(sentence, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole('button')).toHaveText(['Restart', hollow ? 'Garden picker' : 'Next Level', 'Close']);
  if (hollow) await evidence(page, 'dawn');
}

test('Start → Tutorial Dawn → Next Level → Quiet Hollow Dawn → Restart score at 1280', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize(small); await page.goto('/'); await evidence(page, 'start');
  await page.getByRole('button', { name: 'Tutorial', exact: true }).click();
  await fresh(page, false); await play(page, false);
  await page.getByRole('button', { name: 'Next Level', exact: true }).click();
  await fresh(page, true); await play(page, true);
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await fresh(page, true);
  expect(errors).toEqual([]);
});

test('direct Quiet Hollow entry has no gate or saved progress at 1280', async ({ page }) => {
  await page.setViewportSize(small); await page.goto('/?island=quiet-hollow');
  await expect(page.locator('.start-screen')).toBeVisible();
  await page.getByRole('button', { name: 'Start Quiet Hollow', exact: true }).click();
  await fresh(page, true);
  await page.reload();
  await expect(page.locator('.start-screen')).toBeVisible();
  await expect(page.locator('.play-composition')).toHaveCount(0);
});

test('wide direct Quiet Hollow → Dawn → fresh Restart keeps clues and previews visible', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize(wide); await page.goto('/'); await evidence(page, 'start');
  await page.getByRole('button', { name: 'Start Quiet Hollow', exact: true }).click();
  await fresh(page, true); await play(page, true);
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await fresh(page, true);
  expect(errors).toEqual([]);
});


for (const deal of QUIET_HOLLOW_DEALS.filter(d => d.id !== 'original')) test(`selected ${deal.label} deal survives a complete run and Restart`, async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize(small);
  await page.goto('/');
  const select = page.getByLabel('Quiet Hollow deal');
  await expect(select).toHaveValue('original');
  await evidence(page, 'deals-picker');
  await select.selectOption(deal.id);
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  const title = page.locator('.first-run-shell h1');
  const tray = page.locator('.drift-tray');
  const panel = page.locator('.visitor-panel');
  const offers = JSON.stringify(newGame(deal.island, deal.seed).drift.pods.map(pod => pod.id));
  await expect(title).toContainText(deal.label);
  await evidence(page, `${deal.id}-night1`);
  await expect(tray).toHaveAttribute('data-offers', offers);
  await expect(page.locator('.pod-card').first()).toBeFocused();
  const openingTitle = await title.textContent();
  const openingPanel = await panel.textContent();
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  const moves = CERTIFICATES.find(certificate => certificate.id === deal.id)!.route;
  for (const [i, move] of moves.entries()) {
    await expect(page.locator('.night-counter')).toHaveText(`Night ${i + 1} of 5`);
    await page.locator(`[data-pod-id="${move.take}"]`).click();
    for (let j = 0; j < move.direction; j++) await page.keyboard.press('r');
    const point = await pointAt(page, true, move.anchor.q, move.anchor.r);
    await page.mouse.move(point.x, point.y);
    await expect(page.locator('.drift-status')).toContainText('This pod fits');
    await page.mouse.click(point.x, point.y);
    await expect(tray).toHaveAttribute('data-locked', 'true');
    await page.getByRole('button', { name: 'Nightfall', exact: true }).click();
  }
  const dialog = page.getByRole('dialog', { name: 'Dawn in Quiet Hollow' });
  await expect(dialog).toHaveAccessibleDescription('3 of 3 stars · Total 19');
  await dialog.getByRole('button', { name: 'Restart' }).click();
  await expect(title).toHaveText(openingTitle!);
  await expect(tray).toHaveAttribute('data-offers', offers);
  await expect(panel).toHaveText(openingPanel!);
  await expect(page.locator('.night-counter')).toHaveText('Night 1 of 5');
  await expect(tray).toHaveAttribute('data-selected', 'none');
  await expect(tray).toHaveAttribute('data-locked', 'false');
  await expect(page.locator('.game-hud').getByText('Hearts: 0', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.pod-card').first()).toBeFocused();
});
