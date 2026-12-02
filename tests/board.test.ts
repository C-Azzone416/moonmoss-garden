import { describe, expect, it } from 'vitest';
import {
  PLACEHOLDER_ISLAND,
  cellAt,
  createBoard,
  hex,
  hexKey,
  isEdge,
  isOnIsland,
  isPlanted,
  isWild,
  largestPatchSize,
  patchAt,
  patches,
  plant,
  plantedHexes,
  terrainAt,
  wildHexes,
} from '../src/rules';
import { boardFromMap } from './helpers';

const keys = (hexes: { q: number; r: number }[]) => hexes.map(hexKey).sort();

describe('a fresh board', () => {
  const board = createBoard(PLACEHOLDER_ISLAND);

  it('has only the mooring stone planted, as stone', () => {
    expect(plantedHexes(board)).toEqual([hex(0, 0)]);
    expect(cellAt(board, hex(0, 0))).toEqual({ terrain: 'stone', chime: false });
    expect(isPlanted(board, hex(0, 0))).toBe(true);
    expect(isWild(board, hex(0, 0))).toBe(false);
    expect(wildHexes(board)).toHaveLength(PLACEHOLDER_ISLAND.hexes.length - 1);
  });

  it('treats off-island hexes as neither wild nor planted', () => {
    const far = hex(9, 9);
    expect(isOnIsland(board, far)).toBe(false);
    expect(isWild(board, far)).toBe(false);
    expect(isPlanted(board, far)).toBe(false);
    expect(cellAt(board, far)).toBeUndefined();
  });
});

describe('planting', () => {
  it('copies caller-owned cells into the board snapshot', () => {
    const before = createBoard(PLACEHOLDER_ISLAND);
    const h = hex(1, 0);
    const cell: { terrain: 'moss' | 'pond'; chime: boolean } = { terrain: 'moss', chime: true };
    const after = plant(before, h, cell);
    cell.terrain = 'pond';
    cell.chime = false;

    expect(cellAt(after, h)).toEqual({ terrain: 'moss', chime: true });
    expect(terrainAt(after, h)).toBe('moss');
    expect(patches(after, 'moss')).toEqual([[h]]);
    expect(largestPatchSize(after, 'moss')).toBe(1);
    expect(patches(after, 'pond')).toEqual([]);
    expect(cellAt(before, h)).toBeUndefined();
    expect(largestPatchSize(before, 'moss')).toBe(0);
  });

  it('returns a new board and leaves the old one alone', () => {
    const before = createBoard(PLACEHOLDER_ISLAND);
    const after = plant(before, hex(1, 0), { terrain: 'pond', chime: true });
    expect(isPlanted(after, hex(1, 0))).toBe(true);
    expect(cellAt(after, hex(1, 0))).toEqual({ terrain: 'pond', chime: true });
    expect(isWild(before, hex(1, 0))).toBe(true);
  });

  it('refuses hexes off the island or already planted', () => {
    const board = createBoard(PLACEHOLDER_ISLAND);
    expect(() => plant(board, hex(9, 9), { terrain: 'moss', chime: false })).toThrow(/not on the island/);
    expect(() => plant(board, hex(0, 0), { terrain: 'moss', chime: false })).toThrow(/already planted/);
  });
});

describe('edges on a hand-drawn island', () => {
  const board = boardFromMap(`
      . . .
     . . . .
    . . M . .
     . . . .
      . . .
  `);

  it('marks the outer ring as edge and the middle as not', () => {
    const edge = board.island.hexes.filter((h) => isEdge(board, h));
    expect(edge).toHaveLength(12);
    expect(isEdge(board, hex(0, 0))).toBe(false);
    expect(isEdge(board, hex(-1, 1))).toBe(false);
    expect(isEdge(board, hex(-2, 0))).toBe(true);
  });

  it('counts a hex as edge when a bite is taken out of the island next to it', () => {
    const bitten = boardFromMap(`
        . . .
       . .   .
      . . M . .
       . . . .
        . . .
    `);
    expect(isOnIsland(bitten, hex(1, -1))).toBe(false);
    expect(isEdge(bitten, hex(0, 0))).toBe(true);
    expect(isEdge(bitten, hex(1, 0))).toBe(true);
    expect(isEdge(bitten, hex(-1, 1))).toBe(false);
  });
});

describe('patches on a hand-drawn island', () => {
  // Two moss groups on the top row with one wild hex between them, a pond pair, and a lone moss hex.
  const board = boardFromMap(`
       m m . m m
      . . M p p .
       . . . . m
  `);

  it('finds each connected group of a terrain, largest first', () => {
    const moss = patches(board, 'moss');
    expect(moss.map((p) => p.length)).toEqual([2, 2, 1]);
    expect(keys(moss.flat())).toHaveLength(5);
    expect(patches(board, 'pond').map((p) => p.length)).toEqual([2]);
    expect(patches(board, 'moonflower')).toEqual([]);
  });

  it('does not join different terrains or the mooring stone', () => {
    expect(patches(board, 'stone')).toEqual([[hex(0, 0)]]);
    expect(patchAt(board, hex(1, 0))).toHaveLength(2);
    expect(patchAt(board, hex(-2, 1))).toEqual([]);
  });

  it('joins two patches when the hex between them is planted', () => {
    const gap = hex(1, -1);
    expect(isWild(board, gap)).toBe(true);
    expect(largestPatchSize(board, 'moss')).toBe(2);

    const joined = plant(board, gap, { terrain: 'moss', chime: false });
    const moss = patches(joined, 'moss');
    expect(moss.map((p) => p.length)).toEqual([5, 1]);
    expect(largestPatchSize(joined, 'moss')).toBe(5);
    expect(keys(patchAt(joined, hex(-1, -1)))).toEqual(keys(patchAt(joined, hex(3, -1))));
  });

  it('joins across rows, not just along them', () => {
    const diagonal = boardFromMap(`
       m . .
      . M .
       . . m
    `);
    expect(patches(diagonal, 'moss').map((p) => p.length)).toEqual([1, 1]);
    // Moss grows down the left side from the top hex, across rows, into one patch of 3.
    const linked = plant(plant(diagonal, hex(-1, 0), { terrain: 'moss', chime: false }), hex(-1, 1), { terrain: 'moss', chime: false });
    expect(patches(linked, 'moss').map((p) => p.length)).toEqual([3, 1]);
  });

  it('reads chimes from the drawing', () => {
    const chimed = boardFromMap('. M P');
    expect(cellAt(chimed, hex(1, 0))).toEqual({ terrain: 'pond', chime: true });
  });
});
