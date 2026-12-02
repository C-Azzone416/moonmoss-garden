import { describe, expect, it } from 'vitest';
import { eveningFixture } from '../../src/game/evening-fixture';
import { ghost } from '../../src/game/evening-controller';
import { BOARD_HEX_SIZE } from '../../src/game/critter-presentation';
import { createBoardView } from '../../src/game/board-view';
import { hexCenter } from '../../src/game/geometry';

const fixture = (name: Parameters<typeof eveningFixture>[0]) => eveningFixture(name, BOARD_HEX_SIZE);
describe('board-only evening fixture', () => {
  it('produces deterministic offers and meaningful transition states', () => {
    const initial = fixture('initial'), selected = fixture('selected'), legal = fixture('legal');
    const illegal = fixture('illegal'), placed = fixture('placed'), undone = fixture('undone');
    expect(initial.game.drift.pods).toEqual(fixture('initial').game.drift.pods);
    expect(initial.game.drift.pods).toHaveLength(3);
    expect(selected.selection?.slot).toBe(0);
    expect(ghost(selected)).toBeNull();
    expect(ghost(legal)?.legal).toBe(true);
    expect(ghost(illegal)?.legal).toBe(false);
    expect(placed.game.board.cells.size).toBe(initial.game.board.cells.size + 2);
    expect(undone.game.board.cells.size).toBe(initial.game.board.cells.size);
    expect(undone.game.drift.pods).toEqual(initial.game.drift.pods);
  });
  it('maps global positions through the board transform before snapping', () => {
    const selected = fixture('selected');
    const board = createBoardView(selected.game.board);
    board.view.position.set(120, 80); board.view.scale.set(0.75); board.view.rotation = 0.2;
    const target = { q: 1, r: 0 };
    const global = board.view.toGlobal(hexCenter(target, BOARD_HEX_SIZE));
    expect(board.snap(selected, global).selection?.anchor).toEqual(target);
    expect(board.snap(board.snap(selected, global), null).selection?.anchor).toBeNull();
  });
});
