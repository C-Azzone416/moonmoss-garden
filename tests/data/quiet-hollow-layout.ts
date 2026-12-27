import { hex, type IslandShape } from '../../src/rules';
import { GARDEN_BASE_HEXES } from '../../src/content/garden-base-hexes';

export const QUIET_HOLLOW_LAYOUT: Pick<IslandShape, 'id' | 'name' | 'mooring' | 'nights' | 'hexes'> = {
  id: 'quiet-hollow', name: 'Quiet Hollow', mooring: hex(0, 0), nights: 5,
  hexes: GARDEN_BASE_HEXES,
};
