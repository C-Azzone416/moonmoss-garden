import { createBoard, type Board } from './board';
import { type Critter } from './critters';
import { type Hex } from './hex';
import { type IslandShape, validateIsland } from './island';
import { noPodFits, createDrift, createOrderedDrift, isLegalPlacement, placePod, take, type Drift, type Placement, type Pod } from './pods';
import { hashSeed, makeRng } from './rng';
import { homeChoices, settle, type Spot, type Visitor } from './settling';

/** Complete, finite content for one garden. Visitor order is the order of arrival. */
export interface GardenIsland {
  readonly shape: IslandShape;
  readonly visitors: readonly Visitor[];
  readonly pods: readonly Pod[];
  /** Default is the legacy shuffled bag; ordered consumes pods in supplied order. */
  readonly drawMode?: 'bag' | 'ordered';
  /** Default reveals tonight and two upcoming visitors. */
  readonly visitorPreview?: 'three' | 'tonight';
  /** Auto picks the best home; choose requires an explicit eligible home when one exists. */
  readonly settlement?: 'auto' | 'choose';
}

/** The evening snapshot saved before a placement, for the night loop to restore. */
export interface EveningSnapshot {
  readonly board: Board;
  readonly drift: Drift;
}

export interface GameState {
  readonly island: GardenIsland;
  readonly board: Board;
  readonly residents: readonly Critter[];
  readonly night: number;
  readonly drift: Drift;
  readonly phase: 'evening' | 'dawn';
  readonly floated: number;
  readonly history: readonly EveningSnapshot[];
  /** Seed is data, not an RNG: future draws can derive a seed from this and the night. */
  readonly seed: number;
}

/** Tonight and up to the next two visitors, in arrival order. */
export function visibleVisitors(state: GameState): readonly Visitor[] {
  return Object.freeze(state.island.visitors.slice(state.night - 1, state.night + (state.island.visitorPreview === 'tonight' ? 0 : 2)));
}

/** Snapshot caller-owned content before any of it is retained in the game. */
function snapshotIsland(island: GardenIsland): GardenIsland {
  const shape = island.shape;
  return Object.freeze({
    shape: Object.freeze({ ...shape, hexes: Object.freeze(shape.hexes.map(h => Object.freeze({ ...h }))),
      mooring: Object.freeze({ ...shape.mooring }), stars: Object.freeze([...shape.stars]) as unknown as IslandShape['stars'] }),
    visitors: Object.freeze(island.visitors.map(v => Object.freeze({ ...v }))),
    pods: Object.freeze(island.pods.map(p => Object.freeze({ ...p,
      halves: Object.freeze(p.halves.map(h => Object.freeze({ ...h }))) as unknown as Pod['halves'],
      ...(p.extension ? { extension: Object.freeze({ ...p.extension, cell: Object.freeze({ ...p.extension.cell }) }) } : {}) }))),
    ...(island.drawMode ? { drawMode: island.drawMode } : {}),
    ...(island.visitorPreview ? { visitorPreview: island.visitorPreview } : {}),
    ...(island.settlement ? { settlement: island.settlement } : {}),
  });
}

/** Start with three offers and a replacement for each possible night. */
export function newGame(island: GardenIsland, seed: number | string): GameState {
  if (!island?.shape || !Array.isArray(island.visitors) || !Array.isArray(island.pods)) {
    throw new Error('Garden island requires a shape, visitor order, and pod bag');
  }
  const problems = validateIsland(island.shape);
  if (problems.length) throw new Error(`Invalid island shape: ${problems.join('; ')}`);
  if (island.visitors.length !== island.shape.nights) throw new Error('Visitor order must contain exactly one visitor per night');
  const ids = island.visitors.map(v => v.id);
  if (new Set(ids).size !== ids.length) throw new Error('Visitor IDs must be unique');
  if (island.settlement !== undefined && island.settlement !== 'auto' && island.settlement !== 'choose') {
    throw new Error('Settlement must be auto or choose');
  }
  if (island.drawMode !== undefined && island.drawMode !== 'bag' && island.drawMode !== 'ordered') {
    throw new Error('Draw mode must be bag or ordered');
  }
  if (island.visitorPreview !== undefined && island.visitorPreview !== 'three' && island.visitorPreview !== 'tonight') {
    throw new Error('Visitor preview must be three or tonight');
  }
  if (island.pods.length < island.shape.nights + 3) {
    throw new Error(`Pod bag requires at least ${island.shape.nights + 3} pods (three offers plus one replacement per night)`);
  }
  const owned = snapshotIsland(island);
  const seedValue = hashSeed(seed);
  const initial = createBoard(owned.shape);
  const board = freezeBoard(initial);
  const dealt = owned.drawMode === 'ordered' ? createOrderedDrift(owned.pods) : createDrift(owned.pods, makeRng(seedValue));
  const drift: Drift = Object.freeze({ ...dealt, pods: Object.freeze(dealt.pods), bag: Object.freeze(dealt.bag) });
  return Object.freeze({ island: owned, board, residents: Object.freeze([]), night: 1, drift,
    phase: 'evening', floated: 0, history: Object.freeze([]), seed: seedValue });
}

