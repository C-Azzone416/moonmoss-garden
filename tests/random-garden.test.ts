import { describe, expect, it } from 'vitest';
import { generateGardenCandidate, RANDOM_GARDEN_SHAPES, type GardenSize } from '../src/content/random-garden';
import { GARDEN_PODS } from '../src/content/pod-catalogue';
import { createBoard, placePod, type Direction, dawnScore, endEvening, eveningHomes, legalPlacements, newGame, plantEvening, undo, validateIsland, visibleVisitors, type GameState } from '../src/rules';
import { FIRST_PLAYABLE_ISLAND } from '../src/content/first-playable';

const sizes = ['small', 'medium', 'large'] as const;
function play(state: GameState, slot: number): GameState {
  return plantEvening(state, slot, legalPlacements(state.board, state.drift.pods[slot])[0]);
}

describe('fresh garden candidates', () => {
  it('provides valid compact maps with the stone, fill requirement and nights', () => {
    sizes.forEach((size, i) => {
      const shape = RANDOM_GARDEN_SHAPES[size];
      expect(validateIsland(shape)).toEqual([]);
      expect([shape.hexes.length, shape.nights, shape.minimumFilled]).toEqual([11 + 5 * i, 4 + 2 * i, 10 + 5 * i]);
      expect(shape.mooring).toEqual({ q: 0, r: 0 });
    });
  });

  it('tiles every map from its stone with equal pairs and trios', () => {
    const witnesses = [
      [[-2, 0, 0, -1], [-1, -1, 0, -1], [-1, 1, 0, 1], [1, -1, 2, 1]],
      [[-2, 0, 0, -1], [-2, 1, 0, -1], [-1, -1, 0, -1], [1, -1, 2, 1], [1, 0, 1, 1], [1, 1, 3, 1]],
      [[-2, -1, 0, 0], [-2, 0, 0, -1], [-2, 1, 0, -1], [-2, 2, 0, -1], [0, -2, 0, -1], [0, 1, 1, 1], [2, -2, 5, 0], [2, 1, 3, 1]],
    ];
    sizes.forEach((size, i) => {
      let board = createBoard(RANDOM_GARDEN_SHAPES[size]);
      for (const [q, r, d, turn] of witnesses[i]) {
        const pod = turn < 0 ? GARDEN_PODS['moss-bank'] : turn === 0 ? GARDEN_PODS['moss-run'] : GARDEN_PODS['moss-bend'];
        board = placePod(board, { pod, anchor: { q, r }, direction: d as Direction });
      }
      expect(board.cells.size).toBe(board.island.hexes.length);
    });
  });

  it('reproduces seed/attempt and varies seeds and retries without shared nested objects', () => {
    const a = generateGardenCandidate('large', 'a');
    expect(a).toEqual(generateGardenCandidate('large', 'a'));
    expect(a.pods).not.toEqual(generateGardenCandidate('large', 'a', 1).pods);
    expect(a.pods).not.toEqual(generateGardenCandidate('large', 'b').pods);
    const other = generateGardenCandidate('large', 'a');
    expect(a.shape.hexes[0]).not.toBe(other.shape.hexes[0]);
    expect(a.shape.stars).not.toBe(other.shape.stars);
    expect(a.visitors[0]).not.toBe(other.visitors[0]);
    a.pods.forEach((p, i) => {
      expect(p).not.toBe(other.pods[i]);
      expect(p.halves[0]).not.toBe(other.pods[i].halves[0]);
      expect(p.halves[0]).not.toBe(GARDEN_PODS[p.id as keyof typeof GARDEN_PODS].halves[0]);
      if (p.extension) expect(p.extension.cell).not.toBe(other.pods[i].extension!.cell);
    });
    const duplicate = a.pods.find((p, i) => a.pods.findIndex(q => q.id === p.id) < i);
    if (duplicate) expect(duplicate).not.toBe(a.pods.find(p => p.id === duplicate.id));
  });

  it('keeps variety and bounded repeats across opening and replacement draws', () => {
    const geometryCounts = [0, 0, 0];
    const kindCounts = new Map<string, number>();
    const signatures = new Set<string>();
    for (const size of sizes) for (let seed = 0; seed < 200; seed++) {
      const c = generateGardenCandidate(size, seed);
      signatures.add(JSON.stringify([c.pods, c.visitors]));
      expect(new Set(c.pods.slice(0, 3).map(p => p.id)).size).toBe(3);
      expect(c.pods).toHaveLength(c.shape.nights + 3);
      expect(new Set(c.visitors.map(v => v.id)).size).toBe(c.shape.nights);
      expect(new Set(c.visitors.map(v => v.name)).size).toBe(c.shape.nights);
      const geometries = c.pods.map(p => p.extension ? p.extension.turn + 1 : 0);
      geometries.forEach((g, i) => {
        geometryCounts[g]++;
        if (i) expect(c.pods[i].id).not.toBe(c.pods[i - 1].id);
        if (i > 1) expect(geometries.slice(i - 2, i + 1).every(x => x === g)).toBe(false);
      });
      c.visitors.forEach((v, i) => {
        kindCounts.set(v.kind, (kindCounts.get(v.kind) ?? 0) + 1);
        if (i > 1) expect(c.visitors.slice(i - 2, i + 1).every(x => x.kind === v.kind)).toBe(false);
      });
    }
    expect(signatures.size).toBe(600);
    const total = geometryCounts.reduce((a, b) => a + b);
    expect(geometryCounts[0] / total).toBeGreaterThan(.35);
    expect(geometryCounts[0] / total).toBeLessThan(.55);
    for (const count of kindCounts.values()) expect(count / 3600).toBeGreaterThan(.20);
  });

  it('consumes exactly the supplied stream after undo and choosing another slot', () => {
    const candidate = generateGardenCandidate('large', 1);
    const state = newGame(candidate, 99);
    expect(state.drift.pods).toEqual(candidate.pods.slice(0, 3));
    expect(newGame(candidate, 100).drift).toEqual(state.drift);
    expect(visibleVisitors(state)).toEqual([candidate.visitors[0]]);
    const planted = play(state, 0);
    const restored = undo(planted);
    expect(restored.drift).toBe(state.drift);
    const changed = play(restored, 1);
    expect(changed.drift.pods[2]).toEqual(candidate.pods[3]);
    expect(planted.drift.pods[2]).toEqual(changed.drift.pods[2]);
    expect(changed.drift.pods.slice(0, 2)).toEqual([candidate.pods[0], candidate.pods[2]]);
    expect(changed.island.drawMode).toBe('ordered');
    expect(Object.isFrozen(changed.island)).toBe(true);
    expect(Object.isFrozen(changed.drift.bag)).toBe(true);
    expect(Object.isFrozen(changed.drift.pods[2].halves[0])).toBe(true);
    const next = endEvening(changed, eveningHomes(changed)[0]?.at);
    expect(visibleVisitors(next)).toEqual([candidate.visitors[1]]);
  });

  it('replays through dawn using duplicate IDs as occurrences, without changing source content', () => {
    const candidate = generateGardenCandidate('small', 1);
    const same = { ...candidate, pods: Array.from({ length: 7 }, () => GARDEN_PODS['moss-bank']) };
    function replay() {
      let state = newGame(same, 1);
      while (state.phase !== 'dawn') {
        const slot = state.drift.pods.findIndex(p => legalPlacements(state.board, p).length);
        if (slot >= 0) state = play(state, slot);
        state = endEvening(state, eveningHomes(state)[0]?.at);
      }
      return state;
    }
    expect(dawnScore(replay())).toEqual(dawnScore(replay()));
    expect(same.pods).toHaveLength(7);
    expect(newGame(FIRST_PLAYABLE_ISLAND, 3).island.drawMode).toBeUndefined();
    expect(visibleVisitors(newGame(FIRST_PLAYABLE_ISLAND, 3))).toHaveLength(3);
  });

  it('rejects malformed parameters, modes, short streams and duplicate visitor identities', () => {
    expect(() => generateGardenCandidate('other' as GardenSize, 1)).toThrow(/size/);
    for (const attempt of [-1, 0.5, Infinity]) expect(() => generateGardenCandidate('small', 1, attempt)).toThrow(/Attempt/);
    expect(() => generateGardenCandidate('small', NaN)).toThrow(/Seed/);
    const c = generateGardenCandidate('small', 1);
    expect(() => newGame({ ...c, drawMode: 'other' as never }, 1)).toThrow(/Draw mode/);
    expect(() => newGame({ ...c, visitorPreview: 'other' as never }, 1)).toThrow(/Visitor preview/);
    expect(() => newGame({ ...c, pods: c.pods.slice(1) }, 1)).toThrow(/at least/);
    expect(() => newGame({ ...c, visitors: c.visitors.map(() => c.visitors[0]) }, 1)).toThrow(/unique/);
  });
});
