import { isOnIsland, isPlanted, type Board } from '../rules/board';
import { neighbour } from '../rules/hex';
import type { Ghost } from './evening-controller';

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
