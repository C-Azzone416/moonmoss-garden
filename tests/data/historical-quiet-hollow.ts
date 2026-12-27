import { QUIET_HOLLOW_VISITORS } from './quiet-hollow-visitors';
import { type GardenIsland } from '../../src/rules';
import { QUIET_HOLLOW_LAYOUT } from '../../src/content/quiet-hollow-layout';
import { FIRST_PLAYABLE_ISLAND } from '../../src/content/first-playable';

export const HISTORICAL_QUIET_HOLLOW_SEED = 3;
export const HISTORICAL_QUIET_HOLLOW_CLUE = 'Visitors keep their chosen spots. Keep ponds together for Nib and Ripple. Give Pebble a quiet pocket away from neighbours and chimes.';

const pod = (id: string) => FIRST_PLAYABLE_ISLAND.pods.find(p => p.id === id)!;

/**
 * Five placements occupy 11 of 14 hexes, leaving a pond shelf beside a quiet moss pocket.
 * Every reachable planting prefix has room for the next pod (certified in quiet-hollow.test.ts).
 * The two repeated offerings have distinct IDs but retain the original halves and meanings.
 * Seed 3 deals a chime before Ringo, moss before Pip, and water before Ripple.
 */
export const HISTORICAL_QUIET_HOLLOW_ISLAND: GardenIsland = {
  shape: {
    ...QUIET_HOLLOW_LAYOUT, stars: [10, 15, 19],
  },
  visitors: QUIET_HOLLOW_VISITORS,
  // The authored order fixes the seed's deal; the shuffle and one-replacement-per-night rule stay unchanged.
  pods: [
    { ...pod('still-water'), id: 'still-water-ripple' }, pod('still-water'), pod('pond-bank'),
    { ...pod('moss-bank'), id: 'moss-bank-pocket' }, pod('chiming-flowers'), pod('moss-bank'),
    pod('stone-bank'), pod('flower-bank'),
  ],
};
