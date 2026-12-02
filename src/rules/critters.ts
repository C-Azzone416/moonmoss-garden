import { type Board, cellAt, patchAt, terrainAt } from './board';
import { type Hex, areNeighbours, hexKey, neighbours, withinRange } from './hex';
import { type Terrain, TERRAINS } from './island';

export type CritterKind = 'roly-poly' | 'axolotl' | 'goat-kid' | 'tortoise';
export interface Critter { readonly id: string; readonly kind: CritterKind; readonly hex: Hex }
interface CritterDefinition {
  readonly name: string;
  readonly nickname: string;
  readonly terrains: readonly Terrain[];
  readonly rule: string;
  readonly hearts: (board: Board, critters: readonly Critter[], at: Hex) => number;
}
const clamp = (n: number): number => Math.max(0, Math.min(3, n));
const chimes = (board: Board, at: Hex): number => withinRange(at, 1).filter(h => cellAt(board, h)?.chime).length;

export const CRITTERS: Readonly<Record<CritterKind, CritterDefinition>> = {
  'roly-poly': {
    name: 'Roly-poly', nickname: 'Pip', terrains: ['moss'],
    rule: 'Pip earns 1 heart for a moss patch of 2 or more hexes, 2 for 4 or more, and 3 for 6 or more.',
    hearts: (board, _critters, at) => terrainAt(board, at) === 'moss' ? clamp(Math.floor(patchAt(board, at).length / 2)) : 0,
  },
  axolotl: {
    name: 'Axolotl', nickname: 'Nib', terrains: ['pond'],
    rule: 'Nib earns 1 heart per pond hex next to it.',
    hearts: (board, _critters, at) => clamp(neighbours(at).filter(h => terrainAt(board, h) === 'pond').length),
  },
  'goat-kid': {
    name: 'Goat kid', nickname: 'Ringo', terrains: TERRAINS,
    rule: 'Ringo earns 1 heart per wind chime within 1 hex.',
    hearts: (board, _critters, at) => clamp(chimes(board, at)),
  },
  tortoise: {
    name: 'Tortoise', nickname: 'Pebble', terrains: ['moss', 'moonflower'],
    rule: 'Pebble starts at 3 hearts and loses 1 per critter next to it and 1 per wind chime within 1 hex.',
    hearts: (board, critters, at) => clamp(3 - critters.filter(c => areNeighbours(c.hex, at)).length - chimes(board, at)),
  },
};

/** Reject overlapping placements at the scoring boundary. */
export function validateCritters(critters: readonly Critter[]): void {
  const occupied = new Set<string>();
  for (const critter of critters) {
    const key = hexKey(critter.hex);
    if (occupied.has(key)) throw new Error(`More than one critter at ${key}`);
    occupied.add(key);
  }
}
export function heartsFor(critter: Critter, board: Board, critters: readonly Critter[]): number {
  validateCritters(critters);
  return CRITTERS[critter.kind].hearts(board, critters, critter.hex);
}
export function allHearts(board: Board, critters: readonly Critter[]): ReadonlyMap<string, number> {
  validateCritters(critters);
  return new Map(critters.map(c => [c.id, CRITTERS[c.kind].hearts(board, critters, c.hex)]));
}
