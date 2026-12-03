import { Container, Graphics, Text } from 'pixi.js';
import { CRITTERS, type Critter, type CritterKind } from '../rules/critters';
import { BOARD_HEX_SIZE } from './critter-presentation';
import { hexCenter } from './geometry';
import type { MotionFrame } from './nightfall-motion';
import { PALETTE } from './palette';

const styles: Record<CritterKind, { initial: string; color: number }> = {
  'roly-poly': { initial: 'R', color: 0xe8c47f }, axolotl: { initial: 'A', color: 0xf0a8b7 },
  'goat-kid': { initial: 'G', color: 0xeee0c8 }, tortoise: { initial: 'T', color: 0x8eba91 },
};

function badge(hearts: number) {
  const view = new Container();
  const paper = new Graphics().roundRect(-17, 12, 34, 17, 8).fill(PALETTE.cream).stroke({ color: PALETTE.ink, width: 1.5 });
  const score = new Text({ text: `♥ ${hearts}`, style: { fontFamily: 'Arial', fontSize: 12, fontWeight: 'bold', fill: PALETTE.ink } });
  score.anchor.set(0.5); score.position.set(0, 20.5);
  view.addChild(paper, score);
  return view;
}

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
      const style = styles[visitor.kind];
      const token = new Container();
      const start = hexCenter(plan.visitor.path[0], BOARD_HEX_SIZE);
      const end = plan.visitor.status === 'settled' ? hexCenter(plan.visitor.path[1], BOARD_HEX_SIZE) : start;
      token.position.set(start.x + (end.x - start.x) * p, start.y + (end.y - start.y) * p - (plan.visitor.status === 'settled' ? (p === 1 ? 0 : 18 * Math.sin(Math.PI * p)) : 30 * p));
      token.alpha = plan.visitor.status === 'floated' ? 1 - p : 1;
      const disc = new Graphics().circle(0, -3, 19).fill(style.color).stroke({ color: PALETTE.ink, width: 2 });
      const label = new Text({ text: style.initial, style: { fontFamily: 'Arial', fontSize: 19, fontWeight: 'bold', fill: PALETTE.ink } });
      label.anchor.set(0.5); label.position.set(0, -4);
      token.addChild(disc, label);
      if (plan.visitor.status === 'settled') token.addChild(badge(plan.visitor.hearts));
      view.addChild(token);
      if (p >= 0.5) for (const change of plan.residents) {
        const resident = residents.get(change.id);
        if (!resident) continue;
        const marker = badge(change.after);
        marker.position.copyFrom(hexCenter(resident.hex, BOARD_HEX_SIZE));
        // Scale around the badge center so its paper continues to cover the old score.
        const pop = p === 1 ? 1 : 1 + 0.15 * Math.sin(Math.PI * (p - 0.5) * 2);
        marker.pivot.set(0, 20.5); marker.position.y += 20.5; marker.scale.set(pop);
        view.addChild(marker);
      }
      return { message: plan.visitor.status === 'floated' ? `${CRITTERS[visitor.kind].nickname} found nowhere it liked` : undefined };
    },
    destroy() { if (destroyed) return; clear(); destroyed = true; view.destroy({ children: true }); },
  };
}
