import { describe, expect, it } from 'vitest';
import { canPlaceAnywhere, cellAt, createBoard, createDrift, DIRECTIONS, isLegalPlacement, legalPlacements, makeRng, neighbour, placePod, take, withinRange, type IslandShape, type Pod, type Direction } from '../src/rules';

const island: IslandShape = { id: 'test', name: 'test', hexes: withinRange({ q: 0, r: 0 }, 3), mooring: { q: 0, r: 0 }, nights: 3, stars: [1, 2, 3] };
const pod: Pod = { id: 'a', halves: [{ terrain: 'moss', chime: true }, { terrain: 'pond', chime: false }] };

describe('pods', () => {
  it('places both halves in each direction without mutating inputs or retaining caller halves', () => {
    for (let d = 0; d < 6; d++) {
      const board = createBoard(island);
      const halves: [{ terrain: 'moss'; chime: boolean }, { terrain: 'pond'; chime: boolean }] = [{ terrain: 'moss', chime: true }, { terrain: 'pond', chime: false }];
      const placement = { pod: { id: 'x', halves }, anchor: { q: 1, r: 0 }, direction: d as Direction };
      if (d === 3) { expect(() => placePod(board, placement)).toThrow(); continue; }
      const before = structuredClone(placement);
      const result = placePod(board, placement);
      expect(placement).toEqual(before);
      expect(board.cells.size).toBe(1);
      expect(cellAt(result, placement.anchor)).toEqual(halves[0]);
      expect(cellAt(result, neighbour(placement.anchor, d))).toEqual(halves[1]);
      halves[0].chime = false;
      expect(cellAt(result, placement.anchor)?.chime).toBe(true);
    }
    // Choose a different anchor for the rotation pointing west.
    const result = placePod(createBoard(island), { pod, anchor: { q: 2, r: 0 }, direction: 3 });
    expect(cellAt(result, { q: 1, r: 0 })).toEqual(pod.halves[1]);
    expect(DIRECTIONS).toHaveLength(6);
  });
  it('rejects off-island, planted, detached and invalid directions atomically', () => {
    const board = createBoard(island);
    for (const p of [
      { anchor: { q: 3, r: 0 }, direction: 0 },
      { anchor: { q: 0, r: 0 }, direction: 0 },
      { anchor: { q: -3, r: 0 }, direction: 1 },
      { anchor: { q: 1, r: 0 }, direction: 6 },
    ]) {
      const placement = { pod, ...p, direction: p.direction as Direction };
      expect(isLegalPlacement(board, placement)).toBe(false);
      expect(() => placePod(board, placement)).toThrow();
      expect(board.cells.size).toBe(1);
    }
    expect(legalPlacements(board, pod).every((p) => isLegalPlacement(board, p))).toBe(true);
    expect(canPlaceAnywhere(board)).toBe(true);
    expect(canPlaceAnywhere(createBoard({ ...island, hexes: [{ q: 0, r: 0 }] }))).toBe(false);
  });
  it('draws reproducibly, removes one and slides survivors without mutation', () => {
    const bag = Array.from({ length: 9 }, (_, i) => ({ ...pod, id: String(i) }));
    const run = () => {
      const rng = makeRng(42);
      let drift = createDrift(bag, rng);
      const states = [drift];
      for (const i of [1, 0, 2]) {
        const old = drift;
        const snapshot = structuredClone(old);
        drift = take(old, i, rng);
        expect(old).toEqual(snapshot);
        expect(drift.pods.slice(0, 2)).toEqual(old.pods.filter((_, j) => j !== i));
        expect(old.bag).toContain(drift.pods[2]);
        expect(drift.bag.length).toBe(old.bag.length - 1);
        states.push(drift);
      }
      return states;
    };
    expect(run()).toEqual(run());
    const drift = createDrift(bag.slice(0, 3), makeRng(1));
    expect(() => take(drift, 0, makeRng(1))).toThrow();
    expect(() => take(drift, -1, makeRng(1))).toThrow();
  });
});
