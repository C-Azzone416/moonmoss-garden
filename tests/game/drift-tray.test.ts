import { describe, expect, it } from 'vitest';
import { eveningFixture } from '../../src/game/evening-fixture';
import { rotate, select } from '../../src/game/evening-controller';
import { CHIME_MARK, LOCKED_STATUS, TERRAIN_MARKS, helpsCue, trayPresentation } from '../../src/game/drift-tray';

describe('drift tray presentation', () => {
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
    expect(chimeOffer.label).toContain('with chime');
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

  it('derives a deduplicated Helps cue from each pod and keeps it in the accessible label', () => {
    expect(helpsCue([{ terrain: 'moss', chime: false }, { terrain: 'moss', chime: false }])).toBe('Helps Pip, Pebble');
    expect(helpsCue([{ terrain: 'moss', chime: false }, { terrain: 'moonflower', chime: false }])).toBe('Helps Pip, Pebble');
    expect(helpsCue([{ terrain: 'stone', chime: false }, { terrain: 'pond', chime: true }])).toBe('Helps Ringo, Nib');
    expect(helpsCue([{ terrain: 'pond', chime: false }, { terrain: 'moonflower', chime: false }])).toBe('Helps Nib, Pebble');
    expect(helpsCue([{ terrain: 'stone', chime: true }, { terrain: 'moss', chime: false }])).toBe('Helps Ringo, Pip, Pebble');
    for (const offer of trayPresentation(eveningFixture('initial', 40)).offers) expect(offer.label).toContain(offer.helps);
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
});
