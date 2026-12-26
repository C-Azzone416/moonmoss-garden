import { expect, it } from 'vitest';
import { HISTORICAL_QUIET_HOLLOW_ISLAND, HISTORICAL_QUIET_HOLLOW_SEED } from '../data/historical-quiet-hollow';
import { replacementForecast, visitorPanelContent } from '../../src/game/visitor-panel';
import { dawnTip } from '../../src/game/game-hud';
import { endEvening, newGame, plant, undo } from '../../src/rules/game';
import { legalPlacements } from '../../src/rules/pods';

const island = {
  ...HISTORICAL_QUIET_HOLLOW_ISLAND,
  shape: { ...HISTORICAL_QUIET_HOLLOW_ISLAND.shape, nights: 5 },
  visitors: [...HISTORICAL_QUIET_HOLLOW_ISLAND.visitors.slice(0, 3), { id: 'pip', kind: 'roly-poly' as const }, { id: 'ripple', kind: 'axolotl' as const, name: 'Ripple' }],
  pods: [...HISTORICAL_QUIET_HOLLOW_ISLAND.pods, ...HISTORICAL_QUIET_HOLLOW_ISLAND.pods.slice(0, 2).map(p => ({ ...p, id: `${p.id}-extra` }))],
};

it('forecasts the night each draw is usable through planting, undo, and the final night', () => {
  const state = newGame(island, HISTORICAL_QUIET_HOLLOW_SEED);
  const forecast = replacementForecast(state);
  expect(forecast.map(f => f.night)).toEqual([2, 3]);
  for (let slot = 0; slot < 3; slot++) {
    const planted = plant(state, slot, legalPlacements(state.board, state.drift.pods[slot])[0]);
    expect(planted.drift.pods[2]).toEqual(forecast[0].pod);
    expect(replacementForecast(planted)).toEqual(forecast);
    expect(replacementForecast(endEvening(planted))[0].night).toBe(3);
    expect(replacementForecast(undo(planted))).toEqual(forecast);
  }
  expect(replacementForecast({ ...state, night: 4 }).map(f => f.night)).toEqual([5]);
  expect(replacementForecast({ ...state, night: 5 })).toEqual([]);
  expect(replacementForecast({ ...state, drift: { ...state.drift, bag: [] } })).toEqual([]);
  expect(replacementForecast({ ...state, phase: 'dawn' })).toEqual([]);
});

it('uses individual names in the lineup and both parts of the dawn tip', () => {
  const state = newGame(island, HISTORICAL_QUIET_HOLLOW_SEED);
  expect(visitorPanelContent(state, null, undefined, true).entries.map(v => v.name)).toEqual(['Nib', 'Pebble', 'Ringo', 'Pip', 'Ripple']);
  expect(visitorPanelContent({ ...state, night: 5 }, null, undefined, true).entries[0].title).toBe('Ripple · Night 5 · Tonight');
  const tipState = { ...state, island: { ...state.island, visitors: [island.visitors[4]] } };
  const tip = dawnTip(tipState, { total: 0, hearts: 0, quilt: 0, fullMoon: 0, stars: 0 });
  expect(tip).toContain('Give Ripple a heart');
  expect(tip).toContain('Ripple lives on Pond');
  expect(tip).not.toContain('Nib');
});
