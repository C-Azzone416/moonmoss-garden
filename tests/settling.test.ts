import { describe, expect, it } from 'vitest';
import { allHearts, bestSpot, createBoard, hex, plant, settle, withinRange, validateIsland, type Critter, type IslandShape } from '../src/rules';

const island: IslandShape = { id: 'test', name: 'Test', mooring: hex(0, 0), hexes: [hex(0, 0), hex(1, 0), hex(0, 1), hex(-1, 1), hex(1, -1), hex(2, -1)], nights: 1, stars: [1, 2, 3] };
const makeBoard = () => {
  let board = createBoard(island);
  for (const h of island.hexes.slice(1)) board = plant(board, h, { terrain: 'moss', chime: h.q === 2 });
  return board;
};
const symmetricIsland = (): IslandShape => {
  const result: IslandShape = { ...island, hexes: withinRange(hex(0, 0), 2) };
  expect(validateIsland(result)).toEqual([]);
  return result;
};
const pondBoard = (hexes: ReturnType<typeof hex>[]) => {
  let board = createBoard(symmetricIsland());
  for (const h of hexes) board = plant(board, h, { terrain: 'pond', chime: false });
  return board;
};
const visitor = { id: 'new', kind: 'goat-kid' } as const;

describe('nightfall settling', () => {
  it('prioritizes hearts over distance', () => {
    let board = createBoard(symmetricIsland());
    for (const h of [hex(0, 1), hex(2, 0), hex(2, -1)]) board = plant(board, h, { terrain: 'pond', chime: false });
    const residents: Critter[] = [{ id: 'occupied', kind: 'axolotl', hex: hex(2, -1) }];
    expect(bestSpot(board, residents, 'axolotl')).toEqual({ at: hex(2, 0), hearts: 1 });
  });
  it('prefers the nearest mooring when hearts tie', () => {
    const board = pondBoard([hex(2, 0), hex(1, 0)]);
    expect(bestSpot(board, [], 'axolotl')).toEqual({ at: hex(1, 0), hearts: 1 });
  });
  it('prefers the lowest r when hearts and distance tie', () => {
    const board = pondBoard([hex(0, 1), hex(0, -1)]);
    expect(bestSpot(board, [], 'axolotl')).toEqual({ at: hex(0, -1), hearts: 0 });
  });
  it('prefers the lowest q when hearts, distance and r tie', () => {
    const board = pondBoard([hex(0, 1), hex(-1, 1)]);
    expect(bestSpot(board, [], 'axolotl')).toEqual({ at: hex(-1, 1), hearts: 1 });
  });
  it('treats the planted mooring as open accepted terrain', () => {
    expect(bestSpot(createBoard(island), [], 'goat-kid')).toEqual({ at: hex(0, 0), hearts: 0 });
  });
  it('floats away when no accepted open hex exists and retains the visitor', () => {
    expect(settle(createBoard(island), [], { id: 'x', kind: 'axolotl' })).toEqual({ visitor: { id: 'x', kind: 'axolotl' }, floated: true, hearts: 0, critters: [] });
    const board = plant(createBoard(island), hex(1, 0), { terrain: 'pond', chime: false });
    expect(bestSpot(board, [{ id: 'a', kind: 'axolotl', hex: hex(1, 0) }], 'axolotl')).toBeUndefined();
  });
  it('is independent of input order and leaves inputs unchanged', () => {
    const board = makeBoard();
    const residents: Critter[] = [{ id: 'a', kind: 'tortoise', hex: hex(0, 1) }, { id: 'b', kind: 'tortoise', hex: hex(-1, 1) }];
    const reordered = { ...board, island: { ...island, hexes: [...island.hexes].reverse() }, cells: new Map([...board.cells].reverse()) };
    const reversedResidents = [...residents].reverse();
    const snapshot = (b: typeof board, cs: readonly Critter[]) => JSON.stringify([Array.from(b.cells), b.island, cs]);
    const before = snapshot(board, residents);
    const reorderedBefore = snapshot(reordered, reversedResidents);
    const first = bestSpot(board, residents, visitor.kind);
    expect(snapshot(board, residents)).toBe(before);
    const second = bestSpot(reordered, reversedResidents, visitor.kind);
    expect(snapshot(reordered, reversedResidents)).toBe(reorderedBefore);
    expect(first).toEqual(second);
    settle(board, residents, visitor);
    expect(snapshot(board, residents)).toBe(before);
    settle(reordered, reversedResidents, visitor);
    expect(snapshot(reordered, reversedResidents)).toBe(reorderedBefore);
    expect(() => bestSpot(board, [residents[0], residents[0]], visitor.kind)).toThrow('More than one critter');
  });
  it('updates a neighbouring tortoise score immediately', () => {
    const board = plant(createBoard(island), hex(1, 0), { terrain: 'moss', chime: false });
    const residents: Critter[] = [{ id: 't', kind: 'tortoise', hex: hex(1, 0) }];
    expect(allHearts(board, residents).get('t')).toBe(3);
    const result = settle(board, residents, visitor);
    expect(allHearts(board, result.critters).get('t')).toBe(2);
  });
});
