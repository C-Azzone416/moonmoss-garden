import { type GardenIsland } from '../../src/rules';
import { FIRST_PLAYABLE_ISLAND } from '../../src/content/first-playable';
import { HISTORICAL_QUIET_HOLLOW_ISLAND, HISTORICAL_QUIET_HOLLOW_SEED } from './historical-quiet-hollow';

export interface QuietHollowDeal {
  readonly id: string;
  readonly label: string;
  readonly seed: number;
  readonly island: GardenIsland;
}

const pod = (id: string) => FIRST_PLAYABLE_ISLAND.pods.find(p => p.id === id)!;
const repeat = (source: string, id: string) => ({ ...pod(source), id });
const visitor = (id: string) => HISTORICAL_QUIET_HOLLOW_ISLAND.visitors.find(v => v.id === id)!;

/**
 * Static authored deals, not a random seed picker. All share the certified 14-hex board,
 * five visitors, pod meanings and [10, 15, 19] targets. Focused replay and inventory
 * certificates live in tests/quiet-hollow-deals.test.ts.
 */
export const HISTORICAL_QUIET_HOLLOW_DEALS = [
  { id: 'original', label: 'Original', seed: HISTORICAL_QUIET_HOLLOW_SEED, island: HISTORICAL_QUIET_HOLLOW_ISLAND },
  {
    id: 'chime-first', label: 'Chime & Quiet', seed: 11,
    island: {
      shape: HISTORICAL_QUIET_HOLLOW_ISLAND.shape,
      visitors: ['ringo', 'nib', 'pip', 'ripple', 'pebble'].map(visitor),
      // First offer: chime / water / stone. Draws: moss, pond, moss, flower, stone.
      // A mixed pond bank replaces the original's second Still Water in the 19-point route.
      pods: [
        pod('chiming-flowers'), pod('flower-bank'), pod('moss-bank'),
        repeat('moss-bank', 'moss-bank-pocket'), pod('stone-bank'),
        repeat('stone-bank', 'stone-bank-ridge'), pod('still-water'), pod('pond-bank'),
      ],
    },
  },
  {
    id: 'moss-first', label: 'Moss & Moonwater', seed: 23,
    island: {
      shape: HISTORICAL_QUIET_HOLLOW_ISLAND.shape,
      visitors: ['pip', 'nib', 'ringo', 'ripple', 'pebble'].map(visitor),
      // First offer: moss / mixed pond / stone. Draws: water, chime, moss, moss, flower.
      // Three pure moss pods and one Still Water support a six-hex quilt in the 19-point route.
      pods: [
        pod('flower-bank'), pod('moss-bank'), pod('stone-bank'),
        repeat('moss-bank', 'moss-bank-pocket'), pod('pond-bank'), pod('still-water'),
        repeat('moss-bank', 'moss-bank-meadow'), pod('chiming-flowers'),
      ],
    },
  },
] as const satisfies readonly QuietHollowDeal[];
