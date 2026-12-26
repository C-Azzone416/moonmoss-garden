import { describe, expect, it } from 'vitest';
import { HISTORICAL_QUIET_HOLLOW_DEALS } from './data/historical-quiet-hollow-deals';
import { HISTORICAL_QUIET_HOLLOW_ISLAND, HISTORICAL_QUIET_HOLLOW_SEED } from './data/historical-quiet-hollow';
import { FIRST_PLAYABLE_ISLAND } from '../src/content/first-playable';
import {
  allHearts, canPlaceAnywhere, dawnScore, endEvening, isLegalPlacement, largestPatchSize,
  newGame, plantEvening, preview, type GardenIsland,
} from '../src/rules';
import { CERTIFICATES, type RouteStep } from './data/quiet-hollow-deals';

function replay(island: GardenIsland, seed: number, route: readonly RouteStep[]) {
  let state = newGame(island, seed);
  const log = route.map(step => {
    expect(canPlaceAnywhere(state.board)).toBe(true);
    const offers = state.drift.pods.map(p => p.id);
    const slot = offers.indexOf(step.take);
    expect(slot).toBeGreaterThanOrEqual(0);
    const placement = { pod: state.drift.pods[slot], anchor: step.anchor, direction: step.direction };
    expect(isLegalPlacement(state.board, placement)).toBe(true);
    const { dawn, ...shown } = preview(state, slot, placement);
    const pending = plantEvening(state, slot, placement);
    // Planting is a real pending evening; the visitor only arrives at Nightfall.
    expect(pending.phase).toBe('evening');
    expect(pending.residents).toEqual(state.residents);
    expect(pending.history).toHaveLength(1);
    state = endEvening(pending);
    expect(dawn).toEqual(state.phase === 'dawn' ? dawnScore(state) : undefined);
    const hearts = [...allHearts(state.board, state.residents).values()];
    expect(shown.total.after).toBe(hearts.reduce((a, b) => a + b, 0));
    return { offers, shown, hearts, moss: largestPatchSize(state.board, 'moss'),
      after: state.drift.pods.map(p => p.id) };
  });
  return { state, log };
}

/** Generous bound: discard deal timing, layout, settlement ties and crowding. */
function inventoryBound(island: GardenIsland) {
  let maximum = 0, count = 0;
  for (let mask = 0; mask < 1 << island.pods.length; mask++) {
    const chosen = island.pods.filter((_, i) => mask & (1 << i));
    if (chosen.length !== island.shape.nights) continue;
    count++;
    const cells = chosen.flatMap(p => [...p.halves]);
    const ponds = cells.filter(c => c.terrain === 'pond').length;
    const moss = cells.filter(c => c.terrain === 'moss').length;
    const chimes = cells.filter(c => c.chime).length;
    // Both axolotls can have at most p-1 pond neighbours, each capped at 3.
    // Pebble <=3; Ringo <=all chimes; Pip <=floor(all moss/2); Quilt <=all moss.
    const hearts = 2 * Math.min(3, Math.max(0, ponds - 1)) + 3
      + Math.min(3, chimes) + Math.min(3, Math.floor(moss / 2));
    // A Full Moon requires two settled axolotls, a positive Pip, and a positive Ringo.
    const fullMoon = ponds >= 2 && moss >= 2 && chimes >= 1 ? 4 : 0;
    maximum = Math.max(maximum, hearts + moss + fullMoon);
  }
  return { maximum, count };
}

