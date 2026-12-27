import { type Board, isPlanted, isWild, plant, wildHexes } from './board';
import { type Hex, hexKey, neighbour, neighbours } from './hex';
import { type Cell } from './island';
import { type Rng } from './rng';

/**
 * Optional third cell for a trihex pod. It is planted next to the second half:
 * turn 0 continues the anchor->second direction (straight trihex); turn 1 continues
 * at direction+1 mod 6 (bent trihex). Absent = classic two-hex pod.
 */
export interface PodExtension {
  readonly cell: Cell;
  readonly turn: 0 | 1;
}
export interface Pod {
  readonly id: string;
  readonly halves: readonly [Cell, Cell];
  readonly extension?: PodExtension;
}
export type Direction = 0 | 1 | 2 | 3 | 4 | 5;
export interface Placement {
  readonly pod: Pod;
  readonly anchor: Hex;
  readonly direction: Direction;
}

/** One planted hex a placement would create, with the cell it would carry. */
export interface FootprintCell {
  readonly hex: Hex;
  readonly cell: Cell;
}

/**
 * The hexes (anchor, second, optional third) and cells a placement covers, in pod order.
 * Pure geometry: no board checks. Shared by legality, planting, preview and UI.
 * Returns undefined for a malformed direction or extension turn.
 */
export function podFootprint(placement: Placement): FootprintCell[] | undefined {
  const { pod, anchor, direction } = placement;
  if (!Number.isInteger(direction) || direction < 0 || direction > 5) return undefined;
  const second = neighbour(anchor, direction);
  const cells: FootprintCell[] = [{ hex: { ...anchor }, cell: pod.halves[0] }, { hex: second, cell: pod.halves[1] }];
  if (pod.extension) {
    const { turn, cell } = pod.extension;
    if (turn !== 0 && turn !== 1) return undefined;
    cells.push({ hex: neighbour(second, (direction + turn) % 6), cell });
  }
  return cells;
}

export function isLegalPlacement(board: Board, placement: Placement): boolean {
  const footprint = podFootprint(placement);
  if (!footprint) return false;
  const keys = new Set(footprint.map((f) => hexKey(f.hex)));
  return keys.size === footprint.length && footprint.every((f) => isWild(board, f.hex)) &&
    footprint.some((f) => neighbours(f.hex).some((n) => !keys.has(hexKey(n)) && isPlanted(board, n)));
}

/** True when this exact pod has at least one legal placement. */
export function podFits(board: Board, pod: Pod): boolean {
  return wildHexes(board).some((anchor) =>
    ([0, 1, 2, 3, 4, 5] as const).some((direction) => isLegalPlacement(board, { pod, anchor, direction })));
}

/** True when none of the offered pods fits: the only case where Nightfall may come without planting. */
export function noPodFits(board: Board, pods: readonly Pod[]): boolean {
  return !pods.some((pod) => podFits(board, pod));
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
  return podFootprint(placement)!.reduce((b, f) => plant(b, f.hex, f.cell), board);
}

/** Three offers and reserve. Ordered reserves are consumed from the front, including repeated IDs. */
export interface Drift {
  readonly drawMode?: 'ordered';
  readonly pods: readonly [Pod, Pod, Pod];
  readonly bag: readonly Pod[];
}

/** Shuffle supplied content and deal three; at least three pods are required. */
export function createDrift(pods: readonly Pod[], rng: Rng): Drift {
  if (pods.length < 3) throw new Error('At least three pods are required');
  const shuffled = rng.shuffle(pods);
  return { pods: [shuffled[0], shuffled[1], shuffled[2]], bag: shuffled.slice(3) };
}

/** Deal a precomputed stream without shuffling it. Caller content is never mutated. */
export function createOrderedDrift(pods: readonly Pod[]): Drift {
  if (pods.length < 3) throw new Error('At least three pods are required');
  return { drawMode: 'ordered', pods: [pods[0], pods[1], pods[2]], bag: pods.slice(3) };
}

/** Remove one offer; draw from the ordered front or randomly from the legacy bag. */
export function take(drift: Drift, index: number, rng: Rng): Drift {
  if (!Number.isInteger(index) || index < 0 || index >= 3) throw new Error('Invalid drift index');
  if (!drift.bag.length) throw new Error('Pod bag is empty');
  const draw = drift.drawMode === 'ordered' ? 0 : rng.int(0, drift.bag.length - 1);
  const survivors = drift.pods.filter((_, i) => i !== index);
  return { ...(drift.drawMode ? { drawMode: drift.drawMode } : {}), pods: [survivors[0], survivors[1], drift.bag[draw]], bag: drift.bag.filter((_, i) => i !== draw) };
}
