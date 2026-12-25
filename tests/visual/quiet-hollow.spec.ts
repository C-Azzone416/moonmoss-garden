import { test, expect, type Page } from '@playwright/test';
import { fillReadout } from '../../src/game/fill-progress';
import { CRITTERS, legalPlacements, preview as rulesPreview } from '../../src/rules';
import { CHOOSE_PLAN_NOTE_COPY } from './v7-copy';
import { pointAt } from './board-point';
import { deal, previewHeading, routeFor, scoreSentence, start, type DealId } from './v7-oracle';
import { driveNight, expectHomes, finishNight, plantOffered } from './v7-route';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const small = { width: 1280, height: 720 }, wide = { width: 2722, height: 1534 };
const captured = new Set<string>();
const l1 = [{ id: 'moss-bank', q: 0, r: -2, d: 5 }, { id: 'still-water', q: 1, r: -2, d: 0 }, { id: 'chiming-flowers', q: -1, r: -1, d: 4 }];

const nameOf = (v: { kind: keyof typeof CRITTERS; name?: string }) => v.name ?? CRITTERS[v.kind].nickname;

/** Fresh mount. Quiet Hollow expectations come from the live deal's rules state, not from copied literals. */
async function fresh(page: Page, hollow: boolean, id: DealId = 'original') {
  for (const selector of ['.play-composition', '.first-run-shell', '.drift-tray', '.visitor-panel', '.game-hud', 'canvas']) await expect(page.locator(selector)).toHaveCount(1);
  await expect(page.locator('.first-run-shell h1')).toContainText(hollow ? 'Quiet Hollow' : 'Tutorial');
  await expect(page.locator('.night-counter')).toHaveText(`Night 1 of ${hollow ? 5 : 3}`);
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-selected', 'none');
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'false');
  await expect(page.locator('.game-hud').getByText('Hearts: 0', { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Skip animations: off' })).toBeVisible();
  await expect(page.locator('.how-to-play')).not.toHaveAttribute('open', '');
  await expect(page.locator('.visitor-panel')).not.toContainText(/settled with|would settle|Pod planted/);
  await expect(page.locator('canvas')).not.toHaveAttribute('tabindex');
  if (hollow) {
    const g = start(id), visitors = deal(id).island.visitors;
    await expect(page.locator('.drift-tray')).toHaveAttribute('data-offers', JSON.stringify(g.drift.pods.map(p => p.id)));
    await expect(page.locator('.visitor-entry h3')).toHaveText([`${nameOf(visitors[0])} · Night 1 · Tonight`]);
    await expect(page.locator('.upcoming-visitor')).toHaveText(visitors.slice(1).map((v, i) => `${nameOf(v)} · Night ${i + 2}`));
    await expect(page.locator('.offer-forecast')).toHaveText(/^Offered night 2: .+ · Offered night 3: /);
    await expect(page.locator('.plan-clue')).toHaveText(CHOOSE_PLAN_NOTE_COPY);
    await expect(page.locator('.fill-readout')).toHaveText(fillReadout(g)!) // the mooring is already planted: the rules, not a literal, say how many;
    for (const entry of await page.locator('.visitor-entry, .plan-clue').all()) await expect(entry).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.home-picker')).toBeHidden(); // nothing to choose before the first plant
    await evidence(page, 'night1-lineup');
  }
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

// A different legal choice must not advance the lineup or consume an offer until the player accepts it at Nightfall.
async function undoDetour(page: Page, id: DealId, night: number) {
  const route = routeFor(id), before = route.nights[night].before;
  const tray = page.locator('.drift-tray'), panel = page.locator('.visitor-panel');
  const forecast = panel.locator('.offer-forecast');
  const offers = await tray.getAttribute('data-offers'), previous = await forecast.innerText();
  const heading = nameOf(deal(id).island.visitors[night]);
  // Any offered pod other than the route's, at its first legal placement (derived, never copied).
  const pod = before.drift.pods.find(p => p.id !== route.steps[night].take && legalPlacements(before.board, p).length)!;
  const placement = legalPlacements(before.board, pod)[0];
  await plantOffered(page, { take: pod.id, anchor: placement.anchor, direction: placement.direction });
  await expect(tray).toHaveAttribute('data-locked', 'true');
  await expect(forecast).toHaveText(previous);
  await expect(panel.locator('h3')).toContainText(heading);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(tray).toHaveAttribute('data-locked', 'false');
  await expect(tray).toHaveAttribute('data-offers', offers!);
  await expect(forecast).toHaveText(previous);
  await expect(panel.locator('h3')).toContainText(heading);
  await expect(page.locator('.home-picker')).toBeHidden();
}

async function playClassic(page: Page) {
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  for (const [i, step] of l1.entries()) {
    await expect(page.locator('.night-counter')).toHaveText(`Night ${i + 1} of ${l1.length}`);
    await page.locator(`[data-pod-id="${step.id}"]`).click();
    for (let j = 0; j < step.d; j++) await page.keyboard.press('r');
    const point = await pointAt(page, false, step.q, step.r);
    await page.mouse.move(point.x, point.y);
    await expect(page.locator('.drift-status')).toContainText('This pod fits');
    const panel = page.locator('.visitor-panel');
    await expect(panel).toContainText(/would settle at (?:the mooring|row [1-5], spot [1-5]) with 1 heart/);
    await Promise.all((await panel.locator('p, h3').filter({ visible: true }).all()).map(row => expect(row).toBeInViewport({ ratio: 1 })));
    await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport({ ratio: 1 });
    await page.mouse.click(point.x, point.y);
    await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
    await page.getByRole('button', { name: 'Nightfall', exact: true }).click();
  }
  await expect(page.locator('.night-counter')).toHaveText(`Night ${l1.length} of ${l1.length} · Dawn`);
  const sentence = 'Score 9 = 3 hearts + 2 for your biggest moss patch + 4 Full Moon bonus.';
  await expect(page.locator('.game-hud').getByText(sentence, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Stars: 3 of 3', { exact: true })).toBeInViewport({ ratio: 1 });
  const dialog = page.getByRole('dialog', { name: 'Dawn in Tutorial' });
  await expect(dialog).toHaveAccessibleDescription('3 of 3 stars · Total 9');
  await expect(dialog.getByText(sentence, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole('button')).toHaveText(['Restart', 'Next Level', 'Close']);
}

/** Replay the derived route through the live picker, with the preview, picker and fill contracts asserted every night. */
async function playV7(page: Page, id: DealId) {
  const route = routeFor(id);
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  const panel = page.locator('.visitor-panel');
  for (const [i, step] of route.steps.entries()) {
    await expect(page.locator('.night-counter')).toHaveText(`Night ${i + 1} of 5`);
    if (page.viewportSize()!.width === small.width && (i === 0 || i === 2)) await undoDetour(page, id, i);
    const night = route.nights[i];
    if (step.take !== null) {
      await page.locator(`[data-pod-id="${step.take}"]`).click();
      for (let j = 0; j < (step.direction ?? 0); j++) await page.keyboard.press('r');
      const point = await pointAt(page, true, step.anchor!.q, step.anchor!.r);
      await page.mouse.move(point.x, point.y);
      await expect(page.locator('.drift-status')).toContainText('This pod fits');
      await expect(panel).toContainText(previewHeading(night.before, step));
      await expect(panel).toContainText(/would (?:settle at|float away)/);
      await Promise.all((await panel.locator('p, h3').filter({ visible: true }).all()).map(row => expect(row).toBeInViewport({ ratio: 1 })));
      await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport({ ratio: 1 });
      if (i === 4) {
        const pod = night.before.drift.pods.find(p => p.id === step.take)!;
        const { dawn } = rulesPreview(night.before, night.before.drift.pods.indexOf(pod), { pod, anchor: step.anchor!, direction: step.direction! });
        await expect(panel).toContainText(`Projected Dawn total ${dawn!.total} · ${dawn!.stars} ${dawn!.stars === 1 ? 'star' : 'stars'}`);
      }
      else await expect(panel.getByText(/Dawn total/)).toHaveCount(0);
      // The exact rules disclosure fits beside every live row without moving the board.
      const slot = await page.locator('.board-slot').boundingBox();
      await page.locator('.how-to-play summary').click();
      expect(await page.locator('.board-slot').boundingBox()).toEqual(slot);
      await page.mouse.move(point.x, point.y);
      await expect(panel).toContainText(previewHeading(night.before, step));
      await Promise.all((await panel.locator('p, h3').filter({ visible: true }).all()).map(row => expect(row).toBeInViewport({ ratio: 1 })));
      await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport({ ratio: 1 });
      await evidence(page, `night${i + 1}-preview`);
      await page.locator('.how-to-play summary').click();
      await page.mouse.move(point.x, point.y);
      await page.mouse.click(point.x, point.y);
      await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
    }
    // Only the picker's own Nightfall exists in choose mode; it waits for an exact, rules-eligible home.
    await expectHomes(page, night.homes);
    await expect(page.locator('.drift-tray .nightfall')).toBeHidden();
    if (step.home) await expect(page.locator('.home-picker-nightfall')).toBeDisabled();
    await finishNight(page, step);
  }
  await expect(page.locator('.night-counter')).toHaveText('Night 5 of 5 · Dawn');
  const sentence = scoreSentence(route.score);
  await expect(page.locator('.game-hud').getByText(sentence, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.game-hud .fill-readout')).toHaveText(route.fill!);
  await expect(page.getByText(`Stars: ${route.score.stars} of 3`, { exact: true })).toBeInViewport({ ratio: 1 });
  const dialog = page.getByRole('dialog', { name: 'Dawn in Quiet Hollow' });
  await expect(dialog).toHaveAccessibleDescription(`${route.score.stars} of 3 stars · Total ${route.score.total}`);
  await expect(dialog.getByText(sentence, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(dialog).toContainText(route.fill!);
  await expect(dialog.getByRole('button')).toHaveText(['Restart', 'Garden picker', 'Close']);
  await evidence(page, 'dawn');
}

test('Start → Tutorial Dawn → Next Level → Quiet Hollow v7 Dawn → Restart at 1280', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize(small); await page.goto('/'); await evidence(page, 'start');
  await page.getByRole('button', { name: 'Tutorial', exact: true }).click();
  await fresh(page, false); await playClassic(page);
  await page.getByRole('button', { name: 'Next Level', exact: true }).click();
  await fresh(page, true); await playV7(page, 'original');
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

test('wide direct Quiet Hollow → certified Dawn → fresh Restart keeps clues and previews visible', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize(wide); await page.goto('/'); await evidence(page, 'start');
  await page.getByRole('button', { name: 'Start Quiet Hollow', exact: true }).click();
  await fresh(page, true); await playV7(page, 'original');
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  await fresh(page, true);
  expect(errors).toEqual([]);
});

for (const { id, label } of ['chime-first', 'moss-first'].map(id => deal(id as DealId))) test(`selected ${label} deal survives a complete run and Restart`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(small);
  await page.goto('/');
  const select = page.getByLabel('Quiet Hollow deal');
  await expect(select).toHaveValue('original');
  await evidence(page, 'deals-picker');
  await select.selectOption(id);
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  const title = page.locator('.first-run-shell h1'), tray = page.locator('.drift-tray'), panel = page.locator('.visitor-panel');
  await expect(title).toContainText(label);
  await evidence(page, `${id}-night1`);
  await fresh(page, true, id);
  await page.reload(); // fresh() rotated a pod; start again for a clean opening snapshot
  await page.getByLabel('Quiet Hollow deal').selectOption(id);
  await page.getByRole('button', { name: 'Start Quiet Hollow' }).click();
  const openingTitle = await title.textContent(), openingPanel = await panel.textContent();
  await playV7(page, id);
  await page.getByRole('dialog', { name: 'Dawn in Quiet Hollow' }).getByRole('button', { name: 'Restart' }).click();
  await expect(title).toHaveText(openingTitle!);
  await expect(tray).toHaveAttribute('data-offers', JSON.stringify(start(id).drift.pods.map(p => p.id)));
  await expect(panel).toHaveText(openingPanel!);
  await expect(page.locator('.night-counter')).toHaveText('Night 1 of 5');
  await expect(tray).toHaveAttribute('data-selected', 'none');
  await expect(tray).toHaveAttribute('data-locked', 'false');
  await expect(page.locator('.game-hud').getByText('Hearts: 0', { exact: true })).toBeVisible();
  await expect(page.locator('.home-picker')).toBeHidden();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.pod-card').first()).toBeFocused();
});

// Exercise the actual v7 session at compact desktop size, including both remount routes.
test('compact Quiet Hollow sky follows committed nights and resets', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/');
  await expect(page.locator('body')).not.toHaveAttribute('data-hollow-sky');
  await page.getByRole('button', { name: 'Start Quiet Hollow', exact: true }).click();
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-hollow-sky', 'dusk');
  await evidence(page, 'sky-dusk');
  await page.evaluate(() => {
    (window as any).skyWrites = 0;
    new MutationObserver(records => { (window as any).skyWrites += records.length; }).observe(document.body, { attributes: true, attributeFilter: ['data-hollow-sky'] });
  });
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  const steps = routeFor('original').steps;
  await plantOffered(page, steps[0]);
  await expect(body).toHaveAttribute('data-hollow-sky', 'dusk');
  expect(await page.evaluate(() => (window as any).skyWrites)).toBe(0);
  await finishNight(page, steps[0]);
  await expect(body).toHaveAttribute('data-hollow-sky', 'moonlight');
  await evidence(page, 'sky-moonlight');
  for (let i = 1; i < steps.length; i++) {
    await driveNight(page, steps[i]);
    await expect(body).toHaveAttribute('data-hollow-sky', i === 4 ? 'dawn' : i === 3 ? 'late-night' : 'moonlight');
  }
  await evidence(page, 'sky-dawn');
  await page.getByRole('dialog', { name: 'Dawn in Quiet Hollow' }).getByRole('button', { name: 'Restart' }).click();
  await expect(body).toHaveAttribute('data-hollow-sky', 'dusk');
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
  for (const step of steps) await driveNight(page, step);
  await expect(body).toHaveAttribute('data-hollow-sky', 'dawn');
  await page.getByRole('dialog', { name: 'Dawn in Quiet Hollow' }).getByRole('button', { name: 'Garden picker' }).click();
  await expect(body).not.toHaveAttribute('data-hollow-sky');
  await page.getByRole('button', { name: 'Tutorial', exact: true }).click();
  await expect(body).not.toHaveAttribute('data-hollow-sky');
});
