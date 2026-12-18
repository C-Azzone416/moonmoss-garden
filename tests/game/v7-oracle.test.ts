import { describe, expect, it } from 'vitest';
import { QUIET_HOLLOW_V7_DEALS } from '../../src/content/quiet-hollow-v7';
import { keyPlan, routeFor } from '../visual/v7-oracle';

// The browser specs trust the oracle, so check it here (cheaply) against the live deals.
describe('v7 browser oracle', () => {
  for (const { id } of QUIET_HOLLOW_V7_DEALS) it(`${id}: derives a legal five-night route to Dawn`, () => {
    const route = routeFor(id);
    expect(route.steps).toHaveLength(5);
    expect(route.offers.every(o => o.length === 3)).toBe(true);
    expect(route.final.phase).toBe('dawn');
    expect(route.fill).toMatch(/^Planted \d+ of 14 hexes/);
  });
  it('can force a night-1 float on original', () => {
    const route = routeFor('original', { firstNight: 'float' });
    expect(route.steps[0].home).toBeUndefined();
    expect(route.final.floated).toBeGreaterThan(0);
  });
  it('finds real keyboard plans for both an eligible-home plant and a float on original night 1', () => {
    expect(keyPlan('original', 'homes')?.homes.length).toBeGreaterThan(0);
    expect(keyPlan('original', 'float')?.homes).toEqual([]);
  });
});
