import { QUIET_HOLLOW_V7_DEALS } from '../../src/content/quiet-hollow-v7';
import { eveningController, focusFootprint, ghost, moveFootprint, place, rotate, select, type EveningController } from '../../src/game/evening-controller';
import { fillReadout } from '../../src/game/fill-progress';
import { MOST_HEARTS_HEADING, FLOAT_HEADING } from './v7-copy';
import { allHearts, preview, dawnScore, endEvening, eveningHomes, legalPlacements, newGame, plantEvening, type DawnScore, type GameState, type Hex } from '../../src/rules';
import { noPodFits } from '../../src/rules/pods';
import { V7_CERTIFICATES } from '../data/quiet-hollow-v7-certificates';
import type { V7Step } from './v7-route';

/**
 * Node-side oracle for the live v7 Quiet Hollow deals. It replays the REAL rules, so every expected
 * route, offer, home and score is derived, never hand-typed. It stands in for the authored certificates
 * (tests/data/quiet-hollow-v7-certificates.ts) until they land; swap `routeFor` to read them and the specs
 * keep working unchanged, now pinned to the certified score.
 */
export type DealId = (typeof QUIET_HOLLOW_V7_DEALS)[number]['id'];
export const deal = (id: DealId) => QUIET_HOLLOW_V7_DEALS.find(d => d.id === id)!;
export const start = (id: DealId): GameState => newGame(deal(id).island, deal(id).seed);

export interface DerivedRoute {
  readonly id: DealId;
  readonly steps: readonly V7Step[];
  /** The three offered pod ids at the start of each night, from the rules. */
  readonly offers: readonly (readonly string[])[];
  /** Per night: the rules state before planting, and after planting (what the picker is asked about). */
  readonly nights: readonly { readonly before: GameState; readonly planted: GameState; readonly homes: readonly Hex[] }[];
  readonly final: GameState;
  readonly score: DawnScore;
  /** Planted-hex readout the HUD and Dawn dialog must show. */
  readonly fill: string | null;
}

const hearts = (g: GameState) => [...allHearts(g.board, g.residents).values()].reduce((a, b) => a + b, 0);

/** Replay exact steps through the real rules, recording each night's offers, before/planted states and eligible homes. */
export function replaySteps(id: DealId, steps: readonly V7Step[]): DerivedRoute {
  let g = start(id);
  const offers: string[][] = [], nights: DerivedRoute['nights'][number][] = [];
  for (const step of steps) {
    offers.push(g.drift.pods.map(p => p.id));
    let planted = g;
    if (step.take === null) {
      if (!noPodFits(g.board, g.drift.pods)) throw new Error(`${id}: ${g.night} is not a no-fit night`);
    } else {
      const slot = g.drift.pods.findIndex(p => p.id === step.take);
      if (slot < 0) throw new Error(`${id} night ${g.night}: ${step.take} is not offered`);
      planted = plantEvening(g, slot, { pod: g.drift.pods[slot], anchor: step.anchor!, direction: step.direction! });
    }
    const homes = eveningHomes(planted).map(h => h.at);
    nights.push({ before: g, planted, homes });
    g = endEvening(planted, step.home);
  }
  return { id, steps, offers, nights, final: g, score: dawnScore(g), fill: fillReadout(g) };
}

export type RouteKind = 'best' | 'competing' | 'noFit';
const certified = (id: DealId, kind: RouteKind): readonly V7Step[] => {
  const route = V7_CERTIFICATES.find(c => c.id === id)!.routes[kind];
  if (!route) throw new Error(`${id} has no certified ${kind} route`);
  return route.steps; // the certificate's strict Placed | NoFit union is assignable to the helper's Step
};
export const hasRoute = (id: DealId, kind: RouteKind) => !!V7_CERTIFICATES.find(c => c.id === id)!.routes[kind];

/**
 * A certified route (default 'best', or 'competing' / 'noFit'), replayed through the live rules. `firstNight: 'float'`
 * instead derives a deterministic greedy route whose Night 1 plants where no home is eligible, so the visitor floats:
 * a distinct proof that is not a certificate.
 */
export function routeFor(id: DealId, opts: { route?: RouteKind; firstNight?: 'best' | 'float' } = {}): DerivedRoute {
  if (opts.firstNight !== 'float') return replaySteps(id, certified(id, opts.route ?? 'best'));
  let g = start(id);
  const steps: V7Step[] = [];
  while (g.phase === 'evening') {
    if (noPodFits(g.board, g.drift.pods)) {
      const home = eveningHomes(g)[0]?.at;
      steps.push({ take: null, ...(home ? { home } : {}) });
      g = endEvening(g, home);
      continue;
    }
    let best: { score: number; step: V7Step; next: GameState } | undefined;
    for (const [index, pod] of g.drift.pods.entries()) for (const placement of legalPlacements(g.board, pod)) {
      const homes = eveningHomes(plantEvening(g, index, placement));
      if (g.night === 1 && homes.length) continue;
      const home: Hex | undefined = homes[0]?.at;
      const next = endEvening(plantEvening(g, index, placement), home);
      const score = hearts(next) * 100 + next.board.cells.size;
      if (!best || score > best.score) best = { score, next, step: { take: pod.id, anchor: placement.anchor, direction: placement.direction, ...(home ? { home } : {}) } };
    }
    if (!best) throw new Error(`no float route for ${id} on night ${g.night}`);
    steps.push(best.step); g = best.next;
  }
  return replaySteps(id, steps);
}

const heartsWord = (n: number) => `${n} heart${n === 1 ? '' : 's'}`;
/** The Dawn sentence the HUD and dialog show, from the rules' score. */
export const scoreSentence = (s: DawnScore) =>
  `Score ${s.total} = ${heartsWord(s.hearts)} + ${s.quilt} for your biggest moss patch${s.fullMoon ? ` + ${s.fullMoon} Full Moon bonus` : ''}.`;

export interface KeyPlan { readonly slot: number; readonly keys: readonly string[]; readonly homes: readonly Hex[] }
/**
 * A bounded, native key route for the opening night, found by replaying the pure controller the real keys drive:
 * Enter on card `slot` (select + focus the footprint), then arrows / R, ending on a legal aim. `want` picks a plant
 * that leaves eligible homes or none (the visitor floats). The browser then presses exactly these keys.
 */
export function keyPlan(id: DealId, want: 'homes' | 'float'): KeyPlan | null {
  const game = start(id), sig = (s: EveningController) => `${s.selection!.slot}|${s.selection!.anchor ? `${s.selection!.anchor.q},${s.selection!.anchor.r}` : ''}|${s.selection!.direction}`;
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

/** The panel heading the rules call for when this exact step is aimed: settled previews use the most-hearts home, floats say plainly. */
export function previewHeading(before: GameState, step: V7Step): string {
  const pod = before.drift.pods.find(p => p.id === step.take)!;
  const { visitor } = preview(before, before.drift.pods.indexOf(pod), { pod, anchor: step.anchor!, direction: step.direction! });
  return visitor.status === 'settled' ? MOST_HEARTS_HEADING : FLOAT_HEADING;
}
