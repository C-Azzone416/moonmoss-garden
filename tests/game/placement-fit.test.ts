import { expect, it } from 'vitest';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../../src/content/first-playable';
import { newGame } from '../../src/rules/game';
import { eveningController, select, focusFootprint, ghost, moveFootprint, place, snap } from '../../src/game/evening-controller';
import { hexCenter } from '../../src/game/geometry';
import { placementFit } from '../../src/game/placement-fit';
import { isOnIsland } from '../../src/rules/board';

it('explains the same two-half candidate, including the blocked-centre regression', () => {
  const state = select(eveningController(newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED)), 0);
  const at = (q: number, r: number) => snap(state, hexCenter({ q, r }, 40), 40);
  expect(placementFit(state.game.board, null)).toBeUndefined();
  for (const [q, r, reason] of [[-1, 0, /planted or blocked/], [3, 0, /both halves.*island/], [0, -2, /touch the planted garden/]] as const) {
    const invalid = at(q, r), candidate = ghost(invalid)!;
    expect(candidate.legal).toBe(false);
    expect(placementFit(state.game.board, candidate)).toMatch(reason);
    expect(place(invalid)).toBe(invalid);
  }
  const legal = ghost(at(-2, 0))!;
  expect(legal.legal).toBe(true);
  expect(placementFit(state.game.board, legal)).toMatch(/This pod fits/);
  // The presenter trusts candidate.legal even when called with a synthetic candidate.
  expect(placementFit(state.game.board, { ...ghost(at(-1, 0))!, legal: true })).toMatch(/This pod fits/);
});

it('starts a full footprint on focus and moves only across island anchors', () => {
  const state = select(eveningController(newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED)), 0);
  const focused = focusFootprint(state);
  expect(ghost(focused)).not.toBeNull();
  expect(focusFootprint(focused)).toBe(focused);
  const left = moveFootprint(snap(state, hexCenter({ q: -1, r: 0 }, 40), 40), 'ArrowLeft');
  expect(left.selection!.anchor).toEqual({ q: -2, r: 0 }); expect(ghost(left)?.legal).toBe(true);
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    let moved = focused;
    for (let i = 0; i < 12; i++) moved = moveFootprint(moved, key);
    expect(isOnIsland(moved.game.board, moved.selection!.anchor!)).toBe(true);
    expect(moveFootprint(moved, key)).toBe(moved);
  }
});
