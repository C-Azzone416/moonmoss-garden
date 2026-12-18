import { describe, expect, it } from 'vitest';
import { DETAIL_SLOTS, detailPlan, detailSeed } from '../../src/game/terrain-details';

describe('terrain details', () => {
  it('is deterministic per hex and uses two or three distinct slots', () => {
    for (const t of ['moss', 'pond', 'moonflower', 'stone']) for (let q = -3; q < 3; q++) {
      const a = detailPlan(detailSeed(q, 1, t));
      expect(a).toEqual(detailPlan(detailSeed(q, 1, t)));
      expect(a.length).toBeGreaterThanOrEqual(2);
      expect(new Set(a.map(p => p.slot)).size).toBe(a.length);
    }
  });
  it('keeps slots out of the centre mark and chime key zones', () => {
    for (const { x, y } of DETAIL_SLOTS) {
      expect(Math.hypot(x, y)).toBeGreaterThan(24);
      expect(Math.hypot(x - 20, y + 7)).toBeGreaterThan(20);
    }
  });
});
