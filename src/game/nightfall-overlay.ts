import { Container } from 'pixi.js';
import { CRITTERS, type Critter } from '../rules/critters';
import { critterToken, heartBadge } from './critter-token';
import { BOARD_HEX_SIZE } from './critter-presentation';
import { hexCenter } from './geometry';
import type { MotionFrame } from './nightfall-motion';

/** The caller inserts this board-local container above the board content. */
export function createNightfallOverlay(initialResidents: readonly Critter[]) {
  const residents = new Map(initialResidents.map(c => [c.id, { ...c, hex: { ...c.hex } }]));
  const view = new Container();
  let destroyed = false;
  function clear() { if (!destroyed) view.removeChildren().forEach(child => child.destroy({ children: true })); }
  return {
    view, clear,
    render({ plan, progress }: MotionFrame) {
      if (destroyed) return undefined;
      clear();
      const p = Math.max(0, Math.min(1, progress));
      const state = plan.finalState;
      const index = state.phase === 'dawn' ? state.night - 1 : state.night - 2;
      const visitor = state.island.visitors[index];
      const token = critterToken(visitor.kind);
      const start = hexCenter(plan.visitor.path[0], BOARD_HEX_SIZE);
      const end = plan.visitor.status === 'settled' ? hexCenter(plan.visitor.path[1], BOARD_HEX_SIZE) : start;
      token.position.set(start.x + (end.x - start.x) * p, start.y + (end.y - start.y) * p - (plan.visitor.status === 'settled' ? (p === 1 ? 0 : 18 * Math.sin(Math.PI * p)) : 30 * p));
      token.alpha = plan.visitor.status === 'floated' ? 1 - p : 1;
      if (plan.visitor.status === 'settled') token.addChild(heartBadge(plan.visitor.hearts));
      view.addChild(token);
      if (p >= 0.5) for (const change of plan.residents) {
        const resident = residents.get(change.id);
        if (!resident) continue;
        const marker = heartBadge(change.after);
        marker.position.copyFrom(hexCenter(resident.hex, BOARD_HEX_SIZE));
        // Scale around the badge center so its paper continues to cover the old score.
        const pop = p === 1 ? 1 : 1 + 0.15 * Math.sin(Math.PI * (p - 0.5) * 2);
        marker.pivot.set(0, 20.5); marker.position.y += 20.5; marker.scale.set(pop);
        view.addChild(marker);
      }
      return { message: plan.visitor.status === 'floated' ? `${(visitor.name ?? CRITTERS[visitor.kind].nickname)} found nowhere it liked` : undefined };
    },
    destroy() { if (destroyed) return; clear(); destroyed = true; view.destroy({ children: true }); },
  };
}
