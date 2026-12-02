import { expect, it } from 'vitest';
import { heartsFor, allHearts, plant } from '../../src/rules';
import { board, critter, spots } from './helpers';
it('recomputes as the moss patch grows and preserves inputs', () => {
  const pip = critter('roly-poly');
  let b = board('moss', 1);
  for (let size = 1; size <= 7; size++) {
    expect(heartsFor(pip, b, [pip])).toBe(Math.min(3, Math.floor(size / 2)));
    expect(allHearts(b, [pip]).get('a')).toBe(Math.min(3, Math.floor(size / 2)));
    if (size < 7) { const old = b; b = plant(b, spots[size], { terrain: 'moss', chime: false }); expect(old.cells.size + 1).toBe(b.cells.size); }
  }
});
