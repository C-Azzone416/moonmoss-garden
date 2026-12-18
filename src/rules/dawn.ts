import { largestPatchSize } from './board';
import { allHearts } from './critters';
import { endEvening, newGame, plant, type GameState, type GardenIsland } from './game';
import { type Hex } from './hex';
import { type Placement } from './pods';

/** Dawn totals; stars counts targets met, including equality. */
export interface DawnScore {
  readonly hearts: number;
  readonly quilt: number;
  readonly fullMoon: number;
  readonly total: number;
  readonly stars: number;
  /** Planted hex count; present only when the island sets minimumFilled. */
  readonly filled?: number;
}

/** Bonus points when every scheduled visitor settles and still has a heart at dawn. */
export const FULL_MOON_BONUS = 4;

export function dawnScore(state: GameState): DawnScore {
  if (state.phase !== 'dawn') throw new Error('Cannot score before dawn');
  const scores = allHearts(state.board, state.residents);
  const hearts = state.residents.reduce((sum, resident) => sum + (scores.get(resident.id) ?? 0), 0);
  const scheduled = state.island.visitors;
  const ids = new Set(state.residents.map(r => r.id));
  const fullMoon = state.floated === 0 && ids.size === scheduled.length &&
    state.residents.length === scheduled.length && new Set(scheduled.map(v => v.id)).size === scheduled.length &&
    scheduled.every(v => state.residents.some(r => r.id === v.id && r.kind === v.kind && (scores.get(r.id) ?? 0) > 0)) ? FULL_MOON_BONUS : 0;
  const quilt = largestPatchSize(state.board, 'moss');
  const total = hearts + quilt + fullMoon;
  const { stars: targets, minimumFilled } = state.island.shape;
  const filled = state.board.cells.size;
  const stars = targets.filter((target, i) => total >= target && (i < 2 || minimumFilled === undefined || filled >= minimumFilled)).length;
  return Object.freeze({ hearts, quilt, fullMoon, total, stars, ...(minimumFilled === undefined ? {} : { filled }) });
}

/** Return 'skip' only when no placement is possible; placements use the exact offered pod. */
export type GardenMove = 'skip' | { readonly driftIndex: number; readonly placement: Placement };
export interface GardenResult { readonly state: GameState; readonly score: DawnScore }
export function playGarden(island: GardenIsland, seed: number | string, chooseMove: (state: GameState) => GardenMove,
  /** Called on the planted (or no-fit) evening state; its Hex goes to endEvening. Required in effect for 'choose' islands, which throw if no eligible home is given. */
  chooseHome?: (state: GameState) => Hex | undefined): GardenResult {
  let state = newGame(island, seed);
  while (state.phase === 'evening') {
    const move = chooseMove(state);
    if (move !== 'skip') {
      if (!move || typeof move !== 'object') throw new Error('Invalid chooser result');
      state = plant(state, move.driftIndex, move.placement);
    }
    state = endEvening(state, chooseHome?.(state));
  }
  return Object.freeze({ state, score: dawnScore(state) });
}
