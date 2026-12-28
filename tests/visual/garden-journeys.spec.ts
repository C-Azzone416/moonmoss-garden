import { expect, test } from '@playwright/test';
import { generateGarden } from '../../src/content/certified-garden';
import { nameGardenVisitors } from '../../src/game/garden-choice';
import { heartsText } from '../../src/game/heart-reasons';
import { heartsFor, preview, legalPlacements } from '../../src/rules';
import { pointAt } from './board-point';
import { keyPlan, routeFor, sparseRoute } from './garden-oracle';
import { enlargeText, openGarden, pinSeeds, readSeed, sizeButton } from './garden-open';
import { expectHomes, finishNight, homeRadio, keyboardHomeAndNightfall, pickerNightfall, plantOffered, replayRoute, traversalKey } from './garden-route';

for (const [size, cells, count] of [['small', 11, 4], ['medium', 16, 6], ['large', 21, 8]] as const) {
  test(`${size}: ${cells} cells / ${count} visitors through Dawn, replay, fresh game and picker start`, async ({ page }, info) => {
    test.setTimeout(180_000);
    await openGarden(page, size);
    const route = routeFor(size, 17), content = nameGardenVisitors(generateGarden(size, 17).island);
    const offers = async () => page.locator('.pod-card').evaluateAll(cards => cards.map(c => c.getAttribute('data-pod-id')));
    const opening = await offers();
    expect(await readSeed(page)).toBe(17);
    await expect(page.locator('body')).toHaveCSS('background-image', /rgb\(156, 155, 200\)/);
    for (const [i, step] of route.steps.entries()) {
      await expect(page.locator('body')).toHaveAttribute('data-hollow-sky', i === 0 ? 'dusk' : i === count - 1 ? 'late-night' : 'moonlight');
      await expect(page.locator('.night-counter')).toContainText(`Night ${i + 1} of ${count}`);
      await expect(page.locator('.visitor-entry')).toHaveCount(1);
      expect(await offers()).toEqual(route.nights[i].before.drift.pods.map(p => p.id));
      await expect(page.locator('.visitor-entry h3').first()).toContainText(content.visitors[i].name!);
      const before = route.nights[i].before;
      if (i === count - 1) {
        const pod = before.drift.pods[step.slot!], projected = preview(before, step.slot!, { pod, anchor: step.anchor!, direction: step.direction! }).dawn!;
        await page.locator('.pod-card').nth(step.slot!).click();
        for (let turn = 0; turn < step.direction!; turn++) await page.keyboard.press('r');
        const p = await pointAt(page, step.anchor!.q, step.anchor!.r);
        await page.mouse.move(p.x, p.y);
        await expect(page.locator('.visitor-panel')).toContainText(`Projected Dawn total ${projected.total} · ${projected.stars} stars · Full Moon +${projected.fullMoon}`);
        await page.screenshot({ path: info.outputPath(`${size}-dawn-preview.png`) });
      }
      await plantOffered(page, step);
      await expectHomes(page, route.nights[i].homes);
      await expect(pickerNightfall(page)).toBeDisabled();
      expect(await offers()).toEqual(route.nights[i].planted.drift.pods.map(p => p.id));
      await expect(page.locator('.visitor-entry h3')).toContainText(content.visitors[i].name!);
      if (i === 0) {
        const home = route.nights[i].homes.at(-1)!;
        const point = await pointAt(page, home.q, home.r);
        await page.mouse.click(point.x, point.y);
        await expect(homeRadio(page, home)).toBeChecked();
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await expect(page.locator('.home-picker')).toBeHidden();
        // Choosing another slot and undoing it must preserve the exact replacement draw.
        const other = before.drift.pods.flatMap((p, slot) => slot === step.slot ? [] : legalPlacements(before.board, p).slice(0, 1).map(p => ({ slot, anchor: p.anchor, direction: p.direction })))[0];
        expect(other).toBeTruthy();
        await plantOffered(page, other);
        expect((await offers())[2]).toBe(content.pods[3].id);
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        expect(await offers()).toEqual(opening);
        await plantOffered(page, step);
        await expectHomes(page, route.nights[i].homes);
      }
      if (i === count - 1) {
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await expect(page.locator('.home-picker')).toBeHidden();
        await page.locator('.pod-card').nth(step.slot!).click();
        for (let turn = 0; turn < step.direction!; turn++) await page.keyboard.press('r');
        const p = await pointAt(page, step.anchor!.q, step.anchor!.r);
        await page.mouse.move(p.x, p.y);
        const pod = before.drift.pods[step.slot!], projected = preview(before, step.slot!, { pod, anchor: step.anchor!, direction: step.direction! }).dawn!;
        await expect(page.locator('.visitor-panel')).toContainText(`Projected Dawn total ${projected.total} · ${projected.stars} stars`);
        await plantOffered(page, step);
      }
      await finishNight(page, step);
    }
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAccessibleDescription(`${route.score.stars} of 3 stars · Total ${route.score.total}`);
    await expect(page.locator('body')).toHaveAttribute('data-hollow-sky', 'dawn');
    await expect(page.locator('body')).toHaveCSS('background-image', /radial-gradient/);
    await page.screenshot({ path: info.outputPath(`${size}-dawn.png`) });
    await page.keyboard.press('Escape');
    const last = route.final.residents.at(-1)!;
    const point = await pointAt(page, last.hex.q, last.hex.r);
    await page.mouse.click(point.x, point.y);
    const panel = page.getByRole('region', { name: 'Settled visitor' });
    await expect(panel.locator('h2')).toHaveText(`${content.visitors.at(-1)!.name} · ${heartsText(heartsFor(last, route.final.board, route.final.residents))}`);
    await expect(panel).toContainText('Hearts are final at Dawn.');
    await panel.getByRole('button', { name: 'Close visitor details' }).click();
    await expect(page.locator('.resident-token').last()).toBeFocused();
    await page.getByRole('button', { name: 'Dawn results' }).click();
    await dialog.getByRole('button', { name: 'Same garden', exact: true }).click();
    await expect(page.locator('.resident-token, .resident-mark')).toHaveCount(0);
    await expect(page.locator('body')).toHaveAttribute('data-hollow-sky', 'dusk');
    expect(await readSeed(page)).toBe(17);
    expect(await offers()).toEqual(opening);
    await page.getByRole('button', { name: 'Skip animations: off' }).click();
    await replayRoute(page, route.steps, async i => {
      if (i + 1 < count) await expect(page.locator('.visitor-entry h3').first()).toContainText(content.visitors[i + 1].name!);
      if (i + 1 < count) expect(await offers()).toEqual(route.nights[i + 1].before.drift.pods.map(p => p.id));
    });
    await expect(dialog).toHaveAccessibleDescription(`${route.score.stars} of 3 stars · Total ${route.score.total}`);
    await dialog.getByRole('button', { name: 'New garden', exact: true }).click();
    expect(await readSeed(page)).toBe(18);
    expect(await offers()).toEqual(generateGarden(size, 18).island.pods.slice(0, 3).map(p => p.id));
    await page.getByRole('button', { name: 'Skip animations: off' }).click();
    await replayRoute(page, routeFor(size, 18).steps);
    await dialog.getByRole('button', { name: 'Garden picker', exact: true }).click();
    await page.getByRole('button', { name: sizeButton[size], exact: true }).click();
    expect(await readSeed(page)).toBe(19);
    await expect(page.locator('.pod-card').first()).toBeFocused();
  });
}

