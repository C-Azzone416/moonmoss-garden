import { expect, it } from 'vitest';
import { createBoardView } from '../../src/game/board-view';
import { eveningFixture } from '../../src/game/evening-fixture';
import { eveningController, ghost, rotate, select, snap } from '../../src/game/evening-controller';
import { BOARD_HEX_SIZE as size } from '../../src/game/critter-presentation';
import { hexCenter, hexCorners } from '../../src/game/geometry';
import { wildHexes } from '../../src/rules/board';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../../src/content/first-playable';
import { newGame } from '../../src/rules/game';

it('dashes every empty island hex equally, independent of pod, rotation and fit', () => {
  const idle = eveningController(newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED)), selected = select(idle, 0);
  const board = createBoardView(idle.game.board);
  const content = () => board.view.children[0];
  const guide = () => content().children.find(child => child.label === 'empty-ground-guides') as any;
  board.update(idle); expect(guide()).toBeUndefined();
  const check = (state: typeof selected) => {
    board.update(state);
    const g = guide(); expect(g).toBeDefined();
    const path = g.context.instructions[0].data.path.instructions;
    const moves = path.filter((i: any) => i.action === 'moveTo').map((i: any) => i.data);
    const expected = wildHexes(state.game.board);
    expect(moves.length).toBe(expected.length * 24);
    const corner = hexCorners(size - 5);
    for (const h of expected) {
      const c = hexCenter(h, size);
      expect(moves.some((m: number[]) => Math.abs(m[0] - c.x - corner[0]) < 0.001 && Math.abs(m[1] - c.y - corner[1]) < 0.001)).toBe(true);
    }
    return JSON.stringify(path);
  };
  const first = check(selected), old = guide();
  const invalid = snap(selected, hexCenter({ q: -1, r: 0 }, size), size);
  const legal = snap(selected, hexCenter({ q: -2, r: 0 }, size), size);
  expect(ghost(invalid)?.legal).toBe(false); expect(ghost(legal)?.legal).toBe(true);
  expect(check(invalid)).toBe(first); expect(old.destroyed).toBe(true);
  const overlay = board.view.children[1];
  const positions = overlay.children.map(half => [half.x, half.y]);
  expect(check(rotate(invalid))).toBe(first);
  expect(overlay.children.map(half => [half.x, half.y])).not.toEqual(positions);
  expect(check(legal)).toBe(first); expect(check(select(selected, 1))).toBe(first);
  expect(overlay.children.length).toBe(0);
  for (const state of [eveningFixture('placed', size), { ...selected, game: { ...selected.game, phase: 'dawn' } }] as typeof selected[]) {
    const previous = guide(); board.update(state); expect(previous?.destroyed ?? true).toBe(true); expect(guide()).toBeUndefined();
  }
  board.view.destroy({ children: true });
});
