import { test, expect } from '@playwright/test';
import { pointAt } from './board-point';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const VIEWPORTS = [{ width: 2722, height: 1534 }, { width: 1280, height: 800 }, { width: 390, height: 844 }];

test('first-run evidence screenshots', async ({ page, browserName }, info) => {
  test.skip(!env.FIRST_RUN_EVIDENCE, 'Set FIRST_RUN_EVIDENCE=1 to capture.');
  test.setTimeout(90_000);
  for (const v of VIEWPORTS) {
    const shot = (stage: string) => page.screenshot({ path: info.outputPath(`${stage}-${browserName}-${v.width}x${v.height}.png`) });
    await page.setViewportSize(v);
    await page.goto('/');
    const tutorial = page.getByRole('button', { name: 'Tutorial', exact: true });
    await expect(tutorial).toBeVisible();
    await shot('picker');
    await tutorial.click();
    await expect(page.locator('.night-counter')).toHaveText('Night 1 of 3');
    await expect(page.locator('.pod-card')).toHaveCount(3);
    // Phone layout remains exploratory. Never label an unverified capture as planted.
    if (v.width === 390) { await shot('exploratory-phone'); continue; }
    await shot('tutorial');
    await page.locator('[data-pod-id="moss-bank"]').click();
    for (let i = 0; i < 5; i++) await page.keyboard.press('r');
    const target = await pointAt(page, false, 0, -2);
    await page.mouse.move(target.x, target.y);
    await expect(page.locator('.drift-status')).toContainText('This pod fits');
    await page.mouse.click(target.x, target.y);
    await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
    await expect(page.locator('.nightfall')).toBeEnabled();
    await page.waitForTimeout(350); // Allow the 300ms planting animation to finish.
    await shot('planted');
  }
});
