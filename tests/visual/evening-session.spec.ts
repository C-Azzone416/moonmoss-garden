import { test, expect } from '@playwright/test';

test('session maps pointer events, preserves game ownership, and tears down', async ({ page }) => {
  await page.goto('/?debug=1&evening=play');
  const result = await page.evaluate(async () => {
    const fixturePath = '/src/game/evening-fixture.ts', sessionPath = '/src/game/evening-session.ts';
    const boardPath = '/src/game/board-view.ts', geometryPath = '/src/game/geometry.ts';
    const podsPath = '/src/rules/pods.ts';
    const { eveningFixture } = await import(/* @vite-ignore */ fixturePath);
    const { createEveningSession } = await import(/* @vite-ignore */ sessionPath);
    const { createBoardView } = await import(/* @vite-ignore */ boardPath);
    const { hexCenter } = await import(/* @vite-ignore */ geometryPath);
    const { legalPlacements } = await import(/* @vite-ignore */ podsPath);
    const initial = eveningFixture('initial', 40);
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 400, height: 300, right: 410, bottom: 320, x: 10, y: 20, toJSON() {} });
    const board = createBoardView(initial.game.board);
    board.view.position.set(120, 80); board.view.scale.set(2);
    let redraws = 0, cancels = 0;
    const settled: Array<readonly [{ q: number; r: number }, { q: number; r: number }]> = [];
    const order: string[] = [];
    let stale: (() => void) | undefined, targets: any[] = [], restoredBeforeRebuild = false;
    const clock = { now: () => 0, request(callback: () => void) { stale = callback; return 1; }, cancel() {} };
    const countedBoard = { snap: board.snap, settle(hexes: typeof settled[number]) {
      settled.push(hexes); order.push('settle');
      const handle = board.settle(hexes, { clock });
      targets = board.view.children[0].children.filter((tile: any) => tile.alpha === 0.5);
      let restored = 0;
      for (const tile of targets) { const destroy = tile.destroy.bind(tile); tile.destroy = (...args: any[]) => { if (tile.alpha === 1 && tile.scale.x === 1 && tile.scale.y === 1) restored++; restoredBeforeRebuild = restored === 2; destroy(...args); }; }
      return { cancel() { cancels++; order.push('cancel'); handle.cancel(); } };
    }, update(state: typeof initial) { order.push('update'); redraws++; board.update(state); } };
    const session = createEveningSession(initial, canvas, { width: 800, height: 600 }, countedBoard);
    document.body.append(session.element);
    const card = () => (session.element.querySelector('[data-slot="1"]') as HTMLButtonElement);
    const event = (type: string, x: number, y: number, pointerType = 'mouse') => canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType, button: 0, bubbles: true }));
    const mounted = redraws;
    event('pointermove', 200, 150); event('pointerleave', 200, 150);
    const unselectedNoRedraw = redraws === mounted;
    card().click();
    const selectedRedraw = redraws === mounted + 1;
    const original = session.state.game, pod = original.drift.pods[1];
    const legal = legalPlacements(original.board, pod).filter((p: { direction: number }) => p.direction === 0).at(-1)!;
    const local = hexCenter(legal.anchor, 40);
    const x = 10 + (120 + local.x * 2) / 2, y = 20 + (80 + local.y * 2) / 2;
    event('pointermove', x, y);
    const moved = redraws;
    event('pointermove', x, y);
    const sameHexNoRedraw = redraws === moved;
    const mapped = session.state.selection?.anchor?.q === legal.anchor.q && session.state.selection?.anchor?.r === legal.anchor.r;
    const beforeLeave = session.state.game;
    event('pointerleave', x, y); event('pointerup', x, y);
    const cleared = redraws;
    event('pointerleave', x, y); event('pointercancel', x, y);
    const left = session.state.selection?.anchor === null && session.state.game === beforeLeave && redraws === cleared && cleared === moved + 1;
    event('pointerdown', x, y, 'touch'); event('pointercancel', x, y, 'touch'); event('pointerup', x, y, 'touch');
    const cancelled = session.state.selection?.anchor === null && session.state.game === original;
    event('pointerdown', 409, 319); const illegalBefore = session.state; event('pointerup', 409, 319);
    const illegal = session.state === illegalBefore && session.state.game === original && session.element.textContent!.includes('Cannot plant here');
    event('pointerdown', x, y, 'touch'); event('pointerup', x, y, 'touch');
    const planted = session.state.game !== original && session.state.game.history.length === 1;
    const settleCorrect = settled.length === 1 && settled[0][0].q === legal.anchor.q && settled[0][0].r === legal.anchor.r && settled[0][1].q === legal.anchor.q + 1 && settled[0][1].r === legal.anchor.r;
    order.length = 0;
    (session.element.querySelector('.undo') as HTMLButtonElement).click();
    stale?.();
    const cancelledBeforeUpdate = order.join(',') === 'update' && cancels === 0 && restoredBeforeRebuild;
    (session.element.querySelector('.undo') as HTMLButtonElement).click();
    const undone = session.state.game.board === original.board && session.state.game.drift === original.drift && session.state.selection?.slot === 1 && session.state.selection.pod === pod;
    event('pointerdown', x, y, 'touch'); event('pointerup', x, y, 'touch');
    order.length = 0;
    session.destroy(); session.destroy();
    const destroyCancelled = order.join(',') === 'cancel' && cancels === 1;
    const next = createEveningSession(initial, canvas, { width: 800, height: 600 }, board);
    document.body.append(next.element);
    (next.element.querySelector('[data-slot="1"]') as HTMLButtonElement).click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }));
    const remount = next.state.selection?.direction === 1 && session.state.selection === null;
    next.destroy(); canvas.remove(); board.view.destroy({ children: true });
    return { unselectedNoRedraw, selectedRedraw, sameHexNoRedraw, mapped, left, cancelled, illegal, planted, undone, remount, settleCorrect, cancelledBeforeUpdate, destroyCancelled };
  });
  expect(result).toEqual({ unselectedNoRedraw: true, selectedRedraw: true, sameHexNoRedraw: true, mapped: true, left: true, cancelled: true, illegal: true, planted: true, undone: true, remount: true, settleCorrect: true, cancelledBeforeUpdate: true, destroyCancelled: true });
});

