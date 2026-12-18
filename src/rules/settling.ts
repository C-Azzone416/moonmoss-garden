import { type Board, plantedHexes, terrainAt } from './board';
import { CRITTERS, type Critter, type CritterKind, validateCritters } from './critters';
import { type Hex, compareHex, distance, hexEquals, hexKey } from './hex';

export interface Visitor { readonly id: string; readonly kind: CritterKind; readonly name?: string }
export interface Spot { readonly at: Hex; readonly hearts: number }
export type SettlingResult =
  | { readonly visitor: Visitor; readonly at: Hex; readonly hearts: number; readonly critters: readonly Critter[] }
  | { readonly visitor: Visitor; readonly floated: true; readonly hearts: 0; readonly critters: readonly Critter[] };

/**
 * Every eligible home for a visitor: open planted hexes of an accepted terrain, each scored as if
 * the visitor lived there. Best first: hearts, then nearest the mooring, then lowest r/q.
 */
export function homeChoices(board: Board, critters: readonly Critter[], kind: CritterKind): Spot[] {
  validateCritters(critters);
  const occupied = new Set(critters.map(c => hexKey(c.hex)));
  const spots: Spot[] = [];
  for (const at of plantedHexes(board)) {
    const terrain = terrainAt(board, at);
    if (!terrain || !CRITTERS[kind].terrains.includes(terrain) || occupied.has(hexKey(at))) continue;
    const candidate: Critter = { id: '', kind, hex: at };
    spots.push({ at, hearts: CRITTERS[kind].hearts(board, [...critters, candidate], at) });
  }
  return spots.sort((a, b) => b.hearts - a.hearts || distance(a.at, board.island.mooring) - distance(b.at, board.island.mooring) || compareHex(a.at, b.at));
}

/** The highest-scoring open accepted planted hex, with deterministic ties. */
export function bestSpot(board: Board, critters: readonly Critter[], kind: CritterKind): Spot | undefined {
  return homeChoices(board, critters, kind)[0];
}

/**
 * Record the visitor and return the new resident list, or a float-away.
 * Without `home` the visitor takes bestSpot (legacy). With `home` it must be one of homeChoices
 * (throws otherwise), even if it scores zero hearts. Floats only when no home is eligible.
 */
export function settle(board: Board, critters: readonly Critter[], visitor: Visitor, home?: Hex): SettlingResult {
  const choices = homeChoices(board, critters, visitor.kind);
  if (home && !choices.some(c => hexEquals(c.at, home))) throw new Error(`Not an eligible home: ${hexKey(home)}`);
  const spot = home ? choices.find(c => hexEquals(c.at, home)) : choices[0];
  if (!spot) return { visitor: { ...visitor }, floated: true, hearts: 0, critters: [...critters] };
  return { visitor: { ...visitor }, ...spot, critters: [...critters, { ...visitor, hex: spot.at }] };
}
