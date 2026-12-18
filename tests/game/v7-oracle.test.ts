import { describe, expect, it } from 'vitest';
import { V7_CERTIFICATES } from '../data/quiet-hollow-v7-certificates';
import { hasRoute, keyPlan, routeFor, type DealId, type RouteKind } from '../visual/v7-oracle';

// The browser specs trust the oracle, so check it here against the pinned certificates.
const pinned = { original: [20, 14, 3], 'chime-first': [15, 13, 3], 'moss-first': [19, 13, 3] } as const;
describe('v7 browser oracle', () => {
  for (const cert of V7_CERTIFICATES) for (const kind of ['best', 'competing', 'noFit'] as RouteKind[]) {
    if (!hasRoute(cert.id as DealId, kind)) continue;
    it(`${cert.id} ${kind}: replays to the certified score`, () => {
      const route = routeFor(cert.id as DealId, { route: kind });
      const c = cert.routes[kind]!.score;
      expect(route.steps).toHaveLength(5);
      expect([route.score.total, route.score.filled, route.score.stars]).toEqual([c.total, c.filled, c.stars]);
      if (kind === 'best') expect([route.score.total, route.score.filled, route.score.stars]).toEqual(pinned[cert.id as DealId]);
      if (kind === 'noFit') expect(route.steps.some(s => s.take === null)).toBe(true);
    });
  }
  it('can force a night-1 float on original (Nib needs a pond; chime-first opens with a visitor who settles anywhere)', () => {
    const route = routeFor('original', { firstNight: 'float' });
    expect(route.steps[0].home).toBeUndefined();
    expect(route.final.floated).toBeGreaterThan(0);
  });
  it('finds real keyboard plans for both an eligible-home plant and a float on original night 1', () => {
    expect(keyPlan('original', 'homes')?.homes.length).toBeGreaterThan(0);
    expect(keyPlan('original', 'float')?.homes).toEqual([]);
  });
});