test('only the active pointer controls placement and cancellation', async ({ page }) => {
  await page.goto('/?debug=1&evening=play');
  const result = await page.evaluate(async () => {
    const f = '/src/game/evening-fixture.ts', s = '/src/game/evening-session.ts', b = '/src/game/board-view.ts';
    const g = '/src/game/geometry.ts', p = '/src/rules/pods.ts';
    const { eveningFixture } = await import(/* @vite-ignore */ f);
    const { createEveningSession } = await import(/* @vite-ignore */ s);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const { hexCenter } = await import(/* @vite-ignore */ g);
    const { legalPlacements } = await import(/* @vite-ignore */ p);
    const initial = eveningFixture('initial', 40), board = createBoardView(initial.game.board);
    const canvas = document.createElement('canvas'); document.body.append(canvas);
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON() {} });
    const session = createEveningSession(initial, canvas, { width: 800, height: 600 }, board);
    document.body.append(session.element);
    (session.element.querySelector('[data-slot="0"]') as HTMLButtonElement).click();
    const placement = legalPlacements(initial.game.board, initial.game.drift.pods[0]).find((v: { direction: number }) => v.direction === 0);
    const a = hexCenter(placement.anchor, 40), other = { x: 500, y: 500 };
    const fire = (type: string, id: number, pos: { x: number; y: number }, pointerType = 'touch') => canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType, clientX: pos.x, clientY: pos.y, button: 0 }));
    fire('pointermove', 2, other);
    const touchHoverIgnored = session.state.selection?.anchor === null;
    fire('pointermove', 3, a, 'mouse');
    const mouseHover = session.state.selection?.anchor?.q === placement.anchor.q && session.state.selection?.anchor?.r === placement.anchor.r;
    fire('pointerleave', 3, a, 'mouse');
    const mouseClear = session.state.selection?.anchor === null;
    fire('pointerdown', 1, a);
    const held = session.state;
    fire('pointerdown', 2, other); fire('pointermove', 2, other); fire('pointerleave', 2, other); fire('pointercancel', 2, other); fire('pointerup', 2, other);
    const protectedState = session.state === held;
    fire('pointerup', 1, a);
    const placedA = session.state.game.history.length === 1 && session.state.game.board.cells.has(`${placement.anchor.q},${placement.anchor.r}`);
    (session.element.querySelector('.undo') as HTMLButtonElement).click();
    fire('pointerdown', 1, a); fire('pointercancel', 1, a); fire('pointerup', 1, a);
    const ownerCancel = session.state.selection?.anchor === null && session.state.game.history.length === 0;
    fire('pointerdown', 1, a); fire('pointerleave', 1, a); fire('pointerup', 1, a);
    const ownerLeave = session.state.selection?.anchor === null && session.state.game.history.length === 0;
    session.destroy(); canvas.remove(); board.view.destroy({ children: true });
    return { touchHoverIgnored, mouseHover, mouseClear, protectedState, placedA, ownerCancel, ownerLeave };
  });
  expect(result).toEqual({ touchHoverIgnored: true, mouseHover: true, mouseClear: true, protectedState: true, placedA: true, ownerCancel: true, ownerLeave: true });
});

