import { test, expect } from '@playwright/test';

test('board fixtures and hover evidence', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const fixture of ['default', 'empty', 'full']) {
    await page.goto(fixture === 'default' ? '/' : `/?board=${fixture}`);
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: testInfo.outputPath(`${fixture}.png`) });
  }
  // The island sways continuously; these positions stay safely inside the target tiles.
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForTimeout(500);
  const phone = testInfo.project.name.endsWith('phone');
  const center = phone ? { x: 195, y: 262 } : { x: 474, y: 344 };
  const edge = phone ? { x: 112, y: 262 } : { x: 335, y: 344 };
  for (const [name, point] of [['center', center], ['edge', edge]] as const) {
    await page.mouse.move(point.x, point.y);
    await page.waitForTimeout(200);
    await page.screenshot({ path: testInfo.outputPath(`hover-${name}.png`) });
  }
  expect(errors).toEqual([]);
});
