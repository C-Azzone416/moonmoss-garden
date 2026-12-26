import { test, expect } from '@playwright/test';

test('ghost halves retain terrain, chime and legality drawing cues', async ({ page }) => {
  await page.goto('/?debug=1&evening=legal');
  const result = await page.evaluate(async () => {
    const f = '/src/game/evening-fixture.ts', b = '/src/game/board-view.ts';
    const { eveningFixture } = await import(/* @vite-ignore */ f);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const base = eveningFixture('legal', 40);
    const board = createBoardView(base.game.board);
    const terrains = ['moss', 'pond', 'moonflower', 'stone'];
    const signatures: string[] = [];
    let chimeAddsDrawing = true, secondChimeAddsDrawing = true, halvesMatch = true, legalityCross = true;
    const instructions = (graphics: any) => JSON.stringify(graphics.context.instructions, (key, value) => key === "texture" || key === "uid" || key === "style" ? undefined : value);
    const invalidMarks = (half: any) => half.children.filter((child: any) => child.label === 'invalid-mark');
    const cross = [
      { action: 'moveTo', data: [-18, -18] }, { action: 'lineTo', data: [18, 18] },
      { action: 'moveTo', data: [18, -18] }, { action: 'lineTo', data: [-18, 18] },
    ];
    const hasCross = (half: any) => {
      const marks = invalidMarks(half);
      if (marks.length !== 1) return false;
      const drawing = marks[0].context.instructions;
      return drawing.length === 2 && drawing.every((instruction: any) => instruction.action === 'stroke'
        && JSON.stringify(instruction.data.path.instructions.slice(-cross.length)) === JSON.stringify(cross));
    };
    for (const terrain of terrains) {
      const half = { terrain, chime: false };
      const state = { ...base, selection: { ...base.selection!, pod: { id: 'controlled', halves: [half, half] } } };
      board.update(state);
      const overlay = board.view.children[1] as any;
      const first = overlay.children[0], second = overlay.children[1];
      const mark = instructions(first.children[1]);
      signatures.push(mark);
      halvesMatch &&= mark === instructions(second.children[1]) && first.children[1].context.instructions.some((i: any) => i.data.path.instructions.length > 0);
      legalityCross &&= overlay.children.every((half: any) => invalidMarks(half).length === 0);
      const withChime = { ...state, selection: { ...state.selection, pod: { id: 'controlled', halves: [{ ...half, chime: true }, half] } } };
      board.update(withChime);
      // The ghost has no ink cross: the terrain mark is unchanged and a separate gold labelled key sits on the flagged half only.
      const chimed = (board.view.children[1] as any).children;
      const key = (h: any) => h.children.filter((c: any) => c.label === 'chime-key');
      chimeAddsDrawing &&= instructions(chimed[0].children[1]) === mark && key(chimed[0]).length === 1 && key(chimed[1]).length === 0
        && key(chimed[0])[0].context.instructions.some((i: any) => i.action === 'fill' && i.data.style.color === 0xf2cf63)
        && key(chimed[0])[0].x === 20 && key(chimed[0])[0].y === -7;
      const withSecondChime = { ...state, selection: { ...state.selection, pod: { id: 'controlled', halves: [half, { ...half, chime: true }] } } };
      board.update(withSecondChime);
      const secondChimeOverlay = board.view.children[1] as any;
      secondChimeAddsDrawing &&= instructions(secondChimeOverlay.children[1].children[1]) === mark
        && instructions(secondChimeOverlay.children[0].children[1]) === mark
        && secondChimeOverlay.children[1].children.filter((c: any) => c.label === 'chime-key').length === 1
        && secondChimeOverlay.children[0].children.every((c: any) => c.label !== 'chime-key');
      board.update({ ...state, selection: { ...state.selection, anchor: { q: 0, r: 0 } } });
      legalityCross &&= (board.view.children[1] as any).children.every(hasCross);
    }
    board.view.destroy({ children: true });
    return { unique: new Set(signatures).size, chimeAddsDrawing, secondChimeAddsDrawing, halvesMatch, legalityCross };
  });
  expect(result).toEqual({ unique: 4, chimeAddsDrawing: true, secondChimeAddsDrawing: true, halvesMatch: true, legalityCross: true });
});

test('ghost redraw and clear destroy old graphics recursively', async ({ page }) => {
  await page.goto('/?debug=1&evening=legal');
  const result = await page.evaluate(async () => {
    const f = '/src/game/evening-fixture.ts', b = '/src/game/board-view.ts';
    const { eveningFixture } = await import(/* @vite-ignore */ f);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const legal = eveningFixture('legal', 40), clear = eveningFixture('selected', 40);
    const board = createBoardView(legal.game.board);
    const overlay = board.view.children[1];
    const capture = () => overlay.children.flatMap((half: any) => [half, ...half.children]);
    let destroyed = true, currentIntact = true;
    board.update(legal);
    for (let i = 0; i < 3; i++) {
      const old = capture();
      currentIntact &&= old.length === 6 && old.every((item: any) => !item.destroyed);
      board.update(legal);
      destroyed &&= old.every((item: any) => item.destroyed);
      currentIntact &&= board.view.children.length === 2 && board.view.children[1] === overlay && capture().length === 6;
    }
    const old = capture();
    board.update(clear);
    destroyed &&= old.every((item: any) => item.destroyed);
    currentIntact &&= overlay.children.length === 0 && board.view.children[1] === overlay && !overlay.destroyed;
    board.update(clear);
    currentIntact &&= overlay.children.length === 0 && board.view.children[1] === overlay;
    board.update(legal);
    currentIntact &&= capture().length === 6 && capture().every((item: any) => !item.destroyed);
    board.view.destroy({ children: true });
    return { destroyed, currentIntact };
  });
  expect(result).toEqual({ destroyed: true, currentIntact: true });
});

test('ghost screenshots', async ({ page }, testInfo) => {
  for (const fixture of ['legal', 'illegal', 'chime', 'edge']) {
    await page.goto(`/?debug=1&evening=${fixture}`);
    await expect(page.locator(`[data-fixture="${fixture}"]`)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`${fixture}.png`) });
  }
});