test('nightfall commits once, skips, and invalidates destroyed runs', async ({ page }) => {
  await page.goto('/?debug=1&evening=play');
  const result = await page.evaluate(async () => {
    const f = '/src/game/evening-fixture.ts', s = '/src/game/evening-session.ts', b = '/src/game/board-view.ts', m = '/src/game/nightfall-motion.ts';
    const { eveningFixture } = await import(/* @vite-ignore */ f);
    const { createEveningSession } = await import(/* @vite-ignore */ s);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const { planNightfall } = await import(/* @vite-ignore */ m);
    const initial = eveningFixture('placed', 40), plan = planNightfall(initial.game);
    const callbacks: ((time: number) => void)[] = [];
    const clock = { now: () => 0, request: (cb: (time: number) => void) => { callbacks.push(cb); return callbacks.length; }, cancel: () => {} };
    const canvas = document.createElement('canvas'), board = createBoardView(initial.game.board, initial.game.residents);
    document.body.append(canvas);
    const session = createEveningSession(initial, canvas, { width: 800, height: 600 }, board, { clock, reducedMotion: () => false });
    document.body.append(session.element);
    const button = (selector: string) => session.element.querySelector(selector) as HTMLButtonElement;
    button('.nightfall').click();
    const overlay = board.view.children.at(-1)!;
    const startX = overlay.children[0].x;
    callbacks[0](500);
    const endX = plan.visitor.status === 'settled' ? (plan.visitor.path[1].q - plan.visitor.path[0].q) * Math.sqrt(3) * 40 + startX : startX;
    const middle = Math.abs(overlay.children[0].x - (startX + endX) / 2) < 0.001;
    const guarded = button('.nightfall').disabled && button('.undo').disabled && button('.pod-card').disabled && session.state.game === initial.game;
    button('.skip-motion').click();
    const completed = session.state.game === plan.finalState || JSON.stringify(session.state.game) === JSON.stringify(plan.finalState);
    const finalBoard = board.view.children.length === 2 && session.state.selection === null && session.state.game.residents.length === plan.finalState.residents.length;
    const committed = session.state;
    callbacks[1](1000);
    const stale = session.state === committed;
    session.destroy(); board.view.destroy({ children: true });
    const board2 = createBoardView(initial.game.board), next = createEveningSession(initial, canvas, { width: 800, height: 600 }, board2, { clock, reducedMotion: () => false });
    document.body.append(next.element);
    (next.element.querySelector('.nightfall') as HTMLButtonElement).click();
    const queued = callbacks.at(-1)!; next.destroy(); queued(1000);
    const destroyed = next.state.game === initial.game && board2.view.children.length === 2;
    board2.view.destroy({ children: true }); canvas.remove();
    return { middle, guarded, completed, finalBoard, stale, destroyed };
  });
  expect(result).toEqual({ middle: true, guarded: true, completed: true, finalBoard: true, stale: true, destroyed: true });
});

test('normal, reduced-motion and selected skip paths reach the same result', async ({ page }) => {
  await page.goto('/?debug=1&evening=play');
  const result = await page.evaluate(async () => {
    const f = '/src/game/evening-fixture.ts', s = '/src/game/evening-session.ts', b = '/src/game/board-view.ts', m = '/src/game/nightfall-motion.ts';
    const { eveningFixture } = await import(/* @vite-ignore */ f);
    const { createEveningSession } = await import(/* @vite-ignore */ s);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const { planNightfall } = await import(/* @vite-ignore */ m);
    const initial = eveningFixture('placed', 40), expected = planNightfall(initial.game).finalState;
    function run(mode: string) {
      const callbacks: ((time: number) => void)[] = [];
      const clock = { now: () => 0, request: (cb: (time: number) => void) => { callbacks.push(cb); return callbacks.length; }, cancel: () => {} };
      const canvas = document.createElement('canvas'), board = createBoardView(initial.game.board);
      const session = createEveningSession(initial, canvas, { width: 1, height: 1 }, board, { clock, reducedMotion: () => mode === 'reduced' });
      document.body.append(session.element);
      const skip = session.element.querySelector('.skip-motion') as HTMLButtonElement;
      if (mode === 'skip') skip.click();
      (session.element.querySelector('.nightfall') as HTMLButtonElement).click();
      const started = mode === 'normal' ? callbacks.length === 1 && session.state.game === initial.game : callbacks.length === 0;
      if (mode === 'normal') callbacks[0](1000);
      const correct = JSON.stringify(session.state.game) === JSON.stringify(expected) && session.state.selection === null && board.view.children.length === 2;
      const pressed = skip.getAttribute('aria-pressed') === String(mode === 'skip');
      session.destroy(); board.view.destroy({ children: true });
      return started && correct && pressed;
    }
    return ['normal', 'reduced', 'skip'].map(run);
  });
  expect(result).toEqual([true, true, true]);
});

