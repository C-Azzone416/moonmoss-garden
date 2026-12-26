import { describe, expect, it } from 'vitest';
import { HISTORICAL_QUIET_HOLLOW_CLUE, HISTORICAL_QUIET_HOLLOW_ISLAND as island, HISTORICAL_QUIET_HOLLOW_SEED as seed } from './data/historical-quiet-hollow';
import { FIRST_PLAYABLE_ISLAND } from '../src/content/first-playable';
import {
  allHearts, canPlaceAnywhere, createBoard, dawnScore, endEvening, hexKey, legalPlacements,
  largestPatchSize, neighbour, neighbours, newGame, plantEvening, preview, validateIsland,
  type Board, type Direction, type Hex,
} from '../src/rules';

type Step = { take: string; anchor: Hex; direction: Direction };
const best: readonly Step[] = [
  { take: 'still-water', anchor: { q: 0, r: -2 }, direction: 5 },
  { take: 'moss-bank', anchor: { q: 1, r: -2 }, direction: 0 },
  { take: 'chiming-flowers', anchor: { q: -2, r: 1 }, direction: 0 },
  { take: 'moss-bank-pocket', anchor: { q: 2, r: -1 }, direction: 4 },
  { take: 'still-water-ripple', anchor: { q: -1, r: -1 }, direction: 5 },
];
const failure: readonly Step[] = [
  { take: 'stone-bank', anchor: { q: 0, r: -2 }, direction: 5 },
  { take: 'still-water', anchor: { q: 1, r: -2 }, direction: 0 },
  { take: 'pond-bank', anchor: { q: 1, r: 0 }, direction: 1 },
  { take: 'chiming-flowers', anchor: { q: -1, r: -1 }, direction: 4 },
  { take: 'still-water-ripple', anchor: { q: -1, r: 0 }, direction: 4 },
];

function replay(steps: readonly Step[]) {
  let state = newGame(island, seed);
  const log = steps.map(step => {
    expect(canPlaceAnywhere(state.board)).toBe(true);
    const offers = state.drift.pods.map(p => p.id), slot = offers.indexOf(step.take);
    expect(slot).toBeGreaterThanOrEqual(0);
    const placement = { pod: state.drift.pods[slot], anchor: step.anchor, direction: step.direction };
    const shown = preview(state, slot, placement);
    const choices = legalPlacements(state.board, placement.pod).length * state.drift.pods.length;
    state = endEvening(plantEvening(state, slot, placement));
    const hearts = [...allHearts(state.board, state.residents).values()];
    expect(shown.total.after).toBe(hearts.reduce((a, b) => a + b, 0));
    return { offers, shown, choices, after: state.drift.pods.map(p => p.id), residents: state.residents,
      hearts, moss: largestPatchSize(state.board, 'moss') };
  });
  return { state, log };
}

