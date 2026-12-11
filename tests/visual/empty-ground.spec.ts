import { test, expect, type Page } from '@playwright/test';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;

// Map real island hexes through the same desktop layout as mountPlayRun.
async function pointAt(page: Page, q: number, r: number) {
  return page.evaluate(async ({ q, r }) => {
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
    const p = hexCenter({ q, r }, 40);
    return { x: (left + right) / 2 + (p.x - (b.minX + b.maxX) / 2) * scale,
      y: (top + bottom) / 2 + (p.y - (b.minY + b.maxY) / 2) * scale };
  }, { q, r });
}

for (const width of [1280, 2722]) test(`empty ground, blocked centre and legal heart preview at ${width}`, async ({ page, browserName }) => {
  await page.setViewportSize({ width, height: width === 1280 ? 720 : 1534 });
  await page.goto('/?debug=1&evening=play');
  const canvas = page.locator('canvas'), tray = page.locator('.drift-tray'), status = page.locator('.drift-status');
  const shot = async (name: string) => {
    if (!env.DESKTOP_EVIDENCE) return;
    await page.waitForTimeout(150);
    await page.screenshot({ path: `test-results/empty-ground-${browserName}-${width}-${name}.png` });
  };
  await expect(canvas).not.toHaveAttribute('tabindex', '0');
  await shot('idle');
  await page.locator('.pod-card').nth(2).click();
  await expect(canvas).toHaveAttribute('tabindex', '0');
  await expect(page.locator('.hint')).toContainText('must touch your planted garden');
  await shot('selected');
  let p = await pointAt(page, -1, 0);
  await page.mouse.move(p.x, p.y);
  await expect(status).toContainText('planted or blocked ground');
  await expect(page.locator('.visitor-panel')).not.toContainText('would');
  await shot('invalid-centre');
  if (width === 1280) {
    // The invalid verdict is confirmed above (pointer stays on the empty first half); the occupied second half's X must show opaque-dark strokes and a pale halo over its planted tile.
    const occupied = await pointAt(page, 0, 0);
    const ink = await page.screenshot({ clip: { x: occupied.x - 16, y: occupied.y - 16, width: 32, height: 32 } });
    const { dark, pale } = await page.evaluate(async b64 => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let dark = 0, pale = 0;
      for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; if (l < 80) dark++; else if (l > 240) pale++; }
      return { dark, pale };
    }, ink.toString('base64'));
    expect(dark).toBeGreaterThan(20); expect(pale).toBeGreaterThan(10);
  }
  await page.keyboard.press('r');
  await expect(status).toContainText('This pod fits');
  await shot('rotated');
  for (let i = 0; i < 5; i++) await page.keyboard.press('r');
  await expect(status).toContainText('planted or blocked ground');
  p = await pointAt(page, -1, 0);
  await page.mouse.click(p.x, p.y);
  await expect(tray).toHaveAttribute('data-locked', 'false');
  await expect(status).toContainText('planted or blocked ground');
  p = await pointAt(page, -2, 0);
  await page.mouse.move(p.x, p.y);
  await expect(status).toContainText('This pod fits');
  await expect(page.locator('.visitor-panel')).toContainText('Garden hearts:');
  await expect(page.locator('.visitor-panel')).toContainText('Biggest moss patch:');
  await shot('legal-hearts');
  p = await pointAt(page, -2, 0);
  await page.mouse.click(p.x, p.y);
  await expect(tray).toHaveAttribute('data-locked', 'true');
  await expect(canvas).not.toHaveAttribute('tabindex', '0');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(tray).toHaveAttribute('data-locked', 'false');
  await expect(canvas).toHaveAttribute('tabindex', '0');
});

