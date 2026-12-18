import { describe, expect, it } from 'vitest';
import { FIRST_PLAYABLE_ISLAND } from '../../src/content/first-playable';
import { dawnSummary } from '../../src/game/dawn-dialog';
import { fillReadout } from '../../src/game/fill-progress';
import { dawnTip as tip } from '../../src/game/game-hud';
const fillTip = (state: GameState) => { const t = tip(state); return /planted/.test(t) && /reach the next star/.test(t) ? t : null; };
import { dawnScore, playGarden } from '../../src/rules/dawn';
import { legalPlacements } from '../../src/rules/pods';
import type { GameState } from '../../src/rules/game';

const played = playGarden(FIRST_PLAYABLE_ISLAND, 1, state => {
  for (const [driftIndex, pod] of state.drift.pods.entries()) {
    const placement = legalPlacements(state.board, pod)[0];
    if (placement) return { driftIndex, placement };
  }
  return 'skip';
}).state;
const withShape = (stars: readonly [number, number, number], minimumFilled?: number): GameState =>
  ({ ...played, island: { ...played.island, shape: { ...played.island.shape, stars, ...(minimumFilled === undefined ? {} : { minimumFilled }) } } });

describe('Dawn fill readout', () => {
  it('stays silent on islands without a fill target', () => {
    expect(fillReadout(played)).toBeNull();
    expect(fillTip(played)).toBeNull();
    expect(dawnSummary(played).lines.join(' ')).not.toMatch(/Planted \d+ of/);
  });

  it('reports planted hexes against the authored threshold', () => {
    const filled = played.board.cells.size;
    const state = withShape([0, 0, 0], filled + 2);
    expect(fillReadout(state)).toBe(`Planted ${filled} of ${state.island.shape.hexes.length} hexes; the third star needs ${filled + 2}.`);
    expect(dawnSummary(state).lines).toContain(fillReadout(state));
  });

  it('is honest when points reach the star but fill is short', () => {
    const filled = played.board.cells.size;
    const state = withShape([0, 0, 0], filled + 2);
    expect(dawnScore(state).stars).toBe(2);
    expect(fillTip(state)).toBe(`Tip: your points reach the next star, but 2 more hexes must be planted (${filled} of ${filled + 2}).`);
    const lines = dawnSummary(state).lines;
    expect(lines.at(-1)).toBe(fillTip(state));
    expect(lines.join(' ')).not.toMatch(/0 more points/);
    expect(fillTip(withShape([0, 0, 0], filled))).toBeNull();
  });
});
