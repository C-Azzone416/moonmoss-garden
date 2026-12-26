import { expect, it } from 'vitest';
import { createBoardView, CHIME_KEY } from '../../src/game/board-view';
import { BOARD_HEX_SIZE as size } from '../../src/game/critter-presentation';
import { eveningController, ghost, place, rotate, select, snap, undoPlacement, type EveningController } from '../../src/game/evening-controller';
import { hexCenter } from '../../src/game/geometry';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../../src/content/first-playable';
import { endEvening, newGame } from '../../src/rules/game';
import { neighbour } from '../../src/rules/hex';
import { legalPlacements, type Pod } from '../../src/rules/pods';
import { HISTORICAL_QUIET_HOLLOW_ISLAND } from '../data/historical-quiet-hollow';
import { footprintDescription } from '../../src/game/placement-fit';

const idle = eveningController(newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED));
const pod = (...chimes: [boolean, boolean]): Pod => ({ id: 'probe', halves: [{ terrain: 'moonflower', chime: chimes[0] }, { terrain: 'moonflower', chime: chimes[1] }] });
const aim = (p: Pod, q: number, r: number, turns = 0): EveningController => {
  let s = select(idle, 0);
  s = { ...s, selection: { ...s.selection!, pod: p } };
  for (let i = 0; i < turns; i++) s = rotate(s);
  return snap(s, hexCenter({ q, r }, size), size);
};
const keys = (half: { children: { label?: string }[] }) => half.children.filter(c => c.label === 'chime-key');
// Tutorial board: (1,-1) touches the mooring (0,0) with a wild second hex at d0/d1/d2; (0,1) at d2 would cover the mooring.
const LEGAL = [[1, -1, 0, 2, -1], [1, -1, 1, 2, -2], [1, -1, 2, 1, -2]] as const;
const INVALID = [[0, 1, 2, 0, 0]] as const;

it('draws one gold key on exactly the flagged ghost half for legal and invalid placements', () => {
  expect(LEGAL.length).toBeGreaterThan(0); expect(INVALID.length).toBeGreaterThan(0);
  for (const [cases, legal] of [[LEGAL, true], [INVALID, false]] as const) for (const [q, r, turns, sq, sr] of cases) for (const flags of [[true, false], [false, true]] as const) {
    const state = aim(pod(flags[0], flags[1]), q, r, turns), c = ghost(state)!;
    expect(c.legal).toBe(legal);
    expect(neighbour(c.placement.anchor, c.placement.direction)).toEqual({ q: sq, r: sr });
    const board = createBoardView(state.game.board);
    board.update(state);
    const [a, b] = [c.placement.anchor, { q: sq, r: sr }].map(h => hexCenter(h, size));
    const overlay = board.view.children[1].children;
    expect(overlay.map(h => [h.x, h.y])).toEqual([[a.x, a.y], [b.x, b.y]]);
    expect(overlay.map(h => keys(h).length)).toEqual(flags.map(f => (f ? 1 : 0)));
  }
});

it('draws one key per flagged half, none for plain pods, and clears the old overlay when the anchor moves', () => {
  const board = createBoardView(idle.game.board);
  board.update(aim(pod(false, true), 1, -1, 0));
  const old = board.view.children[1].children.flatMap(h => [h, ...h.children]);
  board.update(aim(pod(false, true), 1, -1, 1));
  expect(old.every(item => item.destroyed)).toBe(true);
  let overlay = board.view.children[1].children;
  expect(overlay.map(h => keys(h).length)).toEqual([0, 1]);
  board.update(aim(pod(true, true), 1, -1, 2));
  overlay = board.view.children[1].children; expect(overlay.map(h => keys(h).length)).toEqual([1, 1]);
  board.update(aim(pod(false, false), 1, -1, 1));
  expect(board.view.children[1].children.every(h => keys(h).length === 0)).toBe(true);
  board.update(select(idle, 0));
  expect(board.view.children[1].children).toHaveLength(0);
});

