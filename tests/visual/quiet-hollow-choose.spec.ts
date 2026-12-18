import { expect, test, type Page } from '@playwright/test';
import { type Hex } from '../../src/rules';
import { pointAt } from './board-point';
import { hasRoute, keyPlan, routeFor, scoreSentence, type DealId, type KeyPlan, type RouteKind } from './v7-oracle';
import { chooseHome, expectHomes, finishNight, homePicker, replayRoute, homeRadio, keyboardHomeAndNightfall, pickerNightfall, plantOffered, traversalKey } from './v7-route';

// The live choose flow, end to end on Night 1 of the original deal: nothing is preselected, a real pointer click on
// a marked board home and the radios are one authoritative choice, and a keyboard plant hands focus to the picker.
test.use({ viewport: { width: 1280, height: 720 } });

async function open(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start Quiet Hollow', exact: true }).click();
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
}

test('picker choice round-trips between board clicks and radios, and Nightfall waits for a home', async ({ page }) => {
  const route = routeFor('original'), night = route.nights[0], step = route.steps[0];
  expect(night.homes.length, 'night 1 offers a home').toBeGreaterThan(0);
  await open(page);
  await plantOffered(page, step);
  await expectHomes(page, night.homes); // exact eligible set, nothing preselected
  await expect(pickerNightfall(page)).toBeDisabled();
  await expect(homePicker(page).locator('.home-picker-summary')).toHaveText('');
  // A real pointer click on a different marked home on the board selects its radio and explains the result.
  const other: Hex = night.homes.find(h => h.q !== step.home!.q || h.r !== step.home!.r) ?? step.home!;
  const distinct = other !== step.home;
  const p = await pointAt(page, true, other.q, other.r);
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y);
  await expect(homeRadio(page, other)).toBeChecked();
  await expect(homePicker(page).locator('.home-picker-summary')).toContainText('would settle at');
  await expect(pickerNightfall(page)).toBeEnabled();
  // Selecting the certified home through its radio moves the one choice; the board click is released.
  await chooseHome(page, step.home!);
  if (distinct) await expect(homeRadio(page, other)).not.toBeChecked();
  await expect(homePicker(page).locator('input[type=radio]:checked')).toHaveCount(1);
  // Undo drops the choice entirely; re-planting asks again with nothing chosen.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(homePicker(page)).toBeHidden();
  await plantOffered(page, step);
  await expect(homePicker(page).locator('input[type=radio]:checked')).toHaveCount(0);
  await finishNight(page, step);
  await expect(page.locator('.night-counter')).toHaveText(/^Night 2 of 5/);
});

/** Press exactly the derived native keys: Enter on the card, then arrows/R, then Enter on the board to plant. */
async function keyboardPlant(page: Page, plan: KeyPlan) {
  const status = page.locator('.drift-status'), tray = page.locator('.drift-tray');
  await page.locator('.pod-card').nth(plan.slot).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('canvas')).toBeFocused();
  for (const key of plan.keys) await page.keyboard.press(key);
  await expect(status).toContainText('This pod fits');
  await page.keyboard.press('Enter');
  await expect(tray).toHaveAttribute('data-locked', 'true');
}

test('keyboard plant with eligible homes: focus lands on the first unchecked radio, then Tab/Arrow/Enter reaches Nightfall', async ({ page, browserName }) => {
  const plan = keyPlan('original', 'homes')!;
  await open(page);
  await keyboardPlant(page, plan);
  await expectHomes(page, plan.homes);
  await expect(homePicker(page).locator('input[type=radio]').first()).toBeFocused();
  await expect(homePicker(page).locator('input[type=radio]:checked')).toHaveCount(0);
  await keyboardHomeAndNightfall(page, { home: plan.homes[plan.homes.length - 1] }, traversalKey(browserName));
  await expect(page.locator('.night-counter')).toHaveText(/^Night 2 of 5/);
  // After Nightfall from the picker, focus returns to the next night's first pod to plant.
  await expect(page.locator('.pod-card:enabled').first()).toBeFocused();
});

test('keyboard plant with no eligible home: the visitor floats, the picker has no radios and its Nightfall holds focus', async ({ page, browserName }) => {
  const plan = keyPlan('original', 'float')!;
  await open(page);
  await keyboardPlant(page, plan);
  await expect(homePicker(page).locator('input[type=radio]')).toHaveCount(0);
  await expect(pickerNightfall(page)).toBeFocused(); // QA B2: focus is not dropped when the canvas tabindex is restored
  await expect(pickerNightfall(page)).toBeEnabled();
  await keyboardHomeAndNightfall(page, { home: undefined }, traversalKey(browserName));
  await expect(page.locator('.night-counter')).toHaveText(/^Night 2 of 5/);
  await expect(page.locator('.visitor-panel')).toContainText('left because');
});

// Every certified competing and no-fit route, played through the live picker, must land on its pinned Dawn.
for (const id of ['original', 'chime-first', 'moss-first'] as DealId[]) for (const kind of ['competing', 'noFit'] as RouteKind[]) {
  if (!hasRoute(id, kind)) continue;
  test(`certified ${kind} route on ${id} reaches its pinned Dawn through the picker`, async ({ page }) => {
    test.setTimeout(120_000);
    const route = routeFor(id, { route: kind });
    await page.goto('/');
    await page.getByLabel('Quiet Hollow deal').selectOption(id);
    await page.getByRole('button', { name: 'Start Quiet Hollow', exact: true }).click();
    await page.getByRole('button', { name: 'Skip animations: off' }).click();
    await replayRoute(page, route.steps, {}, async i => {
      if (i === route.steps.length - 1) return;
      await expect(page.locator('.night-counter')).toContainText(`Night ${i + 2} of 5`);
    });
    if (kind === 'noFit') {
      const none = route.steps.findIndex(s => s.take === null);
      expect(none, 'the certified route has a no-fit night').toBeGreaterThanOrEqual(0);
    }
    const dialog = page.getByRole('dialog', { name: 'Dawn in Quiet Hollow' });
    await expect(dialog).toHaveAccessibleDescription(`${route.score.stars} of 3 stars · Total ${route.score.total}`);
    await expect(dialog.getByText(scoreSentence(route.score), { exact: true })).toBeVisible();
    await expect(dialog).toContainText(route.fill!);
  });
}
