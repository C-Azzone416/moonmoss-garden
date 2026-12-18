import { describe, expect, it } from 'vitest';
import { eveningFixture } from '../../src/game/evening-fixture';
import { select, type EveningController } from '../../src/game/evening-controller';
import { chooseIntro, firstRunHint } from '../../src/game/first-run-shell';

const asChoose = (state: EveningController, minimumFilled?: number): EveningController => ({ ...state,
  game: { ...state.game, island: { ...state.game.island, settlement: 'choose' as const,
    shape: { ...state.game.island.shape, ...(minimumFilled ? { minimumFilled } : {}) } } } });

describe('choose-island first-run hints', () => {
  it('explains pair/trio, touching, choosing home after planting and the fill goal once', () => {
    const hint = firstRunHint(asChoose(eveningFixture('initial', 40), 13))!;
    expect(hint).toMatch(/pair or trio/);
    expect(hint).toMatch(/touches your garden/);
    expect(hint).toMatch(/choose tonight's home/);
    expect(hint).toMatch(/fill 13 of \d+ hexes/);
    expect(hint.match(/home/g)).toHaveLength(1);
    expect(chooseIntro(asChoose(eveningFixture('initial', 40)).game)).not.toMatch(/fill/);
  });
  it('does not repeat the Nightfall instruction the home picker owns', () => {
    const planted = firstRunHint(asChoose(eveningFixture('placed', 40)))!;
    expect(planted).toBe('Undo to try again.');
    const aiming = firstRunHint(asChoose(select(eveningFixture('initial', 40), 0)))!;
    expect(aiming).toMatch(/^Cover 2 empty dashed spots/);
    expect(aiming).not.toMatch(/Nightfall/);
  });
  it('keeps classic hints unchanged', () => {
    expect(firstRunHint(eveningFixture('placed', 40))).toBe('Press Nightfall to see who settles, or Undo to try again.');
    expect(firstRunHint(eveningFixture('initial', 40))).toBe('First: choose a pod below.');
  });
});
