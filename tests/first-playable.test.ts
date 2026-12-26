import { describe, expect, it } from 'vitest';
import { FIRST_PLAYABLE_ISLAND as island, FIRST_PLAYABLE_SEED as seed } from '../src/content/first-playable';
import { allHearts, dawnScore, endEvening, isIslandEdge, largestPatchSize, plantEvening, legalPlacements, newGame, playGarden, validateIsland, type GameState } from '../src/rules';

function firstLegal(state: GameState) {
  for (let driftIndex = 0; driftIndex < state.drift.pods.length; driftIndex++) {
    const placement = legalPlacements(state.board, state.drift.pods[driftIndex])[0];
    if (placement) return { driftIndex, placement };
  }
  return 'skip' as const;
}

describe('first playable content', () => {
  it('validates and initializes the three-night garden', () => {
    expect(validateIsland(island.shape)).toEqual([]);
    expect(island.shape.nights).toBe(3);
    expect(isIslandEdge(island.shape, island.shape.mooring)).toBe(false);
    expect(new Set(island.visitors.map(v => v.id)).size).toBe(3);
    expect(new Set(island.visitors.map(v => v.kind)).size).toBe(3);
    const state = newGame(island, seed);
    expect(state.drift.pods).toHaveLength(3);
    expect(state.drift.bag).toHaveLength(island.pods.length - 3);
    expect(new Set(island.pods.map(p => p.id)).size).toBe(island.pods.length);
    expect(island.pods.length).toBeGreaterThanOrEqual(6);
  });

  it('replays a legal-first three-night run deterministically through dawn', () => {
    const nights: number[] = [];
    const run = playGarden(island, seed, state => { nights.push(state.night); return firstLegal(state); });
    const replay = playGarden(island, seed, firstLegal);
    expect(nights).toEqual([1, 2, 3]);
    expect(run.state.phase).toBe('dawn');
    expect(run.score).toEqual(dawnScore(run.state));
    expect(run.score.stars).toBeGreaterThanOrEqual(0);
    expect(run.score.stars).toBeLessThanOrEqual(3);
    expect([...run.state.board.cells]).toEqual([...replay.state.board.cells]);
    expect(run.state.residents).toEqual(replay.state.residents);
    expect(run.score).toEqual(replay.score);
  });

  it('reaches dawn across representative seeds without a forced skip', () => {
    for (let s = 0; s < 32; s++) {
      const run = playGarden(island, s, state => {
        const move = firstLegal(state);
        expect(move).not.toBe('skip');
        return move;
      });
      expect(run.state.phase).toBe('dawn');
    }
  });

  it('has honest star targets: a small beam search reaches every target', () => {
    expect(island.shape.stars).toEqual([2, 4, 6]);
    const moves = (s: GameState) => s.drift.pods.flatMap((pod, i) => legalPlacements(s.board, pod).map(p => [i, p] as const));
    const value = (s: GameState) => [...allHearts(s.board, s.residents).values()].reduce((a, b) => a + b, 0) * 2 + largestPatchSize(s.board, 'moss') + s.residents.length * 3;
    let beam = [newGame(island, seed)];
    while (beam[0].night < island.shape.nights) {
      beam = beam.flatMap(s => moves(s).map(([i, p]) => endEvening(plantEvening(s, i, p)))).sort((a, b) => value(b) - value(a)).slice(0, 30);
    }
    const totals = new Set(beam.flatMap(s => moves(s).map(([i, p]) => dawnScore(endEvening(plantEvening(s, i, p))).total)));
    for (const target of island.shape.stars) expect([...totals].some(t => t >= target)).toBe(true);
    expect(Math.max(...totals)).toBeGreaterThanOrEqual(6);
  });
});
