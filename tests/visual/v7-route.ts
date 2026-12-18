import { expect, type Locator, type Page } from '@playwright/test';
import { hexKey, type Direction, type Hex } from '../../src/rules';
import { pointAt } from './board-point';

/**
 * Test-only driver for one live v7 Quiet Hollow night. Every value comes from an authored, certified
 * route (exact offered pod ID, anchor, turn, and for 'choose' islands the exact home); nothing is
 * searched, defaulted or invented here. It ships nothing and touches no source.
 */
/**
 * One certified night, in the certificate's own Step shape. `take: null` is a no-fit night (nothing is planted,
 * the picker is already open). `home` omitted means the certificate says no home was eligible: the visitor floats.
 */
export interface V7Step {
  readonly take: string | null;
  readonly anchor?: Hex;
  readonly direction?: Direction;
  readonly home?: Hex;
}
type HomeChoice = Pick<V7Step, 'home'>;

/** Button/radio traversal key per engine: Safari's default navigation uses Option+Tab (as in empty-ground and dawn-visitor-chime). */
export const traversalKey = (browserName: string) => browserName === 'webkit' ? 'Alt+Tab' : 'Tab';

export interface DriveOptions {
  /** Traversal key for keyboard progression; pass traversalKey(browserName) from the test's fixture. Defaults to 'Tab'. */
  readonly tab?: string;
  /** Progress from the planted pod to Nightfall with real Tab/Arrow/Enter key presses and focus assertions only. */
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
  if (take === null || !anchor) throw new Error('plantOffered needs an exact pod ID and anchor');
  await page.locator(`[data-pod-id="${take}"]`).click();
  for (let i = 0; i < direction; i++) await page.keyboard.press('r');
  const point = await pointAt(page, opts.hollow ?? true, anchor.q, anchor.r);
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('.drift-status')).toContainText('This pod fits');
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
  return point;
}

/** Choose the explicit home by its exact hexKey radio. Pointer only: a radio check(). Keyboard progression is keyboardHomeAndNightfall. */
export async function chooseHome(page: Page, at: Hex) {
  const radio = homeRadio(page, at);
  await expect(radio, `home ${hexKey(at)} must be an offered eligible home`).toBeVisible();
  await radio.check();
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

/** After planting (or at a no-fit night): choose the certified home (or assert none is offered), then Nightfall. */
export async function finishNight(page: Page, step: V7Step, opts: DriveOptions = {}) {
  await expect(homePicker(page)).toBeVisible();
  // The picker owns the prompt right after a plant and on a real no-fit night: the old preview prompt must be gone.
  await expect(page.locator('.visitor-panel')).not.toContainText('Place a pod to preview tonight.');
  if (opts.keyboard) return keyboardHomeAndNightfall(page, step, opts.tab);
  if (step.home) await chooseHome(page, step.home);
  else await expect(homePicker(page).locator('input[type=radio]')).toHaveCount(0);
  await pickerNightfallPress(page);
}

/** One whole certified night: plant (unless no-fit), then finishNight. */
export async function driveNight(page: Page, step: V7Step, opts: DriveOptions = {}) {
  if (step.take !== null) await plantOffered(page, step, opts);
  await finishNight(page, step, opts);
}

/** Replay a whole certified route, optionally observing each night after it lands. */
export async function replayRoute(page: Page, steps: readonly V7Step[], opts: DriveOptions = {},
  after?: (index: number, step: V7Step) => Promise<void>, nights = steps.length) {
  for (const [i, step] of steps.entries()) {
    await expect(page.locator('.night-counter')).toContainText(`Night ${i + 1} of ${nights}`);
    await driveNight(page, step, opts);
    if (after) await after(i, step);
  }
}

const MAX_KEYS = 40;
const activeValue = (page: Page) => page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value ?? null);

/**
 * Real keyboard progression after planting: the traversal key (Tab, or Alt+Tab on WebKit; never .focus()) until focus is on the picker's radio group,
 * arrow to the exact home's radio, Tab to the picker's Nightfall, Enter. Bounded; fails loudly if focus never arrives.
 * It proves only this scripted path, not general keyboard access.
 */
export async function keyboardHomeAndNightfall(page: Page, { home }: HomeChoice, tab = 'Tab') {
  const onRadio = () => page.evaluate(() => !!document.activeElement?.closest('.home-picker') && (document.activeElement as HTMLInputElement).type === 'radio');
  const onNightfall = () => page.evaluate(() => document.activeElement?.classList.contains('home-picker-nightfall') ?? false);
  if (home) {
    const wanted = hexKey(home);
    for (let i = 0; i < MAX_KEYS && !(await onRadio()); i++) await page.keyboard.press(tab);
    expect(await onRadio(), 'Tab reached the home radios').toBe(true);
    for (let i = 0; i < MAX_KEYS && (await activeValue(page)) !== wanted; i++) await page.keyboard.press('ArrowDown');
    expect(await activeValue(page)).toBe(wanted);
    if (!(await homeRadio(page, home).isChecked())) await page.keyboard.press('Space');
    await expect(homeRadio(page, home)).toBeChecked();
  }
  for (let i = 0; i < MAX_KEYS && !(await onNightfall()); i++) await page.keyboard.press(tab);
  expect(await onNightfall(), 'Tab reached the picker Nightfall').toBe(true);
  await expect(pickerNightfall(page)).toBeEnabled();
  await page.keyboard.press('Enter');
}
