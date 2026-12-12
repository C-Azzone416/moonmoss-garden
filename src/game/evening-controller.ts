import { plant, undo, type GameState } from '../rules/game';
import { preview, type Preview } from '../rules/preview';
import { isLegalPlacement, placePod, type Direction, type Placement, type Pod } from '../rules/pods';
import { pixelHex } from './geometry';
import { neighbour, type Hex } from '../rules/hex';
import { isOnIsland, largestPatchSize, wildHexes } from '../rules/board';

// Invariants: selection always refers to the exact current offer; a ghost is derived
// from that offer, the current board and rotation; only a legal ghost may plant.
// Game transitions own their snapshots, so undo restores board and drift identity.
type Selection = { readonly slot: number; readonly pod: Pod; readonly direction: Direction; readonly anchor: Hex | null };
export type EveningController = { readonly game: GameState; readonly selection: Selection | null };
export type Ghost = { readonly placement: Placement; readonly legal: boolean };

// GameState owns its immutable snapshots; retain the offered Pod identity while
// owning all controller records and coordinates exposed to callers.
function controller(game: GameState, selection: Selection | null): EveningController {
  const owned = selection && Object.freeze({ ...selection,
    anchor: selection.anchor && Object.freeze({ ...selection.anchor }) });
  return Object.freeze({ game, selection: owned });
}

export function eveningController(game: GameState): EveningController {
  return controller(game, null);
}

export function select(state: EveningController, slot: number): EveningController {
  if (state.game.phase !== 'evening' || state.game.history.length || !Number.isInteger(slot) || slot < 0 || slot >= state.game.drift.pods.length) return state;
  return controller(state.game, { slot, pod: state.game.drift.pods[slot], direction: 0, anchor: null });
}

export function rotate(state: EveningController): EveningController {
  if (!state.selection) return state;
  return controller(state.game, { ...state.selection, direction: ((state.selection.direction + 1) % 6) as Direction });
}

/** Coordinates and size are in board-local pixels, after the view transform. */
export function snap(state: EveningController, point: { readonly x: number; readonly y: number } | null, size: number): EveningController {
  if (!state.selection || !Number.isFinite(size) || size <= 0 || (point && (!Number.isFinite(point.x) || !Number.isFinite(point.y)))) return state;
  const anchor = point ? pixelHex(point.x, point.y, size) : null;
  return aim(state, anchor);
}

/** Shared anchor setter for pointer snapping and keyboard navigation. */
function aim(state: EveningController, anchor: Hex | null): EveningController {
  if (!state.selection) return state;
  const previous = state.selection.anchor;
  if ((!anchor && !previous) || (anchor && previous && anchor.q === previous.q && anchor.r === previous.r)) return state;
  return controller(state.game, { ...state.selection, anchor });
}

export function ghost(state: EveningController): Ghost | null {
  const s = state.selection;
  if (!s?.anchor) return null;
  const placement: Placement = Object.freeze({ pod: s.pod, anchor: Object.freeze({ ...s.anchor }), direction: s.direction });
  const legal = isLegalPlacement(state.game.board, placement);
  return Object.freeze({ placement, legal });
}

type AimPreview = Preview & { readonly moss: { readonly before: number; readonly after: number } };
// A rotation keeps the same game but creates a new controller. Share one simulation
// across the card, board and visitor panel only for that exact immutable aim.
const predictions = new WeakMap<EveningController, AimPreview>();

export function livePreview(state: EveningController): AimPreview | null {
  const { game, selection } = state;
  if (!selection?.anchor || game.phase !== 'evening' || game.history.length) return null;
  const cached = predictions.get(state);
  if (cached) return cached;
  const candidate = ghost(state);
  if (!candidate?.legal) return null;
  const result = preview(game, selection.slot, candidate.placement);
  const moss = Object.freeze({
    before: largestPatchSize(game.board, 'moss'),
    after: largestPatchSize(placePod(game.board, candidate.placement), 'moss'),
  });
  const prediction = Object.freeze({ ...result, moss });
  predictions.set(state, prediction);
  return prediction;
}

export function place(state: EveningController): EveningController {
  const candidate = ghost(state);
  if (!candidate?.legal || !state.selection) return state;
  return controller(plant(state.game, state.selection.slot, candidate.placement), null);
}

export function undoPlacement(state: EveningController): EveningController {
  if (state.game.phase !== 'evening' || !state.game.history.length) return state;
  return controller(undo(state.game), null);
}

/** Focusing starts on empty ground; it makes no promise that the whole pod fits. */
export function focusFootprint(state: EveningController): EveningController {
  if (!state.selection || state.selection.anchor) return state;
  return aim(state, wildHexes(state.game.board)[0] ?? state.game.board.island.mooring);
}

export function moveFootprint(state: EveningController, key: string): EveningController {
  const direction = ({ ArrowRight: 0, ArrowUp: 2, ArrowLeft: 3, ArrowDown: 5 } as Record<string, number>)[key];
  if (direction === undefined || !state.selection) return state;
  // Only arrows may recover an off-island pointer aim. Enter and clicks must still reject it.
  const from = state.selection.anchor;
  const focused = focusFootprint(from && !isOnIsland(state.game.board, from) ? aim(state, null) : state);
  const anchor = neighbour(focused.selection!.anchor!, direction);
  return isOnIsland(state.game.board, anchor) ? aim(focused, anchor) : focused;
}
