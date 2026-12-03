import { test, expect } from '@playwright/test';

test('settle evidence through a real session', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.locator('#stage canvas').waitFor();
  await page.evaluate(async () => {
    const pixiPath = performance.getEntriesByType('resource').map(e => e.name).find(n => n.includes('/pixi__js.js'))!;
    const fixturePath = '/src/game/evening-fixture.ts', boardPath = '/src/game/board-view.ts';
    const sessionPath = '/src/game/evening-session.ts', podsPath = '/src/rules/pods.ts';
    const geometryPath = '/src/game/geometry.ts';
    const { Application } = await import(/* @vite-ignore */ pixiPath);
    const { eveningFixture } = await import(/* @vite-ignore */ fixturePath);
    const { createBoardView } = await import(/* @vite-ignore */ boardPath);
    const { createEveningSession } = await import(/* @vite-ignore */ sessionPath);
    const { legalPlacements } = await import(/* @vite-ignore */ podsPath);
    const hexPath = '/src/rules/hex.ts';
    const { neighbour, neighbours, hexKey } = await import(/* @vite-ignore */ hexPath);
    const { hexCenter } = await import(/* @vite-ignore */ geometryPath);
    document.body.replaceChildren();
    const app = new Application();
    await app.init({ width: innerWidth, height: innerHeight, background: 0xf6f0e5, preference: 'webgl' });
    document.body.append(app.canvas);
    const initial = eveningFixture('initial', 40), board = createBoardView(initial.game.board);
    const b = board.bounds, phone = innerWidth < 650;
    const scale = Math.min((phone ? innerWidth * 0.88 : innerWidth * 0.62) / (b.maxX - b.minX), (phone ? innerHeight * 0.43 : innerHeight * 0.57) / (b.maxY - b.minY), 1.25);
    board.view.position.set((phone ? innerWidth * 0.5 : innerWidth * 0.37) - (b.minX + b.maxX) / 2 * scale, (phone ? innerHeight * 0.31 : innerHeight * 0.43) - (b.minY + b.maxY) / 2 * scale); board.view.scale.set(scale); app.stage.addChild(board.view);
    const transform = [board.view.x, board.view.y, scale, scale];
    const island = new Set(initial.game.board.island.hexes.map((h: any) => hexKey(h)));
    const legal = legalPlacements(initial.game.board, initial.game.drift.pods[1]).filter((p: any) => p.direction === 0);
    const edge = (h: any) => neighbours(h).some((n: any) => !island.has(hexKey(n)));
    const placement = legal.find((p: any) => edge(p.anchor) || edge(neighbour(p.anchor, 0)));
    if (!placement) throw new Error("No legal edge placement");
    const isEdge = edge(placement.anchor) || edge(neighbour(placement.anchor, 0));
    const expected = [hexKey(placement.anchor), hexKey(neighbour(placement.anchor, 0))];
    let settled: string[] = [];
    let time = 0, callback = () => {}, requests = 0, cancels = 0, reduced = false;
    const clock = { now: () => time, request: (cb: () => void) => { callback = cb; requests++; return requests; }, cancel: () => { cancels++; } };
    let targets: any[] = [];
    const wrapped = { snap: board.snap, update: board.update, settle(hexes: any) {
      settled = hexes.map(hexKey);
      const tiles = board.view.children[0].children.slice(1, 1 + initial.game.board.island.hexes.length);
      targets = hexes.map((h: any) => tiles[initial.game.board.island.hexes.findIndex((v: any) => v.q === h.q && v.r === h.r)]);
      return board.settle(hexes, { clock, duration: 100, reducedMotion: reduced });
    } };
    const session = createEveningSession(initial, app.canvas, app.screen, wrapped);
    document.body.append(session.element);
    const place = () => {
      (session.element.querySelector('[data-slot="1"]') as HTMLButtonElement).click();
      const p = hexCenter(placement.anchor, 40), rect = app.canvas.getBoundingClientRect();
      const x = rect.left + (board.view.x + p.x * scale) * rect.width / app.screen.width, y = rect.top + (board.view.y + p.y * scale) * rect.height / app.screen.height;
      for (const type of ['pointerdown', 'pointerup']) app.canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 }));
    };
    const snapshot = () => {
      const tiles = board.view.children[0].children.slice(1, 1 + initial.game.board.island.hexes.length);
      const tileViews = [placement.anchor, neighbour(placement.anchor, 0)].map((h: any) => tiles[initial.game.board.island.hexes.findIndex((v: any) => v.q === h.q && v.r === h.r)]);
      const boardRect = [board.view.x + b.minX * board.view.scale.x, board.view.y + b.minY * board.view.scale.y, board.view.x + b.maxX * board.view.scale.x, board.view.y + b.maxY * board.view.scale.y];
      const tileRects = tileViews.map((t: any) => { const r = t.getBounds(); return [r.minX, r.minY, r.maxX, r.maxY]; });
      return { isEdge, boardRect, tileRects, viewport: [app.screen.width, app.screen.height], expected, settled, transformExpected: transform, targets: targets.map(t => t.destroyed ? null : [t.alpha, t.scale.x, t.scale.y]), others: tiles.filter((t: any) => !targets.includes(t)).every((t: any) => t.alpha === 1 && t.scale.x === 1 && t.scale.y === 1), transform: [board.view.x, board.view.y, board.view.scale.x, board.view.scale.y], requests, cancels, cells: [...session.state.game.board.cells.keys()].sort(), history: session.state.game.history.length };
    };
    (window as any).evidence = { place, snapshot, render: () => app.renderer.render(app.stage), tick: (t: number) => { time = t; callback(); }, stale: () => callback(), undo: () => (session.element.querySelector('.undo') as HTMLButtonElement).click(), reduced: () => { reduced = true; }, normal: () => { reduced = false; time = 0; }, destroy: () => session.destroy(), destroyApp: () => app.destroy(true, { children: true }) };
  });
  const run = (action: string) => page.evaluate(a => (window as any).evidence[a](), action);
  const snapshot = () => page.evaluate(() => (window as any).evidence.snapshot());
  const tick = (time: number) => page.evaluate(t => (window as any).evidence.tick(t), time);
  const check = async (alpha: number, scale: number) => {
    const s = await snapshot();
    expect(s.targets).toHaveLength(2);
    for (const t of s.targets) { expect(t[0]).toBeCloseTo(alpha); expect(t[1]).toBeCloseTo(scale); expect(t[2]).toBeCloseTo(scale); }
    expect(s.others).toBe(true); expect(s.transform).toEqual(s.transformExpected); expect(s.settled).toEqual(s.expected);
  };
  const shot = async (name: string) => { await run('render'); await page.screenshot({ path: testInfo.outputPath(`${name}.png`) }); };
  const initial = await snapshot();
  expect(initial.isEdge).toBe(true);
  for (const rect of [initial.boardRect, ...initial.tileRects]) {
    expect(rect[0]).toBeGreaterThanOrEqual(5); expect(rect[1]).toBeGreaterThanOrEqual(5);
    expect(rect[2]).toBeLessThanOrEqual(initial.viewport[0] - 5); expect(rect[3]).toBeLessThanOrEqual(initial.viewport[1] - 5);
  }
  const initialCells = initial.cells;
  await run('place'); expect((await snapshot()).history).toBe(1);
  await check(0.5, 0.85); await shot('settle-start');
  await tick(50); await check(0.75, 0.925); await shot('settle-mid');
  await tick(100); await check(1, 1); await shot('settle-final');
  await run('undo'); await run('reduced'); const requests = (await snapshot()).requests;
  await run('place'); await check(1, 1); expect((await snapshot()).requests).toBe(requests); await shot('settle-reduced-motion');
  await run('undo'); await run('normal'); await run('place');
  const beforeUndo = await snapshot(); await run('undo');
  expect((await snapshot()).history).toBe(0); expect((await snapshot()).cancels).toBeGreaterThan(beforeUndo.cancels);
  const undone = await snapshot(); expect(undone.cells).toEqual(initialCells);
  await run('stale'); expect(await snapshot()).toEqual(undone); await shot('settle-undo');
  await run('place'); const beforeDestroy = await snapshot(); await run('destroy'); await run('stale');
  const afterDestroy = await snapshot(); expect(afterDestroy.cancels).toBeGreaterThan(beforeDestroy.cancels); expect(afterDestroy.targets).toEqual([[1, 1, 1], [1, 1, 1]]); expect(afterDestroy.requests).toBe(beforeDestroy.requests);
  await run('destroyApp');
  const fsPath = 'node:fs/promises';
  const { stat } = await import(fsPath);
  for (const name of ['settle-start', 'settle-mid', 'settle-final', 'settle-reduced-motion', 'settle-undo']) expect((await stat(testInfo.outputPath(`${name}.png`))).size).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
