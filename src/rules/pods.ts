import { type Board, isPlanted, isWild, plant, wildHexes } from './board';
import { type Hex, neighbour, neighbours } from './hex';
import { type Cell } from './island';
import { type Rng } from './rng';

export interface Pod {
  readonly id: string;
  readonly halves: readonly [Cell, Cell];
}
export type Direction = 0 | 1 | 2 | 3 | 4 | 5;
export interface Placement {
  readonly pod: Pod;
  readonly anchor: Hex;
  readonly direction: Direction;
}

export function isLegalPlacement(board: Board, placement: Placement): boolean {
  const { anchor, direction } = placement;
  if (!Number.isInteger(direction) || direction < 0 || direction > 5) return false;
  const second = neighbour(anchor, direction);
  return isWild(board, anchor) && isWild(board, second) &&
    [anchor, second].some((h) => neighbours(h).some((n) => isPlanted(board, n)));
}

export function legalPlacements(board: Board, pod: Pod): Placement[] {
  const result: Placement[] = [];
  for (const anchor of wildHexes(board)) {
    for (let d = 0; d < 6; d++) {
      const placement: Placement = { pod, anchor: { ...anchor }, direction: d as Direction };
      if (isLegalPlacement(board, placement)) result.push(placement);
    }
  }
  return result;
}

export function canPlaceAnywhere(board: Board): boolean {
  return wildHexes(board).some((anchor) =>
    [0, 1, 2, 3, 4, 5].some((direction) =>
      isLegalPlacement(board, { anchor, direction: direction as Direction, pod: UNUSED_POD })));
}
const UNUSED_POD: Pod = { id: '', halves: [{ terrain: 'moss', chime: false }, { terrain: 'moss', chime: false }] };

export function placePod(board: Board, placement: Placement): Board {
  if (!isLegalPlacement(board, placement)) throw new Error('Illegal pod placement');
  const first = plant(board, placement.anchor, placement.pod.halves[0]);
  return plant(first, neighbour(placement.anchor, placement.direction), placement.pod.halves[1]);
}

/** A finite bag sampled without replacement; callers provide island-specific content. */
export interface Drift {
  readonly pods: readonly [Pod, Pod, Pod];
  readonly bag: readonly Pod[];
}

/** Shuffle supplied content and deal three; at least three pods are required. */
export function createDrift(pods: readonly Pod[], rng: Rng): Drift {
  if (pods.length < 3) throw new Error('At least three pods are required');
  const shuffled = rng.shuffle(pods);
  return { pods: [shuffled[0], shuffled[1], shuffled[2]], bag: shuffled.slice(3) };
}

/** Remove one offer and draw exactly one random pod from the remaining bag. */
export function take(drift: Drift, index: number, rng: Rng): Drift {
  if (!Number.isInteger(index) || index < 0 || index >= 3) throw new Error('Invalid drift index');
  if (!drift.bag.length) throw new Error('Pod bag is empty');
  const draw = rng.int(0, drift.bag.length - 1);
  const survivors = drift.pods.filter((_, i) => i !== index);
  return { pods: [survivors[0], survivors[1], drift.bag[draw]], bag: drift.bag.filter((_, i) => i !== draw) };
}
