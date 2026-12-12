import { describe, expect, it } from 'vitest';
import { FIRST_PLAYABLE_ISLAND } from '../../src/content/first-playable';
import { QUIET_HOLLOW_DEALS } from '../../src/content/quiet-hollow-deals';
import { bestSpot, endEvening, heartsFor, hex, legalPlacements, newGame, plant, plantEvening, preview, undo, type Direction, type GameState } from '../../src/rules';
import { eveningFixture } from '../../src/game/evening-fixture';
import { livePreview, rotate, select } from '../../src/game/evening-controller';
import { CHIME_MARK, DAWN_HEADING, DAWN_HINT, DAWN_STATUS, LOCKED_STATUS, TERRAIN_MARKS, trayControls, trayPresentation } from '../../src/game/drift-tray';

describe('drift tray presentation', () => {
  it('names every scheduled pond friend in Quiet Hollow cues', () => {
    const initial = eveningFixture('initial', 40);
    const pod = initial.game.drift.pods[0];
    const pondPod = { ...pod, halves: [{ terrain: 'pond', chime: false }, { terrain: 'pond', chime: false }] as const };
    const game = { ...initial.game, island: { ...initial.game.island,
      shape: { ...initial.game.island.shape, id: 'quiet-hollow' },
      visitors: [{ id: 'nib', kind: 'axolotl' as const }, { id: 'ripple', kind: 'axolotl' as const, name: 'Ripple' }],
    }, drift: { ...initial.game.drift, pods: [pondPod, initial.game.drift.pods[1], initial.game.drift.pods[2]] as const } };
    const offer = trayPresentation({ ...initial, game }).offers[0];
    expect(offer.helps).toBe('Helps Nib, Ripple');
    expect(offer.label).toContain('Helps Nib, Ripple');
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
    expect(placed.status).toMatch(/Nightfall.*Undo/);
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
    expect(DAWN_STATUS).toBe('Garden complete—dawn has arrived.');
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

describe('visitor advice on authored offers', () => {
  const offers = (game: GameState) => trayPresentation({ game, selection: null }).offers;
  function cue(game: GameState, id: string, expected: string) {
    const offer = offers(game).find(p => p.id === id)!;
    expect(offer.helps).toBe(expected);
    expect(offer.label).toContain(`. ${expected}.`);
  }
  function place(game: GameState, id: string, q: number, r: number, direction: Direction) {
    const slot = game.drift.pods.findIndex(p => p.id === id);
    return plantEvening(game, slot, { pod: game.drift.pods[slot], anchor: hex(q, r), direction });
  }

  it('excludes absent Pebble and keeps a still-eligible zero-heart Nib in Tutorial', () => {
    const start = newGame(FIRST_PLAYABLE_ISLAND, 3);
    cue(start, 'moss-bank', 'Helps Pip');
    expect(offers(start).every(o => !o.label.includes('Pebble'))).toBe(true);
    const second = endEvening(place(start, 'pond-bank', 0, -2, 5));
    const third = endEvening(place(second, 'moss-bank', 1, -2, 0));
    const nib = third.residents.find(r => r.kind === 'axolotl')!;
    expect(heartsFor(nib, third.board, third.residents)).toBe(0);
    cue(third, 'still-water', 'Helps Nib');
    cue(third, 'chiming-flowers', 'Ringo likes chimes');
  });

  it('distinguishes pending, undone, departed and restarted visitors on Original 3', () => {
    const start = newGame(QUIET_HOLLOW_DEALS[0].island, 3);
    cue(start, 'still-water', 'Helps Nib, Ripple');
    const pending = place(start, 'stone-bank', 0, -2, 5);
    expect(offers(pending).every(o => !o.helps && !o.label.includes('Nib'))).toBe(true);
    cue(undo(pending), 'still-water', 'Helps Nib, Ripple');
    const second = endEvening(pending);
    cue(second, 'still-water', 'Helps Ripple');
    expect(offers(second).every(o => !o.label.includes('Nib'))).toBe(true);
    cue(newGame(start.island, 3), 'still-water', 'Helps Nib, Ripple');
  });

  it('names chimes for Ringo and warns Pebble on Chime & Quiet 11', () => {
    const start = newGame(QUIET_HOLLOW_DEALS[1].island, 11);
    cue(start, 'chiming-flowers', 'Ringo likes chimes · Pebble needs quiet');
    cue(start, 'stone-bank', 'Helps Pip, Pebble');
    for (const id of ['stone-bank', 'chiming-flowers']) {
      const slot = start.drift.pods.findIndex(p => p.id === id);
      const legal = legalPlacements(start.board, start.drift.pods[slot]);
      expect(legal).toHaveLength(34);
      expect(legal.every(p => preview(start, slot, p).visitor.hearts === (id === 'stone-bank' ? 0 : 1))).toBe(true);
    }
    const second = endEvening(place(start, 'still-water', 0, -2, 5));
    cue(second, 'chiming-flowers', 'Ringo likes chimes · Pebble needs quiet');
  });

  it('keeps offer advice separate from the current landing on all seed 11 openings', () => {
    const game = newGame(QUIET_HOLLOW_DEALS[1].island, 11);
    const opening = offers(game);
    for (const [slot, pod] of game.drift.pods.entries()) {
      for (const placement of legalPlacements(game.board, pod)) {
        const state = { game, selection: { slot, ...placement } };
        const prediction = livePreview(state)!;
        const cards = trayPresentation(state).offers;
        const hint = cards[slot].helps;
        expect(prediction.visitor.status).toBe('settled');
        expect(hint).toBe(prediction.visitor.hearts ? 'Ringo likes chimes · Pebble needs quiet' : 'Adds terrain');
        expect(cards[slot].label).toContain(`. ${hint}.`);
        expect(cards.filter((_, i) => i !== slot)).toEqual(opening.filter((_, i) => i !== slot));
        expect(livePreview(state)).toBe(prediction);
      }
    }
    expect(offers(game)).toEqual(opening);
  });

  it('credits the selected pod for a new landing, not an unchanged three-heart spot', () => {
    const start = newGame(QUIET_HOLLOW_DEALS[0].island, 3);
    const game = endEvening(place(start, 'moss-bank', 2, -1, 3));
    const slot = game.drift.pods.findIndex(p => p.id === 'stone-bank');
    const selection = { slot, pod: game.drift.pods[slot], anchor: hex(0, -2), direction: 5 as const };
    const fresh = { game, selection };
    const old = rotate(fresh);
    const before = bestSpot(game.board, game.residents, 'tortoise');
    expect(before).toEqual({ at: hex(1, -1), hearts: 3 });
    expect(livePreview(fresh)!.visitor).toEqual({ status: 'settled', at: hex(0, -1), hearts: 3 });
    expect(trayPresentation(fresh).offers[slot].helps).toBe('Helps Pebble');
    expect(livePreview(old)!.visitor).toEqual({ status: 'settled', ...before });
    expect(trayPresentation(old).offers[slot]).toMatchObject({ helps: 'Adds terrain', label: expect.not.stringContaining('Pebble') });
  });

  it('still credits a pond that increases Ripple’s hearts on an older landing', () => {
    let game = newGame(QUIET_HOLLOW_DEALS[0].island, 3);
    game = endEvening(place(game, 'still-water', 0, -2, 5));
    game = endEvening(place(game, 'moss-bank', 1, -2, 0));
    game = endEvening(place(game, 'chiming-flowers', -2, 1, 0));
    game = endEvening(place(game, 'moss-bank-pocket', 2, -1, 4));
    const slot = game.drift.pods.findIndex(p => p.id === 'pond-bank');
    const state = { game, selection: { slot, pod: game.drift.pods[slot], anchor: hex(-1, -1), direction: 4 as const } };
    expect(bestSpot(game.board, game.residents, 'axolotl')).toEqual({ at: hex(0, -2), hearts: 1 });
    expect(livePreview(state)!.visitor).toEqual({ status: 'settled', at: hex(0, -2), hearts: 2 });
    expect(trayPresentation(state).offers[slot].helps).toBe('Helps Nib, Ripple');
  });

  it('omits maxed residents and falls back to terrain when no visitor benefits', () => {
    const start = newGame(FIRST_PLAYABLE_ISLAND, 3);
    const nib = { id: 'mira', kind: 'axolotl' as const, hex: hex(0, -1) };
    let board = start.board;
    for (const at of [nib.hex, hex(1, -1), hex(0, -2), hex(-1, -1)]) {
      board = plant(board, at, { terrain: 'pond', chime: false });
    }
    expect(heartsFor(nib, board, [nib])).toBe(3);
    cue({ ...start, board, night: 3, residents: [nib] }, 'still-water', 'Adds terrain');
  });
});
