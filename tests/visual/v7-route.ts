import { expect, type Locator, type Page } from '@playwright/test';
import { hexKey, type Direction, type Hex } from '../../src/rules';
import { pointAt } from './board-point';

/**
 * Test-only driver for one live v7 Quiet Hollow night. Every value comes from an authored, certified
 * route (exact offered pod ID, anchor, turn, and for 'choose' islands the exact home); nothing is
 * searched, defaulted or invented here. It ships nothing and touches no source.
 */
export type HomeChoice =
  | { readonly at: Hex }        // an explicit eligible home, selected through its radio (value = hexKey)
  | { readonly float: true };   // the picker is asked but offers no home: the visitor floats away

export interface V7Step {
  /** Exact offered pod ID. Omit for a certified no-fit night (nothing is planted, the picker is asked at once). */
  readonly take?: string;
  readonly anchor?: Hex;
  readonly direction?: Direction;
  readonly home: HomeChoice;
}

export interface DriveOptions {
  /** Select the home with arrow/space keys instead of a pointer click. */
  readonly keyboard?: boolean;
  /** Which board geometry pointAt maps through (Quiet Hollow is the only v7 island here). */
  readonly hollow?: boolean;
}

export const homePicker = (page: Page) => page.locator('.home-picker');
export const homeRadio = (page: Page, at: Hex): Locator => homePicker(page).locator(`input[type=radio][value="${hexKey(at)}"]`);
export const pickerNightfall = (page: Page) => homePicker(page).locator('.home-picker-nightfall');

/** Select a pod, press R `direction` times, aim at the anchor, and click to plant. Returns the aim point. */
export async function plantOffered(page: Page, step: Pick<V7Step, 'take' | 'anchor' | 'direction'>, opts: DriveOptions = {}) {
  const { take, anchor, direction = 0 } = step;
  if (take === undefined || !anchor) throw new Error('plantOffered needs an exact pod ID and anchor');
  await page.locator(`[data-pod-id="${take}"]`).click();
  for (let i = 0; i < direction; i++) await page.keyboard.press('r');
  const point = await pointAt(page, opts.hollow ?? true, anchor.q, anchor.r);
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('.drift-status')).toContainText('This pod fits');
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
  return point;
}

/** Choose the explicit home by its exact hexKey radio. Click by default; keyboard focuses it and presses Space. */
export async function chooseHome(page: Page, at: Hex, opts: DriveOptions = {}) {
  const radio = homeRadio(page, at);
  await expect(radio, `home ${hexKey(at)} must be an offered eligible home`).toBeVisible();
  if (opts.keyboard) { await radio.focus(); await page.keyboard.press('Space'); } else await radio.check();
  await expect(radio).toBeChecked();
}

/** Assert the picker is asking, with exactly these offered homes (order-insensitive), and nothing preselected. */
export async function expectHomes(page: Page, offered: readonly Hex[]) {
  await expect(homePicker(page)).toBeVisible();
  const values = await homePicker(page).locator('input[type=radio]').evaluateAll(els => els.map(el => (el as HTMLInputElement).value));
  expect([...values].sort()).toEqual(offered.map(hexKey).sort());
  await expect(homePicker(page).locator('input[type=radio]:checked')).toHaveCount(0);
}

/** Press the picker's own Nightfall (the one used in choose mode, planted or no-fit). */
export async function pickerNightfallPress(page: Page) {
  await expect(pickerNightfall(page)).toBeEnabled();
  await pickerNightfall(page).click();
}

/**
 * One whole certified night: plant (unless no-fit), choose the home (unless it floats), Nightfall.
 * A no-fit night is skipped by certificate: there is no take, the picker is already open.
 */
export async function driveNight(page: Page, step: V7Step, opts: DriveOptions = {}) {
  const noFit = step.take === undefined;
  if (!noFit) await plantOffered(page, step, opts);
  await expect(homePicker(page)).toBeVisible();
  if ('at' in step.home) await chooseHome(page, step.home.at, opts);
  else await expect(homePicker(page).locator('input[type=radio]')).toHaveCount(0);
  await pickerNightfallPress(page);
}
