import { createBoard, plant } from '../rules/board';
import type { Critter } from '../rules/critters';
import { PLACEHOLDER_ISLAND } from '../rules/islands';

/** Fixed valid placements for visual review; the second fixture shows a solitary three-heart tortoise. */
export function critterFixture(three = false) {
  let board = createBoard(PLACEHOLDER_ISLAND);
  const hexes = board.island.hexes.filter(h => h.q !== 0 || h.r !== 0);
  const critters: Critter[] = [];
  if (three) {
    board = plant(board, hexes[0], { terrain: 'moss', chime: false });
    critters.push({ id: 'tortoise', kind: 'tortoise', hex: hexes[0] });
  } else {
    const kinds = ['roly-poly', 'axolotl', 'goat-kid', 'tortoise'] as const;
    for (const [i, h] of hexes.entries()) {
      board = plant(board, h, { terrain: i === 0 ? 'moss' : i === 1 ? 'pond' : i === 2 ? 'stone' : i === 3 ? 'moonflower' : 'pond', chime: i === 2 });
      if (i < 4) critters.push({ id: kinds[i], kind: kinds[i], hex: h });
    }
  }
  return { board, critters };
}