describe('curated Quiet Hollow deal certificates', () => {
  it('keeps the exact original first and reuses its certified no-softlock board and targets', () => {
    expect(HISTORICAL_QUIET_HOLLOW_DEALS[0]).toEqual({
      id: 'original', label: 'Original', seed: HISTORICAL_QUIET_HOLLOW_SEED, island: HISTORICAL_QUIET_HOLLOW_ISLAND,
    });
    expect(HISTORICAL_QUIET_HOLLOW_DEALS[0].island).toBe(HISTORICAL_QUIET_HOLLOW_ISLAND);
    expect(HISTORICAL_QUIET_HOLLOW_DEALS.map(({ id, label, seed }) => ({ id, label, seed })))
      .toEqual(CERTIFICATES.map(({ id, label, seed }) => ({ id, label, seed })));
    expect(new Set(HISTORICAL_QUIET_HOLLOW_DEALS.map(d => d.id)).size).toBe(HISTORICAL_QUIET_HOLLOW_DEALS.length);
    for (const deal of HISTORICAL_QUIET_HOLLOW_DEALS) {
      // The exhaustive occupancy proof in quiet-hollow.test.ts depends only on this
      // exact board, mooring, five nights, and the unchanged two-hex placement rule.
      expect(deal.island.shape).toBe(HISTORICAL_QUIET_HOLLOW_ISLAND.shape);
      expect(deal.island.shape.stars).toEqual([10, 15, 19]);
      expect(deal.island.shape.hexes).toHaveLength(14);
      expect(deal.island.visitors).toEqual(CERTIFICATES.find(c => c.id === deal.id)!.visitors
        .map(id => HISTORICAL_QUIET_HOLLOW_ISLAND.visitors.find(v => v.id === id)!));
      expect(new Set(deal.island.visitors.map(v => v.id)).size).toBe(5);
    }
  });

  for (const certificate of CERTIFICATES) {
    it(`pins ${certificate.id}: exact bag, offers, pending placements and maximum-score Dawn`, () => {
      const deal = HISTORICAL_QUIET_HOLLOW_DEALS.find(d => d.id === certificate.id)!;
      expect(deal.island.pods.map(p => p.id)).toEqual(certificate.bag);
      expect(new Set(deal.island.pods.map(p => p.id)).size).toBe(8);
      const repeated: Readonly<Record<string, string>> = {
        'still-water-ripple': 'still-water', 'moss-bank-pocket': 'moss-bank',
        'stone-bank-ridge': 'stone-bank', 'moss-bank-meadow': 'moss-bank',
      };
      for (const pod of deal.island.pods) {
        const source = FIRST_PLAYABLE_ISLAND.pods.find(p => p.id === (repeated[pod.id] ?? pod.id))!;
        expect(pod.halves).toEqual(source.halves);
      }
      const { state, log } = replay(deal.island, deal.seed, certificate.route);
      expect(log).toEqual(certificate.log);
      expect(state.residents.map(c => ({ id: c.id, hex: c.hex }))).toEqual(certificate.residents);
      const cells = certificate.route.flatMap(step => [...deal.island.pods.find(p => p.id === step.take)!.halves]);
      expect({ pond: cells.filter(c => c.terrain === 'pond').length,
        moss: cells.filter(c => c.terrain === 'moss').length,
        moonflower: cells.filter(c => c.terrain === 'moonflower').length,
        stone: cells.filter(c => c.terrain === 'stone').length,
        chimes: cells.filter(c => c.chime).length }).toEqual(certificate.inventory);
      expect(state.phase).toBe('dawn');
      expect(state.floated).toBe(0);
      expect(state.board.cells.size).toBe(11);
      expect(state.drift.bag).toEqual([]);
      expect(dawnScore(state)).toEqual(certificate.score);
      // This is a mathematical maximum, not a beam-search claim: the real route
      // meets the generous upper bound over every five-pod inventory in the bag.
      expect(inventoryBound(deal.island)).toEqual({ maximum: certificate.score.total, count: 56 });
    });
  }

  it('makes pure water compete with extra moss for early Nib in the Pip-first deal', () => {
    const deal = HISTORICAL_QUIET_HOLLOW_DEALS.find(d => d.id === 'moss-first')!;
    const certificate = CERTIFICATES.find(c => c.id === deal.id)!;
    const { state } = replay(deal.island, deal.seed, certificate.route.slice(0, 1));
    const choices = ['still-water', 'pond-bank'].map(id => {
      const slot = state.drift.pods.findIndex(p => p.id === id);
      const placement = { pod: state.drift.pods[slot], anchor: { q: 2, r: -2 }, direction: 3 as const };
      const shown = preview(state, slot, placement);
      const pending = plantEvening(state, slot, placement);
      expect(pending.residents.map(c => c.id)).toEqual(['pip']);
      expect(pending.phase).toBe('evening');
      const settled = endEvening(pending);
      expect([...allHearts(settled.board, settled.residents).values()]).toEqual([1, shown.visitor.hearts]);
      return { hearts: shown.visitor.hearts, quilt: largestPatchSize(pending.board, 'moss') };
    });
    expect(choices).toEqual([{ hearts: 1, quilt: 2 }, { hearts: 0, quilt: 3 }]);
  });

  it('offers an opening chime/water tradeoff while the first visitor is still pending', () => {
    const deal = HISTORICAL_QUIET_HOLLOW_DEALS.find(d => d.id === 'chime-first')!;
    const state = newGame(deal.island, deal.seed);
    const opening = CERTIFICATES.find(c => c.id === deal.id)!.route[0];
    const choices = ['chiming-flowers', 'still-water'].map(id => {
      const slot = state.drift.pods.findIndex(p => p.id === id);
      const placement = { pod: state.drift.pods[slot], anchor: opening.anchor, direction: opening.direction };
      const shown = preview(state, slot, placement);
      const pending = plantEvening(state, slot, placement);
      expect(pending.residents).toEqual([]);
      expect(pending.phase).toBe('evening');
      expect(pending.history).toHaveLength(1);
      const settled = endEvening(pending);
      expect([...allHearts(settled.board, settled.residents).values()]).toEqual([shown.visitor.hearts]);
      return { hearts: shown.visitor.hearts, ponds: [...pending.board.cells.values()].filter(c => c.terrain === 'pond').length };
    });
    // Chime gives tonight's Ringo a heart; water prepares habitat for tomorrow's Nib.
    expect(choices).toEqual([{ hearts: 1, ponds: 0 }, { hearts: 0, ponds: 2 }]);
    expect(state.residents).toEqual([]);
    expect(state.board.cells.size).toBe(1);
  });
});