/** Copy every cell and hide the mutable backing map, including from forEach. */
function freezeBoard(source: Board): Board {
  const cells = new Map([...source.cells].map(([key, cell]) => [key, Object.freeze({ ...cell })]));
  const board: Board = Object.freeze({ island: source.island, cells: Object.freeze({
    get size() { return cells.size; }, has: cells.has.bind(cells), get: cells.get.bind(cells),
    entries: cells.entries.bind(cells), keys: cells.keys.bind(cells), values: cells.values.bind(cells),
    [Symbol.iterator]: cells[Symbol.iterator].bind(cells),
    forEach(callback: (value: import('./island').Cell, key: string, map: ReadonlyMap<string, import('./island').Cell>) => void, thisArg?: unknown) {
      cells.forEach((value, key) => callback.call(thisArg, value, key, board.cells));
    },
  }) });
  return board;
}

/** placement.pod must be the exact offered object, obtainable from state.drift.pods[index]. */
export function plant(state: GameState, driftIndex: number, placement: Placement): GameState {
  if (state.phase !== 'evening') throw new Error('Not evening');
  if (state.history.length) throw new Error('Already planted tonight');
  if (!Number.isInteger(driftIndex) || driftIndex < 0 || driftIndex > 2) throw new Error('Invalid drift index');
  if (!placement || placement.pod !== state.drift.pods[driftIndex]) throw new Error('Pod is not the selected offer');
  if (!isLegalPlacement(state.board, placement)) throw new Error('Illegal pod placement');
  const board = freezeBoard(placePod(state.board, placement));
  const drawn = take(state.drift, driftIndex, makeRng(hashSeed(state.seed, state.night)));
  const drift: Drift = Object.freeze({ ...drawn, pods: Object.freeze(drawn.pods), bag: Object.freeze(drawn.bag) });
  const snapshot = Object.freeze({ board: state.board, drift: state.drift });
  return Object.freeze({ ...state, board, drift, history: Object.freeze([snapshot]) });
}

export function undo(state: GameState): GameState {
  if (state.phase !== 'evening' || !state.history.length) throw new Error('Nothing to undo');
  const snapshot = state.history[0];
  return Object.freeze({ ...state, board: snapshot.board, drift: snapshot.drift, history: Object.freeze([]) });
}

/**
 * Eligible homes for tonight's visitor on the current board, best first (empty = will float).
 * In evening, call after planting (or when nothing fits) to offer the choice.
 */
export function eveningHomes(state: GameState): readonly Spot[] {
  if (state.phase !== 'evening') throw new Error('Not evening');
  return Object.freeze(homeChoices(state.board, state.residents, state.island.visitors[state.night - 1].kind));
}

/**
 * Nightfall. `home` is the explicit destination: required in 'choose' settlement whenever an eligible
 * home exists, and rejected in 'auto' settlement. Preview calls this with the same arguments.
 */
export function endEvening(state: GameState, home?: Hex): GameState {
  if (state.phase !== 'evening') throw new Error('Not evening');
  if (!state.history.length && !noPodFits(state.board, state.drift.pods)) throw new Error('Must plant before nightfall');
  const choose = state.island.settlement === 'choose';
  if (!choose && home) throw new Error('This island does not offer a choice of home');
  if (choose && !home && eveningHomes(state).length) throw new Error('Choose a home for the visitor');
  const result = settle(state.board, state.residents, state.island.visitors[state.night - 1], home);
  const residents = Object.freeze(result.critters.map(c => Object.freeze({ ...c, hex: Object.freeze({ ...c.hex }) })));
  const last = state.night === state.island.shape.nights;
  return Object.freeze({ ...state, residents, floated: state.floated + ('floated' in result ? 1 : 0),
    night: last ? state.night : state.night + 1, phase: last ? 'dawn' : 'evening', history: Object.freeze([]) });
}
