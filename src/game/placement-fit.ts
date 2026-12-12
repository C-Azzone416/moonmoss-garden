import { isOnIsland, isPlanted, type Board } from '../rules/board';
import { hexEquals, neighbour, type Hex } from '../rules/hex';
import { islandHas, type IslandShape } from '../rules/island';
import type { EveningController, Ghost } from './evening-controller';

/** Number the rows from the top and the spots within each row from the left. */
export function cellName(shape: IslandShape, at: Hex): string {
  if (hexEquals(at, shape.mooring)) return 'the mooring';
  if (!islandHas(shape, at)) return 'off the island';
  const row = at.r - Math.min(...shape.hexes.map(h => h.r)) + 1;
  const spot = shape.hexes.filter(h => h.r === at.r && h.q < at.q).length + 1;
  return `row ${row}, spot ${spot}`;
}

/** Nonvisual counterpart of the rotating pair, even when it doesn't fit. */
export function footprintDescription(state: EveningController): string {
  const selected = state.selection;
  if (!selected?.anchor) return '';
  const { anchor, direction, pod } = selected;
  const facing = ['east', 'northeast', 'northwest', 'west', 'southwest', 'southeast'][direction];
  const halves = [anchor, neighbour(anchor, direction)].map((at, index) => {
    const { terrain, chime } = pod.halves[index];
    return `${index ? 'Second' : 'First'} half, ${terrain}${chime ? ' with wind chime' : ''}, ${cellName(state.game.island.shape, at)}.`;
  });
  return `Facing ${facing}. ${halves.join(' ')}`;
}

/** Explain the authoritative candidate, without making a second legality decision. */
export function placementFit(board: Board, candidate: Ghost | null): string | undefined {
  if (!candidate) return undefined;
  if (candidate.legal) return 'This pod fits. Click or press Enter / Space to plant.';
  const { anchor, direction } = candidate.placement;
  const footprint = [anchor, neighbour(anchor, direction)];
  if (footprint.some(hex => !isOnIsland(board, hex))) return 'Cannot plant here: both halves must stay on the island.';
  if (footprint.some(hex => isPlanted(board, hex))) return 'Cannot plant here: one half overlaps planted or blocked ground.';
  return 'Cannot plant here: the pod must touch the planted garden.';
}
