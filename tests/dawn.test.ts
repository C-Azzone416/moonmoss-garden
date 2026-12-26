import { describe, expect, it } from 'vitest';
import { allHearts, createBoard, dawnScore, legalPlacements, newGame, plant, playGarden, visibleVisitors, type GardenIsland, type GameState, type Critter, type Terrain } from '../src/rules';

function island(nights = 9): GardenIsland {
  return { shape: { id: 'line', name: 'Line', nights, stars: [10, 20, 30], mooring: { q: 0, r: 0 },
    hexes: Array.from({ length: 19 }, (_, q) => ({ q, r: 0 })) },
    visitors: Array.from({ length: nights }, (_, i) => ({ id: String(i), kind: 'roly-poly' as const })),
    pods: Array.from({ length: nights + 3 }, (_, i) => ({ id: String(i), halves: [
      { terrain: 'moss' as const, chime: false }, { terrain: 'moss' as const, chime: false }] })) };
}
const choose = (s: GameState) => ({ driftIndex: 0, placement: legalPlacements(s.board, s.drift.pods[0])[0] });

describe('dawn and headless play', () => {
  it('plays nine nights and scores the final board', () => {
    const calls: number[] = []; let first: GameState | undefined;
    const result = playGarden(island(), 7, s => {
      first ??= s; calls.push(s.night);
      expect(Object.isFrozen(s)).toBe(true);
      expect((s.board.cells as Map<string, unknown>).set).toBeUndefined();
      return choose(s);
    });
    expect(calls).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(first!.board.cells.size).toBe(1);
    expect([...allHearts(result.state.board, result.state.residents).values()]).toEqual([3,3,3,3,3,3,3,3,3]);
    expect(result.score).toEqual({ hearts: 27, quilt: 18, fullMoon: 4, total: 49, stars: 3 });
    expect(Object.isFrozen(result.score)).toBe(true);
    const replay = playGarden(island(), 7, choose);
    expect([...replay.state.board.cells]).toEqual([...result.state.board.cells]);
    expect(replay.state.residents).toEqual(result.state.residents);
    expect(replay.score).toEqual(result.score);
    expect(() => dawnScore(newGame(island(), 7))).toThrow(/dawn/);
  });
  it('scores star boundaries and rejects incomplete or unhappy visitors', () => {
    const state = playGarden(island(), 1, choose).state;
    for (const target of [48, 49, 50]) {
      const shape = { ...state.island.shape, stars: [target, target + 100, target + 200] as const };
      expect(dawnScore({ ...state, island: { ...state.island, shape } }).stars).toBe(target <= 49 ? 1 : 0);
    }
    expect(dawnScore({ ...state, floated: 1 }).fullMoon).toBe(0);
    expect(dawnScore({ ...state, residents: state.residents.slice(1) }).fullMoon).toBe(0);
    const residents = state.residents.map((r, i) => i ? r : { ...r, kind: 'goat-kid' as const });
    expect(dawnScore({ ...state, residents }).fullMoon).toBe(0);
  });
  it('validates moves and permits only forced skips', () => {
    expect(() => playGarden(island(), 1, () => 'skip')).toThrow();
    expect(() => playGarden(island(), 1, s => ({ ...choose(s), driftIndex: 3 }))).toThrow();
    expect(() => playGarden(island(), 1, s => { const m = choose(s); return { ...m, placement: { ...m.placement, pod: { ...m.placement.pod } } }; })).toThrow();
    expect(() => playGarden(island(), 1, s => { const m = choose(s); return { ...m, placement: { ...m.placement, direction: 9 as 0 } }; })).toThrow();
    const small = island(2); const shape = { ...small.shape, hexes: small.shape.hexes.slice(0, 3) };
    const result = playGarden({ ...small, shape }, 1, s => s.night === 1 ? choose(s) : 'skip');
    expect(result.state.floated).toBe(0);
    const floating = { ...small, visitors: small.visitors.map(v => ({ ...v, kind: 'axolotl' as const })) };
    const floated = playGarden({ ...floating, shape }, 1, s => s.night === 1 ? choose(s) : 'skip');
    expect(floated.state.floated).toBe(2);
    expect(floated.score.fullMoon).toBe(0);
  });
  it('counts below, equal and above each star threshold independently', () => {
    const state = playGarden(island(), 3, choose).state; // 49 points
    for (const offset of [-1, 0, 1]) {
      const threshold = 49 + offset;
      for (const [targets, met] of [
        [[threshold, 100, 200], 0], [[0, threshold, 200], 1], [[0, 1, threshold], 2],
      ] as const) {
        const shape = { ...state.island.shape, stars: targets };
        expect(dawnScore({ ...state, island: { ...state.island, shape } }).stars).toBe(met + (offset <= 0 ? 1 : 0));
      }
    }
  });
  it('scores representative final boards against hand-calculated oracles', () => {
    const base = playGarden(island(), 3, choose).state;
    // Linear board: moss 1-4, pond 5-6, moonflower 7, chime on 6.
    let board = createBoard(base.island.shape);
    const terrains: Terrain[] = ['moss', 'moss', 'moss', 'moss', 'pond', 'pond', 'moonflower'];
    terrains.forEach((terrain, i) => { board = plant(board, { q: i + 1, r: 0 }, { terrain, chime: i === 5 }); });
    const residents: Critter[] = [
      { id: 'p', kind: 'roly-poly', hex: { q: 1, r: 0 } }, // four moss = 2
      { id: 'n', kind: 'axolotl', hex: { q: 5, r: 0 } }, // one adjacent pond = 1
      { id: 'g', kind: 'goat-kid', hex: { q: 6, r: 0 } }, // one nearby chime = 1
      { id: 't', kind: 'tortoise', hex: { q: 7, r: 0 } }, // 3 - one neighbour - one chime = 1
    ];
    const visitors = residents.map(({ id, kind }) => ({ id, kind }));
    const state = { ...base, board, residents, island: { ...base.island, visitors } };
    const before = JSON.stringify({ cells: [...board.cells], residents, visitors });
    expect([...allHearts(board, residents).values()]).toEqual([2, 1, 1, 1]);
    expect(dawnScore(state)).toEqual({ hearts: 5, quilt: 4, fullMoon: 4, total: 13, stars: 1 });
    expect(JSON.stringify({ cells: [...board.cells], residents, visitors })).toBe(before);
    // Keep every happy resident and ID, but change the kind scheduled for Pip.
    const mismatched = visitors.map(v => v.id === 'p' ? { ...v, kind: 'axolotl' as const } : v);
    expect(dawnScore({ ...state, island: { ...state.island, visitors: mismatched } }))
      .toMatchObject({ hearts: 5, fullMoon: 0, total: 9 });
    // Removing the connecting moss shrinks Pip's patch, so final scoring must recompute.
    const cells = new Map(board.cells); cells.delete('2,0');
    expect(dawnScore({ ...state, board: { ...board, cells } })).toEqual({ hearts: 3, quilt: 2, fullMoon: 0, total: 5, stars: 0 });
    const empty = { ...state, residents: [], island: { ...state.island, visitors: [] } };
    expect(dawnScore({ ...empty, floated: 1 })).toEqual({ hearts: 0, quilt: 4, fullMoon: 0, total: 4, stars: 0 });
  });
  it('cannot award full moon to duplicated, omitted, or substituted visitors', () => {
    const state = playGarden(island(), 1, choose).state;
    const duplicateResidents = [...state.residents];
    duplicateResidents[0] = { ...duplicateResidents[0], id: duplicateResidents[1].id };
    expect(dawnScore({ ...state, residents: duplicateResidents }).fullMoon).toBe(0);
    const visitors = [...state.island.visitors]; visitors[0] = { ...visitors[1] };
    expect(dawnScore({ ...state, island: { ...state.island, visitors } }).fullMoon).toBe(0);
    expect(dawnScore({ ...state, residents: state.residents.slice(1) }).fullMoon).toBe(0);
    expect(dawnScore({ ...state, residents: state.residents.map((r, i) => i ? r : { ...r, id: 'intruder' }) }).fullMoon).toBe(0);
    expect(dawnScore({ ...state, floated: 1 }).fullMoon).toBe(0);
  });
  it('owns and freezes state, inputs, outputs and chooser-visible objects', () => {
    const source = island(); const original = JSON.stringify(source);
    const saved: Array<ReturnType<typeof choose>> = [];
    const states: GameState[] = [];
    const result = playGarden(source, 42, s => {
      states.push(s);
      expect(s.phase).toBe('evening'); expect(s.history).toEqual([]);
      expect(visibleVisitors(s).map(v => v.id)).toEqual(source.visitors.slice(s.night - 1, s.night + 2).map(v => v.id));
      for (const value of [s, s.island, s.island.shape, s.island.shape.hexes, s.island.shape.hexes[0],
        s.island.visitors, s.island.visitors[0], s.island.pods, s.drift, s.drift.pods,
        s.drift.pods[0], s.drift.pods[0].halves, s.drift.pods[0].halves[0], s.residents, s.board, s.board.cells]) {
        expect(Object.isFrozen(value)).toBe(true);
      }
      expect(() => ((s.island.shape.hexes[0] as {q: number}).q = 99)).toThrow();
      expect(() => ((s.drift.pods[0].halves[0] as {chime: boolean}).chime = true)).toThrow();
      expect((s.board.cells as Map<string, unknown>).set).toBeUndefined();
      s.board.cells.forEach((cell, _key, map) => {
        expect(map).toBe(s.board.cells); expect(Object.isFrozen(cell)).toBe(true);
        expect((map as Map<string, unknown>).clear).toBeUndefined();
      });
      if (saved.length) {
        const cells = [...s.board.cells];
        (saved[saved.length - 1].placement.anchor as {q: number}).q = 999;
        expect([...s.board.cells]).toEqual(cells);
      }
      const move = choose(s); saved.push(move); return move;
    });
    expect(states.map(s => s.night)).toEqual([1,2,3,4,5,6,7,8,9]);
    expect(JSON.stringify(source)).toBe(original);
    expect(Object.isFrozen(result)).toBe(true); expect(Object.isFrozen(result.state)).toBe(true);
    expect(Object.isFrozen(result.score)).toBe(true); expect(Object.isFrozen(result.state.residents[0].hex)).toBe(true);
    const before = [...result.state.board.cells];
    (saved[0].placement.anchor as {q: number}).q = 999;
    expect([...result.state.board.cells]).toEqual(before);
    expect(states[0].board.cells.size).toBe(1);
    (source.shape.hexes[0] as {q: number}).q = 999;
    (source.pods[0].halves[0] as {chime: boolean}).chime = true;
    expect(result.state.island.shape.hexes[0].q).toBe(0);
    expect(result.state.island.pods[0].halves[0].chime).toBe(false);
    expect(() => ((result.score as {total: number}).total = 0)).toThrow();
  });
  it('rejects malformed chooser results and propagates chooser errors', () => {
    for (const move of [undefined, null, false, true, 'bogus']) {
      expect(() => playGarden(island(), 1, () => move as never)).toThrow(/invalid chooser result/i);
    }
    for (const move of [{}, { driftIndex: -1 }, { driftIndex: 0.5 }]) {
      expect(() => playGarden(island(), 1, () => move as never)).toThrow(/invalid drift index/i);
    }
    expect(() => playGarden(island(), 1, () => ({ driftIndex: 0 } as never))).toThrow(/selected offer/);
    const error = new Error('chooser failure'); let count = 0;
    expect(() => playGarden(island(), 1, () => { count++; throw error; })).toThrow(error);
    expect(count).toBe(1);
  });

});
