import { test, expect, type Page } from '@playwright/test';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;

const VIEWPORTS = [{ width: 1280, height: 720 }, { width: 2722, height: 1534 }];

// Certified Level 1 route, also exercised by first-playable-route.test.ts.
const ROUTE = [
  { slot: 2, anchor: { q: 0, r: -2 }, direction: 5 },
  { slot: 0, anchor: { q: 1, r: -2 }, direction: 0 },
  { slot: 1, anchor: { q: -1, r: -1 }, direction: 4 },
] as const;

async function pointAt(page: Page, anchor: { q: number; r: number }) {
  return page.evaluate(async anchor => {
    const content = '/src/content/first-playable.ts', geometry = '/src/game/geometry.ts';
    const presentation = '/src/game/critter-presentation.ts';
    const { FIRST_PLAYABLE_ISLAND } = await import(/* @vite-ignore */ content);
    const { BOARD_HEX_SIZE } = await import(/* @vite-ignore */ presentation);
    const { hexCenter } = await import(/* @vite-ignore */ geometry);
    const centers = FIRST_PLAYABLE_ISLAND.shape.hexes.map((h: { q: number; r: number }) => hexCenter(h, BOARD_HEX_SIZE));
    const b = {
      minX: Math.min(...centers.map((p: { x: number }) => p.x)) - BOARD_HEX_SIZE,
      maxX: Math.max(...centers.map((p: { x: number }) => p.x)) + BOARD_HEX_SIZE,
      minY: Math.min(...centers.map((p: { y: number }) => p.y)) - BOARD_HEX_SIZE,
      maxY: Math.max(...centers.map((p: { y: number }) => p.y)) + BOARD_HEX_SIZE,
    };
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    // Independently project the known board bounds into the visible CSS slot.
    const slot = rect('.board-slot');
    const left = slot.left, right = slot.right, top = slot.top, bottom = slot.bottom;
    const scale = Math.min(slot.width / (b.maxX - b.minX), slot.height / (b.maxY - b.minY), 3);
    const p = hexCenter(anchor, 40);
    return { x: (left + right) / 2 + (p.x - (b.minX + b.maxX) / 2) * scale,
      y: (top + bottom) / 2 + (p.y - (b.minY + b.maxY) / 2) * scale };
  }, anchor);
}

async function plantSelected(page: Page, step: typeof ROUTE[number]) {
  await page.locator('.pod-card').nth(step.slot).click();
  for (let i = 0; i < step.direction; i++) await page.keyboard.press('r');
  const help = page.locator('.how-to-play');
  const tallPreview = (await page.locator('.night-counter').textContent()) === 'Night 3 of 3';
  if (tallPreview) await help.locator('summary').click();
  const point = await pointAt(page, step.anchor);
  await page.mouse.move(point.x, point.y);
  const visitors = page.locator('.visitor-panel');
  await expect(visitors).toContainText('would');
  await expect(visitors).not.toHaveText(/\(-?\d+, -?\d+\)/);
  if (tallPreview) {
    await expect(page.locator('.visitor-panel')).toContainText('Garden hearts:');
    await expect(page.locator('.game-hud').getByText(/^Hearts:/)).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.visitor-entry h3').first()).toBeInViewport({ ratio: 1 });
    await expect(visitors.getByText(/^Biggest moss patch:/)).toBeInViewport({ ratio: 1 });
    await expect(visitors.getByText('Dawn total 9 · 3 stars · Full Moon +4')).toBeInViewport({ ratio: 1 });
    const slotBefore = await page.locator('.board-slot').boundingBox();
    const reference = help.locator('.help-reference');
    await reference.focus();
    await page.keyboard.press('End');
    await expect.poll(() => reference.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    expect(await page.locator('.board-slot').boundingBox()).toEqual(slotBefore);
    const report = /settled with|floated away/.test((await visitors.textContent())!) ? 'arrival' : 'preview';
    if (env.DESKTOP_EVIDENCE) await page.screenshot({ path: `test-results/desktop-help-night3-${test.info().project.name}-${page.viewportSize()!.width}-${report}.png` });
    await help.locator('summary').click();
    await page.mouse.move(point.x, point.y);
  }
  await page.mouse.click(point.x, point.y);
  const controls = await page.locator('.drift-tray').evaluate(el => {
    const r = el.getBoundingClientRect();
    return [...el.querySelectorAll('button:not([hidden]), output')].every(child => {
      const c = child.getBoundingClientRect();
      return c.left >= r.left && c.right <= r.right && c.top >= r.top && c.bottom <= r.bottom;
    });
  });
  expect(controls).toBe(true);
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'true');
}

