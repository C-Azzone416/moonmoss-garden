import { afterEach, expect, it, vi } from 'vitest';
import { freshGardenSeed, nameGardenVisitors } from '../../src/game/garden-choice';
import { FIRST_PLAYABLE_ISLAND } from '../../src/content/first-playable';

afterEach(() => vi.restoreAllMocks());
it('uses unsigned crypto seeds and avoids consecutive collisions across starts', () => {
  const random = vi.spyOn(crypto, 'getRandomValues').mockImplementation(array => {
    (array as Uint32Array)[0] = 0xffffffff;
    return array;
  });
  expect([freshGardenSeed(), freshGardenSeed(), freshGardenSeed()]).toEqual([0xffffffff, 0, 0xffffffff]);
  expect(random).toHaveBeenCalledTimes(3);
});
it('gives repeated visitors distinct friendly names without changing rule data', () => {
  const visitors = Array.from({ length: 6 }, (_, i) => ({ id: `pip-${i}`, kind: 'roly-poly' as const }));
  const original = { ...FIRST_PLAYABLE_ISLAND, visitors };
  const named = nameGardenVisitors(original);
  expect(named.visitors.map(v => v.name)).toEqual(['Pip', 'Dew', 'Fern', 'Clover', 'Sprig', 'Moss']);
  expect(named.visitors.map(({ name: _, ...v }) => v)).toEqual(visitors);
  expect(named.shape).toBe(original.shape);
  expect(named.pods).toBe(original.pods);
  expect(original.visitors[1]).not.toHaveProperty('name');
});
