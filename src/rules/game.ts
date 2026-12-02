import { createBoard, type Board } from './board';
import { type Critter } from './critters';
import { type IslandShape, validateIsland } from './island';
import { createDrift, type Drift, type Pod } from './pods';
import { hashSeed, makeRng } from './rng';
import { type Visitor } from './settling';

/** Complete, finite content for one garden. Visitor order is the order of arrival. */
export interface GardenIsland {
  readonly shape: IslandShape;
  readonly visitors: readonly Visitor[];
  readonly pods: readonly Pod[];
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
  return Object.freeze(state.island.visitors.slice(state.night - 1, state.night + 2));
}

/** Snapshot caller-owned content before any of it is retained in the game. */
function snapshotIsland(island: GardenIsland): GardenIsland {
  const shape = island.shape;
  return Object.freeze({
    shape: Object.freeze({ ...shape, hexes: Object.freeze(shape.hexes.map(h => Object.freeze({ ...h }))),
      mooring: Object.freeze({ ...shape.mooring }), stars: Object.freeze([...shape.stars]) as unknown as IslandShape['stars'] }),
    visitors: Object.freeze(island.visitors.map(v => Object.freeze({ ...v }))),
    pods: Object.freeze(island.pods.map(p => Object.freeze({ ...p,
      halves: Object.freeze(p.halves.map(h => Object.freeze({ ...h }))) as unknown as Pod['halves'] }))),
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
  if (island.pods.length < island.shape.nights + 3) {
    throw new Error(`Pod bag requires at least ${island.shape.nights + 3} pods (three offers plus one replacement per night)`);
  }
  const owned = snapshotIsland(island);
  const seedValue = hashSeed(seed);
  const initial = createBoard(owned.shape);
  // Expose no Map mutators; values and the backing map remain private to this state.
  const cells = initial.cells;
  const board: Board = Object.freeze({ island: owned.shape, cells: Object.freeze({
    get size() { return cells.size; }, has: cells.has.bind(cells), get: cells.get.bind(cells),
    entries: cells.entries.bind(cells), keys: cells.keys.bind(cells), values: cells.values.bind(cells),
    [Symbol.iterator]: cells[Symbol.iterator].bind(cells),
    forEach(callback: (value: import('./island').Cell, key: string, map: ReadonlyMap<string, import('./island').Cell>) => void, thisArg?: unknown) {
      cells.forEach((value, key) => callback.call(thisArg, value, key, board.cells));
    },
  }) });
  Object.freeze(cells.get([...cells.keys()][0])!);
  const dealt = createDrift(owned.pods, makeRng(seedValue));
  const drift: Drift = Object.freeze({ pods: Object.freeze(dealt.pods), bag: Object.freeze(dealt.bag) });
  return Object.freeze({ island: owned, board, residents: Object.freeze([]), night: 1, drift,
    phase: 'evening', floated: 0, history: Object.freeze([]), seed: seedValue });
}