for (const viewport of VIEWPORTS) test(`plays Start → three nights → Dawn → Restart at ${viewport.width}x${viewport.height}`, async ({ page, browserName }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize(viewport);
  await page.goto('/');
  // Start screen only: title, one-line goal, Tutorial button.
  await expect(page.getByRole('heading', { name: 'Moonmoss Garden' })).toBeVisible();
  await expect(page.locator('.start-screen p')).toHaveText(/Tutorial.*three nights/);
  await expect(page.locator('.drift-tray')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/Development|fixture/i);
  if (env.DESKTOP_EVIDENCE) await page.screenshot({ path: `test-results/first-playable-start-${browserName}-${viewport.width}.png` });
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await expect(page.locator('.start-screen')).toHaveCount(0);

  const hud = page.locator('.game-hud'), visitors = page.locator('.visitor-panel');
  const play = async () => {
    await expect(page.locator('.night-counter')).toHaveText('Night 1 of 3');
    await expect(page.locator('.night-counter')).toHaveCount(1);
    await expect(hud).toContainText('Hearts: 0');
    // Critter key: icons with accessible names, names beside them, and no letter initials.
    const help = hud.locator('details');
    await expect(help).not.toHaveAttribute('open', '');
    await help.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(help).toHaveAttribute('open', '');
    const key = hud.getByRole('list', { name: 'Critter key' });
    await expect(key.getByRole('img')).toHaveCount(4);
    for (const label of ['Pip the roly-poly', 'Nib the axolotl', 'Ringo the goat kid', 'Pebble the tortoise']) await expect(key.getByRole('img', { name: label })).toBeVisible();
    await expect(key).toContainText('Pip (Roly-poly) Lives on Moss. +1 heart per 2 hexes in its moss patch, up to 3.');
    await expect(page.locator('#overlay')).not.toContainText(/\b[RAGT] = /);
    await expect(hud).toContainText('Dawn score = all hearts + size of your biggest moss patch. Full Moon adds 4 points if all 3 visitors are here at Dawn with at least one heart each. Stars at 2 / 4 / 6.');
    await expect(hud.getByRole('button', { name: 'Dawn results' })).toBeHidden();
    await expect(visitors).toContainText('Pip · Night 1 · Tonight');
    // Visitor art is decorative beside the name: visible, but no species image name.
    await expect(visitors.locator('.critter-roly-poly, .critter-axolotl')).toHaveCount(2);
    await expect(visitors.getByRole('img')).toHaveCount(0);
    await help.locator('summary').click();
    // One R press rotates exactly once: no duplicated window listeners.
    await page.locator('.pod-card').first().click();
    await page.keyboard.press('r');
    await expect(page.locator('.drift-status')).toHaveText('Pod 1 selected. Direction 2 of 6.');
    for (let night = 1; night <= 3; night++) {
      await expect(page.locator('.night-counter')).toHaveText(`Night ${night} of 3`);
      await plantSelected(page, ROUTE[night - 1]);
      if (night === 1 && env.DESKTOP_EVIDENCE) await page.screenshot({ path: `test-results/desktop-planted-${browserName}-${viewport.width}.png` });
      await expect(visitors).toContainText('Pod planted. Press Nightfall to see if');
      await expect(visitors).not.toContainText('Place a pod to preview');
      // Undo then replant proves Undo is wired into the same run.
      await page.getByRole('button', { name: 'Undo' }).click();
      await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'false');
      await plantSelected(page, ROUTE[night - 1]);
      await page.getByRole('button', { name: 'Nightfall' }).click();
      await expect(visitors).toContainText(/settled with \d hearts? because|floated away/);
      await expect(visitors).toContainText(/Would have helped: |No pod on offer that night could|the most hearts a critter can have/);
    }
    await expect(page.locator('.night-counter')).toHaveText('Night 3 of 3 · Dawn');
    await expect(hud).toHaveAttribute('data-phase', 'dawn');
    await expect(hud.locator('h2')).toHaveText('Dawn — game complete!');
    const total = Number((await hud.getByText(/^Total: \d+$/).textContent())!.split(': ')[1]);
    const stars = [2, 4, 6].filter(t => total >= t).length;
    await expect(hud).toContainText(`Stars: ${stars} of 3`);
    await expect(hud).toContainText(new RegExp(`Score ${total} = \\d+ hearts? \\+ \\d+ for your biggest moss patch`));
    await expect(hud.locator('.dawn-tip')).toBeVisible();
    // Dawn: Rotate and Skip animations are removed, not just disabled; Undo and Nightfall stay hidden.
    for (const name of ['Rotate', 'Undo', 'Nightfall', /Skip animations/]) await expect(page.locator('.drift-tray').getByRole('button', { name })).toHaveCount(0);
    await expect(page.locator('.drift-tray .rotate-hint')).toBeHidden();
    await expect(hud).toContainText('+ 4 Full Moon bonus');
    return total;
  };
  const offers = await page.locator('.drift-tray').getAttribute('data-offers');
  const first = await play();
  expect(first).toBe(9);
  if (env.DESKTOP_EVIDENCE) await page.screenshot({ path: `test-results/first-playable-dawn-${browserName}-${viewport.width}.png` });
  await page.getByRole('dialog').getByRole('button', { name: 'Restart' }).click();
  await expect(page.locator('.pod-card').first()).toBeFocused();
  await expect(page.locator('.drift-tray')).toHaveCount(1);
  await expect(page.locator('.game-hud')).toHaveCount(1);
  await expect(page.locator('.visitor-panel')).toHaveCount(1);
  await expect(page.locator('.first-run-shell')).toHaveCount(1);
  await expect(page.locator('.night-counter')).toHaveText('Night 1 of 3');
  await expect(hud).toContainText('Hearts: 0');
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-offers', offers!);
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-selected', 'none');
  await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'false');
  if (viewport.width === 1280) {
    // The replay is deterministic: same input, same score.
    expect(await play()).toBe(first);
  } else {
    await page.locator('.pod-card').first().click();
    await page.keyboard.press('r');
    await expect(page.locator('.drift-status')).toHaveText('Pod 1 selected. Direction 2 of 6.');
    await plantSelected(page, ROUTE[0]);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('.drift-tray')).toHaveAttribute('data-locked', 'false');
  }
  expect(errors).toEqual([]);
});

