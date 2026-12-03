import { describe, expect, it } from 'vitest';
import { EVENING_FIXTURE_STATES, eveningFixture } from '../../src/game/evening-fixture';
import { resolveRoute } from '../../src/game/route';
import { GOAL, firstRunHint, nightLabel } from '../../src/game/first-run-shell';
import { eveningController } from '../../src/game/evening-controller';
import { endEvening } from '../../src/rules/game';

describe('first-run routing', () => {
  const route = (search: string, dev = true) => resolveRoute(search, dev, EVENING_FIXTURE_STATES);
  it('opens the real game on the plain URL and keeps explicit debug routes in DEV', () => {
    expect(route('')).toEqual({ kind: 'play' });
    expect(route('?evening=play')).toEqual({ kind: 'play' });
    expect(route('?perf=1')).toEqual({ kind: 'play' });
    expect(route('?board=critters')).toEqual({ kind: 'board', fixture: 'critters' });
    expect(route('?evening=legal')).toEqual({ kind: 'evening', fixture: 'legal' });
    expect(route('?evening=bogus')).toEqual({ kind: 'play' });
  });
  it('ignores debug params in production builds', () => {
    expect(route('?board=full', false)).toEqual({ kind: 'play' });
    expect(route('?evening=legal', false)).toEqual({ kind: 'play' });
  });
});

describe('first-run shell state', () => {
  it('states the goal and sources the night counter from live game state', () => {
    expect(GOAL).toBe('Add a piece each night, then see which critters settle.');
    const start = eveningFixture('initial', 40);
    expect(nightLabel(start)).toBe('Night 1 of 3');
    const placed = eveningFixture('placed', 40);
    const next = eveningController(endEvening(placed.game));
    expect(nightLabel(next)).toBe('Night 2 of 3');
  });
  it('changes the hint on select and place, and hides it at dawn', () => {
    const start = eveningFixture('initial', 40);
    expect(firstRunHint(start)).toBe('First: choose a pod below.');
    expect(firstRunHint(eveningFixture('selected', 40))).toMatch(/open spot/);
    expect(firstRunHint(eveningFixture('placed', 40))).toMatch(/Nightfall/);
    const next = eveningController(endEvening(eveningFixture('placed', 40).game));
    expect(firstRunHint(next)).toBe('Choose a pod below for tonight.');
    expect(firstRunHint({ ...next, game: { ...next.game, phase: 'dawn' } })).toBe('Dawn has arrived. Your garden is complete.');
  });
});
