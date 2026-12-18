import { describe, expect, it } from 'vitest';
import { EVENING_FIXTURE_STATES, eveningFixture } from '../../src/game/evening-fixture';
import { resolveRoute } from '../../src/game/route';
import { GOAL, firstRunHint, nightLabel } from '../../src/game/first-run-shell';
import { eveningController } from '../../src/game/evening-controller';
import { endEvening } from '../../src/rules/game';

describe('first-run routing', () => {
  const route = (search: string, dev = true) => resolveRoute(search, dev, EVENING_FIXTURE_STATES);
  const START = { kind: 'play', autostart: false };
  it('opens the Start screen for the plain URL and every ungated query or hash', () => {
    for (const dev of [true, false]) for (const search of ['', '?evening=play', '?evening=legal', '?board=critters', '?board=full', '?perf=1', '?debug=0&evening=play', '?debug=true&board=critters', '?x=1&evening=legal&board=critters', '#evening=play', '?evening=play#debug=1']) {
      expect(route(search, dev)).toEqual(START);
    }
  });
  it('keeps debug fixtures in DEV behind ?debug=1', () => {
    expect(route('?debug=1&evening=play')).toEqual({ kind: 'play', autostart: true });
    expect(route('?debug=1&board=critters')).toEqual({ kind: 'board', fixture: 'critters' });
    expect(route('?debug=1&evening=legal')).toEqual({ kind: 'evening', fixture: 'legal' });
    expect(route('?debug=1&evening=bogus')).toEqual(START);
    expect(route('?debug=1')).toEqual(START);
    expect(route('?debug=1&perf=1')).toEqual(START);
  });
  it('ignores debug=1 in production builds', () => {
    for (const search of ['?debug=1', '?debug=1&evening=play', '?debug=1&evening=legal', '?debug=1&board=critters']) expect(route(search, false)).toEqual(START);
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
    expect(firstRunHint(eveningFixture('selected', 40))).toMatch(/One half must touch your planted garden/);
    expect(firstRunHint(eveningFixture('placed', 40))).toMatch(/Nightfall/);
    const next = eveningController(endEvening(eveningFixture('placed', 40).game));
    expect(firstRunHint(next)).toBe('Choose a pod below for tonight.');
    expect(firstRunHint({ ...next, game: { ...next.game, phase: 'dawn' } })).toBe('Dawn has arrived. Your garden is complete.');
  });
});

describe('preference copy appears once', () => {
  it('keeps species wishes out of the shell and pod cards; the visitor panel owns them', async () => {
    const { trayPresentation } = await import('../../src/game/drift-tray');
    const { visitorPrefs } = await import('../../src/game/visitor-panel');
    const state = eveningFixture('initial', 40);
    // The DOM-free shell text: goal and every hint stay species-free (the .critter-cue node is asserted gone in first-run.spec).
    for (const name of EVENING_FIXTURE_STATES) expect(`${GOAL} ${firstRunHint(eveningFixture(name, 40))}`).not.toMatch(/Pip|Nib|Pebble|Ringo|likes|wants space/);
    for (const o of trayPresentation(state).offers) expect(`${o.label} ${o.detail}`).not.toMatch(/Pip|Nib|Ripple|Pebble|Ringo|Helps|likes|quiet/);
    expect(visitorPrefs('roly-poly')).toHaveLength(2);
  });
});
