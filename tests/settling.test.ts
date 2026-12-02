import { describe, expect, it } from 'vitest';
import { allHearts, bestSpot, createBoard, hex, plant, settle, type Critter, type IslandShape } from '../src/rules';

const island: IslandShape = { id: 'test', name: 'Test', mooring: hex(0, 0), hexes: [hex(0, 0), hex(1, 0), hex(0, 1), hex(-1, 1), hex(1, -1), hex(2, -1)], nights: 1, stars: [1, 2, 3] };
const makeBoard = () => {
  let board = createBoard(island);
  for (const h of island.hexes.slice(1)) board = plant(board, h, { terrain: 'moss', chime: h.q === 2 });
  return board;
};
const visitor = { id: 'new', kind: 'goat-kid' } as const;

describe('nightfall settling', () => {
  it('chooses the highest hearts even when farther away', () => {
    expect(bestSpot(makeBoard(), [], 'goat-kid')).toEqual({ at: hex(1, -1), hearts: 1 });
  });
  it('uses distance, then r, then q for ties', () => {
    const board = makeBoard();
    expect(bestSpot(board, [], 'roly-poly')?.at).toEqual(hex(1, -1));
    const occupied: Critter[] = [{ id: 'a', kind: 'tortoise', hex: hex(1, -1) }];
    expect(bestSpot(board, occupied, 'roly-poly')?.at).toEqual(hex(1, 0));
    const tied = { ...board, island: { ...island, mooring: hex(-1, 2) } };
    expect(bestSpot(tied, [], 'roly-poly')?.at).toEqual(hex(-1, 1));
    expect(bestSpot(createBoard(island), [], 'goat-kid')?.at).toEqual(hex(0, 0));
  });
  it('floats away when no accepted open hex exists and retains the visitor', () => {
    expect(settle(createBoard(island), [], { id: 'x', kind: 'axolotl' })).toEqual({ visitor: { id: 'x', kind: 'axolotl' }, floated: true, hearts: 0, critters: [] });
    const board = plant(createBoard(island), hex(1, 0), { terrain: 'pond', chime: false });
    expect(bestSpot(board, [{ id: 'a', kind: 'axolotl', hex: hex(1, 0) }], 'axolotl')).toBeUndefined();
  });
  it('is independent of input order and leaves inputs unchanged', () => {
    const board = makeBoard();
    const residents: Critter[] = [{ id: 'a', kind: 'tortoise', hex: hex(0, 1) }, { id: 'b', kind: 'tortoise', hex: hex(-1, 1) }];
    const before = JSON.stringify([Array.from(board.cells), residents, island]);
    const reordered = { ...board, island: { ...island, hexes: [...island.hexes].reverse() }, cells: new Map([...board.cells].reverse()) };
    expect(bestSpot(board, residents, visitor.kind)).toEqual(bestSpot(reordered, [...residents].reverse(), visitor.kind));
    settle(board, residents, visitor);
    expect(JSON.stringify([Array.from(board.cells), residents, island])).toBe(before);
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
