import { hex, type GardenIsland } from '../rules';
import { FIRST_PLAYABLE_ISLAND } from './first-playable';

export const QUIET_HOLLOW_SEED = 3;
export const QUIET_HOLLOW_CLUE = 'Visitors keep their chosen spots. Keep ponds together for Nib and Ripple. Give Pebble a quiet pocket away from neighbours and chimes.';

type AuthoredVisitor = GardenIsland['visitors'][number] & { readonly name?: string };
const visitors: readonly AuthoredVisitor[] = [
  { id: 'nib', kind: 'axolotl' },
  { id: 'pebble', kind: 'tortoise' },
  { id: 'ringo', kind: 'goat-kid' },
  { id: 'pip', kind: 'roly-poly' },
  { id: 'ripple', kind: 'axolotl', name: 'Ripple' },
];
const pod = (id: string) => FIRST_PLAYABLE_ISLAND.pods.find(p => p.id === id)!;

/**
 * Five placements occupy 11 of 14 hexes, leaving a pond shelf beside a quiet moss pocket.
 * Every reachable planting prefix has room for the next pod (certified in quiet-hollow.test.ts).
 * The two repeated offerings have distinct IDs but retain the original halves and meanings.
 * Seed 3 deals a chime before Ringo, moss before Pip, and water before Ripple.
 */
export const QUIET_HOLLOW_ISLAND: GardenIsland = {
  shape: {
    id: 'quiet-hollow', name: 'Quiet Hollow', mooring: hex(0, 0), nights: 5, stars: [10, 15, 19],
    hexes: [[0, -2], [1, -2], [2, -2], [-1, -1], [0, -1], [1, -1], [2, -1],
      [-2, 0], [-1, 0], [0, 0], [1, 0], [-2, 1], [-1, 1], [0, 1]].map(([q, r]) => hex(q, r)),
  },
  visitors,
  // The authored order fixes the seed's deal; the shuffle and one-replacement-per-night rule stay unchanged.
  pods: [
    { ...pod('still-water'), id: 'still-water-ripple' }, pod('still-water'), pod('pond-bank'),
    { ...pod('moss-bank'), id: 'moss-bank-pocket' }, pod('chiming-flowers'), pod('moss-bank'),
    pod('stone-bank'), pod('flower-bank'),
  ],
};
