import { newGame, type GardenIsland } from '../rules/game';
import { PLACEHOLDER_ISLAND } from '../rules/islands';
import { legalPlacements } from '../rules/pods';
import { hexCenter } from './geometry';
import { eveningController, select, snap, place, undoPlacement, type EveningController } from './evening-controller';

/** Temporary seeded content for the board-only development fixture, not final island content. */
const island: GardenIsland = {
  shape: PLACEHOLDER_ISLAND,
  visitors: Array.from({ length: PLACEHOLDER_ISLAND.nights }, (_, i) => ({ id: `visitor-${i}`, kind: 'goat-kid' as const })),
  pods: Array.from({ length: PLACEHOLDER_ISLAND.nights + 3 }, (_, i) => ({
    id: `pod-${i}`,
    halves: [{ terrain: (['moss', 'pond', 'moonflower'] as const)[i % 3], chime: i === 0 },
      { terrain: (['pond', 'moonflower', 'moss'] as const)[i % 3], chime: false }],
  })),
};
export const EVENING_FIXTURE_STATES = ['initial', 'selected', 'legal', 'illegal', 'chime', 'edge', 'placed', 'undone'] as const;
export type EveningFixtureState = typeof EVENING_FIXTURE_STATES[number];

export function eveningFixture(name: EveningFixtureState, size: number): EveningController {
  const initial = eveningController(newGame(island, 42));
  if (name === 'initial') return initial;
  const selected = select(initial, 0);
  if (name === 'selected') return selected;
  if (name === 'edge') return snap(selected, hexCenter({ q: 3, r: 0 }, size), size);
  if (name === 'illegal') return snap(selected, hexCenter({ q: 0, r: 0 }, size), size);
  const placement = legalPlacements(initial.game.board, selected.selection!.pod).find(p => p.direction === 0)!;
  const legal = snap(selected, hexCenter(placement.anchor, size), size);
  if (name === 'chime') return { ...legal, selection: { ...legal.selection!, pod: { id: 'chime-evidence', halves: [{ terrain: 'stone', chime: true }, { terrain: 'pond', chime: false }] } } };
  if (name === 'legal') return legal;
  const placed = place(legal);
  return name === 'undone' ? undoPlacement(placed) : placed;
}
