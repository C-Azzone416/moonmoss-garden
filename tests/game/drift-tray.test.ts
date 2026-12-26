import { describe, expect, it } from 'vitest';
import { FIRST_PLAYABLE_ISLAND } from '../../src/content/first-playable';
import { HISTORICAL_QUIET_HOLLOW_DEALS } from '../data/historical-quiet-hollow-deals';
import { hex, legalPlacements, newGame, plantEvening, type GameState } from '../../src/rules';
import { eveningFixture } from '../../src/game/evening-fixture';
import { rotate, select } from '../../src/game/evening-controller';
import { CHIME_MARK, DAWN_HEADING, DAWN_HINT, DAWN_STATUS, LOCKED_STATUS, TERRAIN_MARKS, trayControls, trayPresentation } from '../../src/game/drift-tray';

describe('drift tray presentation', () => {
  it('describes each card by terrain and chime only, never by visitor', () => {
    const initial = eveningFixture('initial', 40);
    const pod = initial.game.drift.pods[0];
    const pondPod = { ...pod, halves: [{ terrain: 'pond', chime: false }, { terrain: 'pond', chime: true }] as const };
    const game = { ...initial.game, drift: { ...initial.game.drift, pods: [pondPod, initial.game.drift.pods[1], initial.game.drift.pods[2]] as const } };
    const offer = trayPresentation({ ...initial, game }).offers[0];
    expect(offer.detail).toBe(`Pond + Pond ${CHIME_MARK}`);
    expect(offer.label).toBe('Pod 1: pond and pond with wind chime.');
  });

  it('reflects the live three-pod offer and controller selection and rotation', () => {
    const initial = eveningFixture('initial', 40);
    const first = trayPresentation(initial);
    expect(first.offers).toHaveLength(3);
    expect(first.offers.map(p => p.id)).toEqual(initial.game.drift.pods.map(p => p.id));
    expect(first.offers.every(p => p.halves.length === 2 && !p.selected)).toBe(true);
    expect(first.direction).toBeNull();
    expect(CHIME_MARK).toBe('✦');
    const pod = initial.game.drift.pods[0];
    const marked = { ...initial, game: { ...initial.game, drift: { ...initial.game.drift, pods: [{ ...pod, halves: [{ ...pod.halves[0], chime: true }, pod.halves[1]] as const }, initial.game.drift.pods[1], initial.game.drift.pods[2]] as const } } };
    const chimeOffer = trayPresentation(marked).offers[0];
    expect(chimeOffer.halves[0].chime).toBe(true);
    expect(chimeOffer.label).toContain('pond with wind chime and');
    for (const [i, offer] of first.offers.entries()) for (const [j, half] of offer.halves.entries()) {
      expect(half.mark).toBe(TERRAIN_MARKS[half.terrain]);
      expect(half.mark.length).toBeGreaterThan(5);
      expect(half.chime).toBe(initial.game.drift.pods[i].halves[j].chime);
    }
    expect(Object.values(TERRAIN_MARKS)).toHaveLength(4);
    expect(new Set(Object.values(TERRAIN_MARKS)).size).toBe(4);
    let state = select(initial, 2);
    expect(trayPresentation(state).offers.map(p => p.selected)).toEqual([false, false, true]);
    for (let direction = 1; direction <= 6; direction++) {
      state = rotate(state);
      const model = trayPresentation(state);
      expect(model.direction).toBe(direction % 6);
      expect(model.status).toContain(`Direction ${(direction % 6) + 1} of 6`);
      expect(model.offers[2].angle).toBe(-((direction % 6) * 60) || 0);
      expect(model.offers.map(p => p.id)).toEqual(first.offers.map(p => p.id));
    }
  });

  it('locks the offers with an explicit next-action status once tonight is planted', () => {
    const open = trayPresentation(eveningFixture('selected', 40));
    expect(open.locked).toBe(false);
    expect(open.status).not.toBe(LOCKED_STATUS);
    const placed = trayPresentation(eveningFixture('placed', 40));
    expect(placed.locked).toBe(true);
    expect(placed.status).toBe(LOCKED_STATUS);
    expect(placed.status).toBe('Pod planted for tonight.');
    expect(placed.offers.every(o => o.label.includes('Unavailable'))).toBe(true);
    expect(trayPresentation(eveningFixture('undone', 40)).locked).toBe(false);
  });

  it('presents dawn as terminal: every pod unavailable, no selection, explicit status', () => {
    const base = eveningFixture('initial', 40);
    const dawn = { ...base, selection: null, game: { ...base.game, phase: 'dawn' as const } };
    const model = trayPresentation(dawn);
    expect(model.dawn).toBe(true);
    expect(model.locked).toBe(false);
    expect(model.status).toBe(DAWN_STATUS);
    expect(DAWN_HEADING).toBe('Garden complete');
    expect(DAWN_HINT).toBe('Dawn has arrived. Your garden is complete.');
    expect(model.offers.every(o => !o.selected && o.angle === 0 && o.label.includes('Unavailable: the garden is complete at dawn.'))).toBe(true);
    expect(model.offers.every(o => !o.label.includes("planted"))).toBe(true);
    // A stale selection at dawn must not render as selected or rotated.
    const stale = trayPresentation({ ...dawn, selection: { slot: 1, pod: dawn.game.drift.pods[1], direction: 2, anchor: null } });
    expect(stale.offers.some(o => o.selected || o.angle !== 0)).toBe(false);
    expect(stale.status).toBe(DAWN_STATUS);
  });
});

