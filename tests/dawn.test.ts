import { describe, expect, it } from 'vitest';
import { allHearts, dawnScore, legalPlacements, newGame, playGarden, type GardenIsland, type GameState } from '../src/rules';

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
});
