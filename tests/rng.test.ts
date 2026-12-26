import { describe, expect, it } from 'vitest';
import { hashSeed, makeRng } from '../src/rules';

describe('seeded rng', () => {
  it('reproduces the FNV-1a seed and Mulberry32 draws', () => {
    // Reference words calculated with unsigned 32-bit arithmetic for "daily|42".
    expect(hashSeed('daily', 42)).toBe(0xb3ce6b0c);
    const rng = makeRng(0xb3ce6b0c);
    expect([rng.next(), rng.next(), rng.next()].map(n => n * 2 ** 32))
      .toEqual([4_211_774_452, 2_324_413_452, 969_974_550]);
  });

  it('includes both integer endpoints and uses half-open ranges and chance thresholds', () => {
    // Restart at each seed so every helper sees the same first draw.
    const low = 0x92d4860b; // first Mulberry32 word is exactly zero
    const high = 12345;
    const fraction = 4_207_900_869 / 2 ** 32;
    expect(makeRng(low).next()).toBe(0);
    expect(makeRng(high).next()).toBe(fraction);
    expect(makeRng(low).pick(['a', 'b'])).toBe('a');
    expect(makeRng(low).int(-3, 5)).toBe(-3);
    expect(makeRng(high).int(-3, 5)).toBe(5);
    expect(makeRng(high).int(7, 7)).toBe(7);
    expect(makeRng(low).range(-3, 5)).toBe(-3);
    expect(makeRng(high).range(-3, 5)).toBe(8 * fraction - 3);
    expect(makeRng(low).chance(0)).toBe(false);
    expect(makeRng(high).chance(fraction)).toBe(false);
    expect(makeRng(high).chance(fraction + 2 ** -32)).toBe(true);
    expect(makeRng(high).chance(1)).toBe(true);
  });

  it('picks and shuffles along one stream without changing the source', () => {
    const items = Object.freeze(['a', 'b', 'c', 'd', 'e', 'f']);
    const rng = makeRng(12345);
    expect(rng.pick(items)).toBe('f');
    expect(rng.shuffle(items)).toEqual(['e', 'a', 'f', 'd', 'c', 'b']);
    expect(rng.next() * 2 ** 32).toBe(316_786_230);
  });

  it('gives the same sequence for the same seed', () => {
    const a = makeRng(hashSeed('daily', '2026-12-02'));
    const b = makeRng(hashSeed('daily', '2026-12-02'));
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });

  it('gives a different sequence for a different date', () => {
    const a = makeRng(hashSeed('daily', '2026-12-02'));
    const b = makeRng(hashSeed('daily', '2026-12-03'));
    expect(a.next()).not.toEqual(b.next());
  });
});