test('native keyboard aim, home selection, focus, and help use the generated garden', async ({ page, browserName }) => {
  await openGarden(page, 'small');
  const plan = keyPlan('small', 17, 'homes')!;
  await page.locator('.pod-card').nth(plan.slot).press('Enter');
  await expect(page.locator('canvas')).toBeFocused();
  for (const key of plan.keys) await page.keyboard.press(key);
  await expect(page.locator('.drift-status')).toContainText('This pod fits');
  await page.keyboard.press('Enter');
  await expectHomes(page, plan.homes);
  await expect(page.locator('.home-picker input').first()).toBeFocused();
  await keyboardHomeAndNightfall(page, { home: plan.homes.at(-1) }, traversalKey(browserName));
  await expect(page.locator('.pod-card:enabled').first()).toBeFocused();
  await page.locator('.how-to-play summary').click();
  for (const species of ['Roly-poly', 'Axolotl', 'Goat kid', 'Tortoise']) await expect(page.locator('.how-to-play')).toContainText(species);
  await expect(page.locator('.how-to-play .critter-icon[role=img]')).toHaveCount(0);
});

test('a keyboard plant without a home focuses Nightfall and returns to the next offer', async ({ page }) => {
  await openGarden(page, 'medium');
  const plan = keyPlan('medium', 17, 'float')!;
  await page.locator('.pod-card').nth(plan.slot).press('Enter');
  for (const key of plan.keys) await page.keyboard.press(key);
  await expect(page.locator('canvas')).toBeFocused();
  await page.keyboard.press('Enter');
  await expectHomes(page, []);
  await expect(pickerNightfall(page)).toBeFocused();
  await expect(pickerNightfall(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.locator('.night-counter')).toHaveText('Night 2 of 6');
  await expect(page.locator('.visitor-panel')).toContainText('left because');
  await expect(page.locator('.pod-card:enabled').first()).toBeFocused();
});

test('sparse real play exercises floats and no-fit without changing shipped rules', async ({ page }) => {
  test.slow();
  const route = sparseRoute('large', 17);
  expect(route.steps.some(s => s.slot === null)).toBe(true);
  expect(route.steps.some(s => !s.home)).toBe(true);
  await openGarden(page, 'large');
  const { visitors } = nameGardenVisitors(generateGarden('large', 17).island);
  const departures: string[] = [];
  for (const [i, step] of route.steps.entries()) {
    if (step.slot !== null) await plantOffered(page, step);
    else await expect(page.locator('.drift-status')).toContainText('No pod fits tonight.');
    if (!step.home) {
      await expect(page.locator('.home-picker input')).toHaveCount(0);
      departures.push(`${visitors[i].name} left because`);
    }
    await finishNight(page, step);
    for (const note of departures) await expect(page.locator('.visitor-panel')).toContainText(note);
  }
  for (const note of departures) await expect(page.getByRole('dialog')).toContainText(note);
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(`${route.score.stars} of 3 stars · Total ${route.score.total}`);
});

test('unmocked start exposes a fresh seed and matching generated opening', async ({ page }) => {
  await openGarden(page, 'small', false);
  const seed = await readSeed(page), content = generateGarden('small', seed);
  expect(await page.locator('.pod-card').evaluateAll(cards => cards.map(c => c.getAttribute('data-pod-id')))).toEqual(content.island.pods.slice(0, 3).map(p => p.id));
});

test('enlarged text keeps placement guidance in the tray', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openGarden(page, 'medium');
  await enlargeText(page);
  const status = page.locator('.drift-status'), board = await page.locator('.board-slot').boundingBox();
  await expect(status).toBeInViewport({ ratio: 1 });
  const step = routeFor('medium', 17).steps[0];
  await page.locator('.pod-card').nth(step.slot!).click();
  for (let i = 0; i < step.direction!; i++) await page.keyboard.press('r');
  const p = await pointAt(page, step.anchor!.q, step.anchor!.r);
  await page.mouse.move(p.x, p.y);
  await expect(status).toContainText('This pod fits');
  await expect(status).toBeInViewport({ ratio: 1 });
  expect(await page.locator('.board-slot').boundingBox()).toEqual(board);
  await page.screenshot({ path: info.outputPath('large-text-preview.png') });
});

