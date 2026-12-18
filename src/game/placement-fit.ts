import { isOnIsland, isPlanted, type Board } from '../rules/board';
import { hexEquals, type Hex } from '../rules/hex';
import { islandHas, type IslandShape } from '../rules/island';
import { podFootprint } from '../rules/pods';
import type { EveningController, Ghost } from './evening-controller';

/** Number the rows from the top and the spots within each row from the left. */
export function cellName(shape: IslandShape, at: Hex): string {
  if (hexEquals(at, shape.mooring)) return 'the mooring';
  if (!islandHas(shape, at)) return 'off the island';
  const row = at.r - Math.min(...shape.hexes.map(h => h.r)) + 1;
  const spot = shape.hexes.filter(h => h.r === at.r && h.q < at.q).length + 1;
  return `row ${row}, spot ${spot}`;
}

/**
 * Nonvisual counterpart of the rotating footprint, even when it doesn't fit.
 * A pair keeps the legacy "First half" / "Second half" wording; a trio says "First tile", "Second tile", "Third tile".
 */
export function footprintDescription(state: EveningController): string {
  const selected = state.selection;
  if (!selected?.anchor) return '';
  const { anchor, direction } = selected;
  const footprint = podFootprint({ pod: selected.pod, anchor, direction });
  if (!footprint) return '';
  const facing = ['east', 'northeast', 'northwest', 'west', 'southwest', 'southeast'][direction];
  const unit = footprint.length > 2 ? 'tile' : 'half';
  const halves = footprint.map(({ hex, cell: { terrain, chime } }, index) =>
    `${['First', 'Second', 'Third'][index]} ${unit}, ${terrain}${chime ? ' with wind chime' : ''}, ${cellName(state.game.island.shape, hex)}.`);
  return `Facing ${facing}. ${halves.join(' ')}`;
}

/** Explain the authoritative candidate, without making a second legality decision. */
export function placementFit(board: Board, candidate: Ghost | null): string | undefined {
  if (!candidate) return undefined;
  if (candidate.legal) return 'This pod fits. Click or press Enter / Space to plant.';
  const cells = podFootprint(candidate.placement);
  const footprint = (cells ?? []).map(f => f.hex);
  const trio = footprint.length > 2;
  if (!cells || footprint.some(hex => !isOnIsland(board, hex))) return `Cannot plant here: ${trio ? 'all three tiles' : 'both halves'} must stay on the island.`;
  if (footprint.some(hex => isPlanted(board, hex))) return `Cannot plant here: ${trio ? 'a tile' : 'one half'} overlaps planted or blocked ground.`;
  return 'Cannot plant here: the pod must touch the planted garden.';
}
