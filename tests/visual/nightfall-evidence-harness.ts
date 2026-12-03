import type { Page } from '@playwright/test';

/** Sets up the deterministic real-Pixi nightfall gallery in the browser. */
export async function setupNightfallEvidence(page: Page, fixture: 'settled' | 'float' = 'settled', reducedMotion = false) {
  await page.evaluate(async ({ fixture, reducedMotion }) => {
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
    const residents = fixture === 'float' ? base.game.island.shape.hexes.map((hex: any, i: number) => ({ id: `extra${i}`, kind: 'tortoise', hex })) : [resident];
    const initial = { ...base, game: { ...base.game, residents } };
    const plan = planNightfall(initial.game);
    const stage = document.querySelector('#stage')!; stage.replaceChildren();
    document.querySelector('#overlay')!.replaceChildren();
    const app = new Application();
    await app.init({ background: PALETTE.sky, resizeTo: window, antialias: true, autoDensity: true, resolution: window.devicePixelRatio });
    stage.appendChild(app.canvas); app.stop();
    const board = createBoardView(initial.game.board, initial.game.residents);
    let lastToken: number[] | null = null;
    const addOverlay = board.addNightfallOverlay;
    board.addNightfallOverlay = (view: any) => {
      const remove = view.removeChildren.bind(view);
      view.removeChildren = (...args: Parameters<typeof view.removeChildren>) => {
        const token = view.children[0];
        if (token) lastToken = [token.x, token.y, token.alpha, token.scale.x, token.scale.y];
        return remove(...args);
      };
      addOverlay(view);
    };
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
    const session = createEveningSession(initial, app.canvas, app.screen, board, { clock, reducedMotion: () => reducedMotion });
    document.querySelector('#overlay')!.appendChild(session.element);
    const serialize = (value: unknown) => JSON.stringify(value, (_key, item) => item instanceof Map ? [...item.entries()] : item);
    const snapshot = () => {
      const overlay = board.view.children.length > 2 ? board.view.children.at(-1) : null;
      const token = overlay?.children[0], badge = overlay?.children[1];
      const rect = { minX: board.view.x + bounds.minX * scale, minY: board.view.y + bounds.minY * scale, maxX: board.view.x + bounds.maxX * scale, maxY: board.view.y + bounds.maxY * scale };
      const target = (hex: any) => { const pt = hexCenter(hex, 43); return [pt.x, pt.y]; };
      // Board tokens are critter art plus a heart badge (paper, text), labelled by kind.
      const rendered = (board.view.children[0] as any).children.filter((n: any) => typeof n.label === 'string' && n.label.startsWith('critter:'))
        .map((n: any) => ({ x: n.x, y: n.y, hearts: n.children[1].children[1].text }));
      const expected = session.state.game.residents.map((r: any) => ({ ...hexCenter(r.hex, 43), hearts: `♥ ${allHearts(session.state.game.board, session.state.game.residents).get(r.id)}` }));
      return { rendered, expected, plan: { visitor: plan.visitor, residents: plan.residents }, target: plan.visitor.path.map(target),
        token: token && [token.x, token.y, token.alpha, token.scale.x, token.scale.y],
        tokenRect: token && [board.view.x + (token.x - 20) * scale, board.view.y + (token.y - 23) * scale, board.view.x + (token.x + 20) * scale, board.view.y + (token.y + 17) * scale],
        badge: badge && [badge.x, badge.y, badge.scale.x, badge.scale.y, badge.children[1].text],
        boardRect: [rect.minX, rect.minY, rect.maxX, rect.maxY], viewport: [w, h],
        children: board.view.children.length, lastToken, kind: initial.game.island.visitors[initial.game.night - 1].kind, floated: session.state.game.floated, message: session.element.querySelector('[role=status]')?.textContent, residents: session.state.game.residents,
        hearts: [...allHearts(session.state.game.board, session.state.game.residents)], cells: [...session.state.game.board.cells.entries()], phase: session.state.game.phase,
        requests: callbacks.length, cancelled, final: serialize(session.state.game) === serialize(plan.finalState) };
    };
    (window as any).nightfallEvidence = { snapshot, tick: (t: number) => { now = t; callbacks.at(-1)!(t); },
      stale: () => callbacks.forEach(cb => cb(1000)), render: () => { app.renderer.render(app.stage); const pixels = app.renderer.extract.pixels(app.stage).pixels; let hash = 2166136261, colors = new Set<number>(); for (let i = 0; i < pixels.length; i += 4) { const color = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]; colors.add(color); hash = Math.imul(hash ^ color, 16777619); } return { hash, colors: colors.size }; },
      destroy: () => { session.destroy(); app.destroy(true, { children: true }); },
      destroyActive: () => { const other = createBoardView(initial.game.board, initial.game.residents); const next = createEveningSession(initial, app.canvas, app.screen, other, { clock, reducedMotion: () => false }); document.querySelector('#overlay')!.appendChild(next.element); (next.element.querySelector('.nightfall') as HTMLButtonElement).click(); const queued = callbacks.at(-1)!; next.destroy(); const count = callbacks.length; queued(1000); const ok = next.state.game === initial.game && other.view.children.length === 2 && callbacks.length === count; other.view.destroy({ children: true }); return ok; } };
  }, { fixture, reducedMotion });
}
