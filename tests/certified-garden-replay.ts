import { expect } from 'vitest';
import { type CertifiedGarden } from '../src/content/certified-garden';
import { newGame, plant, eveningHomes, endEvening } from '../src/rules/game';
import { dawnScore } from '../src/rules/dawn';

export function replay(garden: CertifiedGarden) {
  let state = newGame(garden.island, garden.seed);
  expect(garden.route).toHaveLength(garden.island.shape.nights);
  for (const step of garden.route) {
    expect(state.phase).toBe('evening');
    const pod = state.drift.pods[step.slot];
    state = plant(state, step.slot, { pod, anchor: step.anchor, direction: step.direction });
    expect(eveningHomes(state).some(h => h.at.q === step.home.q && h.at.r === step.home.r)).toBe(true);
    state = endEvening(state, step.home);
  }
  expect(state.phase).toBe('dawn');
  expect(state.floated).toBe(0);
  expect(state.residents).toHaveLength(garden.island.shape.nights);
  expect(garden.island.shape.hexes.length - state.board.cells.size).toBeLessThanOrEqual(1);
  expect(dawnScore(state)).toEqual(garden.score);
  expect(dawnScore(state).stars).toBe(3);
  return state;
}