it('keeps the key clear of the invalid cross diagonals and the terrain marks', () => {
  const { x, y, r: radius } = CHIME_KEY, r = radius + 0.75;
  expect(Math.abs(x + y) / Math.SQRT2).toBeGreaterThan(r); expect(Math.abs(x - y) / Math.SQRT2).toBeGreaterThan(r);
  for (const [px, py] of [[11, -3], [-11, -3], [11, 5], [10, 0], [7, 0], [0, -9]]) expect(Math.hypot(x - px, y - py)).toBeGreaterThan(r + 0.75);
  expect(Math.hypot(x, y)).toBeLessThan(size * 0.86 - r);
});

it('tracks either chime through six rotations, planting, Undo and a resident on the same cell', () => {
  // A single chime-bearing pond guarantees Nib settles on the marked half.
  const pond = { terrain: 'pond', chime: true } as const;
  const flower = { terrain: 'moonflower', chime: false } as const;
  for (const side of [0, 1]) {
    const pods = HISTORICAL_QUIET_HOLLOW_ISLAND.pods.map(({ id }): Pod => ({ id, halves: side ? [flower, pond] : [pond, flower] }));
    const game = newGame({ ...HISTORICAL_QUIET_HOLLOW_ISLAND, pods }, 3);
    const board = createBoardView(game.board);
    const chimes = () => board.view.getChildrenByLabel('chime-key', true);
    let selected = select(eveningController(game), 0);
    for (let direction = 0; direction < 6; direction++, selected = rotate(selected)) {
      const { anchor } = legalPlacements(game.board, game.drift.pods[0]).find(p => p.direction === direction)!;
      const at = side ? neighbour(anchor, direction) : anchor;
      const center = hexCenter(at, size);
      const aimed = snap(selected, hexCenter(anchor, size), size);
      expect(footprintDescription(aimed)).toContain(`${side ? 'Second' : 'First'} half, pond with wind chime`);
      const planted = place(aimed);
      for (const state of [aimed, planted]) {
        board.update(state);
        expect(chimes()).toHaveLength(1);
        expect(chimes()[0].parent?.position).toMatchObject(center);
        expect(chimes()[0].height).toBeGreaterThan(30); // hanger and pipes extend past the disk
      }
      board.update(undoPlacement(planted));
      expect(chimes()).toHaveLength(0);
      const after = endEvening(planted.game);
      expect(after.residents[0].hex).toEqual(at);
      board.update(eveningController(after));
      const content = board.view.children[0];
      expect(chimes()).toHaveLength(1);
      expect(content.children.indexOf(chimes()[0])).toBeGreaterThan(content.children.findIndex(c => c.label === 'critter:axolotl'));
      expect(chimes()[0].x - center.x).toBeCloseTo(25);
      expect(chimes()[0].y - center.y).toBeCloseTo(CHIME_KEY.y);
    }
    board.view.destroy({ children: true });
  }
});

it('draws invalid ghosts with an opaque dark X and pale halo above the terrain mark; legal ghosts have none', () => {
  const board = createBoardView(idle.game.board);
  board.update(aim(pod(true, false), 0, 1, 2));
  const halves = board.view.children[1].children as unknown as { children: { label?: string }[] }[];
  expect(ghost(aim(pod(true, false), 0, 1, 2))!.legal).toBe(false);
  for (const half of halves) {
    const marks = half.children.filter(c => c.label === 'invalid-mark');
    expect(marks).toHaveLength(1);
    expect(half.children.indexOf(marks[0])).toBe(half.children.length - (keys(half).length ? 2 : 1)); // above shape and terrain mark, chime key stays on top
    const g = marks[0] as unknown as { context: { instructions: { data: { style?: { color: number; alpha?: number; width: number } } }[] } };
    const strokes = g.context.instructions.map(i => i.data.style).filter(Boolean);
    expect(strokes.map(s => [s!.color, s!.alpha ?? 1])).toEqual([[0xfffdf8, 1], [0x2e2a40, 1]]);
    expect(strokes[1]!.width).toBeGreaterThanOrEqual(3);
    expect(strokes[0]!.width).toBeGreaterThan(strokes[1]!.width);
    expect(strokes[0]!.width - strokes[1]!.width).toBeLessThanOrEqual(4); // narrow halo
  }
  board.update(aim(pod(false, false), 1, -1, 0));
  expect(board.view.children[1].children.every(h => (h as unknown as { children: { label?: string }[] }).children.every(c => c.label !== 'invalid-mark'))).toBe(true);
});
