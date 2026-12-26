import { hex, type GardenIsland } from '../rules';

export const QUIET_HOLLOW_LAYOUT = {
  id: 'quiet-hollow', name: 'Quiet Hollow', mooring: hex(0, 0), nights: 5,
  hexes: [[0, -2], [1, -2], [2, -2], [-1, -1], [0, -1], [1, -1], [2, -1],
    [-2, 0], [-1, 0], [0, 0], [1, 0], [-2, 1], [-1, 1], [0, 1]].map(([q, r]) => hex(q, r)),
};

type AuthoredVisitor = GardenIsland['visitors'][number] & { readonly name?: string };
export const QUIET_HOLLOW_VISITORS: readonly AuthoredVisitor[] = [
  { id: 'nib', kind: 'axolotl' },
  { id: 'pebble', kind: 'tortoise' },
  { id: 'ringo', kind: 'goat-kid' },
  { id: 'pip', kind: 'roly-poly' },
  { id: 'ripple', kind: 'axolotl', name: 'Ripple' },
];
