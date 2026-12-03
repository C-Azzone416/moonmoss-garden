import type { Application, Container } from 'pixi.js';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../content/first-playable';
import { allHearts, CRITTERS } from '../rules/critters';
import { dawnScore } from '../rules/dawn';
import { newGame, type GameState } from '../rules/game';
import { preview, type Preview } from '../rules/preview';
import { createBoardView } from './board-view';
import { eveningController, ghost, type EveningController } from './evening-controller';
import { createEveningSession } from './evening-session';
import { createGameHud } from './game-hud';
import { createVisitorPanel, plantedMessage } from './visitor-panel';

/** The hover preview for a legal, unplanted ghost; rules decide everything. */
function livePreview(state: EveningController): Preview | null {
  const candidate = ghost(state);
  if (!candidate?.legal || !state.selection || state.game.history.length) return null;
  return preview(state.game, state.selection.slot, candidate.placement);
}

function arrival(before: GameState, after: GameState): string {
  const visitor = before.island.visitors[before.night - 1];
  const name = CRITTERS[visitor.kind].nickname;
  const resident = after.residents.find(c => c.id === visitor.id);
  if (!resident) return `${name} found nowhere it liked and floated away.`;
  const hearts = allHearts(after.board, after.residents).get(resident.id) ?? 0;
  return `${name} settled with ${hearts} ${hearts === 1 ? 'heart' : 'hearts'}.`;
}

function scoreLine(game: GameState): string {
  const s = dawnScore(game);
  return `Critter hearts ${s.hearts} + largest Moss patch ${s.quilt}${s.fullMoon ? ` + Full Moon ${s.fullMoon}` : ''} = ${s.total}. Stars at ${game.island.shape.stars.join(', ')}.`;
}

/**
 * One fresh run of the first playable garden. Everything it creates (board view, session,
 * HUD, visitor panel, observers, listeners) is released by destroy(), so Restart can remount.
 */
export function mountPlayRun(app: Application, stage: Container, overlay: HTMLElement, onRestart: () => void) {
  const initial = eveningController(newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED));
  const island = createBoardView(initial.game.board, initial.game.residents);
  stage.addChild(island.view);
  const panels = document.createElement('aside');
  panels.className = 'play-panels';
  const hud = createGameHud(initial.game, onRestart);
  const visitors = createVisitorPanel(initial.game, null);
  visitors.element.classList.add('visitor-panel');
  panels.append(hud.element, visitors.element);
  let lastGame = initial.game, report: string | undefined;
  const session = createEveningSession(initial, app.canvas, app.screen, island, {
    onChange(state) {
      const game = state.game;
      if (game !== lastGame) {
        // Nightfall moved the rules on: report who arrived, from the authoritative residents.
        if (game.night !== lastGame.night || game.phase !== lastGame.phase) report = arrival(lastGame, game);
        else report = game.history.length ? plantedMessage(game) : undefined;
        hud.update(game, game.phase === 'dawn' ? scoreLine(game) : undefined);
      }
      lastGame = game;
      visitors.update(game, livePreview(state), report);
    },
  });
  // Visitor wishes and the HUD legend replace the shell's generic critter cue during a run.
  session.shell.querySelector<HTMLElement>('.critter-cue')!.hidden = true;
  overlay.append(session.shell, panels, session.element);

  function layout() {
    const w = app.screen.width;
    const b = island.bounds;
    const width = b.maxX - b.minX, height = b.maxY - b.minY;
    const left = panels.getBoundingClientRect().right + 16, right = w - 16;
    const top = session.shell.getBoundingClientRect().bottom + 12;
    const bottom = session.element.getBoundingClientRect().top - 12;
    const scale = Math.max(0.2, Math.min((right - left) / width, (bottom - top) / height, 3));
    island.view.scale.set(scale);
    island.view.position.set((left + right) / 2 - (b.minX + b.maxX) / 2 * scale, (top + bottom) / 2 - (b.minY + b.maxY) / 2 * scale);
  }
  layout();
  window.addEventListener('resize', layout);
  // Shell, panels and tray change height with their text, so refit when any resizes.
  const observer = new ResizeObserver(layout);
  for (const el of [session.shell, panels, session.element]) observer.observe(el);

  let destroyed = false;
  return {
    island,
    get state() { return session.state; },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      observer.disconnect();
      window.removeEventListener('resize', layout);
      session.destroy();
      hud.destroy();
      visitors.destroy();
      panels.remove();
      stage.removeChild(island.view);
      island.view.destroy({ children: true });
    },
  };
}
