import { test, expect } from '@playwright/test';

test('ghost halves retain terrain, chime and legality drawing cues', async ({ page }) => {
  await page.goto('/?evening=legal');
  const result = await page.evaluate(async () => {
    const f = '/src/game/evening-fixture.ts', b = '/src/game/board-view.ts';
    const { eveningFixture } = await import(/* @vite-ignore */ f);
    const { createBoardView } = await import(/* @vite-ignore */ b);
    const base = eveningFixture('legal', 40);
    const board = createBoardView(base.game.board);
    const terrains = ['moss', 'pond', 'moonflower', 'stone'];
    const signatures: string[] = [];
    let chimeAddsDrawing = true, secondChimeAddsDrawing = true, halvesMatch = true, illegalDiffers = true;
    const instructions = (graphics: any) => JSON.stringify(graphics.context.instructions, (key, value) => key === "texture" || key === "uid" || key === "style" ? undefined : value);
    for (const terrain of terrains) {
      const half = { terrain, chime: false };
      const state = { ...base, selection: { ...base.selection!, pod: { id: 'controlled', halves: [half, half] } } };
      board.update(state);
      const overlay = board.view.children[1] as any;
      const first = overlay.children[0], second = overlay.children[1];
      const mark = instructions(first.children[1]);
      signatures.push(mark);
      halvesMatch &&= mark === instructions(second.children[1]) && first.children[1].context.instructions.some((i: any) => i.data.path.instructions.length > 0);
      const legalShape = instructions(first.children[0]);
      const withChime = { ...state, selection: { ...state.selection, pod: { id: 'controlled', halves: [{ ...half, chime: true }, half] } } };
      board.update(withChime);
      chimeAddsDrawing &&= instructions((board.view.children[1] as any).children[0].children[1]) !== mark;
      const withSecondChime = { ...state, selection: { ...state.selection, pod: { id: 'controlled', halves: [half, { ...half, chime: true }] } } };
      board.update(withSecondChime);
      const secondChimeOverlay = board.view.children[1] as any;
      secondChimeAddsDrawing &&= instructions(secondChimeOverlay.children[1].children[1]) !== mark
        && instructions(secondChimeOverlay.children[0].children[1]) === mark;
      board.update({ ...state, selection: { ...state.selection, anchor: { q: 0, r: 0 } } });
      illegalDiffers &&= instructions((board.view.children[1] as any).children[0].children[0]) !== legalShape;
    }
    board.view.destroy({ children: true });
    return { unique: new Set(signatures).size, chimeAddsDrawing, secondChimeAddsDrawing, halvesMatch, illegalDiffers };
  });
  expect(result).toEqual({ unique: 4, chimeAddsDrawing: true, secondChimeAddsDrawing: true, halvesMatch: true, illegalDiffers: true });
});

test('ghost screenshots', async ({ page }, testInfo) => {
  for (const fixture of ['legal', 'illegal', 'chime', 'edge']) {
    await page.goto(`/?evening=${fixture}`);
    await expect(page.locator(`[data-fixture="${fixture}"]`)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`${fixture}.png`) });
  }
});
