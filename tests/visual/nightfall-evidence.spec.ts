import { test, expect } from '@playwright/test';

// Deterministic headless evidence: the injected clock advances instantly, while the
// production animation spans one second. Images remain Playwright artifacts.
test('integrated settled nightfall gallery', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?evening=play');
  await page.locator('#stage canvas').waitFor();
  await page.evaluate(async () => {
    const pixiPath = performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('/pixi__js.js'))!;
    const { Application, Graphics } = await import(/* @vite-ignore */ pixiPath);
    const f = '/src/game/evening-fixture.ts', b = '/src/game/board-view.ts', s = '/src/game/evening-session.ts';
    const c = '/src/rules/critters.ts';
    const m = '/src/game/nightfall-motion.ts', g = '/src/game/geometry.ts', p = '/src/game/palette.ts';
    const { eveningFixture } = await import(/* @vite-ignore */ f);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const { createEveningSession } = await import(/* @vite-ignore */ s);
    const { planNightfall } = await import(/* @vite-ignore */ m);
    const { hexCenter } = await import(/* @vite-ignore */ g);
    const { allHearts } = await import(/* @vite-ignore */ c);
    const { PALETTE } = await import(/* @vite-ignore */ p);
    const base = eveningFixture('placed', 40);
    // A seeded resident changes score due to the real transition, not a fabricated plan.
    const resident = { id: 'resident', kind: 'tortoise', hex: { q: 0, r: 0 } };
    const initial = { ...base, game: { ...base.game, residents: [resident] } };
    const plan = planNightfall(initial.game);
    const stage = document.querySelector('#stage')!; stage.replaceChildren();
    document.querySelector('#overlay')!.replaceChildren();
    const app = new Application();
    await app.init({ background: PALETTE.sky, resizeTo: window, antialias: true, autoDensity: true, resolution: window.devicePixelRatio });
    stage.appendChild(app.canvas); app.stop();
    const board = createBoardView(initial.game.board, initial.game.residents);
    const moon = new Graphics().circle(0, 0, 46).fill(PALETTE.moon);
    app.stage.addChild(moon, board.view);
    const w = app.screen.width, h = app.screen.height, phone = w < 650, bounds = board.bounds;
    moon.position.set(w * .86, h * .12);
    const scale = Math.min((phone ? w * .88 : w * .62) / (bounds.maxX - bounds.minX), (phone ? h * .43 : h * .57) / (bounds.maxY - bounds.minY), 1.25);
    board.view.scale.set(scale);
    board.view.position.set((phone ? w * .5 : w * .37) - (bounds.minX + bounds.maxX) / 2 * scale, (phone ? h * .31 : h * .43) - (bounds.minY + bounds.maxY) / 2 * scale);
    let now = 0; const callbacks: Array<(t: number) => void> = [];
    let cancelled = 0;
    const clock = { now: () => now, request: (cb: (t: number) => void) => (callbacks.push(cb), callbacks.length), cancel: () => { cancelled++; } };
    const session = createEveningSession(initial, app.canvas, app.screen, board, { clock, reducedMotion: () => false });
    document.querySelector('#overlay')!.appendChild(session.element);
    const snapshot = () => {
      const overlay = board.view.children.length > 2 ? board.view.children.at(-1) : null;
      const token = overlay?.children[0], badge = overlay?.children[1];
      const rect = { minX: board.view.x + bounds.minX * scale, minY: board.view.y + bounds.minY * scale, maxX: board.view.x + bounds.maxX * scale, maxY: board.view.y + bounds.maxY * scale };
      const target = (hex: any) => { const pt = hexCenter(hex, 43); return [pt.x, pt.y]; };
      return { plan: { visitor: plan.visitor, residents: plan.residents }, target: plan.visitor.path.map(target),
        token: token && [token.x, token.y, token.alpha, token.scale.x, token.scale.y],
        badge: badge && [badge.x, badge.y, badge.scale.x, badge.scale.y, badge.children[1].text],
        boardRect: [rect.minX, rect.minY, rect.maxX, rect.maxY], viewport: [w, h],
        children: board.view.children.length, residents: session.state.game.residents,
        hearts: [...allHearts(session.state.game.board, session.state.game.residents)], cells: [...session.state.game.board.cells.entries()], phase: session.state.game.phase,
        requests: callbacks.length, cancelled, final: JSON.stringify(session.state.game) === JSON.stringify(plan.finalState) && JSON.stringify([...session.state.game.board.cells]) === JSON.stringify([...plan.finalState.board.cells]) };
    };
    (window as any).nightfallEvidence = { snapshot, tick: (t: number) => { now = t; callbacks.at(-1)!(t); },
      stale: () => callbacks.forEach(cb => cb(1000)), render: () => { app.renderer.render(app.stage); const pixels = app.renderer.extract.pixels(app.stage).pixels; let hash = 2166136261, colors = new Set<number>(); for (let i = 0; i < pixels.length; i += 4) { const color = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]; colors.add(color); hash = Math.imul(hash ^ color, 16777619); } return { hash, colors: colors.size }; },
      destroy: () => { session.destroy(); app.destroy(true, { children: true }); },
      destroyActive: () => { const other = createBoardView(initial.game.board, initial.game.residents); const next = createEveningSession(initial, app.canvas, app.screen, other, { clock, reducedMotion: () => false }); document.querySelector('#overlay')!.appendChild(next.element); (next.element.querySelector('.nightfall') as HTMLButtonElement).click(); const queued = callbacks.at(-1)!; next.destroy(); const count = callbacks.length; queued(1000); const ok = next.state.game === initial.game && other.view.children.length === 2 && callbacks.length === count; other.view.destroy({ children: true }); return ok; } };
  });
  const snap = () => page.evaluate(() => (window as any).nightfallEvidence.snapshot());
  const run = (action: string) => page.evaluate(a => (window as any).nightfallEvidence[a](), action);
  const tick = (t: number) => page.evaluate(n => (window as any).nightfallEvidence.tick(n), t);
  const names = ['placed-controls', 'visitor-start', 'visitor-mid-hop', 'resident-badge-pop', 'final-board'];
  const frames: number[] = [];
  const shot = async (name: string) => { const frame = await run('render'); expect(frame.colors).toBeGreaterThan(20); frames.push(frame.hash); await page.screenshot({ path: info.outputPath(`${name}.png`) }); };
  const before = await snap();
  expect(before.plan).toEqual({ visitor: { status: 'settled', at: { q: 0, r: -1 }, hearts: 0, path: [{ q: 0, r: 0 }, { q: 0, r: -1 }] }, residents: [{ id: 'resident', before: 3, after: 2 }] });
  expect(before.target[0][0]).not.toBe(before.target[1][0]); expect(before.target[0][1]).not.toBe(before.target[1][1]);
  const nightfall = page.locator('.nightfall'), skip = page.locator('.skip-motion');
  await expect(nightfall).toBeVisible(); await expect(nightfall).toBeEnabled();
  await expect(skip).toHaveAttribute('aria-pressed', 'false');
  for (const locator of [nightfall, skip, page.locator('.drift-tray')]) {
    const r = (await locator.boundingBox())!;
    expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(before.viewport[0]); expect(r.y + r.height).toBeLessThanOrEqual(before.viewport[1]);
  }
  for (const locator of [nightfall, skip]) { const r = (await locator.boundingBox())!; expect(r.width).toBeGreaterThanOrEqual(44); expect(r.height).toBeGreaterThanOrEqual(44); }
  const fit = (r: number[]) => { expect(r[0]).toBeGreaterThanOrEqual(5); expect(r[1]).toBeGreaterThanOrEqual(5); expect(r[2]).toBeLessThanOrEqual(before.viewport[0] - 5); expect(r[3]).toBeLessThanOrEqual(before.viewport[1] - 5); };
  fit(before.boardRect); await shot(names[0]);
  await nightfall.click();
  await expect(nightfall).toBeDisabled(); await expect(page.locator('.undo')).toBeDisabled(); await expect(page.locator('.pod-card').first()).toBeDisabled();
  let state = await snap(); expect(state.requests).toBe(1); expect(state.children).toBe(3);
  expect(state.token).toEqual([state.target[0][0], state.target[0][1], 1, 1, 1]); fit(state.boardRect); await shot(names[1]);
  await tick(500); state = await snap();
  expect(state.token[0]).toBeCloseTo((state.target[0][0] + state.target[1][0]) / 2);
  expect(state.token[1]).toBeCloseTo((state.target[0][1] + state.target[1][1]) / 2 - 18);
  expect(state.token.slice(2)).toEqual([1, 1, 1]); fit(state.boardRect); await shot(names[2]);
  await tick(750); state = await snap();
  expect(state.token[0]).toBeCloseTo(state.target[0][0] * .25 + state.target[1][0] * .75);
  expect(state.token[1]).toBeCloseTo(state.target[0][1] * .25 + state.target[1][1] * .75 - 18 * Math.sin(Math.PI * .75));
  expect(state.badge[0]).toBe(0); expect(state.badge[1]).toBe(20.5); expect(state.badge[2]).toBeCloseTo(1.15); expect(state.badge[3]).toBeCloseTo(1.15);
  expect(state.badge[4]).toBe(`♥ ${state.plan.residents[0].after}`); fit(state.boardRect); await shot(names[3]);
  await tick(1000); state = await snap(); expect(state.final).toBe(true); expect(state.children).toBe(2); expect(state.residents).toEqual([{ id: 'resident', kind: 'tortoise', hex: { q: 0, r: 0 } }, { id: 'visitor-0', kind: 'goat-kid', hex: { q: 0, r: -1 } }]); expect(state.hearts).toEqual([['resident', 2], ['visitor-0', 0]]); expect(state.cells).toEqual(before.cells); fit(state.boardRect);
  await expect(nightfall).toBeHidden(); await expect(skip).toBeEnabled(); await shot(names[4]);
  await run('stale'); expect(await snap()).toEqual(state);
  expect(await page.evaluate(() => (window as any).nightfallEvidence.destroyActive())).toBe(true);
  await run('destroy'); await run('stale');
  const fsPath = 'node:fs/promises'; const { stat, readFile } = await import(fsPath);
  for (const name of names) expect((await stat(info.outputPath(`${name}.png`))).size).toBeGreaterThan(1000);
  expect(new Set(frames).size).toBe(names.length);
  const images = await Promise.all(names.map(name => readFile(info.outputPath(`${name}.png`))));
  for (let i = 1; i < images.length; i++) expect(images[i].equals(images[i - 1])).toBe(false);
  expect(errors).toEqual([]);
});
