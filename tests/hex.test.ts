import { describe, expect, it } from 'vitest';
import { DIRECTIONS, areNeighbours, distance, hex, hexKey, neighbour, neighbours, parseHexKey, withinRange } from '../src/rules';

describe('hex maths', () => {
  it('round-trips keys', () => {
    expect(hexKey(hex(3, -2))).toBe('3,-2');
    expect(parseHexKey('3,-2')).toEqual(hex(3, -2));
    for (const key of ['nope', '3', '1.5,2', '2,-1.5', '1,NaN', 'Infinity,2']) {
      expect(() => parseHexKey(key)).toThrow(/hex key/i);
    }
  });

  it('gives six distinct neighbours, each one step away', () => {
    const h = hex(2, -1);
    const ns = neighbours(h);
    expect(ns).toHaveLength(6);
    expect(ns.map(hexKey)).toEqual(['3,-1', '3,-2', '2,-2', '1,-1', '1,0', '2,0']);
    expect(new Set(ns.map(hexKey)).size).toBe(6);
    for (const n of ns) {
      expect(distance(h, n)).toBe(1);
      expect(areNeighbours(h, n)).toBe(true);
    }
    expect(ns.map(hexKey)).not.toContain(hexKey(h));
  });

  it('walks directions in order and wraps', () => {
    expect(neighbour(hex(0, 0), 0)).toEqual(DIRECTIONS[0]);
    expect(neighbour(hex(0, 0), 6)).toEqual(DIRECTIONS[0]);
    expect(neighbour(hex(0, 0), -1)).toEqual(DIRECTIONS[5]);
    // Opposite directions cancel out.
    for (let d = 0; d < 3; d++) expect(neighbour(neighbour(hex(4, 4), d), d + 3)).toEqual(hex(4, 4));
  });

  it('measures distance', () => {
    expect(distance(hex(0, 0), hex(0, 0))).toBe(0);
    expect(distance(hex(0, 0), hex(3, 0))).toBe(3);
    expect(distance(hex(0, 0), hex(2, -3))).toBe(3);
    expect(distance(hex(-1, 2), hex(2, -1))).toBe(3);
    expect(distance(hex(1, 1), hex(-2, 0))).toBe(4);
    expect(areNeighbours(hex(0, 0), hex(2, 0))).toBe(false);
  });

  it('finds hexes within range, including the hex itself', () => {
    expect(withinRange(hex(5, 5), 0)).toEqual([hex(5, 5)]);
    const one = withinRange(hex(1, -1), 1);
    expect(one).toHaveLength(7);
    expect(one.map(hexKey)).toEqual(['1,-2', '2,-2', '0,-1', '1,-1', '2,-1', '0,0', '1,0']);
    const two = withinRange(hex(0, 0), 2);
    expect(two).toHaveLength(19);
    expect(two.every((h) => distance(h, hex(0, 0)) <= 2)).toBe(true);
  });
});