test('float-away is announced through the live status', async ({ page }) => {
  await page.goto('/?debug=1&evening=play');
  const result = await page.evaluate(async () => {
    const f = '/src/game/evening-fixture.ts', s = '/src/game/evening-session.ts', b = '/src/game/board-view.ts', m = '/src/game/nightfall-motion.ts';
    const { eveningFixture } = await import(/* @vite-ignore */ f);
    const { createEveningSession } = await import(/* @vite-ignore */ s);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const { planNightfall } = await import(/* @vite-ignore */ m);
    const initial = eveningFixture('placed', 40);
    const residents = initial.game.island.shape.hexes.map((hex: unknown, i: number) => ({ id: `extra${i}`, kind: 'tortoise', hex }));
    const game = { ...initial.game, residents }, state = { ...initial, game };
    const plan = planNightfall(game), canvas = document.createElement('canvas'), board = createBoardView(game.board, residents);
    const session = createEveningSession(state, canvas, { width: 1, height: 1 }, board, { reducedMotion: () => true });
    document.body.append(session.element);
    (session.element.querySelector('.nightfall') as HTMLButtonElement).click();
    const message = session.element.querySelector('[role=status]')?.textContent;
    const correct = plan.visitor.status === 'floated' && message?.includes('found nowhere it liked') && session.state.game.floated === plan.finalState.floated;
    session.destroy(); board.view.destroy({ children: true });
    return correct;
  });
  expect(result).toBe(true);
});

test('Skip animations and system reduced motion also cover planting', async ({ page }) => {
  await page.goto('/');
  for (const mode of ['toggle', 'skip', 'system'] as const) {
    await page.emulateMedia({ reducedMotion: mode === 'system' ? 'reduce' : 'no-preference' });
    const result = await page.evaluate(async mode => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const { eveningFixture } = await load('/src/game/evening-fixture.ts');
      const { createEveningSession } = await load('/src/game/evening-session.ts');
      const { createBoardView } = await load('/src/game/board-view.ts');
      const { BOARD_HEX_SIZE } = await load('/src/game/critter-presentation.ts');
      const { legalPlacements } = await load('/src/rules/pods.ts');
      const { hexCenter } = await load('/src/game/geometry.ts');
      const initial = eveningFixture('initial', BOARD_HEX_SIZE), board = createBoardView(initial.game.board);
      const canvas = document.createElement('canvas');
      canvas.width = 800; canvas.height = 600;
      document.body.append(canvas);
      const session = createEveningSession(initial, canvas, canvas, board);
      const click = (selector: string) => session.element.querySelector(selector).click();
      const placement = legalPlacements(initial.game.board, initial.game.drift.pods[0]).find((p: { direction: number }) => p.direction === 0);
      const { x, y } = hexCenter(placement.anchor, BOARD_HEX_SIZE), rect = canvas.getBoundingClientRect();
      function plant() {
        click('[data-slot="0"]');
        for (const type of ['pointerdown', 'pointerup']) canvas.dispatchEvent(new PointerEvent(type, {
          pointerId: 1, pointerType: 'mouse', clientX: rect.x + x * rect.width / 800, clientY: rect.y + y * rect.height / 600,
        }));
      }
      const moving = () => board.view.children[0].children.filter((tile: { alpha: number; scale: { x: number } }) =>
        tile.alpha !== 1 || tile.scale.x !== 1).length;
      if (mode === 'skip') click('.skip-motion');
      plant();
      const before = moving();
      if (mode === 'toggle') click('.skip-motion');
      const after = moving(), planted = session.state.game.history.length;
      click('.undo');
      const restored = session.state.game.board === initial.game.board;
      plant();
      const replay = moving();
      click('.nightfall');
      const advanced = session.state.game.night - initial.game.night;
      session.destroy(); canvas.remove(); board.view.destroy({ children: true });
      return { before, after, planted, restored, replay, advanced };
    }, mode);
    expect(result, mode).toEqual({ before: mode === 'toggle' ? 2 : 0, after: 0, planted: 1, restored: true, replay: 0, advanced: 1 });
  }
});
