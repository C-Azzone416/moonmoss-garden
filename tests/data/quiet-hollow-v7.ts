import { QUIET_HOLLOW_VISITORS } from './quiet-hollow-visitors';
import { type GardenIsland, type IslandShape, type Pod } from '../../src/rules';
import { QUIET_HOLLOW_LAYOUT } from '../../src/content/quiet-hollow-layout';
import { GARDEN_PODS } from '../../src/content/pod-catalogue';

/**
 * Quiet Hollow v7: the authored alternate garden for trihex pods, chosen homes and a fill
 * requirement. Historical Quiet Hollow deals remain available as test fixtures.
 *
 * Inventories and per-deal star targets are certified by replaying the static routes in
 * tests/data/quiet-hollow-v7-certificates.ts (tests/quiet-hollow-v7.test.ts).
 */
export const QUIET_HOLLOW_V7_SEED = 3;
export const QUIET_HOLLOW_V7_CLUE =
  'Fit pairs and trios, then choose where visitors settle. Aim for 13 of 14 planted hexes.';

const pods = (...ids: (keyof typeof GARDEN_PODS)[]): Pod[] => ids.map(id => GARDEN_PODS[id]);
const visitor = (id: string) => QUIET_HOLLOW_VISITORS.find(v => v.id === id)!;

/** Same 14 hexes and mooring as legacy; id stays 'quiet-hollow' (layout lookups use it). */
const QUIET_HOLLOW_V7_SHAPE: IslandShape = {
  ...QUIET_HOLLOW_LAYOUT,
  stars: [10, 15, 20],
  minimumFilled: 13,
};
const shapeWith = (stars: IslandShape['stars']): IslandShape => ({ ...QUIET_HOLLOW_V7_SHAPE, stars });

export interface QuietHollowV7Deal {
  readonly id: string;
  readonly label: string;
  readonly seed: number;
  readonly island: GardenIsland;
}

/** Bags of 8 pods; trihex counts differ per deal (original 4, chime-first 3, moss-first 2). Order only matters through the seeded shuffle. */
export const QUIET_HOLLOW_V7_DEALS = [
  {
    id: 'original', label: 'Original', seed: QUIET_HOLLOW_V7_SEED,
    island: { shape: QUIET_HOLLOW_V7_SHAPE, settlement: 'choose', visitors: ['nib', 'pebble', 'ringo', 'pip', 'ripple'].map(visitor),
      pods: pods('still-water', 'moss-run', 'pond-bank', 'chime-bend', 'moss-bank', 'pond-reach', 'stone-bank', 'moss-bend') },
  },
  {
    id: 'chime-first', label: 'Chime & Quiet', seed: 11,
    island: { shape: shapeWith([8, 12, 15]), settlement: 'choose', visitors: ['ringo', 'nib', 'pip', 'ripple', 'pebble'].map(visitor),
      pods: pods('chiming-flowers', 'flower-bank', 'moss-run', 'moss-bank', 'stone-ridge', 'still-water', 'pond-bank', 'meadow-run') },
  },
  {
    id: 'moss-first', label: 'Moss & Moonwater', seed: 23,
    island: { shape: shapeWith([10, 15, 19]), settlement: 'choose', visitors: ['pip', 'nib', 'ringo', 'ripple', 'pebble'].map(visitor),
      pods: pods('moss-bank', 'moss-bend', 'pond-bank', 'still-water', 'chiming-flowers', 'flower-bank', 'stone-bank', 'chime-bend') },
  },
] as const satisfies readonly QuietHollowV7Deal[];
