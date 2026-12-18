import type { GameState } from '../rules/game';

/** The one source for planted-hex progress, live (evening) and at Dawn. Null on islands with no fill target. */
export function fillProgress(state: GameState) {
  const need = state.island.shape.minimumFilled;
  if (need === undefined) return null;
  const filled = state.board.cells.size;
  return { filled, total: state.island.shape.hexes.length, need, short: Math.max(0, need - filled), met: filled >= need };
}

/** "Planted 9 of 14 hexes; the third star needs 13." */
export function fillReadout(state: GameState): string | null {
  const p = fillProgress(state);
  return p && `Planted ${p.filled} of ${p.total} hexes; the third star needs ${p.need}.`;
}
