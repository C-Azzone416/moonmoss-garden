import { hex, type IslandShape } from '../rules';

export const QUIET_HOLLOW_LAYOUT: Pick<IslandShape, 'id' | 'name' | 'mooring' | 'nights' | 'hexes'> = {
  id: 'quiet-hollow', name: 'Quiet Hollow', mooring: hex(0, 0), nights: 5,
  hexes: [[0, -2], [1, -2], [2, -2], [-1, -1], [0, -1], [1, -1], [2, -1],
    [-2, 0], [-1, 0], [0, 0], [1, 0], [-2, 1], [-1, 1], [0, 1]].map(([q, r]) => hex(q, r)),
};
