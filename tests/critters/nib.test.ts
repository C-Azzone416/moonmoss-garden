import { expect, it } from 'vitest';
import { heartsFor } from '../../src/rules';
import { board, critter } from './helpers';
it('counts only neighbouring pond hexes and caps at three', () => {
  const nib = critter('axolotl');
  for (let n = 1; n <= 7; n++) expect(heartsFor(nib, board('pond', n), [nib])).toBe(Math.min(3, n - 1));
});
