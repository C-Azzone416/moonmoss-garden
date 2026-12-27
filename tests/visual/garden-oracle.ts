import { generateGarden, type GardenSize } from '../../src/content/certified-garden';
import { eveningController, focusFootprint, ghost, moveFootprint, place, rotate, select, type EveningController } from '../../src/game/evening-controller';
import { dawnScore, endEvening, eveningHomes, legalPlacements, newGame, plantEvening } from '../../src/rules';
import { noPodFits } from '../../src/rules/pods';
import type { GardenMove } from './garden-route';

export const start = (size: GardenSize, seed: number) => newGame(generateGarden(size, seed).island, seed);
export function replaySteps(size: GardenSize, seed: number, steps: readonly GardenMove[]) {
  let game = start(size, seed);
  const nights = steps.map(step => {
    const before = game;
    let planted = game;
    if (step.slot === null) {
      if (!noPodFits(game.board, game.drift.pods)) throw new Error('Expected a real no-fit night');
    } else {
      const pod = game.drift.pods[step.slot];
      planted = plantEvening(game, step.slot, { pod, anchor: step.anchor!, direction: step.direction! });
    }
    const homes = eveningHomes(planted).map(h => h.at);
    if (step.home && !homes.some(h => h.q === step.home!.q && h.r === step.home!.r)) throw new Error('Home is not eligible');
    game = endEvening(planted, step.home);
    return { before, planted, homes };
  });
  return { steps, nights, final: game, score: dawnScore(game) };
}
export function routeFor(size: GardenSize, seed: number) {
  return replaySteps(size, seed, generateGarden(size, seed).route);
}
/** Deliberately poor, legal play exercises floats and real exhaustion without altering the app. */
export function sparseRoute(size: GardenSize, seed: number) {
  let game = start(size, seed);
  const steps: GardenMove[] = [];
  while (game.phase === 'evening') {
    let step: GardenMove = { slot: null };
    if (!noPodFits(game.board, game.drift.pods)) {
      const choices = game.drift.pods.flatMap((pod, slot) => legalPlacements(game.board, pod).map(p => {
        const planted = plantEvening(game, slot, p), homes = eveningHomes(planted);
        return { step: { slot, anchor: p.anchor, direction: p.direction, home: homes[0]?.at }, planted, homes };
      }));
      choices.sort((a, b) => a.homes.length - b.homes.length);
      step = choices[0].step;
    } else step = { slot: null, home: eveningHomes(game)[0]?.at };
    steps.push(step);
    const planted = step.slot === null ? game : plantEvening(game, step.slot, { pod: game.drift.pods[step.slot], anchor: step.anchor!, direction: step.direction! });
    game = endEvening(planted, step.home);
  }
  return replaySteps(size, seed, steps);
}

export interface KeyPlan { readonly slot: number; readonly keys: readonly string[]; readonly homes: readonly import('../../src/rules').Hex[] }
/**
 * A bounded, native key route for the opening night, found by replaying the pure controller the real keys drive:
 * Enter on card `slot` (select + focus the footprint), then arrows / R, ending on a legal aim. `want` picks a plant
 * that leaves eligible homes or none (the visitor floats). The browser then presses exactly these keys.
 */
export function keyPlan(size: GardenSize, seed: number, want: 'homes' | 'float'): KeyPlan | null {
  const game = start(size, seed), sig = (s: EveningController) => `${s.selection!.slot}|${s.selection!.anchor ? `${s.selection!.anchor.q},${s.selection!.anchor.r}` : ''}|${s.selection!.direction}`;
  for (let slot = 0; slot < game.drift.pods.length; slot++) {
    const first = focusFootprint(select(eveningController(game), slot));
    const seen = new Set([sig(first)]);
    let frontier: { s: EveningController; keys: string[] }[] = [{ s: first, keys: [] }];
    for (let depth = 0; depth <= 14 && frontier.length; depth++) {
      const next: typeof frontier = [];
      for (const { s, keys } of frontier) {
        if (ghost(s)?.legal) {
          const homes = eveningHomes(place(s).game).map(h => h.at);
          if ((want === 'homes') === homes.length > 0) return { slot, keys, homes };
        }
        for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'r']) {
          const moved = key === 'r' ? rotate(s) : moveFootprint(s, key);
          if (!seen.has(sig(moved))) { seen.add(sig(moved)); next.push({ s: moved, keys: [...keys, key] }); }
        }
      }
      frontier = next;
    }
  }
  return null;
}
