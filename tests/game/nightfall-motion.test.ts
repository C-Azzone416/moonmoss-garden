import { expect, it } from 'vitest';
import { createNightfallDriver, planNightfall, type MotionClock } from '../../src/game/nightfall-motion';
import { newGame, plantEvening, legalPlacements, preview, endEvening, type GardenIsland } from '../../src/rules';

// @ts-expect-error A clock must return a cancellable handle.
const invalidRequest: MotionClock['request'] = () => undefined;
void invalidRequest;

const island: GardenIsland = { shape: { id: 'x', name: 'x', nights: 3, stars: [1, 2, 3], mooring: { q: 0, r: 0 }, hexes: [0, 1, 2, 3, 4].map(q => ({ q, r: 0 })) },
  visitors: [0, 1, 2].map(i => ({ id: String(i), kind: i === 1 ? 'goat-kid' : 'tortoise' })),
  pods: Array.from({ length: 6 }, (_, i) => ({ id: String(i), halves: [{ terrain: 'moss', chime: false }, { terrain: 'moss', chime: false }] })) };

it('derives deterministic plans from the rules and agrees with preview', () => {
  for (let seed = 0; seed < 20; seed++) {
    let state = newGame(island, seed);
    for (let night = 0; night < 2; night++) {
      const placement = legalPlacements(state.board, state.drift.pods[0])[0];
      const prediction = preview(state, 0, placement);
      const planted = plantEvening(state, 0, placement);
      const plan = planNightfall(planted);
      expect(plan.finalState).toEqual(endEvening(planted));
      expect(plan).toEqual(planNightfall(planted));
      expect(plan.residents).toEqual(prediction.residents);
      const { path, ...visitor } = plan.visitor;
      expect(visitor).toEqual(prediction.visitor);
      expect(path[0]).toEqual(island.shape.mooring);
      expect(Object.isFrozen(path)).toBe(true);
      expect(planted.history).toHaveLength(1);
      state = plan.finalState;
    }
  }
});

it('describes a float-away without changing the rules result', () => {
  let state = newGame(island, 1);
  for (let i = 0; i < 2; i++) state = endEvening(plantEvening(state, 0, legalPlacements(state.board, state.drift.pods[0])[0]));
  const full = { ...state, residents: [1, 2, 3, 4].map(q => ({ id: `extra${q}`, kind: 'tortoise' as const, hex: { q, r: 0 } })) };
  const plan = planNightfall(full);
  expect(plan.visitor.status).toBe('floated');
  expect(plan.finalState).toEqual(endEvening(full));
  expect(full.floated).toBe(0);
});

it('runs for a second, skips immediately and ignores cancelled callbacks', () => {
  const callbacks: ((time: number) => void)[] = [];
  const clock: MotionClock = { now: () => 0, request: cb => { callbacks.push(cb); return callbacks.length; }, cancel: () => {} };
  const state = newGame(island, 1);
  const plan = planNightfall(plantEvening(state, 0, legalPlacements(state.board, state.drift.pods[0])[0]));
  const progress: number[] = [];
  const driver = createNightfallDriver(clock, frame => progress.push(frame.progress));
  driver.start(plan); callbacks[0](500); callbacks[1](1000);
  expect(progress).toEqual([0, 0.5, 1]);
  driver.start(plan); const stale = callbacks[2]; driver.cancel(); stale(1000);
  driver.start(plan); const skipped = callbacks[3]; driver.skip(); skipped(900);
  driver.start(plan, true); expect(progress).toEqual([0, 0.5, 1, 0, 0, 1, 1]);
  driver.start(plan); const disposed = callbacks[4]; driver.dispose(); disposed(1000); driver.start(plan, true);
  expect(progress).toEqual([0, 0.5, 1, 0, 0, 1, 1, 0]);
});
