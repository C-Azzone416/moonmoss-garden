import { expect, it } from 'vitest';
import { createBoardView } from '../../src/game/board-view';
import { BOARD_HEX_SIZE as size } from '../../src/game/critter-presentation';
import { eveningController, ghost, select, snap, type EveningController } from '../../src/game/evening-controller';
import { hexCenter } from '../../src/game/geometry';
import { footprintDescription, placementFit } from '../../src/game/placement-fit';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../../src/content/first-playable';
import { newGame } from '../../src/rules/game';
import { podFootprint, type Pod } from '../../src/rules/pods';

const moss = { terrain: 'moss', chime: false } as const;
const pond = { terrain: 'pond', chime: false } as const;
const chimed = { terrain: 'moonflower', chime: true } as const;
const idle = eveningController(newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED));
const aim = (pod: Pod, q: number, r: number): EveningController => {
  const s = select(idle, 0);
  return snap({ ...s, selection: { ...s.selection!, pod } }, hexCenter({ q, r }, size), size);
};
const tri: Pod = { id: 'tri', halves: [moss, pond], extension: { cell: chimed, turn: 0 } };
const duo: Pod = { id: 'duo', halves: [moss, pond] };

it('draws one ghost half per footprint cell, with the third chime on the third half', () => {
  const state = aim(tri, 1, -1), c = ghost(state)!;
  const expected = podFootprint(c.placement)!;
  const board = createBoardView(state.game.board);
  board.update(state);
  const halves = board.view.children[1].children;
  expect(halves.map(h => [h.x, h.y])).toEqual(expected.map(f => { const p = hexCenter(f.hex, size); return [p.x, p.y]; }));
  expect(halves.map(h => h.children.filter(x => x.label === 'chime-key').length)).toEqual([0, 0, 1]);
  expect(createBoardView(idle.game.board).view.children[1].children).toHaveLength(0);
});

it('keeps two-hex ghosts at two halves', () => {
  const state = aim(duo, 1, -1), board = createBoardView(state.game.board);
  board.update(state);
  expect(board.view.children[1].children).toHaveLength(2);
});

it('describes and explains the third half', () => {
  const state = aim(tri, 1, -1);
  expect(footprintDescription(state)).toMatch(/Second tile, pond, row.*Third tile, moonflower with wind chime, /);
  expect(footprintDescription(aim(duo, 1, -1))).toMatch(/Second half, pond/);
  const off = ghost(aim(tri, 2, 0))!;
  expect(placementFit(state.game.board, { ...off, legal: false })).toMatch(/all three tiles must stay on the island/);
  // Two-half wording is unchanged.
  expect(placementFit(state.game.board, { placement: { ...off.placement, pod: duo, anchor: { q: 3, r: 0 } }, legal: false })).toMatch(/both halves must stay/);
});

it('settles two or three distinct hexes and rejects other counts', () => {
  const board = createBoardView(idle.game.board);
  const h = idle.game.board.island.hexes;
  const planted = [...idle.game.board.cells.keys()].map(k => { const [q, r] = k.split(',').map(Number); return { q, r }; });
  expect(planted.length).toBeGreaterThanOrEqual(1);
  expect(() => board.settle([h[0]])).toThrow(/two distinct/);
  expect(() => board.settle([h[0], h[0]])).toThrow(/two distinct/);
  expect(() => board.settle([h[0], h[1], h[1]])).toThrow(/three distinct/);
});
