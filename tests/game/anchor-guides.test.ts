import { expect, it } from 'vitest';
import { createBoardView } from '../../src/game/board-view';
import { eveningFixture } from '../../src/game/evening-fixture';
import { rotate } from '../../src/game/evening-controller';
import { BOARD_HEX_SIZE as size } from '../../src/game/critter-presentation';
import { hexCenter, hexCorners } from '../../src/game/geometry';
import { legalPlacements } from '../../src/rules/pods';

it('draws only current legal anchors and destroys guides on every transition', () => {
  const idle = eveningFixture('initial', size), selected = eveningFixture('selected', size);
  const board = createBoardView(idle.game.board);
  const content = () => board.view.children[0];
  const guide = () => content().children.find(child => child.label === 'anchor-guides') as any;
  expect(content().children.length).toBe(idle.game.board.island.hexes.length + idle.game.residents.length + 1);
  board.update(idle); expect(guide()).toBeUndefined();
  const check = (state: typeof selected) => {
    board.update(state);
    const g = guide(); expect(g).toBeDefined();
    expect(content().children.indexOf(g)).toBe(state.game.board.island.hexes.length);
    const path = g.context.instructions[0].data.path.instructions;
    const moves = path.filter((i: any) => i.action === 'moveTo').map((i: any) => i.data);
    const expected = legalPlacements(state.game.board, state.selection!.pod).filter(p => p.direction === state.selection!.direction);
    expect(moves.length).toBe(expected.length * 24);
    const corner = hexCorners(size - 5);
    for (const p of expected) {
      const c = hexCenter(p.anchor, size);
      expect(moves.some((m: number[]) => Math.abs(m[0] - c.x - corner[0]) < 0.001 && Math.abs(m[1] - c.y - corner[1]) < 0.001)).toBe(true);
    }
    return g;
  };
  const first = check(selected), rotated = rotate(selected);
  const second = check(rotated); expect(first.destroyed).toBe(true);
  const legal = eveningFixture('legal', size); check(legal); expect(second.destroyed).toBe(true);
  const overlay = board.view.children[1];
  expect(overlay.children.length).toBe(2);
  expect((overlay.children[0].children[0] as any).context.instructions.length).toBeGreaterThan(0);
  const old = guide(); board.update(eveningFixture('placed', size)); expect(old.destroyed).toBe(true); expect(guide()).toBeUndefined();
  board.update({ ...selected, game: { ...selected.game, phase: 'dawn' } } as typeof selected); expect(guide()).toBeUndefined();
  board.view.destroy({ children: true });
});
