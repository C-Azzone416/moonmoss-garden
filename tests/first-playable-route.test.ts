import { describe, expect, it } from 'vitest';
import { FIRST_PLAYABLE_ISLAND as island, FIRST_PLAYABLE_SEED as seed } from '../src/content/first-playable';
import { arrivalReason } from '../src/game/heart-reasons';
import { allHearts, dawnScore, endEvening, largestPatchSize, legalPlacements, newGame, placePod, plantEvening, preview, type GameState } from '../src/rules';

/**
 * Level 1 content proof (seed 3, radius 2, stars [2, 4, 6]). An exhaustive oracle outside this
 * suite enumerated all 1,910,304 complete sequences: the exact maximum is 9 and 102,768 reach
 * the 3-star threshold of 6. These tests pin the certified best route and show that a player who
 * only follows what the running game shows (visitor wishes, the critter key and the hover preview)
 * reaches 3 stars.
 */
const MAX_SCORE = 9;
const THREE_STARS = 6;
const ROUTE = [
  { offers: ['still-water', 'pond-bank', 'moss-bank'], take: 'moss-bank', anchor: { q: 0, r: -2 }, direction: 5, visitor: 'pip', hearts: 1 },
  { offers: ['still-water', 'pond-bank', 'chiming-flowers'], take: 'still-water', anchor: { q: 1, r: -2 }, direction: 0, visitor: 'mira', hearts: 1 },
  { offers: ['pond-bank', 'chiming-flowers', 'flower-bank'], take: 'chiming-flowers', anchor: { q: -1, r: -1 }, direction: 4, visitor: 'clover', hearts: 1 },
] as const;

/** Lexicographic comparison: the first differing entry decides. */
const isBetter = (a: number[], b: number[]) => { const i = a.findIndex((v, j) => v !== b[j]); return i >= 0 && a[i] > b[i]; };

describe('first playable level 1 route', () => {
  it('uses the calibrated content: radius 2, seed 3, stars 2/4/6 with 6 below the certified max 9', () => {
    expect(island.shape.hexes).toHaveLength(19);
    expect(seed).toBe(3);
    expect(island.shape.stars).toEqual([2, 4, THREE_STARS]);
    expect(THREE_STARS).toBeLessThanOrEqual(MAX_SCORE);
  });

  it('replays the certified best route by pod id: every visitor gets a heart, Full Moon, 9 points and 3 stars', () => {
    let state = newGame(island, seed);
    for (const step of ROUTE) {
      expect(state.drift.pods.map(p => p.id)).toEqual(step.offers);
      const slot = state.drift.pods.findIndex(p => p.id === step.take);
      const planted = plantEvening(state, slot, { pod: state.drift.pods[slot], anchor: step.anchor, direction: step.direction });
      state = endEvening(planted);
      expect(allHearts(state.board, state.residents).get(step.visitor)).toBe(step.hearts);
      // The after-Nightfall copy explains the real heart count.
      expect(arrivalReason(planted, state).reason).toMatch(new RegExp(`settled with ${step.hearts} heart because`));
    }
    expect(state.phase).toBe('dawn');
    expect(dawnScore(state)).toEqual({ hearts: 3, quilt: 2, fullMoon: 4, total: MAX_SCORE, stars: 3 });
  });

  it('reaches 3 stars by following only what the game shows: the preview, visitor wishes and key', () => {
    // Each night: prefer a spot where tonight's visitor settles with a heart (the key says every
    // visitor needs one for Full Moon), then the most garden hearts, then the biggest moss patch —
    // exactly the three lines the hover preview shows. Ties keep the first offer and placement.
    let state: GameState = newGame(island, seed);
    while (state.phase === 'evening') {
      let best: { slot: number; placement: ReturnType<typeof legalPlacements>[number]; value: number[] } | null = null;
      state.drift.pods.forEach((pod, slot) => {
        for (const placement of legalPlacements(state.board, pod)) {
          const shown = preview(state, slot, placement);
          const value = [shown.visitor.hearts > 0 ? 1 : 0, shown.total.after, largestPatchSize(placePod(state.board, placement), 'moss')];
          if (!best || isBetter(value, best.value)) best = { slot, placement, value };
        }
      });
      state = endEvening(plantEvening(state, best!.slot, best!.placement));
    }
    const score = dawnScore(state);
    expect(score.fullMoon).toBe(4);
    expect(score.total).toBeGreaterThanOrEqual(THREE_STARS);
    expect(score.stars).toBe(3);
  });

  it('only offers a Nightfall "would have helped" tip when an offered pod could have done better', () => {
    // Night 1 with a pond pod: Pip floats although moss-bank was on offer.
    const start = newGame(island, seed);
    const slot = start.drift.pods.findIndex(p => p.id === 'still-water');
    const planted = plantEvening(start, slot, legalPlacements(start.board, start.drift.pods[slot])[0]);
    const report = arrivalReason(planted, endEvening(planted));
    expect(report.reason).toBe('Pip floated away: there was no open Moss hex to live on.');
    expect(report.tip).toBe('Would have helped: an open Moss hex for Pip to live on.');
    // Route night 1: Pip has 1 heart, and no offered pod can make a moss patch bigger than 2 tonight.
    const route = plantEvening(start, 2, { pod: start.drift.pods[2], anchor: ROUTE[0].anchor, direction: ROUTE[0].direction });
    expect(arrivalReason(route, endEvening(route))).toEqual({
      hearts: 1,
      reason: 'Pip settled with 1 heart because its moss patch is 2 hexes.',
      tip: 'No pod on offer that night could give Pip more hearts.',
    });
  });
});
