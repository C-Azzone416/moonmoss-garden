import { test, expect } from '@playwright/test';

test('settle evidence through a real session', async ({ page }, testInfo) => {
  await page.goto('/');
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
    const { hexCenter } = await import(/* @vite-ignore */ geometryPath);
    document.body.replaceChildren();
    const app = new Application();
    await app.init({ width: 600, height: 600, background: 0xf6f0e5, preference: 'webgl' });
    document.body.append(app.canvas);
    const initial = eveningFixture('initial', 40), board = createBoardView(initial.game.board);
    board.view.position.set(300, 300); board.view.scale.set(0.8); app.stage.addChild(board.view);
    let time = 0, callback = () => {}, requests = 0, cancels = 0, reduced = false;
    const clock = { now: () => time, request: (cb: () => void) => { callback = cb; requests++; return requests; }, cancel: () => { cancels++; } };
    let targets: any[] = [];
    const wrapped = { snap: board.snap, update: board.update, settle(hexes: any) {
      const tiles = board.view.children[0].children.slice(1, 1 + initial.game.board.island.hexes.length);
      targets = hexes.map((h: any) => tiles[initial.game.board.island.hexes.findIndex((v: any) => v.q === h.q && v.r === h.r)]);
      return board.settle(hexes, { clock, duration: 100, reducedMotion: reduced });
    } };
    const session = createEveningSession(initial, app.canvas, app.screen, wrapped);
    document.body.append(session.element);
    const place = () => {
      (session.element.querySelector('[data-slot="1"]') as HTMLButtonElement).click();
      const legal = legalPlacements(session.state.game.board, session.state.game.drift.pods[1]).filter((p: any) => p.direction === 0).at(-1);
      const p = hexCenter(legal.anchor, 40), rect = app.canvas.getBoundingClientRect();
      const x = rect.left + (300 + p.x * 0.8) * rect.width / 600, y = rect.top + (300 + p.y * 0.8) * rect.height / 600;
      for (const type of ['pointerdown', 'pointerup']) app.canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 }));
    };
    const snapshot = () => {
      const tiles = board.view.children[0].children.slice(1, 1 + initial.game.board.island.hexes.length);
      return { targets: targets.map(t => t.destroyed ? null : [t.alpha, t.scale.x, t.scale.y]), others: tiles.filter((t: any) => !targets.includes(t)).every((t: any) => t.alpha === 1 && t.scale.x === 1 && t.scale.y === 1), transform: [board.view.x, board.view.y, board.view.scale.x, board.view.scale.y], requests, cancels, cells: [...session.state.game.board.cells.keys()].sort(), history: session.state.game.history.length };
    };
    (window as any).evidence = { place, snapshot, tick: (t: number) => { time = t; callback(); }, stale: () => callback(), undo: () => (session.element.querySelector('.undo') as HTMLButtonElement).click(), reduced: () => { reduced = true; }, normal: () => { reduced = false; time = 0; }, destroy: () => session.destroy() };
  });
  const run = (action: string) => page.evaluate(a => (window as any).evidence[a](), action);
  const snapshot = () => page.evaluate(() => (window as any).evidence.snapshot());
  const tick = (time: number) => page.evaluate(t => (window as any).evidence.tick(t), time);
  const check = async (alpha: number, scale: number) => {
    const s = await snapshot();
    expect(s.targets).toHaveLength(2);
    for (const t of s.targets) { expect(t[0]).toBeCloseTo(alpha); expect(t[1]).toBeCloseTo(scale); expect(t[2]).toBeCloseTo(scale); }
    expect(s.others).toBe(true); expect(s.transform).toEqual([300, 300, 0.8, 0.8]);
  };
  const shot = (name: string) => page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
  const initialCells = (await snapshot()).cells;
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
});
