import { test, expect, type Page } from '@playwright/test';

// #70: before the first move the shell teaches adjacency and the existing rotation, in both desktop gardens at 1280x720.
async function open(page: Page, hollow: boolean) {
  await page.setViewportSize({ width: 1280, height: 720 });
  if (hollow) { await page.goto('/?island=quiet-hollow'); await page.getByRole('button', { name: 'Start Quiet Hollow', exact: true }).click(); }
  else { await page.goto('/'); await page.getByRole('button', { name: 'Tutorial', exact: true }).click(); }
  await expect(page.locator('.pod-card')).toHaveCount(3);
}

for (const hollow of [false, true]) test(`placement guidance teaches adjacency and rotation: ${hollow ? 'Quiet Hollow' : 'Tutorial'}`, async ({ page }) => {
  await open(page, hollow);
  const hint = page.locator('.hint'), status = page.locator('.drift-status'), tray = page.locator('.drift-tray');
  await page.locator('.pod-card').nth(1).click();
  await expect(hint).toContainText('two touching empty spots');
  await expect(hint).toContainText('R or right-click to rotate');
  // Nothing clips: shell sits fully on screen above the tray.
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const rect = (s: string) => { const b = document.querySelector(s)!.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
    const h = document.querySelector('.hint') as HTMLElement;
    return { w: innerWidth, h: innerHeight, shell: rect('.first-run-shell'), tray: rect('.drift-tray'), hintFits: h.scrollWidth <= h.clientWidth };
  });
  expect(r.shell.top).toBeGreaterThanOrEqual(0); expect(r.shell.left).toBeGreaterThanOrEqual(0); expect(r.shell.right).toBeLessThanOrEqual(r.w);
  expect(r.shell.bottom).toBeLessThanOrEqual(r.tray.top); expect(r.tray.bottom).toBeLessThanOrEqual(r.h); expect(r.hintFits).toBe(true);
  await expect(hint).toBeInViewport({ ratio: 1 });
  // Mouse: right-click rotates; keyboard: R rotates; both change the pod direction.
  const dir = () => tray.getAttribute('data-direction');
  const before = await dir();
  await page.mouse.click(640, 400, { button: 'right' });
  expect(await dir()).not.toBe(before);
  const mid = await dir();
  await page.keyboard.press('r');
  expect(await dir()).not.toBe(mid);
  // Valid and invalid feedback both appear while hovering the board.
  const box = (await page.locator('canvas').boundingBox())!;
  const seen = new Set<string>();
  for (let y = 0.1; y < 0.95; y += 0.04) for (let x = 0.05; x < 0.95; x += 0.04) {
    await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
    const t = (await status.textContent()) ?? '';
    if (/This pod fits/.test(t)) seen.add('valid'); else if (/must stay|blocked|planted/.test(t)) seen.add('invalid');
    if (seen.size === 2) break;
  }
  expect([...seen].sort()).toEqual(['invalid', 'valid']);
});
