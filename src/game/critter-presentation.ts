import type { Board } from '../rules/board';
import { allHearts, type Critter } from '../rules/critters';
import { critterLabel } from './critter-art';
import { hexCenter } from './geometry';

export const BOARD_HEX_SIZE = 43;

/** Board-local token data, derived from the same rules used for scoring. Art comes from critter-art. */
export function critterPresentation(board: Board, critters: readonly Critter[]) {
  const scores = allHearts(board, critters);
  return critters.map(critter => ({
    id: critter.id,
    kind: critter.kind,
    label: critterLabel(critter.kind),
    position: hexCenter(critter.hex, BOARD_HEX_SIZE),
    hearts: scores.get(critter.id)!,
  }));
}
