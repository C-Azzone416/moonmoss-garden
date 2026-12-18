import { expect, test, type Page } from '@playwright/test';
import { parseHexKey, type Hex } from '../../src/rules';
import { pointAt } from './board-point';
import { routeFor } from './v7-oracle';
import { chooseHome, expectHomes, finishNight, homePicker, homeRadio, keyboardHomeAndNightfall, pickerNightfall, plantOffered, traversalKey } from './v7-route';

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

test('a keyboard plant moves focus to the picker, and real Tab/Arrow/Enter reaches Nightfall', async ({ page, browserName }) => {
  const tab = traversalKey(browserName);
  await open(page);
  const status = page.locator('.drift-status'), tray = page.locator('.drift-tray');
  // Real keys only: select the first pod, then turn and arrow until the status says it fits.
  await page.locator('.pod-card').first().focus();
  await page.keyboard.press('Enter');
  let fits = false;
  for (let turn = 0; turn < 6 && !fits; turn++) {
    for (let k = 0; k < 14 && !fits; k++) {
      await page.keyboard.press(k % 2 ? 'ArrowRight' : 'ArrowDown');
      fits = /This pod fits/.test((await status.textContent()) ?? '');
    }
    if (!fits) await page.keyboard.press('r');
  }
  expect(fits, 'keyboard aim found a legal placement').toBe(true);
  await page.keyboard.press('Enter');
  await expect(tray).toHaveAttribute('data-locked', 'true');
  // Missing-home focus: the first radio (or the picker's own Nightfall when nothing is eligible) holds focus, unchecked.
  await expect(homePicker(page).locator(':focus')).toHaveCount(1);
  const values = await homePicker(page).locator('input[type=radio]').evaluateAll(els => els.map(el => (el as HTMLInputElement).value));
  await expect(homePicker(page).locator('input[type=radio]:checked')).toHaveCount(0);
  if (values.length) await expect(homePicker(page).locator('input[type=radio]').first()).toBeFocused();
  else await expect(pickerNightfall(page)).toBeFocused();
  const home = values.length ? parseHexKey(values[values.length - 1]) : undefined;
  await keyboardHomeAndNightfall(page, { home }, tab);
  await expect(page.locator('.night-counter')).toHaveText(/^Night 2 of 5/);
  // After Nightfall from the picker, focus returns to the next night's first pod to plant.
  await expect(page.locator('.pod-card:enabled').first()).toBeFocused();
});