// The DOM slot is the layout contract; pointer mapping must survive viewport and canvas changes.
test('shared axis, stable copy, local help scroll and resized/scaled canvas hitboxes', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/?debug=1&evening=play');
  for (const viewport of [...VIEWPORTS, VIEWPORTS[0]]) {
    await page.setViewportSize(viewport);
    await expect(page.locator('.board-slot')).toBeVisible();
    const slot = page.locator('.board-slot');
    await expect.poll(async () => (await slot.boundingBox())!.height).toBeGreaterThan(280);
    const b = (await slot.boundingBox())!;
    for (const selector of ['.first-run-shell', '.drift-tray']) {
      const r = (await page.locator(selector).boundingBox())!;
      expect(Math.abs(r.x + r.width / 2 - b.x - b.width / 2)).toBeLessThan(1);
    }
    const panel = (await page.locator('.play-panels').boundingBox())!;
    expect(panel.x).toBeGreaterThan(b.x + b.width);
    expect(panel.x + panel.width).toBeLessThan(viewport.width);
    await page.locator('.pod-card').nth(2).click();
    const blocked = await pointAt(page, { q: -1, r: 0 });
    await page.mouse.move(blocked.x, blocked.y);
    await expect(page.locator('.drift-status')).toContainText('one half overlaps planted or blocked ground');
    expect(await slot.boundingBox()).toEqual(b);
    const fits = await pointAt(page, { q: -2, r: 0 });
    await page.mouse.move(fits.x, fits.y);
    await expect(page.locator('.drift-status')).toContainText('This pod fits');
    expect(await slot.boundingBox()).toEqual(b);
    await expect(page.locator('.drift-tray')).toHaveJSProperty('scrollTop', 0);
    expect(await page.locator('.drift-tray').evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
  }
  // A real Pixi app with a translated, CSS-scaled canvas tests the nontrivial rect conversion.
  const hit = await page.evaluate(async () => {
    const pixi = performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('/pixi__js.js'))!;
    const runPath = '/src/game/play-run.ts';
    const { Application } = await import(/* @vite-ignore */ pixi);
    const { mountPlayRun } = await import(/* @vite-ignore */ runPath);
    const app = new Application();
    await app.init({ width: 1600, height: 900, preference: 'webgl' });
    Object.assign(app.canvas.style, { position: 'fixed', left: '30px', top: '25px', width: '1000px', height: '650px' });
    document.body.append(app.canvas);
    const overlay = document.createElement('div'); overlay.id = 'overlay'; document.body.append(overlay);
    const run = mountPlayRun(app, app.stage, overlay, () => {});
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    (overlay.querySelectorAll('.pod-card')[2] as HTMLButtonElement).click();
    // Radius-two island: bounds +/- (2 * sqrt(3) * 40 + 40) horizontally, +/-160 vertically.
    const rect = overlay.querySelector('.board-slot')!.getBoundingClientRect();
    const scale = Math.min(rect.width * 1.6 / (160 * Math.sqrt(3) + 80), rect.height * 900 / 650 / 320, 3);
    const x = rect.left + rect.width / 2 - 80 * Math.sqrt(3) * scale / 1.6;
    const y = rect.top + rect.height / 2;
    for (const type of ['pointermove', 'pointerdown', 'pointerup']) app.canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 }));
    const locked = run.state.game.history.length === 1;
    run.destroy(); run.destroy();
    const removed = overlay.children.length === 0;
    app.destroy(true, { children: true }); overlay.remove();
    return { locked, removed };
  });
  expect(hit).toEqual({ locked: true, removed: true });
});
