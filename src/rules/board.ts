import { type Hex, type HexKey, compareHex, hexKey, neighbours, parseHexKey } from './hex';
import { type Cell, type IslandShape, type Terrain, isIslandEdge, islandHas } from './island';

/**
 * Which island hexes are planted, and with what. Treat a Board as immutable:
 * `plant` returns a new board, so preview can try moves without touching the real one.
 */
export interface Board {
  readonly island: IslandShape;
  readonly cells: ReadonlyMap<HexKey, Cell>;
}

/** A fresh board: only the mooring stone is planted, as stone with no chime. */
export function createBoard(island: IslandShape): Board {
  return { island, cells: new Map([[hexKey(island.mooring), { terrain: 'stone', chime: false }]]) };
}

/** A new board with `cell` planted on `h`. Throws if `h` is off the island or already planted. */
export function plant(board: Board, h: Hex, cell: Cell): Board {
  const k = hexKey(h);
  if (!isOnIsland(board, h)) throw new Error(`Cannot plant ${k}: it is not on the island`);
  if (board.cells.has(k)) throw new Error(`Cannot plant ${k}: it is already planted`);
  const cells = new Map(board.cells);
  cells.set(k, { ...cell });
  return { island: board.island, cells };
}

export function isOnIsland(board: Board, h: Hex): boolean {
  return islandHas(board.island, h);
}

export function isPlanted(board: Board, h: Hex): boolean {
  return board.cells.has(hexKey(h));
}

/** On the island and not planted yet. */
export function isWild(board: Board, h: Hex): boolean {
  return isOnIsland(board, h) && !isPlanted(board, h);
}

/** On the island, with at least one of its six neighbours off it. */
export function isEdge(board: Board, h: Hex): boolean {
  return isIslandEdge(board.island, h);
}

/** What is planted on `h`, or undefined if it is wild or off the island. */
export function cellAt(board: Board, h: Hex): Cell | undefined {
  return board.cells.get(hexKey(h));
}

export function terrainAt(board: Board, h: Hex): Terrain | undefined {
  return cellAt(board, h)?.terrain;
}

/** Planted hexes, lowest r then lowest q. */
export function plantedHexes(board: Board): Hex[] {
  return [...board.cells.keys()].map(parseHexKey).sort(compareHex);
}

/** Wild hexes, lowest r then lowest q. */
export function wildHexes(board: Board): Hex[] {
  return board.island.hexes.filter((h) => !isPlanted(board, h)).slice().sort(compareHex);
}

/**
 * The connected group of planted hexes of the same terrain that includes `h`,
 * sorted lowest r then lowest q. Empty if `h` is not planted.
 */
export function patchAt(board: Board, h: Hex): Hex[] {
  const terrain = terrainAt(board, h);
  if (!terrain) return [];
  const seen = new Set([hexKey(h)]);
  const out: Hex[] = [h];
  const queue: Hex[] = [h];
  while (queue.length) {
    const cur = queue.pop()!;
    for (const n of neighbours(cur)) {
      const k = hexKey(n);
      if (!seen.has(k) && board.cells.get(k)?.terrain === terrain) {
        seen.add(k);
        out.push(n);
        queue.push(n);
      }
    }
  }
  return out.sort(compareHex);
}

/**
 * Every connected group of planted hexes of `terrain`. Largest first;
 * groups of the same size are ordered by their first hex (lowest r, then q).
 */
export function patches(board: Board, terrain: Terrain): Hex[][] {
  const seen = new Set<HexKey>();
  const groups: Hex[][] = [];
  for (const h of plantedHexes(board)) {
    const k = hexKey(h);
    if (seen.has(k) || terrainAt(board, h) !== terrain) continue;
    const group = patchAt(board, h);
    for (const g of group) seen.add(hexKey(g));
    groups.push(group);
  }
  return groups.sort((a, b) => b.length - a.length || compareHex(a[0], b[0]));
}

/** Size of the biggest patch of `terrain`, or 0 if there is none. (The Quilt score uses moss.) */
export function largestPatchSize(board: Board, terrain: Terrain): number {
  return patches(board, terrain)[0]?.length ?? 0;
}
