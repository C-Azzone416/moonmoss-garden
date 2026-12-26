import { describe, expect, it } from 'vitest';
import { type IslandShape, PLACEHOLDER_ISLAND, hex, hexKey, isIslandEdge, islandHas, parseIslandMap, validateIsland, withinRange } from '../src/rules';

const shape = (hexes = withinRange(hex(0, 0), 1)): IslandShape => ({
  id: 'x',
  name: 'X',
  hexes,
  mooring: hex(0, 0),
  nights: 9,
  stars: [10, 20, 30],
});

describe('island maps', () => {
  it('reads a drawn island with the mooring stone at the origin', () => {
    const { hexes, mooring } = parseIslandMap(`
       . .
      . M .
       . .
    `);
    expect(mooring).toEqual(hex(0, 0));
    expect(hexes.map(hexKey)).toEqual(withinRange(hex(0, 0), 1).map(hexKey));
  });

  it('preserves interior gaps when shifting the map to its mooring', () => {
    const map = parseIslandMap('  \n .   .\n\n M\n  ');
    expect(map.hexes).toEqual([hex(1, -2), hex(3, -2), hex(0, 0)]);
  });

  it('does not care about indentation', () => {
    const a = parseIslandMap(' . .\n. M .\n . .');
    const b = parseIslandMap('    . .\n   . M .\n    . .');
    expect(a).toEqual(b);
  });

  it('rejects broken maps', () => {
    expect(() => parseIslandMap('\n   \n')).toThrow(/no hexes/);
    expect(() => parseIslandMap('. . .')).toThrow(/mooring/);
    expect(() => parseIslandMap('M . M')).toThrow(/more than one/);
    expect(() => parseIslandMap('. M x')).toThrow(/unexpected/);
    expect(() => parseIslandMap('. M  .')).toThrow(/off the grid/);
    expect(() => parseIslandMap('M .\n. .')).toThrow(/row 2, column 1 is off the grid/);
  });
});

describe('island shapes', () => {
  it('knows which hexes are on it and which are on the edge', () => {
    const island = shape(withinRange(hex(0, 0), 2));
    expect(islandHas(island, hex(2, -2))).toBe(true);
    expect(islandHas(island, hex(3, 0))).toBe(false);
    const edge = island.hexes.filter((h) => isIslandEdge(island, h));
    expect(edge).toHaveLength(12);
    expect(isIslandEdge(island, hex(0, 0))).toBe(false);
    expect(isIslandEdge(island, hex(1, 0))).toBe(false);
    expect(isIslandEdge(island, hex(2, 0))).toBe(true);
    expect(isIslandEdge(island, hex(5, 5))).toBe(false);
  });

  it('accepts a good island', () => {
    expect(validateIsland(shape())).toEqual([]);
    expect(validateIsland(PLACEHOLDER_ISLAND)).toEqual([]);
    expect(validateIsland({ ...shape([hex(0, 0)]), nights: 1, minimumFilled: 1 })).toEqual([]);
  });

  it('counts unreachable hexes from the mooring even when it is listed last', () => {
    expect(validateIsland(shape([]))).toEqual(['the mooring stone is not on the island']);
    expect(validateIsland(shape([hex(3, 0), hex(4, 0), hex(0, 0)])))
      .toEqual(['2 hex(es) are cut off from the rest of the island']);
  });

  it('reports problems in plain words', () => {
    expect(validateIsland({ ...shape(), mooring: hex(5, 5) })).toContain('the mooring stone is not on the island');
    expect(validateIsland({ ...shape(), stars: [20, 10, 30] })).toContain('star targets must go up');
    expect(validateIsland({ ...shape(), stars: [10, 10, 30] })).toContain('star targets must go up');
    expect(validateIsland({ ...shape(), stars: [10, 20, 20] })).toContain('star targets must go up');
    expect(validateIsland({ ...shape(), nights: 0 })).toContain('nights must be a whole number of at least 1');
    expect(validateIsland({ ...shape(), nights: 1.5 })).toContain('nights must be a whole number of at least 1');
    expect(validateIsland({ ...shape(), minimumFilled: 0 })).toContain('minimumFilled must be a whole number from 1 to the island size');
    expect(validateIsland(shape([hex(0, 0), hex(0, 0)]))).toContain('hex 0,0 is listed twice');
    expect(validateIsland(shape([hex(0, 0), hex(1, 0), hex(3, 0)]))).toContain('1 hex(es) are cut off from the rest of the island');
  });
});

describe('placeholder island', () => {
  it('is small, connected and moored in the middle', () => {
    expect(PLACEHOLDER_ISLAND.hexes).toHaveLength(13);
    expect(PLACEHOLDER_ISLAND.mooring).toEqual(hex(0, 0));
    expect(isIslandEdge(PLACEHOLDER_ISLAND, PLACEHOLDER_ISLAND.mooring)).toBe(false);
  });
});
