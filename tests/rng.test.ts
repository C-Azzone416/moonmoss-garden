import { describe, expect, it } from 'vitest';
import { hashSeed, makeRng } from '../src/rules';

describe('seeded rng', () => {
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
