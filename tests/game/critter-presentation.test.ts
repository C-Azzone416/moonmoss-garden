import { describe, expect, it } from 'vitest';
import { critterFixture } from '../../src/game/critter-fixtures';
import { BOARD_HEX_SIZE, critterPresentation } from '../../src/game/critter-presentation';
import { cellAt } from '../../src/rules/board';
import { CRITTERS } from '../../src/rules/critters';

describe('critter presentation', () => {
  it('maps valid fixed placements to critter art kinds, accessible names, board-local centers and rules hearts', () => {
    const { board, critters } = critterFixture();
    const tokens = critterPresentation(board, critters);
    expect(tokens.map(t => [t.id, t.kind, t.label, t.hearts])).toEqual([
      ['roly-poly', 'roly-poly', 'Pip the roly-poly', 0], ['axolotl', 'axolotl', 'Nib the axolotl', 1],
      ['goat-kid', 'goat-kid', 'Ringo the goat kid', 1], ['tortoise', 'tortoise', 'Pebble the tortoise', 2],
    ]);
    expect(tokens.every(t => !('initial' in t))).toBe(true);
    const halfWidth = Math.sqrt(3) * BOARD_HEX_SIZE / 2;
    const expected = [[-halfWidth, -64.5], [halfWidth, -64.5], [3 * halfWidth, -64.5], [-2 * halfWidth, 0]];
    tokens.forEach((token, i) => {
      expect(token.position.x).toBeCloseTo(expected[i][0]);
      expect(token.position.y).toBeCloseTo(expected[i][1]);
      expect(CRITTERS[critters[i].kind].terrains).toContain(cellAt(board, critters[i].hex)?.terrain);
    });
    // Disc and badge fit within these conservative board-local bounding boxes.
    for (let i = 0; i < tokens.length; i++) for (let j = i + 1; j < tokens.length; j++) {
      const dx = Math.abs(tokens[i].position.x - tokens[j].position.x);
      const dy = Math.abs(tokens[i].position.y - tokens[j].position.y);
      expect(dx >= 40 || dy >= 52).toBe(true);
    }
  });

  it('shows three hearts for the isolated tortoise fixture', () => {
    const { board, critters } = critterFixture(true);
    expect(CRITTERS.tortoise.terrains).toContain(cellAt(board, critters[0].hex)?.terrain);
    expect(critterPresentation(board, critters)).toMatchObject([{ id: 'tortoise', kind: 'tortoise', hearts: 3 }]);
  });
});
