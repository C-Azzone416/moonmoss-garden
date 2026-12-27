import { describe, expect, it } from 'vitest';
import { generateGarden } from '../../src/content/certified-garden';
import { routeFor, keyPlan, sparseRoute } from '../visual/garden-oracle';

describe('seeded browser oracle', () => {
  for (const [size, cells, nights] of [['small', 11, 4], ['medium', 16, 6], ['large', 21, 8]] as const) {
    it(`${size}: real slot/home replay agrees with the generator certificate`, () => {
      const certified = generateGarden(size, 17), replay = routeFor(size, 17);
      expect(certified.island.shape.hexes).toHaveLength(cells);
      expect(replay.steps).toHaveLength(nights);
      expect(replay.final.phase).toBe('dawn');
      expect(replay.score).toEqual(certified.score);
      const again = routeFor(size, 17);
      expect(again.steps).toEqual(replay.steps);
      expect(again.nights.map(n => n.before.drift.pods)).toEqual(replay.nights.map(n => n.before.drift.pods));
      expect(again.score).toEqual(replay.score);
    });
  }
  it('derives a native keyboard plant and deliberately sparse legal play', () => {
    expect(keyPlan('small', 17, 'homes')?.homes.length).toBeGreaterThan(0);
    expect(keyPlan('medium', 17, 'float')?.homes).toEqual([]);
    const route = sparseRoute('large', 17);
    expect(route.final.phase).toBe('dawn');
    expect(route.steps.some(s => !s.home)).toBe(true);
    expect(route.steps.some(s => s.slot === null)).toBe(true);
  });
});
