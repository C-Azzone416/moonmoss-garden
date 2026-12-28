import { expect, type Page } from '@playwright/test';
import type { GardenSize } from '../../src/content/certified-garden';

export const sizeButton = { small: 'Small · 4 visitors', medium: 'Medium · 6 visitors', large: 'Large · 8 visitors' };
/** Stub only the seed request; renderer/other crypto callers retain native randomness. */
export async function pinSeeds(page: Page, seeds: number[] = [17, 18, 19]) {
  await page.addInitScript(values => {
    const original = crypto.getRandomValues.bind(crypto);
    let index = 0;
    crypto.getRandomValues = ((array: ArrayBufferView) => {
      if (array instanceof Uint32Array && array.length === 1) { array[0] = values[Math.min(index++, values.length - 1)]; return array; }
      return original(array);
    }) as typeof crypto.getRandomValues;
  }, seeds);
}
export async function openGarden(page: Page, size: GardenSize, seeded = true) {
  if (seeded) await pinSeeds(page);
  await page.goto('/');
  await page.getByRole('button', { name: sizeButton[size], exact: true }).click();
  await expect(page.locator('.pod-card')).toHaveCount(3);
  await page.getByRole('button', { name: 'Skip animations: off' }).click();
}
export async function readSeed(page: Page) {
  return Number((await page.locator('.garden-seed').textContent())!.replace('Seed ', ''));
}

/** Snapshot sizes first so a parent and child aren't both scaled by inheritance. */
export async function enlargeText(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const sizes = [...document.querySelectorAll<HTMLElement>('body *')].map(e => [e, parseFloat(getComputedStyle(e).fontSize)] as const);
    for (const [e, size] of sizes) e.style.setProperty('font-size', size * 1.5 + 'px', 'important');
  });
}
