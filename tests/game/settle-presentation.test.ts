import { describe, expect, it } from 'vitest';
import { createBoardView, type SettleClock } from '../../src/game/board-view';
import { eveningFixture } from '../../src/game/evening-fixture';
import { BOARD_HEX_SIZE } from '../../src/game/critter-presentation';
import { parseHexKey } from '../../src/rules/hex';

function setup() {
  const state = eveningFixture('placed', BOARD_HEX_SIZE);
  const before = eveningFixture('initial', BOARD_HEX_SIZE);
  const keys = [...state.game.board.cells.keys()].filter(k => !before.game.board.cells.has(k));
  const hexes = keys.map(parseHexKey) as [ReturnType<typeof parseHexKey>, ReturnType<typeof parseHexKey>];
  const board = createBoardView(state.game.board);
  const tiles = board.view.children[0].children.slice(1, 1 + state.game.board.island.hexes.length);
  const targets = hexes.map(h => tiles[state.game.board.island.hexes.findIndex(x => x.q === h.q && x.r === h.r)]);
  let time = 0, callback = () => {};
  const clock: SettleClock = { now: () => time, request: cb => { callback = cb; return 1; }, cancel: () => {} };
  return { state, board, tiles, targets, hexes, clock, tick: (t: number) => { time = t; callback(); } };
}
describe('settle presentation', () => {
  it('animates only the two planted tiles without changing the board or transform', () => {
    const f = setup(); const snapshot = [...f.state.game.board.cells];
    f.board.view.position.set(20, 30); f.board.view.scale.set(0.7); f.board.view.rotation = 0.3;
    f.board.settle(f.hexes, { clock: f.clock, duration: 100 });
    expect(f.targets.map(t => t.alpha)).toEqual([0.5, 0.5]);
    expect(f.tiles.filter(t => !f.targets.includes(t)).every(t => t.alpha === 1)).toBe(true);
    f.tick(50); expect(f.targets[0].alpha).toBe(0.75);
    f.tick(100); expect(f.targets[0].alpha).toBe(1); expect(f.targets[0].scale.x).toBe(1);
    expect([...f.state.game.board.cells]).toEqual(snapshot);
    expect([f.board.view.x, f.board.view.y, f.board.view.scale.x, f.board.view.rotation]).toEqual([20, 30, 0.7, 0.3]);
  });
  it('honors reduced motion and rejects invalid targets', () => {
    const f = setup(); f.board.settle(f.hexes, { clock: f.clock, reducedMotion: true });
    expect(f.targets[0].alpha).toBe(1);
    expect(() => f.board.settle([f.hexes[0], f.hexes[0]], { clock: f.clock })).toThrow();
  });
  it('cancels and disposes idempotently and ignores stale callbacks', () => {
    const f = setup(); const handle = f.board.settle(f.hexes, { clock: f.clock });
    handle.cancel(); handle.dispose(); handle.cancel(); f.tick(50);
    expect(f.targets[0].alpha).toBe(1); expect(f.targets[0].scale.x).toBe(1);
  });
});