describe('drift tray controls', () => {
  it('removes Rotate and Skip animations at dawn, with Undo and Nightfall hidden too', () => {
    const evening = eveningFixture('initial', 40);
    expect(trayControls(evening)).toMatchObject({ rotate: { hidden: false, disabled: true }, skip: { hidden: false, disabled: false }, rotateHint: { hidden: false }, undo: { hidden: true }, nightfall: { hidden: true } });
    expect(trayControls(select(evening, 0)).rotate).toEqual({ hidden: false, disabled: false });
    const placed = eveningFixture('placed', 40);
    expect(trayControls(placed)).toMatchObject({ undo: { hidden: false }, nightfall: { hidden: false } });
    const dawn = { ...evening, game: { ...evening.game, phase: 'dawn' as const } };
    expect(trayControls(dawn)).toEqual({
      rotate: { hidden: true, disabled: true }, rotateHint: { hidden: true }, skip: { hidden: true, disabled: true },
      undo: { hidden: true, disabled: false }, nightfall: { hidden: true, disabled: false },
    });
  });
});

describe('pod card text on authored offers', () => {
  const offers = (game: GameState) => trayPresentation({ game, selection: null }).offers;
  const names = /Helps|likes|needs quiet|Pip|Nib|Ripple|Pebble|Ringo/;

  it('never names visitors, on any deal, night or phase', () => {
    for (const island of [FIRST_PLAYABLE_ISLAND, ...HISTORICAL_QUIET_HOLLOW_DEALS.map(d => d.island)]) {
      let game = newGame(island, 3);
      for (const offer of offers(game)) {
        expect(offer.label).not.toMatch(names);
        expect(offer.detail).not.toMatch(names);
      }
      const slot = 0, placement = legalPlacements(game.board, game.drift.pods[slot])[0];
      game = plantEvening(game, slot, placement);
      for (const offer of offers(game)) expect(offer.label).toMatch(/^Pod \d: [a-z]+ (with wind chime )?and [a-z]+( with wind chime)?\. Unavailable: tonight's pod is planted\.$/);
    }
  });

  it('adds placement text only to the aimed card, and only when the aim does not fit', () => {
    const game = newGame(FIRST_PLAYABLE_ISLAND, 3);
    const pod = game.drift.pods[1];
    const legal = legalPlacements(game.board, pod)[0];
    const fits = trayPresentation({ game, selection: { slot: 1, ...legal } });
    expect(fits.offers.map(o => o.label.includes('Does not fit'))).toEqual([false, false, false]);
    const off = trayPresentation({ game, selection: { slot: 1, pod, anchor: hex(9, 9), direction: 0 } });
    expect(off.offers.map(o => o.detail === 'Does not fit')).toEqual([false, true, false]);
    expect(off.offers[1].label).toBe(`${offers(game)[1].label.replace(/\.$/, '')}. Does not fit.`);
    expect(off.offers[0]).toEqual(offers(game)[0]);
  });
});
