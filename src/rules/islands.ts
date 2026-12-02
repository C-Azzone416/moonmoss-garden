import { type IslandShape, parseIslandMap } from './island';

/**
 * A tiny placeholder island for tests and early wiring: 13 hexes around the mooring stone.
 * The real first island (about 22 hexes) comes with the content issue.
 */
export const PLACEHOLDER_ISLAND: IslandShape = {
  id: 'placeholder',
  name: 'Placeholder Islet',
  ...parseIslandMap(`
     . . .
    . M . .
     . . . .
      . .
  `),
  nights: 3,
  stars: [6, 10, 14],
};
