import { allHearts } from '../rules/critters';
import { endEvening, type GameState } from '../rules/game';
import { type Hex } from '../rules/hex';

export interface NightfallPlan {
  readonly finalState: GameState;
  readonly visitor: { readonly status: 'settled'; readonly at: Hex; readonly hearts: number; readonly path: readonly Hex[] }
    | { readonly status: 'floated'; readonly hearts: 0; readonly path: readonly Hex[] };
  readonly residents: readonly { readonly id: string; readonly before: number; readonly after: number }[];
}

/**
 * All outcomes come from the rules transition; presentation owns only its small path.
 * `home` is the player's explicit choice (choose-settlement islands) and goes straight to the rules.
 */
export function planNightfall(state: GameState, home?: Hex): NightfallPlan {
  const finalState = endEvening(state, home);
  const before = allHearts(state.history[0]?.board ?? state.board, state.residents);
  const after = allHearts(finalState.board, finalState.residents);
  const arriving = finalState.residents.find(c => c.id === state.island.visitors[state.night - 1].id);
  const start = Object.freeze({ ...state.island.shape.mooring });
  const path = arriving ? Object.freeze([start, Object.freeze({ ...arriving.hex })]) : Object.freeze([start]);
  const visitor = arriving
    ? Object.freeze({ status: 'settled' as const, at: path[1], hearts: after.get(arriving.id)!, path })
    : Object.freeze({ status: 'floated' as const, hearts: 0 as const, path });
  const residents = Object.freeze(state.residents.flatMap(c => {
    const old = before.get(c.id)!;
    const next = after.get(c.id)!;
    return old === next ? [] : [Object.freeze({ id: c.id, before: old, after: next })];
  }));
  return Object.freeze({ finalState, visitor, residents });
}

/** Requests return a non-null handle which is passed back to cancel. */
export interface MotionClock<Handle extends number | object = number | object> {
  request(callback: (time: number) => void): Handle;
  cancel(handle: Handle): void;
  now(): number;
}
export interface MotionFrame { readonly plan: NightfallPlan; readonly progress: number }

/** Disposing or starting another run invalidates even callbacks already queued by the clock. */
export function createNightfallDriver<Handle extends number | object>(clock: MotionClock<Handle>, render: (frame: MotionFrame) => void) {
  let generation = 0;
  let pending: Handle | undefined;
  let disposed = false;
  let active: NightfallPlan | undefined;
  function cancel() {
    generation++;
    if (pending !== undefined) clock.cancel(pending);
    pending = undefined;
    active = undefined;
  }
  return {
    start(plan: NightfallPlan, immediate = false) {
      if (disposed) return;
      cancel();
      const run = generation;
      active = plan;
      if (immediate) { active = undefined; render({ plan, progress: 1 }); return; }
      const start = clock.now();
      render({ plan, progress: 0 });
      if (generation !== run || disposed) return;
      const tick = (time: number) => {
        if (generation !== run || disposed) return;
        pending = undefined;
        const progress = Math.max(0, Math.min(1, (time - start) / 1000));
        render({ plan, progress });
        if (progress < 1 && generation === run && !disposed) pending = clock.request(tick);
        else if (generation === run) active = undefined;
      };
      pending = clock.request(tick);
    },
    cancel,
    skip() {
      const plan = active;
      if (!plan || disposed) return;
      cancel();
      render({ plan, progress: 1 });
    },
    dispose() { cancel(); disposed = true; },
  };
}
