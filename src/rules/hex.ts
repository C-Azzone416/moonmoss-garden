/**
 * Hex maths for a pointy-top grid in axial coordinates (q, r).
 * The third cube coordinate is s = -q - r and is never stored.
 * See https://www.redblobgames.com/grids/hexagons/ for the background.
 */

export interface Hex {
  readonly q: number;
  readonly r: number;
}

/** A hex as a string, for use as a Map or Set key. */
export type HexKey = string;

export function hex(q: number, r: number): Hex {
  return { q, r };
}

export function hexKey(h: Hex): HexKey {
  return `${h.q},${h.r}`;
}

export function parseHexKey(key: HexKey): Hex {
  const [q, r] = key.split(',').map(Number);
  if (!Number.isInteger(q) || !Number.isInteger(r)) throw new Error(`Not a hex key: ${key}`);
  return { q, r };
}

export function hexEquals(a: Hex, b: Hex): boolean {
  return a.q === b.q && a.r === b.r;
}

export function addHex(a: Hex, b: Hex): Hex {
  return { q: a.q + b.q, r: a.r + b.r };
}

export function subtractHex(a: Hex, b: Hex): Hex {
  return { q: a.q - b.q, r: a.r - b.r };
}

/**
 * The six directions, starting east and turning anticlockwise on screen
 * (east, north-east, north-west, west, south-west, south-east). Index 0 to 5.
 * Pods use these as their six rotations.
 */
export const DIRECTIONS: readonly Hex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

/** The neighbour of `h` in direction 0 to 5 (wraps, so 6 is 0 and -1 is 5). */
export function neighbour(h: Hex, direction: number): Hex {
  return addHex(h, DIRECTIONS[((direction % 6) + 6) % 6]);
}

/** The six neighbours of `h`, in DIRECTIONS order. Does not include `h`. */
export function neighbours(h: Hex): Hex[] {
  return DIRECTIONS.map((d) => addHex(h, d));
}

export function areNeighbours(a: Hex, b: Hex): boolean {
  return distance(a, b) === 1;
}

/** Steps between two hexes. */
export function distance(a: Hex, b: Hex): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** Every hex within `n` steps of `h`, including `h` itself. Sorted by lowest r, then lowest q. */
export function withinRange(h: Hex, n: number): Hex[] {
  const out: Hex[] = [];
  for (let dr = -n; dr <= n; dr++) {
    for (let dq = Math.max(-n, -dr - n); dq <= Math.min(n, -dr + n); dq++) {
      out.push({ q: h.q + dq, r: h.r + dr });
    }
  }
  return out;
}

/** Deterministic hex order: lowest r first, then lowest q. Use as a sort comparator. */
export function compareHex(a: Hex, b: Hex): number {
  return a.r - b.r || a.q - b.q;
}
