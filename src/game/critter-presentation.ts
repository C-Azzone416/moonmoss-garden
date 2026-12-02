import type { Board } from '../rules/board';
import { allHearts, type Critter } from '../rules/critters';
import { hexCenter } from './geometry';

export const BOARD_HEX_SIZE = 43;
const styles = {
  'roly-poly': { initial: 'R', color: 0xe8c47f },
  axolotl: { initial: 'A', color: 0xf0a8b7 },
  'goat-kid': { initial: 'G', color: 0xeee0c8 },
  tortoise: { initial: 'T', color: 0x8eba91 },
} as const;

/** Board-local token data, derived from the same rules used for scoring. */
export function critterPresentation(board: Board, critters: readonly Critter[]) {
  const scores = allHearts(board, critters);
  return critters.map(critter => ({
    id: critter.id,
    ...styles[critter.kind],
    position: hexCenter(critter.hex, BOARD_HEX_SIZE),
    hearts: scores.get(critter.id)!,
  }));
}
