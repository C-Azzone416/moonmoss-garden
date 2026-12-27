import { hex } from '../rules';

/** Shared footprint trimmed/extended by the Small and Medium generators. */
export const GARDEN_BASE_HEXES = [[0, -2], [1, -2], [2, -2], [-1, -1], [0, -1], [1, -1], [2, -1],
  [-2, 0], [-1, 0], [0, 0], [1, 0], [-2, 1], [-1, 1], [0, 1]].map(([q, r]) => hex(q, r));
