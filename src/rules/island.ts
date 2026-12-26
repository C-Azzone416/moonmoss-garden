import { type Hex, type HexKey, compareHex, hexKey, neighbours, subtractHex } from './hex';

export type Terrain = 'moss' | 'pond' | 'moonflower' | 'stone';

export const TERRAINS: readonly Terrain[] = ['moss', 'pond', 'moonflower', 'stone'];

/** What sits on a planted hex: its terrain, and whether that pod half carries a wind chime. */
export interface Cell {
  readonly terrain: Terrain;
  readonly chime: boolean;
}

/** A hand-made island. Plain data, so new islands are just new objects (or a map, see parseIslandMap). */
export interface IslandShape {
  readonly id: string;
  readonly name: string;
  /** Every hex of the island, the mooring stone included. */
  readonly hexes: readonly Hex[];
  /** The mooring stone. Planted as stone from the start, and the hex ties are measured from. */
  readonly mooring: Hex;
  /** How many nights a garden on this island lasts. */
  readonly nights: number;
  /** Scores for one, two and three stars, lowest first. */
  readonly stars: readonly [number, number, number];
  /**
   * Optional: the third star also needs at least this many planted hexes at dawn
   * (mooring stone included). Absent = no such requirement.
   */
  readonly minimumFilled?: number;
}

const keySets = new WeakMap<IslandShape, ReadonlySet<HexKey>>();

/** The island's hexes as a set of keys. Cached per island object. */
export function islandKeys(island: IslandShape): ReadonlySet<HexKey> {
  let keys = keySets.get(island);
  if (!keys) {
    keys = new Set(island.hexes.map(hexKey));
    keySets.set(island, keys);
  }
  return keys;
}

export function islandHas(island: IslandShape, h: Hex): boolean {
  return islandKeys(island).has(hexKey(h));
}

/** True when the hex is on the island and at least one of its six neighbours is not. */
export function isIslandEdge(island: IslandShape, h: Hex): boolean {
  return islandHas(island, h) && neighbours(h).some((n) => !islandHas(island, n));
}

/**
 * Reads hexes drawn as text, one character per hex. Each row is one row of hexes; neighbouring hexes
 * in a row are two characters apart, and each row is shifted one character from the next, like a
 * pointy-top grid. Spaces are empty. Indentation is free: only relative positions matter.
 * Returns each hex with the character drawn on it, in reading order (not moved to any origin).
 */
export function readHexMap(map: string): Array<{ hex: Hex; char: string }> {
  const rows = map.split('\n');
  while (rows.length && rows[0].trim() === '') rows.shift();
  while (rows.length && rows[rows.length - 1].trim() === '') rows.pop();

  const out: Array<{ hex: Hex; char: string }> = [];
  let parity: number | undefined;
  rows.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      const char = line[col];
      if (char === ' ') continue;
      parity ??= (((col - row) % 2) + 2) % 2;
      const offset = col - row - parity;
      if (offset % 2 !== 0) throw new Error(`Hex map: "${char}" at row ${row + 1}, column ${col + 1} is off the grid`);
      out.push({ hex: { q: offset / 2, r: row }, char });
    }
  });
  return out;
}

/**
 * Reads an island drawn as text (see readHexMap):
 *
 *       . . .
 *      . M . .
 *       . . .
 *
 * `.` is an island hex and `M` is the mooring stone (exactly one). Hexes come back sorted
 * (lowest r, then q) and moved so the mooring stone is at (0, 0).
 */
export function parseIslandMap(map: string): { hexes: Hex[]; mooring: Hex } {
  const found = readHexMap(map);
  if (found.length === 0) throw new Error('Island map: no hexes');
  const bad = found.find((f) => f.char !== '.' && f.char !== 'M');
  if (bad) throw new Error(`Island map: unexpected "${bad.char}"`);
  const moorings = found.filter((f) => f.char === 'M');
  if (moorings.length === 0) throw new Error('Island map: no mooring stone (M)');
  if (moorings.length > 1) throw new Error('Island map: more than one mooring stone');
  const origin = moorings[0].hex;
  return {
    hexes: found.map((f) => subtractHex(f.hex, origin)).sort(compareHex),
    mooring: { q: 0, r: 0 },
  };
}

/** Problems with a hand-made island, in plain words. An empty list means it is fine. */
export function validateIsland(island: IslandShape): string[] {
  const problems: string[] = [];
  const keys = new Set<HexKey>();
  for (const h of island.hexes) {
    const k = hexKey(h);
    if (keys.has(k)) problems.push(`hex ${k} is listed twice`);
    keys.add(k);
  }
  if (!keys.has(hexKey(island.mooring))) problems.push('the mooring stone is not on the island');
  if (!Number.isInteger(island.nights) || island.nights < 1) problems.push('nights must be a whole number of at least 1');
  const [one, two, three] = island.stars;
  if (!(one < two && two < three)) problems.push('star targets must go up');

  if (island.minimumFilled !== undefined &&
    (!Number.isInteger(island.minimumFilled) || island.minimumFilled < 1 || island.minimumFilled > island.hexes.length)) {
    problems.push('minimumFilled must be a whole number from 1 to the island size');
  }

  // Every hex must be reachable from the mooring stone, or pods could never reach it.
  if (keys.size > 0) {
    const start = keys.has(hexKey(island.mooring)) ? island.mooring : island.hexes[0];
    const seen = new Set([hexKey(start)]);
    const queue = [start];
    while (queue.length) {
      const h = queue.pop()!;
      for (const n of neighbours(h)) {
        const k = hexKey(n);
        if (keys.has(k) && !seen.has(k)) {
          seen.add(k);
          queue.push(n);
        }
      }
    }
    if (seen.size < keys.size) problems.push(`${keys.size - seen.size} hex(es) are cut off from the rest of the island`);
  }
  return problems;
}
