import { expect, it } from 'vitest';
import { heartsFor, allHearts } from '../../src/rules';
import { board, critter, spots } from './helpers';
it('loses hearts for neighbours and chimes independently and together', () => {
  const pebble = critter('tortoise');
  for (let n = 0; n <= 6; n++) {
    const others = spots.slice(1, n + 1).map((h, i) => critter('axolotl', `${i}`, h));
    expect(heartsFor(pebble, board('moss', 1), [pebble, ...others])).toBe(Math.max(0, 3 - n));
    expect(heartsFor(pebble, board('moss', n + 1, true), [pebble])).toBe(Math.max(0, 2 - n));
    expect(heartsFor(pebble, board('moss', 1, true), [pebble, ...others])).toBe(Math.max(0, 2 - n));
  }
  expect(() => allHearts(board('moss', 1), [pebble, critter('axolotl')])).toThrow();
});
