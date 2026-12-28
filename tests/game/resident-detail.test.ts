import { describe, expect, it } from 'vitest';
import { residentDetail, residentName } from '../../src/game/resident-detail';
import { createBoard, plant } from '../../src/rules/board';
import { type Critter, type CritterKind } from '../../src/rules/critters';
import { type GameState } from '../../src/rules/game';
import { hex, hexKey, withinRange, type Hex } from '../../src/rules/hex';
import { type IslandShape, type Terrain } from '../../src/rules/island';
import { type Pod } from '../../src/rules/pods';

const shape: IslandShape = { id: 't', name: 'T', hexes: withinRange(hex(0, 0), 2), mooring: hex(0, 0), nights: 3, stars: [1, 2, 3] };
type Planting = [Hex, Terrain, boolean?];
const pod = (chime = false): Pod => ({ id: 'p', halves: [{ terrain: 'moss', chime }, { terrain: 'moss', chime: false }] });
const critter = (id: string, kind: CritterKind, at: Hex): Critter => ({ id, kind, hex: at });

function game(cells: Planting[], residents: Critter[], o: { night?: number; planted?: boolean; dawn?: boolean; chime?: boolean; next?: CritterKind } = {}): GameState {
  const board = cells.reduce((b, [h, terrain, chime = false]) => plant(b, h, { terrain, chime }), createBoard(shape));
  const offers = [pod(o.chime), pod(o.chime), pod(o.chime)];
  const next = o.next ?? 'roly-poly';
  return {
    board, residents, night: o.night ?? 1, phase: o.dawn ? 'dawn' : 'evening', history: o.planted ? [{}] : [],
    drift: { pods: offers, bag: [] },
    island: { shape, pods: offers, settlement: 'choose', visitors: [
      { id: 'a', kind: next, name: 'Pip 1' }, { id: 'b', kind: next, name: 'Pip 2' }, { id: 'c', kind: next },
    ] },
  } as unknown as GameState;
}
const keys = (hexes: readonly Hex[]) => hexes.map(hexKey).sort();
/** Every hex of the island planted except the listed ones and the mooring. */
const filled = (except: Hex[] = []): Planting[] => shape.hexes
  .filter(h => ![shape.mooring, ...except].some(x => hexKey(x) === hexKey(h))).map(h => [h, 'stone']);

