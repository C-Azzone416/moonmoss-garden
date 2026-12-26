import { describe, expect, it } from 'vitest';
import { newGame, visibleVisitors, type GardenIsland, type Pod } from '../src/rules';

function content(): GardenIsland {
  return {
    shape: { id: 'test', name: 'Test', hexes: [{ q: 0, r: 0 }, { q: 1, r: 0 }],
      mooring: { q: 0, r: 0 }, nights: 3, stars: [1, 2, 3] },
    visitors: ['a', 'b', 'c'].map(id => ({ id, kind: 'goat-kid' as const })),
    pods: Array.from({ length: 9 }, (_, i) => ({ id: String(i), halves: [
      { terrain: 'moss' as const, chime: false }, { terrain: 'pond' as const, chime: false },
    ] as const })),
  };
}

describe('new game', () => {
  it('requires complete and sufficient content and a valid shape', () => {
    const island = content();
    expect(() => newGame({ ...island, pods: undefined } as unknown as GardenIsland, 1)).toThrow(/requires a shape/);
    expect(() => newGame({ ...island, shape: undefined as never }, 1)).toThrow(/requires a shape/);
    expect(() => newGame({ ...island, visitors: undefined as never }, 1)).toThrow(/requires a shape/);
    expect(() => newGame({ ...island, settlement: 'manual' as never }, 1)).toThrow(/settlement/i);
    expect(() => newGame({ ...island, visitors: [] }, 1)).toThrow(/exactly one visitor per night/);
    expect(() => newGame({ ...island, visitors: [...island.visitors, { id: 'd', kind: 'goat-kid' }] }, 1)).toThrow(/exactly one visitor per night/);
    expect(() => newGame({ ...island, visitors: [island.visitors[0], island.visitors[0], island.visitors[2]] }, 1)).toThrow(/unique/);
    expect(() => newGame({ ...island, pods: island.pods.slice(0, 5) }, 1)).toThrow(/at least 6 pods/);
    expect(() => newGame({ ...island, shape: { ...island.shape, nights: 0 } }, 1)).toThrow(/Invalid island shape/);
  });

  it('initializes the mooring, offers and visibility deterministically', () => {
    const island = content();
    const state = newGame(island, 17);
    const again = newGame(island, 17);
    expect({ ...state, board: [...state.board.cells] }).toEqual({ ...again, board: [...again.board.cells] });
    expect(state.drift).not.toEqual(newGame(island, 18).drift);
    expect(state.board.cells.size).toBe(1);
    expect(state.board.cells.get('0,0')).toEqual({ terrain: 'stone', chime: false });
    expect(state.drift.pods).toHaveLength(3);
    expect(state.drift.bag).toHaveLength(6);
    expect([state.night, state.phase, state.floated, state.residents.length, state.history.length]).toEqual([1, 'evening', 0, 0, 0]);
    expect(visibleVisitors(state).map(v => v.id)).toEqual(['a', 'b', 'c']);
    expect(visibleVisitors({ ...state, night: 3 }).map(v => v.id)).toEqual(['c']);
  });

  it('owns the trihex turn and cell in the island, offers and reserve', () => {
    const island = content();
    const extension = { turn: 1 as 0 | 1, cell: { terrain: 'moonflower' as const, chime: true } };
    const pods = island.pods.map(p => ({ ...p, extension }));
    const state = newGame({ ...island, pods }, 7);
    extension.turn = 0;
    extension.cell.chime = false;
    for (const pod of [state.island.pods[0], state.drift.pods[0], state.drift.bag[0]]) {
      expect(pod.extension).toEqual({ turn: 1, cell: { terrain: 'moonflower', chime: true } });
      expect(Object.isFrozen(pod.extension)).toBe(true);
      expect(Object.isFrozen(pod.extension!.cell)).toBe(true);
    }
  });

  it('owns a frozen snapshot independent of caller-owned nested objects', () => {
    const island = content();
    const state = newGame(island, 7);
    const before = JSON.stringify(state.island);
    (island.shape.hexes as { q: number; r: number }[])[0].q = 42;
    (island.shape.mooring as { q: number }).q = 42;
    (island.shape.stars as unknown as number[])[0] = 42;
    (island.visitors[0] as { id: string }).id = 'changed';
    (island.pods[0] as { id: string }).id = 'changed';
    (island.pods[0].halves[0] as { chime: boolean }).chime = true;
    (island.pods as Pod[]).pop();
    expect(JSON.stringify(state.island)).toBe(before);
    expect(state.board.island.mooring.q).toBe(0);
    expect(Object.isFrozen(state.drift.pods[0].halves[0])).toBe(true);
    expect((state.board.cells as Map<string, unknown>).set).toBeUndefined();
    expect(() => { (state.island.visitors[0] as { id: string }).id = 'bad'; }).toThrow();
  });
});
