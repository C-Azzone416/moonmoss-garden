import { expect, it } from 'vitest';
import { heartsFor, allHearts, createBoard, plant, PLACEHOLDER_ISLAND, hex, isEdge, isOnIsland, neighbours } from '../../src/rules';
import { board, critter, spots } from './helpers';
it('loses hearts for neighbours and chimes independently and together', () => {
  const pebble = critter('tortoise');
  for (let n = 0; n <= 6; n++) {
    const others = spots.slice(1, n + 1).map((h, i) => critter('axolotl', `${i}`, h));
    expect(heartsFor(pebble, board('moss', 1), [pebble, ...others])).toBe(Math.max(0, 3 - n));
    expect(heartsFor(pebble, board('moss', n + 1, true), [pebble])).toBe(Math.max(0, 2 - n));
    expect(heartsFor(pebble, board('moss', 1, true), [pebble, ...others])).toBe(Math.max(0, 2 - n));
  }
  expect(() => allHearts(board('moss', 1), [pebble, critter('axolotl')])).toThrow();
});

it('keeps all hearts at the island edge when there are no neighbouring critters', () => {
  const at = hex(1, 0);
  const island = { ...PLACEHOLDER_ISLAND, hexes: [hex(0, 0), at] };
  const edgeBoard = plant(createBoard(island), at, { terrain: 'moss', chime: false });
  const pebble = critter('tortoise', 'pebble', at);
  expect(isEdge(edgeBoard, at)).toBe(true);
  expect(neighbours(at).filter(h => !isOnIsland(edgeBoard, h))).toHaveLength(5);
  expect(heartsFor(pebble, edgeBoard, [pebble])).toBe(3);
});
