import type { Application, Container } from 'pixi.js';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../content/first-playable';
import { largestPatchSize } from '../rules/board';
import { placePod } from '../rules/pods';
import type { GardenIsland } from '../rules';
import { QUIET_HOLLOW_CLUE, QUIET_HOLLOW_SEED } from '../content/quiet-hollow';
import { newGame, type GameState } from '../rules/game';
import { preview } from '../rules/preview';
import { arrivalReason } from './heart-reasons';
import { createBoardView } from './board-view';
import { eveningController, ghost, type EveningController } from './evening-controller';
import { createEveningSession } from './evening-session';
import { createGameHud } from './game-hud';
import { createVisitorPanel, plantedMessage, type PanelPreview } from './visitor-panel';

/** The hover preview for a legal, unplanted ghost; rules decide everything. */
function livePreview(state: EveningController): PanelPreview | null {
  const candidate = ghost(state);
  if (!candidate?.legal || !state.selection || state.game.history.length) return null;
  const result = preview(state.game, state.selection.slot, candidate.placement);
  const moss = { before: largestPatchSize(state.game.board, 'moss'), after: largestPatchSize(placePod(state.game.board, candidate.placement), 'moss') };
  return { ...result, moss };
}

/** After Nightfall: who arrived, why they have their hearts, and one change that would have helped. */
function arrival(before: GameState, after: GameState): string {
  const { reason, tip } = arrivalReason(before, after);
  return `${reason}\n${tip}`;
}

/**
 * One fresh run of an authored garden. Everything it creates (board view, session,
 * HUD, visitor panel, observers, listeners) is released by destroy(), so Replay or Next garden can remount.
 */
export function mountPlayRun(app: Application, stage: Container, overlay: HTMLElement, onRestart: () => void,
  options: { island?: GardenIsland; onNext?: () => void } = {}) {
  const content = options.island ?? FIRST_PLAYABLE_ISLAND;
  const hollow = content.shape.id === 'quiet-hollow';
  const initial = eveningController(newGame(content, hollow ? QUIET_HOLLOW_SEED : FIRST_PLAYABLE_SEED));
  const island = createBoardView(initial.game.board, initial.game.residents);
  stage.addChild(island.view);
  const composition = document.createElement('div');
  composition.className = `play-composition${hollow ? ' quiet-hollow' : ''}`;
  const slot = document.createElement('div');
  slot.className = 'board-slot';
  slot.setAttribute('aria-hidden', 'true');
  const panels = document.createElement('aside');
  panels.className = 'play-panels';
  const hud = createGameHud(initial.game, onRestart, options.onNext);
  const visitors = createVisitorPanel(initial.game, null, hollow ? QUIET_HOLLOW_CLUE : undefined);
  visitors.element.classList.add('visitor-panel');
  panels.append(visitors.element, hud.element);
  let lastGame = initial.game, report: string | undefined;
  const session = createEveningSession(initial, app.canvas, app.screen, island, {
    onChange(state) {
      const game = state.game;
      if (game !== lastGame) {
        // Nightfall moved the rules on: report who arrived, from the authoritative residents.
        if (game.night !== lastGame.night || game.phase !== lastGame.phase) report = arrival(lastGame, game);
        else report = game.history.length ? plantedMessage(game) : undefined;
        hud.update(game);
      }
      lastGame = game;
      visitors.update(game, livePreview(state), report);
    },
  });
  // Visitor wishes and the HUD legend replace the shell's generic critter cue during a run.
  session.shell.querySelector<HTMLElement>('.critter-cue')!.hidden = true;
  session.shell.querySelector('h1')!.textContent = content.shape.name;
  composition.append(session.shell, slot, session.element, panels);
  overlay.append(composition);

  function layout() {
    const canvas = app.canvas.getBoundingClientRect(), rect = slot.getBoundingClientRect();
    if (!canvas.width || !canvas.height || !rect.width || !rect.height) return;
    // DOM rectangles are CSS pixels; Pixi uses app.screen, even on a scaled canvas.
    const sx = app.screen.width / canvas.width, sy = app.screen.height / canvas.height;
    const b = island.bounds;
    const scale = Math.min(rect.width * sx / (b.maxX - b.minX), rect.height * sy / (b.maxY - b.minY), 3);
    island.view.scale.set(scale);
    island.view.position.set((rect.left - canvas.left + rect.width / 2) * sx - (b.minX + b.maxX) / 2 * scale,
      (rect.top - canvas.top + rect.height / 2) * sy - (b.minY + b.maxY) / 2 * scale);
  }
  layout();
  window.addEventListener('resize', layout);
  // Only geometry changes refit the board; help and preview copy cannot move its slot.
  const observer = new ResizeObserver(layout);
  observer.observe(slot);
  observer.observe(app.canvas);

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
      composition.remove();
      stage.removeChild(island.view);
      island.view.destroy({ children: true });
    },
  };
}
