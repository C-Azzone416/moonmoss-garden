import { expect, it } from 'vitest';
import { HISTORICAL_QUIET_HOLLOW_ISLAND, HISTORICAL_QUIET_HOLLOW_SEED } from '../data/historical-quiet-hollow';
import { visitorPanelContent } from '../../src/game/visitor-panel';
import { dawnTip } from '../../src/game/game-hud';
import { endEvening, newGame, plant, undo } from '../../src/rules/game';
import { legalPlacements } from '../../src/rules/pods';

const island = {
  ...HISTORICAL_QUIET_HOLLOW_ISLAND,
  shape: { ...HISTORICAL_QUIET_HOLLOW_ISLAND.shape, nights: 5 },
  visitors: [...HISTORICAL_QUIET_HOLLOW_ISLAND.visitors.slice(0, 3), { id: 'pip', kind: 'roly-poly' as const }, { id: 'ripple', kind: 'axolotl' as const, name: 'Ripple' }],
  pods: [...HISTORICAL_QUIET_HOLLOW_ISLAND.pods, ...HISTORICAL_QUIET_HOLLOW_ISLAND.pods.slice(0, 2).map(p => ({ ...p, id: `${p.id}-extra` }))],
};

it('draws one actual replacement immediately after planting and restores the original offers on undo', () => {
  const state = newGame({ ...island, drawMode: 'ordered', visitorPreview: 'tonight' }, HISTORICAL_QUIET_HOLLOW_SEED);
  expect(visitorPanelContent(state).entries.map(v => v.name)).toEqual(['Nib']);
  for (let slot = 0; slot < 3; slot++) {
    const planted = plant(state, slot, legalPlacements(state.board, state.drift.pods[slot])[0]);
    expect(planted.drift.pods).toHaveLength(3);
    expect(planted.drift.pods[2]).toEqual(state.drift.bag[0]);
    expect(planted.drift.bag).toEqual(state.drift.bag.slice(1));
    expect(undo(planted).drift).toEqual(state.drift);
    expect(endEvening(planted).drift).toEqual(planted.drift);
    expect(visitorPanelContent(planted).entries.map(v => v.name)).toEqual(['Nib']);
    expect(visitorPanelContent(endEvening(planted)).entries.map(v => v.name)).toEqual(['Pebble']);
  }
});

it('uses individual names in the lineup and both parts of the dawn tip', () => {
  const state = newGame(island, HISTORICAL_QUIET_HOLLOW_SEED);
  expect(visitorPanelContent(state).entries.map(v => v.name)).toEqual(['Nib', 'Pebble']);
  expect(visitorPanelContent({ ...state, night: 5 }, null, undefined).entries[0].title).toBe('Ripple · Night 5 · Tonight');
  const tipState = { ...state, island: { ...state.island, visitors: [island.visitors[4]] } };
  const tip = dawnTip(tipState, { total: 0, hearts: 0, quilt: 0, fullMoon: 0, stars: 0 });
  expect(tip).toContain('Give Ripple a heart');
  expect(tip).toContain('Ripple lives on Pond');
  expect(tip).not.toContain('Nib');
});
