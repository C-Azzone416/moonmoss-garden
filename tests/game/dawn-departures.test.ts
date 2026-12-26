import { expect, it } from 'vitest';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../../src/content/first-playable';
import { HISTORICAL_QUIET_HOLLOW_ISLAND, HISTORICAL_QUIET_HOLLOW_SEED } from '../data/historical-quiet-hollow';
import { dawnSummary } from '../../src/game/dawn-dialog';
import { departedNotes } from '../../src/game/heart-reasons';
import { visitorPanelContent } from '../../src/game/visitor-panel';
import { preview } from '../../src/rules/preview';
import { endEvening, newGame, plant, type GameState, type GardenIsland } from '../../src/rules/game';
import { legalPlacements } from '../../src/rules/pods';
import { allHearts } from '../../src/rules/critters';

const NIB_LEFT = 'Nib left because there was no open Pond tile when he arrived.';

/** Plant the named offer at an exact placement, or its first legal placement. */
function night(state: GameState, id: string, at?: { q: number; r: number; d: number }) {
  const slot = state.drift.pods.findIndex(pod => pod.id === id);
  const options = legalPlacements(state.board, state.drift.pods[slot]);
  const placement = at ? options.find(p => p.anchor.q === at.q && p.anchor.r === at.r && p.direction === at.d)! : options.find(p => p.direction === 0)!;
  return plant(state, slot, placement);
}
const start = (island: GardenIsland, seed: number) => newGame(island, seed);

it('keeps a lasting reason only after the night a visitor floats, through to a zero-star Dawn', () => {
  let state = night(start(HISTORICAL_QUIET_HOLLOW_ISLAND, HISTORICAL_QUIET_HOLLOW_SEED), 'stone-bank', { q: 0, r: -2, d: 5 });
  expect(departedNotes(state)).toEqual([]); // planted, but Nightfall has not run
  state = endEvening(state);
  expect(departedNotes(state)).toEqual([NIB_LEFT]);
  state = night(state, 'still-water', { q: 1, r: -2, d: 0 });
  expect(departedNotes(state)).toEqual([NIB_LEFT]);
  state = endEvening(night(endEvening(state), 'pond-bank', { q: 1, r: 0, d: 1 }));
  state = endEvening(night(state, 'chiming-flowers', { q: -1, r: -1, d: 4 }));
  const slot = state.drift.pods.findIndex(pod => pod.id === 'still-water-ripple');
  const shown = preview(state, slot, { pod: state.drift.pods[slot], anchor: { q: -1, r: 0 }, direction: 4 });
  const aiming = visitorPanelContent(state, shown).details;
  expect(aiming[1]).toMatch(/^Ripple would settle/);
  expect(aiming[2]).toBe('Dawn total 2 · 0 stars · Full Moon +0');
  expect(aiming[3]).toMatch(/^Garden hearts/);
  expect(aiming.slice(4)).toContain(NIB_LEFT);
  expect(visitorPanelContent(state).details[0]).toBe(NIB_LEFT);
  state = endEvening(night(state, 'still-water-ripple', { q: -1, r: 0, d: 4 }));
  expect(state.phase).toBe('dawn');
  expect(departedNotes(state)).toEqual([NIB_LEFT]);
  const summary = dawnSummary(state);
  expect(summary).toMatchObject({ title: 'Dawn in Quiet Hollow', stars: '0 of 3 stars · Total 2', meter: '☆☆☆' });
  expect(summary.lines).toContain(NIB_LEFT);
  expect(summary.lines).toContain('Full Moon: not earned. For +4, every visitor must be here at Dawn with at least one heart.');
  expect(summary.lines[0]).toBe('Score 2 = 1 heart + 1 for your biggest moss patch.');
  expect(departedNotes(start(HISTORICAL_QUIET_HOLLOW_ISLAND, HISTORICAL_QUIET_HOLLOW_SEED))).toEqual([]);
});

it('a Nib settled with zero hearts is a resident, not a loss', () => {
  let state = endEvening(night(start(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED), 'pond-bank', { q: 0, r: -2, d: 5 }));
  state = endEvening(night(state, 'moss-bank', { q: 1, r: -2, d: 0 }));
  expect(allHearts(state.board, state.residents).get('mira')).toBe(0);
  expect(departedNotes(state)).toEqual([]);
});
