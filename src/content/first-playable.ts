import { hex, withinRange, type GardenIsland } from '../rules';

/**
 * A fixed starting seed for the first playable garden. Seed 3 deals Still Water and Chiming
 * Flowers in time for Nib and Ringo, so every visitor can earn a heart and Full Moon is reachable;
 * the old seed never dealt Still Water, leaving Nib provably at 0. Star targets [2, 4, 6] are
 * checked by tests/first-playable.test.ts, including a route that follows the in-game hints.
 */
export const FIRST_PLAYABLE_SEED = 3;

export const FIRST_PLAYABLE_ISLAND: GardenIsland = {
  shape: {
    id: 'moonmoss-garden', name: 'Moonmoss Garden',
    // Radius 2 (19 hexes): enough room for three nights, and larger, more readable critter tokens.
    hexes: withinRange(hex(0, 0), 2), mooring: hex(0, 0),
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
