import { describe, expect, it } from 'vitest';
import {
  QUIET_HOLLOW_V7_DEALS, QUIET_HOLLOW_V7_SEED,
} from '../src/content/quiet-hollow-v7';
import { HISTORICAL_QUIET_HOLLOW_ISLAND } from './data/historical-quiet-hollow';
import { allHearts, type Hex, dawnScore, endEvening, eveningHomes, newGame, noPodFits, plantEvening, preview, validateIsland } from '../src/rules';
import { V7_CERTIFICATES, type V7Route } from './data/quiet-hollow-v7-certificates';

const QUIET_HOLLOW_V7_SHAPE = QUIET_HOLLOW_V7_DEALS[0].island.shape;

function replay(deal: (typeof QUIET_HOLLOW_V7_DEALS)[number], route: V7Route) {
  let state = newGame(deal.island, deal.seed);
  const nights = route.steps.map(step => {
    const offers = state.drift.pods.map(p => p.id);
    let pending = state;
    if (step.take === null) expect(noPodFits(state.board, state.drift.pods)).toBe(true);
    else {
      const slot = offers.indexOf(step.take);
      expect(slot).toBeGreaterThanOrEqual(0);
      const placement = { pod: state.drift.pods[slot], anchor: step.anchor, direction: step.direction };
      const shown = preview(state, slot, placement, step.home);
      pending = plantEvening(state, slot, placement);
      expect(shown.homes).toEqual(eveningHomes(pending));
    }
    const homes = eveningHomes(pending).map(h => [h.at.q, h.at.r, h.hearts]);
    expect(step.home !== undefined).toBe(homes.length > 0);
    state = endEvening(pending, step.home);
    return { offers, homes };
  });
  return { state, nights };
}

describe('Quiet Hollow v7 content', () => {
  it('keeps the legacy board, public id and unchanged legacy module', () => {
    expect(QUIET_HOLLOW_V7_SEED).toBe(3);
    expect(validateIsland(QUIET_HOLLOW_V7_SHAPE)).toEqual([]);
    expect(QUIET_HOLLOW_V7_SHAPE.id).toBe('quiet-hollow');
    expect(QUIET_HOLLOW_V7_SHAPE.hexes).toBe(HISTORICAL_QUIET_HOLLOW_ISLAND.shape.hexes);
    expect(QUIET_HOLLOW_V7_SHAPE.mooring).toBe(HISTORICAL_QUIET_HOLLOW_ISLAND.shape.mooring);
    expect(QUIET_HOLLOW_V7_DEALS[0].island.visitors).toEqual(HISTORICAL_QUIET_HOLLOW_ISLAND.visitors);
    expect(HISTORICAL_QUIET_HOLLOW_ISLAND.shape.minimumFilled).toBeUndefined();
    expect(HISTORICAL_QUIET_HOLLOW_ISLAND.settlement).toBeUndefined();
    expect(QUIET_HOLLOW_V7_DEALS.map(d => [d.id, d.label, d.seed])).toEqual([
      ['original', 'Original', 3], ['chime-first', 'Chime & Quiet', 11], ['moss-first', 'Moss & Moonwater', 23]]);
  });

  for (const cert of V7_CERTIFICATES) {
    const deal = QUIET_HOLLOW_V7_DEALS.find(d => d.id === cert.id)!;
    describe(cert.id, () => {
      it('pins visitors, bag, targets, fill rule and trihex mix', () => {
        expect(deal.island.visitors.map(v => v.id)).toEqual(cert.visitors);
        expect(deal.island.pods.map(p => p.id)).toEqual(cert.bag);
        expect(new Set(cert.bag).size).toBe(8);
        expect(deal.island.shape.stars).toEqual(cert.stars);
        expect(deal.island.shape.minimumFilled).toBe(13);
        expect(deal.island.settlement).toBe('choose');
        expect(deal.island.pods.filter(p => p.extension).length).toBe({ original: 4, 'chime-first': 3, 'moss-first': 2 }[cert.id]);
        const turns = (t: number) => deal.island.pods.filter(p => p.extension?.turn === t).map(p => p.id);
        expect({ straight: turns(0), bent: turns(1) }).toEqual({
          original: { straight: ['moss-run', 'pond-reach'], bent: ['chime-bend', 'moss-bend'] },
          'chime-first': { straight: ['moss-run', 'meadow-run'], bent: ['stone-ridge'] },
          'moss-first': { straight: [], bent: ['moss-bend', 'chime-bend'] },
        }[cert.id]);
      });
      for (const [name, route] of Object.entries(cert.routes) as [string, V7Route][]) {
        it(`replays ${name}: exact offers, homes, residents and Dawn`, () => {
          const { state, nights } = replay(deal, route);
          expect(state.phase).toBe('dawn');
          expect(dawnScore(state)).toEqual(route.score);
          expect(state.floated).toBe(route.floated);
          expect(nights).toEqual(route.nights);
          expect(state.residents.map(r => ({ id: r.id, hex: r.hex }))).toEqual(route.residents);
          expect([...allHearts(state.board, state.residents).values()]).toEqual(route.hearts);
        });
      }
      it('three-star route needs score and fill; competing and no-fit routes fall short', () => {
        const { best, competing, noFit } = cert.routes;
        expect(best.score.stars).toBe(3);
        expect(best.score.filled).toBeGreaterThanOrEqual(13);
        if (competing) {
          expect(competing.score.stars).toBeLessThan(3);
          // The alternative is the default top-ranked eligible home: at least as many hearts tonight as the
          // best route's choice (often a tie), yet its position costs later hearts or moss and ends below three stars.
          const n = competing.steps.findIndex((s, i) => JSON.stringify(s.home) !== JSON.stringify(best.steps[i].home));
          const options = best.nights[n].homes;
          const hearts = (h?: Hex) => options.find(o => o[0] === h!.q && o[1] === h!.r)![2];
          // Documented top-ranked home: first of the best-first eligible list.
          expect(competing.steps[n].home).toEqual({ q: options[0][0], r: options[0][1] });
          expect(hearts(competing.steps[n].home)).toBeGreaterThanOrEqual(hearts(best.steps[n].home));
          expect(competing.steps.map(s => s.take)).toEqual(best.steps.map(s => s.take));
        }
        expect(noFit.steps.some(s => s.take === null)).toBe(true);
        expect(noFit.score.stars).toBeLessThan(3);
      });
    });
  }

  it('certifies every deal exactly once', () => {
    expect(V7_CERTIFICATES.map(c => c.id)).toEqual(QUIET_HOLLOW_V7_DEALS.map(d => d.id));
  });

  it('has a genuinely competing home choice in at least two deals', () => {
    expect(V7_CERTIFICATES.filter(c => c.routes.competing).map(c => c.id)).toEqual(['original', 'moss-first']);
  });
});
