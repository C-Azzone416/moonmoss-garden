import { hex, type GardenIsland } from '../rules';
import { FIRST_PLAYABLE_ISLAND } from './first-playable';

export const QUIET_HOLLOW_SEED = 3;
export const QUIET_HOLLOW_CLUE = 'Visitors keep their chosen spots. A chime pod arrives before Ringo. Give Nib ponds; leave Pebble space away from chimes.';

/** One authored island and fixed deal; the existing shuffle, pods and rules are unchanged. */
export const QUIET_HOLLOW_ISLAND: GardenIsland = {
  shape: {
    id: 'quiet-hollow', name: 'Quiet Hollow', mooring: hex(0, 0), nights: 3, stars: [5, 8, 10],
    hexes: [[1, -2], [2, -2], [-1, -1], [0, -1], [1, -1], [2, -1],
      [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-2, 1], [-1, 1]].map(([q, r]) => hex(q, r)),
  },
  visitors: [{ id: 'nib', kind: 'axolotl' }, { id: 'pebble', kind: 'tortoise' }, { id: 'ringo', kind: 'goat-kid' }],
  pods: ['stone-bank', 'moss-bank', 'chiming-flowers', 'pond-bank', 'still-water', 'flower-bank']
    .map(id => FIRST_PLAYABLE_ISLAND.pods.find(pod => pod.id === id)!),
};
