import { describe, expect, it } from 'vitest';
import { eveningFixture } from '../../src/game/evening-fixture';
import { select, type EveningController } from '../../src/game/evening-controller';
import { firstRunHint } from '../../src/game/first-run-shell';

const asChoose = (state: EveningController, minimumFilled?: number): EveningController => ({ ...state,
  game: { ...state.game, island: { ...state.game.island, settlement: 'choose' as const,
    shape: { ...state.game.island.shape, ...(minimumFilled ? { minimumFilled } : {}) } } } });

describe('choose-island first-run hints', () => {
  it('explains adjacency and the home choice without repeating the HUD fill goal', () => {
    const hint = firstRunHint(asChoose(eveningFixture('initial', 40), 13))!;
    expect(hint).toBe('Plant a pair or trio next to the garden, then choose a home.');
    expect(hint).not.toMatch(/fill/);
  });
  it('leaves no-fit guidance to the home picker', () => {
    const initial = asChoose(eveningFixture('initial', 40));
    const full = { ...initial, game: { ...initial.game, board: { ...initial.game.board,
      cells: new Map(initial.game.board.island.hexes.map(h => [`${h.q},${h.r}`, { terrain: 'moss' as const, chime: false }])) } } };
    expect(firstRunHint(full)).toBeNull();
  });
  it('does not repeat the Nightfall instruction the home picker owns', () => {
    const planted = firstRunHint(asChoose(eveningFixture('placed', 40)))!;
    expect(planted).toBe('Undo to try again.');
    const aiming = firstRunHint(asChoose(select(eveningFixture('initial', 40), 0)))!;
    expect(aiming).toBe('Cover 2 empty spots. At least one must touch your garden.');
    expect(aiming).not.toMatch(/Nightfall/);
  });
  it('keeps classic hints unchanged', () => {
    expect(firstRunHint(eveningFixture('placed', 40))).toBe('Press Nightfall to see who settles, or Undo to try again.');
    expect(firstRunHint(eveningFixture('initial', 40))).toBe('First: choose a pod below.');
  });
});