describe('certified five-night Quiet Hollow', () => {
  it('pins the compact connected island, named visitors, unchanged pod meanings and fixed deal', () => {
    expect(validateIsland(island.shape)).toEqual([]);
    expect(island.shape).toMatchObject({ id: 'quiet-hollow', name: 'Quiet Hollow', mooring: { q: 0, r: 0 }, nights: 5, stars: [10, 15, 19] });
    expect(island.shape.hexes.map(h => [h.q, h.r])).toEqual([
      [0,-2],[1,-2],[2,-2],[-1,-1],[0,-1],[1,-1],[2,-1],[-2,0],[-1,0],[0,0],[1,0],[-2,1],[-1,1],[0,1],
    ]);
    expect(island.visitors).toEqual([
      { id: 'nib', kind: 'axolotl' }, { id: 'pebble', kind: 'tortoise' }, { id: 'ringo', kind: 'goat-kid' },
      { id: 'pip', kind: 'roly-poly' }, { id: 'ripple', kind: 'axolotl', name: 'Ripple' },
    ]);
    expect(HISTORICAL_QUIET_HOLLOW_CLUE).toContain('Nib and Ripple');
    expect(HISTORICAL_QUIET_HOLLOW_CLUE).toContain('quiet pocket');
    expect(seed).toBe(3);
    expect(island.pods.map(p => p.id)).toEqual([
      'still-water-ripple', 'still-water', 'pond-bank', 'moss-bank-pocket', 'chiming-flowers', 'moss-bank', 'stone-bank', 'flower-bank',
    ]);
    expect(new Set(island.pods.map(p => p.id)).size).toBe(island.shape.nights + 3);
    const repeated: Readonly<Record<string, string>> = { 'still-water-ripple': 'still-water', 'moss-bank-pocket': 'moss-bank' };
    for (const pod of island.pods) {
      const original = FIRST_PLAYABLE_ISLAND.pods.find(p => p.id === (repeated[pod.id] ?? pod.id))!;
      expect(pod.halves).toEqual(original.halves);
      if (!repeated[pod.id]) expect(pod).toBe(original);
    }
    const state = newGame(island, seed);
    expect(state.drift.pods.map(p => p.id)).toEqual(['still-water', 'moss-bank', 'stone-bank']);
    expect(state.drift.bag.map(p => p.id)).toEqual(['pond-bank', 'still-water-ripple', 'chiming-flowers', 'moss-bank-pocket', 'flower-bank']);
  });

  it('certifies all five placements, previews, offer order and the 20-point three-star baseline', () => {
    const { state, log } = replay(best);
    expect(log.map(s => s.offers)).toEqual([
      ['still-water','moss-bank','stone-bank'], ['moss-bank','stone-bank','pond-bank'],
      ['stone-bank','pond-bank','chiming-flowers'], ['stone-bank','pond-bank','moss-bank-pocket'],
      ['stone-bank','pond-bank','still-water-ripple'],
    ]);
    expect(log.map(s => s.after)).toEqual([
      ...log.slice(1).map(s => s.offers), ['stone-bank','pond-bank','flower-bank'],
    ]);
    expect(log.map(s => s.shown.visitor)).toEqual([
      { status: 'settled', at: { q: 0, r: -1 }, hearts: 1 },
      { status: 'settled', at: { q: 2, r: -2 }, hearts: 3 },
      { status: 'settled', at: { q: -1, r: 1 }, hearts: 1 },
      { status: 'settled', at: { q: 1, r: 0 }, hearts: 2 },
      { status: 'settled', at: { q: -1, r: -1 }, hearts: 3 },
    ]);
    expect(log.map(s => s.shown.residents)).toEqual([[], [], [], [], [{ id: 'nib', before: 1, after: 3 }]]);
    expect(log.map(s => s.hearts)).toEqual([[1], [1,3], [1,3,1], [1,3,1,2], [3,3,1,2,3]]);
    expect(log.map(s => s.moss)).toEqual([0,2,2,4,4]);
    expect(log.map(s => s.choices)).toEqual([102,84,66,42,18]);
    expect(state.phase).toBe('dawn');
    expect(state.board.cells.size).toBe(11);
    expect(state.floated).toBe(0);
    expect(state.drift.bag).toEqual([]);
    expect(dawnScore(state)).toEqual({ hearts: 12, quilt: 4, fullMoon: 4, total: 20, stars: 3 });
  });

  it('keeps a strong alternative: moving the last water costs Nib one heart and retains three stars', () => {
    const { state, log } = replay([...best.slice(0, 4), { ...best[4], direction: 4 }]);
    expect(log[4].shown.visitor).toEqual({ status: 'settled', at: { q: -1, r: -1 }, hearts: 3 });
    expect(log[4].shown.residents).toEqual([{ id: 'nib', before: 1, after: 2 }]);
    expect(log[4].hearts).toEqual([2,3,1,2,3]);
    expect(dawnScore(state)).toEqual({ hearts: 11, quilt: 4, fullMoon: 4, total: 19, stars: 3 });
  });

  it('narrows the final night to two water locations that earn three stars', () => {
    const { state } = replay(best.slice(0, 4));
    const scores = state.drift.pods.flatMap((pod, slot) => legalPlacements(state.board, pod).map(placement =>
      dawnScore(endEvening(plantEvening(state, slot, placement)))));
    expect(scores).toHaveLength(18);
    // Still Water is symmetric: each physical location has two equivalent orientations.
    expect(scores.filter(s => s.stars === 3)).toHaveLength(4);
    expect(scores.filter(s => s.total === 20)).toHaveLength(2);
    expect(scores.filter(s => s.total === 19)).toHaveLength(2);
  });

  it('shows the exact chime penalty when Ringo is planted beside Pebble instead of the quiet option', () => {
    const { state } = replay(best.slice(0, 2));
    const slot = state.drift.pods.findIndex(p => p.id === 'chiming-flowers');
    const shown = (anchor: Hex, direction: Direction) => preview(state, slot, { pod: state.drift.pods[slot], anchor, direction });
    const quiet = shown(best[2].anchor, best[2].direction);
    const noisy = shown({ q: 2, r: -1 }, 4);
    expect(quiet.visitor).toEqual({ status: 'settled', at: { q: -1, r: 1 }, hearts: 1 });
    expect(quiet.residents).toEqual([]);
    expect(noisy.visitor).toEqual({ status: 'settled', at: { q: 1, r: 0 }, hearts: 1 });
    expect(noisy.residents).toEqual([{ id: 'pebble', before: 3, after: 2 }]);
    expect(noisy.total.after).toBe(quiet.total.after - 1);
  });

  it('completes all five plantings even after a real first-night float and reaches zero-star Dawn', () => {
    const { state, log } = replay(failure);
    expect(log.map(s => s.offers)).toEqual([
      ['still-water','moss-bank','stone-bank'], ['still-water','moss-bank','pond-bank'],
      ['moss-bank','pond-bank','chiming-flowers'], ['moss-bank','chiming-flowers','moss-bank-pocket'],
      ['moss-bank','moss-bank-pocket','still-water-ripple'],
    ]);
    expect(log[0].shown.visitor).toEqual({ status: 'floated', hearts: 0 });
    expect(log.map(s => s.hearts)).toEqual([[], [3], [2,0], [1,0,0], [0,0,0,1]]);
    expect(log[3].shown.visitor).toEqual({ status: 'settled', at: { q: 2, r: -1 }, hearts: 0 });
    expect(state.residents.map(c => c.id)).toEqual(['pebble','ringo','pip','ripple']);
    expect(state.phase).toBe('dawn');
    expect(state.floated).toBe(1);
    expect(state.board.cells.size).toBe(11);
    expect(dawnScore(state)).toEqual({ hearts: 1, quilt: 1, fullMoon: 0, total: 2, stars: 0 });
  });

  it('proves 20 is the maximum using an upper bound over all 56 five-pod inventories', () => {
    // Ignore deal order, geometry and crowding to make this a generous upper bound.
    // Both axolotls need another pond; Pip needs pairs of connected moss; Ringo needs chimes.
    // Pebble contributes at most 3, Quilt at most all moss, and Full Moon needs all three resources.
    let maximum = 0, inventories = 0;
    for (let mask = 0; mask < 1 << island.pods.length; mask++) {
      const chosen = island.pods.filter((_, i) => mask & (1 << i));
      if (chosen.length !== island.shape.nights) continue;
      inventories++;
      const cells = chosen.flatMap(p => [...p.halves]);
      const ponds = cells.filter(c => c.terrain === 'pond').length;
      const moss = cells.filter(c => c.terrain === 'moss').length;
      const chimes = cells.filter(c => c.chime).length;
      const hearts = 2 * Math.min(3, Math.max(0, ponds - 1)) + 3 + Math.min(3, chimes) + Math.min(3, Math.floor(moss / 2));
      const fullMoon = ponds >= 2 && moss >= 2 && chimes >= 1 ? 4 : 0;
      maximum = Math.max(maximum, hearts + moss + fullMoon);
    }
    expect(inventories).toBe(56);
    expect(maximum).toBe(20);
    expect(dawnScore(replay(best).state).total).toBe(maximum);
  });

  it('proves every reachable occupancy prefix retains a legal planting through night five', () => {
    const hs = island.shape.hexes, bits = hs.map((_, i) => 1 << i);
    const index = new Map(hs.map((h, i) => [hexKey(h), i]));
    const adjacent = hs.map(h => neighbours(h).reduce((m, n) => {
      const i = index.get(hexKey(n));
      return i === undefined ? m : m | bits[i];
    }, 0));
    const edges = hs.flatMap((_, a) => hs.flatMap((_, b) =>
      a < b && (adjacent[a] & bits[b]) ? [{ mask: bits[a] | bits[b], near: adjacent[a] | adjacent[b] }] : []));
    let masks = new Set([bits[index.get(hexKey(island.shape.mooring))!]]);
    const counts: number[] = [];
    for (let night = 0; night < island.shape.nights; night++) {
      counts.push(masks.size);
      const next = new Set<number>();
      for (const mask of masks) {
        const moves = edges.filter(e => !(mask & e.mask) && (mask & e.near));
        expect(moves.length).toBeGreaterThan(0);
        const board: Board = { ...createBoard(island.shape), cells: new Map(hs.flatMap((h, i) =>
          mask & bits[i] ? [[hexKey(h), { terrain: 'stone' as const, chime: false }] as const] : [])) };
        // Cross-check the compact mask search against the real placement rules at every prefix.
        const actual = new Set(legalPlacements(board, island.pods[0]).map(p =>
          bits[index.get(hexKey(p.anchor))!] | bits[index.get(hexKey(neighbour(p.anchor, p.direction)))!]));
        expect([...actual].sort((a, b) => a - b)).toEqual(moves.map(e => e.mask).sort((a, b) => a - b));
        for (const move of moves) next.add(mask | move.mask);
      }
      masks = next;
    }
    expect(counts).toEqual([1,17,124,437,645]);
  });
});