test('keyboard-only selection, full footprint, reasons, placement and remount cleanup', async ({ page, browserName }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Tutorial' })).toBeFocused();
  await page.keyboard.press('Enter');
  // Traverse the native tab order without pointer input or direct focus calls.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'; // Safari's default button navigation uses Option+Tab.
  for (let i = 0; i < 12 && !(await page.locator('.pod-card').first().evaluate(el => el === document.activeElement)); i++) await page.keyboard.press(tab);
  await expect(page.locator('.pod-card').first()).toBeFocused();
  await page.keyboard.press('Enter');
  const canvas = page.locator('canvas'), status = page.locator('.drift-status'), tray = page.locator('.drift-tray');
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveAttribute('aria-describedby', await status.getAttribute('id') as string);
  // Initial anchor (0,-2), direction east: both halves are empty but disconnected.
  await expect(status).toContainText('must touch the planted garden');
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key);
    await expect(tray).toHaveAttribute('data-locked', 'false');
    await expect(status).toContainText('must touch the planted garden');
  }
  await page.keyboard.press('ArrowDown'); // (0,-1), east: legal
  await expect(status).toContainText('This pod fits');
  await page.keyboard.press('ArrowLeft'); // (-1,-1), east: legal
  await page.keyboard.press('ArrowDown'); // (-1,0), east: centre blocked
  await expect(status).toContainText('planted or blocked ground');
  await page.keyboard.press('Enter'); await page.keyboard.press('Space');
  await expect(tray).toHaveAttribute('data-locked', 'false');
  await expect(status).toContainText('planted or blocked ground');
  await page.keyboard.press('r');
  await expect(tray).toHaveAttribute('data-direction', '1');
  await expect(status).toContainText('This pod fits');
  for (let i = 0; i < 5; i++) await page.keyboard.press('r');
  await expect(status).toContainText('planted or blocked ground');
  await page.keyboard.press('ArrowLeft'); // (-2,0), east: legal
  await expect(status).toContainText('This pod fits');
  await expect(page.locator('.visitor-panel')).toContainText('Garden hearts:');
  await page.keyboard.press('Space');
  await expect(tray).toHaveAttribute('data-locked', 'true');

  // Own a second session on a reused canvas to verify all attributes and listeners are released.
  const cleanup = await page.evaluate(async () => {
    const c = '/src/game/evening-controller.ts', s = '/src/game/evening-session.ts', b = '/src/game/board-view.ts';
    const content = '/src/content/first-playable.ts', g = '/src/rules/game.ts';
    const { eveningController } = await import(/* @vite-ignore */ c);
    const { createEveningSession } = await import(/* @vite-ignore */ s);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } = await import(/* @vite-ignore */ content);
    const { newGame } = await import(/* @vite-ignore */ g);
    const initial = eveningController(newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED));
    const canvas = document.createElement('canvas'); document.body.append(canvas);
    canvas.setAttribute('tabindex', '-1'); canvas.setAttribute('aria-label', 'Original board'); canvas.setAttribute('aria-describedby', 'original-description');
    const original = canvas.outerHTML;
    const counts = new Map<string, number>();
    const add = canvas.addEventListener.bind(canvas), remove = canvas.removeEventListener.bind(canvas);
    canvas.addEventListener = ((type: string, listener: any, options: any) => { counts.set(type, (counts.get(type) ?? 0) + 1); add(type, listener, options); }) as typeof canvas.addEventListener;
    canvas.removeEventListener = ((type: string, listener: any, options: any) => { counts.set(type, (counts.get(type) ?? 0) - 1); remove(type, listener, options); }) as typeof canvas.removeEventListener;
    const board = createBoardView(initial.game.board);
    let old: any, correct = true;
    for (let i = 0; i < 3; i++) {
      const session = createEveningSession(initial, canvas, { width: 800, height: 600 }, board);
      document.body.append(session.element);
      const card = session.element.querySelector('.pod-card') as HTMLButtonElement;
      card.focus(); card.click();
      correct &&= document.activeElement === canvas && board.view.children[1].children.length === 2;
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      correct &&= session.state.selection!.anchor!.r === -1 && counts.get('keydown') === 1 && counts.get('focus') === 1;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }));
      correct &&= session.state.selection!.direction === 1 && (!old || old.state.selection.direction === 1);
      session.destroy();
      correct &&= canvas.outerHTML === original && [...counts.values()].every(n => n === 0);
      const committed = session.state;
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      correct &&= session.state === committed;
      old = session;
    }
    board.view.destroy({ children: true }); canvas.remove();
    return correct;
  });
  expect(cleanup).toBe(true);
});


test('legal footprint can be planted with Enter', async ({ page, browserName }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Tutorial' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.pod-card').first()).toBeVisible();
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  for (let i = 0; i < 12 && !(await page.locator('.pod-card').first().evaluate(el => el === document.activeElement)); i++) await page.keyboard.press(tab);
  await expect(page.locator('.pod-card').first()).toBeFocused();
  await page.keyboard.press('Enter');
  const canvas = page.locator('canvas'), tray = page.locator('.drift-tray'), status = page.locator('.drift-status');
  await expect(canvas).toBeFocused();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowLeft');
  await expect(status).toContainText('This pod fits');
  await page.keyboard.press('Enter');
  await expect(tray).toHaveAttribute('data-locked', 'true');
});

test('rendered empty-ground pixels stay identical across keyboard rotation and pod choice', async ({ page }) => {
  await page.goto('/?debug=1&evening=play');
  const result = await page.evaluate(async () => {
    const pixi = performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('/pixi__js.js'))!;
    const { Application } = await import(/* @vite-ignore */ pixi);
    const c = '/src/game/evening-controller.ts', s = '/src/game/evening-session.ts', b = '/src/game/board-view.ts';
    const content = '/src/content/first-playable.ts', g = '/src/rules/game.ts', geo = '/src/game/geometry.ts';
    const { eveningController, snap, select, ghost } = await import(/* @vite-ignore */ c);
    const { createEveningSession } = await import(/* @vite-ignore */ s);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } = await import(/* @vite-ignore */ content);
    const { newGame } = await import(/* @vite-ignore */ g);
    const { hexCenter } = await import(/* @vite-ignore */ geo);
    const app = new Application(); await app.init({ width: 600, height: 500, preference: 'webgl', resolution: 1 });
    const initial = eveningController(newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED));
    const selected = snap(select(initial, 0), hexCenter({ q: -1, r: 0 }, 40), 40);
    const board = createBoardView(initial.game.board);
    const session = createEveningSession(selected, app.canvas, app.screen, board);
    const pixels = () => {
      const guides = board.view.children[0].children.find((child: any) => child.label === 'empty-ground-guides');
      const result = app.renderer.extract.pixels({ target: guides, resolution: 1, antialias: false });
      return JSON.stringify([result.width, result.height, Array.from(result.pixels)]);
    };
    const before = pixels();
    const footprint = () => JSON.stringify(board.view.children[1].children.map((half: any) => [half.x, half.y]));
    const oldFootprint = footprint(), blocked = !ghost(session.state).legal;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }));
    const stable = before === pixels(), changed = oldFootprint !== footprint(), nowFits = ghost(session.state).legal;
    board.update(select(initial, 2));
    const samePod = before === pixels();
    session.destroy(); board.view.destroy({ children: true }); app.destroy(true, { children: true });
    return { stable, changed, blocked, nowFits, samePod };
  });
  expect(result).toEqual({ stable: true, changed: true, blocked: true, nowFits: true, samePod: true });
});
