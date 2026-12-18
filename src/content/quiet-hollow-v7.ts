import { hex, type Cell, type GardenIsland, type IslandShape, type Pod } from '../rules';
import { QUIET_HOLLOW_ISLAND } from './quiet-hollow';
import { FIRST_PLAYABLE_ISLAND } from './first-playable';

/**
 * Quiet Hollow v7: the authored alternate garden for trihex pods, chosen homes and a fill
 * requirement. It is a separate module: the legacy Quiet Hollow, its deals and the Tutorial
 * are untouched and stay available as data fixtures.
 *
 * PROVISIONAL: the pod inventories and the star targets below are drafts until the
 * certificates in tests/data/quiet-hollow-v7-certificates.ts are replayed (tests/quiet-hollow-v7.test.ts).
 * Nothing here is wired into the picker; activation belongs to the controls slice.
 */
export const QUIET_HOLLOW_V7_SEED = 3;
export const QUIET_HOLLOW_V7_CLUE =
  'Each visitor chooses a home from the open spots, even a quiet one. Fill 13 of 14 hexes for the third star: longer pods leave less room for mistakes.';

const moss: Cell = { terrain: 'moss', chime: false };
const pond: Cell = { terrain: 'pond', chime: false };
const flower: Cell = { terrain: 'moonflower', chime: false };
const chimeFlower: Cell = { terrain: 'moonflower', chime: true };
const stone: Cell = { terrain: 'stone', chime: false };

/** Legacy duo pods keep their ids and meanings; the trihexes below are new ids. */
const legacy = (id: string): Pod => FIRST_PLAYABLE_ISLAND.pods.find(p => p.id === id)!;
export const V7_PODS = {
  'moss-bank': legacy('moss-bank'), 'pond-bank': legacy('pond-bank'), 'flower-bank': legacy('flower-bank'),
  'chiming-flowers': legacy('chiming-flowers'), 'still-water': legacy('still-water'), 'stone-bank': legacy('stone-bank'),
  // straight trihexes (turn 0)
  'moss-run': { id: 'moss-run', halves: [moss, moss], extension: { cell: moss, turn: 0 } },
  'pond-reach': { id: 'pond-reach', halves: [pond, pond], extension: { cell: moss, turn: 0 } },
  'meadow-run': { id: 'meadow-run', halves: [flower, moss], extension: { cell: pond, turn: 0 } },
  // bent trihexes (turn 1)
  'moss-bend': { id: 'moss-bend', halves: [moss, pond], extension: { cell: moss, turn: 1 } },
  'chime-bend': { id: 'chime-bend', halves: [chimeFlower, flower], extension: { cell: moss, turn: 1 } },
  'stone-ridge': { id: 'stone-ridge', halves: [stone, moss], extension: { cell: moss, turn: 1 } },
} as const satisfies Record<string, Pod>;
const pods = (...ids: (keyof typeof V7_PODS)[]): Pod[] => ids.map(id => V7_PODS[id]);
const visitor = (id: string) => QUIET_HOLLOW_ISLAND.visitors.find(v => v.id === id)!;

/** Same 14 hexes and mooring as legacy; id stays 'quiet-hollow' (layout lookups use it). */
export const QUIET_HOLLOW_V7_SHAPE: IslandShape = {
  id: 'quiet-hollow', name: 'Quiet Hollow', mooring: hex(0, 0), nights: 5,
  hexes: QUIET_HOLLOW_ISLAND.shape.hexes,
  stars: [11, 16, 21], // PROVISIONAL draft targets
  minimumFilled: 13,
};

export interface QuietHollowV7Deal {
  readonly id: string;
  readonly label: string;
  readonly seed: number;
  readonly island: GardenIsland;
}

/** PROVISIONAL bags: 3 trihexes + 5 duos each. Order only matters through the seeded shuffle. */
export const QUIET_HOLLOW_V7_DEALS = [
  {
    id: 'original', label: 'Original', seed: 3,
    island: { shape: QUIET_HOLLOW_V7_SHAPE, settlement: 'choose', visitors: ['nib', 'pebble', 'ringo', 'pip', 'ripple'].map(visitor),
      pods: pods('still-water', 'moss-run', 'pond-bank', 'chime-bend', 'moss-bank', 'pond-reach', 'stone-bank', 'moss-bend') },
  },
  {
    id: 'chime-first', label: 'Chime & Quiet', seed: 11,
    island: { shape: QUIET_HOLLOW_V7_SHAPE, settlement: 'choose', visitors: ['ringo', 'nib', 'pip', 'ripple', 'pebble'].map(visitor),
      pods: pods('chiming-flowers', 'flower-bank', 'moss-run', 'moss-bank', 'stone-ridge', 'still-water', 'pond-bank', 'meadow-run') },
  },
  {
    id: 'moss-first', label: 'Moss & Moonwater', seed: 23,
    island: { shape: QUIET_HOLLOW_V7_SHAPE, settlement: 'choose', visitors: ['pip', 'nib', 'ringo', 'ripple', 'pebble'].map(visitor),
      pods: pods('moss-bank', 'moss-bend', 'pond-bank', 'still-water', 'chiming-flowers', 'flower-bank', 'stone-bank', 'chime-bend') },
  },
] as const satisfies readonly QuietHollowV7Deal[];

export const QUIET_HOLLOW_V7_ISLAND: GardenIsland = QUIET_HOLLOW_V7_DEALS[0].island;
/** True until tests/quiet-hollow-v7.test.ts certifies inventories and targets. */
export const QUIET_HOLLOW_V7_PROVISIONAL = true;
