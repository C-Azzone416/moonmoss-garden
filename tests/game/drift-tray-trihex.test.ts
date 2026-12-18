import { describe, expect, it } from 'vitest';
import { eveningFixture } from '../../src/game/evening-fixture';
import { rotate, select, type EveningController } from '../../src/game/evening-controller';
import { trayControls, trayPresentation } from '../../src/game/drift-tray';
import type { Pod } from '../../src/rules';

const bent: Pod = { id: 'bent-trio', halves: [{ terrain: 'moss', chime: false }, { terrain: 'pond', chime: true }], extension: { cell: { terrain: 'stone', chime: false }, turn: 1 } };
const straight: Pod = { ...bent, id: 'straight-trio', extension: { cell: bent.extension!.cell, turn: 0 } };

function withPods(pods: [Pod, Pod?, Pod?], settlement?: 'choose'): EveningController {
  const base = eveningFixture('initial', 40);
  const d = base.game.drift.pods;
  return { ...base, game: { ...base.game, island: { ...base.game.island, ...(settlement ? { settlement } : {}) },
    drift: { ...base.game.drift, pods: [pods[0], pods[1] ?? d[1], pods[2] ?? d[2]] as const } } };
}
const svgPoints = (art: string) => [...art.matchAll(/translate\(([-\d.]+) ([-\d.]+)\)/g)].map(m => `${m[1]},${m[2]}`);

describe('trihex drift tray cards', () => {
  it('draws trihexes as terrain + chime art with a shape word and no species or attraction text', () => {
    const offer = trayPresentation(withPods([bent])).offers[0];
    expect(offer.art).toContain('data-shape="bent"');
    expect(offer.art).toContain('✦');
    expect(offer.shapeWord).toBe(' · bent');
    expect(offer.detail).toBe('Moss + Pond ✦ + Stone');
    expect(offer.label).toBe('Pod 1: moss, pond with wind chime and stone, three tiles in a bent line.');
    expect(`${offer.detail} ${offer.label}`).not.toMatch(/axolotl|tortoise|goat|roly|nib|pebble|ringo|pip|likes|attract/i);
    expect(trayPresentation(withPods([straight])).offers[0].label).toContain('straight line');
  });

  it('uses the real direction in the art, never CSS rotation, with a rotation-proof box', () => {
    let state = select(withPods([bent]), 0);
    const arts = new Set<string>(), boxes = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const offer = trayPresentation(state).offers[0];
      expect(offer.angle).toBe(0);
      arts.add(svgPoints(offer.art!).join('|'));
      boxes.add(offer.art!.match(/viewBox="[^"]+"/)![0]);
      state = rotate(state);
    }
    expect(arts.size).toBe(6);
    expect(boxes.size).toBe(1);
  });

  it('keeps classic pair cards on the legacy rotated markup', () => {
    const state = rotate(select(eveningFixture('initial', 40), 0));
    const offer = trayPresentation(state).offers[0];
    expect(offer.art).toBeNull();
    expect(offer.angle).toBe(-60 * state.selection!.direction!);
  });

  it('hides the tray Nightfall only when settlement is choose', () => {
    const placed = eveningFixture('placed', 40);
    expect(trayControls(placed).nightfall.hidden).toBe(false);
    const choose = { ...placed, game: { ...placed.game, island: { ...placed.game.island, settlement: 'choose' as const } } };
    expect(trayControls(choose).nightfall.hidden).toBe(true);
    expect(trayControls(choose).undo.hidden).toBe(false);
  });
});

describe('trihex chime cue', () => {
  it('lives only on the tile art, with no duplicate card chip; pairs keep their single chip', () => {
    const offers = trayPresentation(withPods([bent])).offers;
    expect(offers[0].chime).toBe(false);
    expect(offers[0].art!.match(/pod-art-chime/g)).toHaveLength(1);
    expect(offers[0].label).toContain('pond with wind chime');
    const pair: Pod = { id: 'chime-pair', halves: [{ terrain: 'moss', chime: true }, { terrain: 'pond', chime: false }] };
    expect(trayPresentation(withPods([pair])).offers[0].chime).toBe(true);
  });
});
