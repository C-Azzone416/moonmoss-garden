import { expect, it } from 'vitest';
import { allHearts, endEvening, legalPlacements, newGame, plantEvening, preview, type GardenIsland, type CritterKind } from '../src/rules';

const kinds: CritterKind[] = ['tortoise', 'goat-kid', 'roly-poly', 'axolotl'];
const island: GardenIsland = {
  shape: { id: 'line', name: 'Line', nights: 9, stars: [1, 2, 3], mooring: { q: 0, r: 0 }, hexes: Array.from({ length: 22 }, (_, q) => ({ q, r: 0 })) },
  visitors: Array.from({ length: 9 }, (_, i) => ({ id: `${i}`, kind: kinds[i % 4] })),
  pods: Array.from({ length: 12 }, (_, i) => ({ id: `${i}`, halves: [{ terrain: i % 2 ? 'pond' : 'moss', chime: i % 3 === 0 }, { terrain: 'moss', chime: false }] })) as GardenIsland['pods'],
};

it('matches actual nightfall for every offered move across seeded games', () => {
  // Invariant: compare every legal move from each reachable pre-plant state without advancing it.
  for (let seed = 0; seed < 8; seed++) {
    let state = newGame(island, seed);
    for (let night = 1; night <= 9; night++) {
      for (let index = 0; index < 3; index++) for (const move of legalPlacements(state.board, state.drift.pods[index])) {
        const p = preview(state, index, move);
        const before = allHearts(state.board, state.residents);
        const actual = endEvening(plantEvening(state, index, move));
        const after = allHearts(actual.board, actual.residents);
        const visitor = actual.residents.find(c => c.id === `${night - 1}`);
        expect(p.visitor).toEqual(visitor ? { status: 'settled', at: visitor.hex, hearts: after.get(visitor.id) } : { status: 'floated', hearts: 0 });
        expect(p.residents).toEqual(state.residents.flatMap(c => before.get(c.id) === after.get(c.id) ? [] : [{ id: c.id, before: before.get(c.id), after: after.get(c.id) }]));
        expect(p.total).toEqual({ before: [...before.values()].reduce((a, b) => a + b, 0), after: [...after.values()].reduce((a, b) => a + b, 0) });
        expect(Object.isFrozen(p)).toBe(true); expect(Object.isFrozen(p.visitor)).toBe(true); expect(Object.isFrozen(p.residents)).toBe(true);
      }
      const move = legalPlacements(state.board, state.drift.pods[0])[0];
      state = endEvening(plantEvening(state, 0, move));
    }
  }
});

it('rejects invalid moves through the transition validation', () => {
  const state = newGame(island, 1); const move = legalPlacements(state.board, state.drift.pods[0])[0];
  expect(() => preview(state, -1, move)).toThrow();
  expect(() => preview(state, 1, move)).toThrow();
  expect(() => preview(state, 0, { ...move, pod: { ...move.pod } })).toThrow();
  expect(() => preview(state, 0, { ...move, direction: 9 as 0 })).toThrow();
  expect(() => preview({ ...state, phase: 'dawn' }, 0, move)).toThrow();
  expect(() => preview(plantEvening(state, 0, move), 0, move)).toThrow();
});

it('measures preview on a 22-hex island', () => {
  let state = newGame(island, 1);
  for (let night = 0; night < 7; night++) state = endEvening(plantEvening(state, 0, legalPlacements(state.board, state.drift.pods[0])[0]));
  const move = legalPlacements(state.board, state.drift.pods[0])[0];
  for (let i = 0; i < 100; i++) preview(state, 0, move);
  const start = performance.now();
  for (let i = 0; i < 1000; i++) preview(state, 0, move);
  const average = (performance.now() - start) / 1000;
  console.log(`22-hex preview average: ${average.toFixed(3)} ms/call (1000 calls)`);
  expect(average).toBeLessThan(2);
});
