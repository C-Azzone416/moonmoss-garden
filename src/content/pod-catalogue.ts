import { type Cell, type Pod } from '../rules';
import { FIRST_PLAYABLE_ISLAND } from './first-playable';

/** Shared twelve-pod pool; IDs retain their authored v7 meanings. */
const moss: Cell = { terrain: 'moss', chime: false };
const pond: Cell = { terrain: 'pond', chime: false };
const flower: Cell = { terrain: 'moonflower', chime: false };
const chimeFlower: Cell = { terrain: 'moonflower', chime: true };
const stone: Cell = { terrain: 'stone', chime: false };

/** Legacy duo pods keep their ids and meanings; the trihexes below are new ids. */
const legacy = (id: string): Pod => FIRST_PLAYABLE_ISLAND.pods.find(p => p.id === id)!;
export const GARDEN_PODS = {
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
