import { newGame, plant, endEvening } from '../rules/game';
import { dawnScore } from '../rules/dawn';
import { generateGardenCandidate, type GardenSize } from './random-garden';
import { type Direction } from '../rules/pods';

// Fixed witnesses, independently replayed by tests. No search is needed on the fallback path.
// Tuple: slot, anchor q/r, direction, home q/r. Candidate version is pinned by replay tests.
const witnesses: Record<GardenSize, { seed: number; steps: readonly (readonly [number, number, number, Direction, number, number])[] }> = {
  small: { seed: 1, steps: [
    [0, 1, -1, 5, 0, 0], [2, -1, 0, 5, -1, 0], [1, 1, -2, 4, 0, 1], [0, -2, 0, 1, 1, -2],
  ] },
  medium: { seed: 4, steps: [
    [1, 1, -1, 2, 0, 0], [2, -1, 1, 5, 0, -2], [2, -1, 0, 4, -1, 0],
    [2, 0, -1, 3, -1, 2], [2, 1, 0, 1, 0, -1], [0, 0, 1, 0, 1, -1],
  ] },
  large: { seed: 25, steps: [
    [1, -1, 0, 5, -1, 0], [1, 2, -2, 4, 1, -1], [2, -1, 2, 0, -1, 1], [1, 2, -1, 5, 2, 0],
    [1, 0, 1, 0, 0, 1], [1, 1, -2, 4, 1, -2], [1, -2, -1, 0, 0, -1], [2, -2, 1, 2, -1, -1],
  ] },
};

/** Fixed content with a known route, replayed under the caller's seed (ordered draws). */
export function fallbackGarden(size: GardenSize, seed: number) {
  const witness = witnesses[size];
  const island = generateGardenCandidate(size, witness.seed);
  const route = witness.steps.map(([slot, q, r, direction, hq, hr]) =>
    ({ slot, anchor: { q, r }, direction, home: { q: hq, r: hr } }));
  let state = newGame(island, seed);
  for (const step of route) {
    state = plant(state, step.slot, { pod: state.drift.pods[step.slot], anchor: step.anchor, direction: step.direction });
    state = endEvening(state, step.home);
  }
  return { island, route, score: dawnScore(state) };
}
