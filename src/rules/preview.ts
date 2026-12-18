import { allHearts } from './critters';
import { dawnScore, type DawnScore } from './dawn';
import { endEvening, eveningHomes, plant, type GameState } from './game';
import { type Hex } from './hex';
import { type Placement } from './pods';
import { type Spot } from './settling';

export type PreviewVisitor =
  | { readonly status: 'settled'; readonly at: Hex; readonly hearts: number }
  | { readonly status: 'floated'; readonly hearts: 0 };
export interface Preview {
  readonly visitor: PreviewVisitor;
  readonly residents: readonly { readonly id: string; readonly before: number; readonly after: number }[];
  /** Live hearts only. At the end of the garden, dawn also includes moss and Full Moon. */
  readonly total: { readonly before: number; readonly after: number };
  readonly dawn?: DawnScore;
  /** Choose-mode only: every eligible home for tonight's visitor after this placement, best first. */
  readonly homes?: readonly Spot[];
}

/** Predict the coming Nightfall. Only a move that reaches Dawn has a final score. */
export function preview(state: GameState, driftIndex: number, placement: Placement, home?: Hex): Preview {
  // Invariant: validation and all nightfall decisions are exactly those of the real transition.
  const planted = plant(state, driftIndex, placement);
  const before = allHearts(state.board, state.residents);
  const choose = state.island.settlement === 'choose';
  // Choose mode with no home picked yet: show the best home tentatively, and list all of them.
  const homes = choose ? eveningHomes(planted) : undefined;
  const result = endEvening(planted, choose ? home ?? homes![0]?.at : undefined);
  const after = allHearts(result.board, result.residents);
  const arriving = result.residents.find(c => c.id === state.island.visitors[state.night - 1].id);
  const visitor: PreviewVisitor = arriving
    ? Object.freeze({ status: 'settled', at: Object.freeze({ ...arriving.hex }), hearts: after.get(arriving.id)! })
    : Object.freeze({ status: 'floated', hearts: 0 });
  const residents = state.residents.flatMap(c => {
    const old = before.get(c.id)!;
    const next = after.get(c.id)!;
    return old === next ? [] : [Object.freeze({ id: c.id, before: old, after: next })];
  });
  const sum = (values: ReadonlyMap<string, number>) => [...values.values()].reduce((a, b) => a + b, 0);
  return Object.freeze({ visitor, residents: Object.freeze(residents),
    ...(homes ? { homes: Object.freeze(homes) } : {}),
    ...(result.phase === 'dawn' ? { dawn: dawnScore(result) } : {}),
    total: Object.freeze({ before: sum(before), after: sum(after) }) });
}
