import { hex, withinRange, type GardenIsland } from '../rules';

/** A fixed starting seed for the first playable garden. Star targets [2, 4, 6] are provisional, taken from a bounded sample whose best total was 6. */
export const FIRST_PLAYABLE_SEED = 2026;

export const FIRST_PLAYABLE_ISLAND: GardenIsland = {
  shape: {
    id: 'moonmoss-garden', name: 'Moonmoss Garden',
    hexes: withinRange(hex(0, 0), 3), mooring: hex(0, 0),
    nights: 3, stars: [2, 4, 6],
  },
  visitors: [
    { id: 'pip', kind: 'roly-poly' },
    { id: 'mira', kind: 'axolotl' },
    { id: 'clover', kind: 'goat-kid' },
  ],
  pods: [
    { id: 'moss-bank', halves: [{ terrain: 'moss', chime: false }, { terrain: 'moss', chime: false }] },
    { id: 'pond-bank', halves: [{ terrain: 'pond', chime: false }, { terrain: 'moss', chime: false }] },
    { id: 'flower-bank', halves: [{ terrain: 'moonflower', chime: false }, { terrain: 'moss', chime: false }] },
    { id: 'chiming-flowers', halves: [{ terrain: 'moonflower', chime: true }, { terrain: 'moonflower', chime: false }] },
    { id: 'still-water', halves: [{ terrain: 'pond', chime: false }, { terrain: 'pond', chime: false }] },
    { id: 'stone-bank', halves: [{ terrain: 'stone', chime: false }, { terrain: 'moss', chime: false }] },
  ],
};