test('long pod names can wrap under the art in compact windows', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await pinSeeds(page, [11]);
  await openGarden(page, 'medium', false);
  await page.addStyleTag({ content: 'button, small { font-size: 24px !important }' });
  const detail = page.locator('[data-pod-id=chiming-flowers] .pod-name small');
  await expect(detail).toContainText('Moonflower');
  expect(await detail.evaluate(el => {
    const b = el.closest('button')!.getBoundingClientRect(), r = el.getBoundingClientRect();
    return el.scrollWidth <= el.clientWidth && r.left >= b.left && r.right <= b.right;
  })).toBe(true);
});

for (const viewport of [{ width: 640, height: 360 }, { width: 1025, height: 641 }, { width: 1280, height: 720 }, { width: 1366, height: 657 }, { width: 1440, height: 900 }, { width: 1920, height: 960 }, { width: 2722, height: 1534 }]) {
  test(`generated bends, rotations and Dawn stay usable at ${viewport.width}x${viewport.height}`, async ({ page, browserName }, info) => {
    // CI Chromium needed the full 90s to capture the last frame at 2722×1534.
    if (browserName === 'chromium' && viewport.width === 2722) test.setTimeout(180_000);
    else test.slow();
    await page.setViewportSize(viewport);
    await openGarden(page, 'medium');
    const board = await page.locator('.board-slot').boundingBox();
    if (viewport.width === 640) await expect(page.locator('.play-panels')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    const stableLayout = async () => {
      expect(await page.locator('.board-slot').boundingBox()).toEqual(board);
      if (viewport.width > 1024) await expect.poll(() => page.locator('.first-run-shell').evaluate(shell =>
        shell.getBoundingClientRect().bottom - shell.querySelector('.legend')!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(4);
    };
    await stableLayout(); // initial
    const route = routeFor('medium', 17);
    const index = route.nights.findIndex(n => n.before.drift.pods.some(p => p.extension?.turn === 1));
    expect(index).toBeGreaterThanOrEqual(0);
    await replayRoute(page, route.steps.slice(0, index), undefined, 6);
    const before = route.nights[index].before, slot = before.drift.pods.findIndex(p => p.extension?.turn === 1), pod = before.drift.pods[slot];
    const anchor = legalPlacements(before.board, pod)[0].anchor;
    await page.locator('.pod-card').nth(slot).press('Enter');
    const point = await pointAt(page, anchor.q, anchor.r);
    await page.mouse.move(point.x, point.y);
    const directions = ['east', 'northeast', 'northwest', 'west', 'southwest', 'southeast'];
    for (const [direction, name] of directions.entries()) {
      if (direction) await page.keyboard.press('r');
      await page.mouse.move(point.x, point.y);
      await expect(page.locator('canvas')).toHaveAccessibleDescription(new RegExp(`Facing ${name}`));
      const fits = legalPlacements(before.board, pod).some(p => p.anchor.q === anchor.q && p.anchor.r === anchor.r && p.direction === direction);
      if (fits) {
        await expect(page.locator('.drift-status')).toContainText('This pod fits');
        const forecast = preview(before, slot, { pod, anchor, direction: direction as 0 | 1 | 2 | 3 | 4 | 5 });
        await expect(page.locator('.visitor-panel')).toContainText(forecast.visitor.status === 'settled' ? /would settle at .+ with \d hearts?/ : /would float away with 0 hearts/);
      } else {
        await expect(page.locator('.drift-status')).not.toContainText('This pod fits');
        await expect(page.locator('.visitor-panel')).not.toContainText(/would settle|would float|Projected Dawn total/);
      }
    }
    await page.mouse.move(5, viewport.height / 2);
    await expect(page.locator('.drift-status')).toContainText(/must stay on the island/);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('canvas')).toBeFocused();
    await expect(page.locator('.drift-tray')).toHaveAttribute('data-selected', String(slot));
    await stableLayout(); // selected
    await page.screenshot({ path: info.outputPath('bend-keyboard-recovery.png') });
    await plantOffered(page, route.steps[index]);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await stableLayout(); // Undo
    for (const step of route.steps.slice(index)) { await plantOffered(page, step); await finishNight(page, step); }
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAccessibleDescription(`${route.score.stars} of 3 stars · Total ${route.score.total}`);
    for (const action of await dialog.getByRole('button').all()) await expect(action).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByRole('button', { name: 'New garden', exact: true })).toBeFocused();
    await page.keyboard.press(traversalKey(browserName));
    await expect(dialog.getByRole('button', { name: 'Garden picker', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Dawn results', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await stableLayout(); // Dawn
    await page.screenshot({ path: info.outputPath('desktop-scale-dawn.png') });
  });
}
