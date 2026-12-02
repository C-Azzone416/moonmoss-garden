import { expect, it } from 'vitest';
import { heartsFor } from '../../src/rules';
import { board, critter } from './helpers';
it('counts its own chime and neighbouring chimes with a cap', () => {
  const ringo = critter('goat-kid');
  expect(heartsFor(ringo, board('moss', 1), [ringo])).toBe(0);
  for (let n = 1; n <= 7; n++) expect(heartsFor(ringo, board('moss', n, true), [ringo])).toBe(Math.min(3, n));
});