describe('resident detail', () => {
  it('names each arrival by id, with the nickname as fallback', () => {
    const state = game([], []);
    expect(['a', 'b', 'c', 'z'].map(id => residentName(state, critter(id, 'roly-poly', hex(1, 0))))).toEqual(['Pip 1', 'Pip 2', 'Pip', 'Pip']);
  });

  it('marks a connected moss patch and says how many more tiles would add a heart', () => {
    const pip = critter('a', 'roly-poly', hex(1, 0));
    const detail = residentDetail(game([[hex(1, 0), 'moss'], [hex(2, 0), 'moss'], [hex(2, -1), 'moss']], [pip]), pip);
    expect(detail).toMatchObject({ name: 'Pip 1', hearts: 1, reason: "Pip 1's connected moss patch is 3 tiles: 1 heart." });
    expect(keys(detail.marks)).toEqual(['1,0', '2,-1', '2,0']);
    expect(detail.advice).toBe("If a pod allows, joining 1 more moss tile to this patch would add a heart. New planting can't lower it.");
  });

  it('counts ponds at the island edge, from zero up to the cap', () => {
    const nib = critter('a', 'axolotl', hex(2, 0));
    const none = residentDetail(game([[hex(2, 0), 'pond']], [nib]), nib);
    expect(none).toMatchObject({ hearts: 0, reason: '0 Pond tiles next to Pip 1: 0 hearts.', marks: [] });
    const full = residentDetail(game([[hex(2, 0), 'pond'], [hex(1, 0), 'pond'], [hex(1, 1), 'pond'], [hex(2, -1), 'pond']], [nib]), nib);
    expect(full.reason).toContain('row 3, spot 4');
    expect(full.reason).toContain('3 hearts, the most possible.');
    expect(full.marks).toHaveLength(3);
    expect(full.advice).toContain('at the maximum');
  });

  it('calls the goat\'s own chime "here" and offers no impossible final-pod advice', () => {
    const goat = critter('a', 'goat-kid', hex(1, 0));
    const cells: Planting[] = [[hex(1, 0), 'stone', true]];
    const detail = residentDetail(game(cells, [goat], { night: 3 }), goat);
    expect(detail).toMatchObject({ hearts: 1, reason: '1 wind chime on or next to Pip 1 (here): 1 heart.', marks: [hex(1, 0)] });
    expect(detail.advice).toContain('No planting can raise');
    expect(residentDetail(game(cells, [goat], { night: 3, chime: true }), goat).advice).toContain('another wind chime');
    expect(residentDetail(game(cells, [goat], { night: 3, planted: true, chime: true }), goat).advice).toContain('No planting can raise');
  });

  it('lists same-kind neighbours by name, one mark for a double penalty, and the floor', () => {
    const pebble = critter('c', 'tortoise', hex(1, 0));
    const others = [critter('a', 'tortoise', hex(2, 0)), critter('b', 'tortoise', hex(2, -1))];
    const detail = residentDetail(game([[hex(1, 0), 'moss', true], [hex(2, 0), 'moss', true], [hex(2, -1), 'moss']], [pebble, ...others]), pebble);
    expect(detail.hearts).toBe(0);
    expect(detail.reason).toBe('Pebble starts at 3. Neighbours: Pip 1, Pip 2 (−2). Wind chimes: here and row 3, spot 5 (−2). '
      + 'Pip 1 is on a chime tile, so that tile costs 2. Hearts stop at 0. Now 0 hearts.');
    expect(keys(detail.marks)).toEqual(['1,0', '2,-1', '2,0']);
    expect(detail.advice).toBe('Pebble is at the minimum. Lost hearts never come back.');
  });

  it("warns about tonight's home next to a tortoise even when no pod fits", () => {
    const pebble = critter('c', 'tortoise', hex(1, 0));
    // A full board: no pod fits, but the visitor can still take a neighbouring moss tile.
    const cells = filled().map(([h]): Planting => [h, hexKey(h) === '1,0' || hexKey(h) === '2,0' ? 'moss' : 'stone']);
    const open = residentDetail(game(cells, [pebble], { night: 3 }), pebble);
    expect(open).toMatchObject({ hearts: 3, reason: 'Pebble starts at 3. No neighbours or wind chimes. Now 3 hearts.', marks: [] });
    expect(open.advice).toBe('Pebble could still lose hearts from Pip settling next to it tonight. Lost hearts never come back.');
    const shut = residentDetail(game(filled(), [pebble], { night: 3, next: 'axolotl' }), pebble);
    expect(shut.advice).toBe("Nothing left can lower Pebble's hearts. Lost hearts never come back.");
  });

  it('warns about new chimes and later visitors, but not for a positive scorer', () => {
    const pebble = critter('c', 'tortoise', hex(1, 0));
    const advice = residentDetail(game([[hex(1, 0), 'moss']], [pebble]), pebble).advice;
    expect(advice).toContain('a new wind chime');
    expect(advice).toContain('a later visitor');
    const nib = critter('a', 'axolotl', hex(1, 0));
    expect(residentDetail(game(filled(), [nib]), nib).advice).toBe("No planting can raise Pip 1 from here. New planting can't lower it either.");
  });

  it('treats hearts as final at Dawn', () => {
    const nib = critter('a', 'axolotl', hex(1, 0));
    expect(residentDetail(game([[hex(1, 0), 'pond']], [nib], { night: 3, dawn: true }), nib).advice).toBe("It is Dawn, so Pip 1's hearts are final.");
  });
});
