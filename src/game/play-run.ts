import type { Application, Container } from 'pixi.js';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../content/first-playable';
import type { GardenIsland } from '../rules';
import { QUIET_HOLLOW_CLUE, QUIET_HOLLOW_SEED } from '../content/quiet-hollow';
import { newGame, type GameState } from '../rules/game';
import { arrivalReason } from './heart-reasons';
import { createBoardView } from './board-view';
import { eveningController, livePreview } from './evening-controller';
import { createEveningSession } from './evening-session';
import { createGameHud } from './game-hud';
import { createDawnDialog } from './dawn-dialog';
import { createVisitorPanel, plantedMessage } from './visitor-panel';
import { chosenSummary, homePickerModel, homePrompt } from './home-picker';

/** After Nightfall: who arrived, why they have their hearts, and one change that would have helped. */
function arrival(before: GameState, after: GameState): string {
  const { reason, tip } = arrivalReason(before, after);
  // A visitor who left already has a lasting reason in the panel; only the tip is new.
  return after.residents.length === before.residents.length ? tip : `${reason}\n${tip}`;
}

/**
 * One fresh run of an authored garden. Everything it creates (board view, session,
 * HUD, visitor panel, observers, listeners) is released by destroy(), so Restart, Next Level or Garden picker can remount.
 */
export function mountPlayRun(app: Application, stage: Container, overlay: HTMLElement, onRestart: () => void,
  options: { island?: GardenIsland; seed?: number; dealLabel?: string; onNext?: () => void; onPicker?: () => void } = {}) {
  const content = options.island ?? FIRST_PLAYABLE_ISLAND;
  const hollow = content.shape.id === 'quiet-hollow';
  const initial = eveningController(newGame(content, options.seed ?? (hollow ? QUIET_HOLLOW_SEED : FIRST_PLAYABLE_SEED)));
  const island = createBoardView(initial.game.board, initial.game.residents);
  stage.addChild(island.view);
  const composition = document.createElement('div');
  composition.className = `play-composition${hollow ? ' quiet-hollow' : ''}`;
  const slot = document.createElement('div');
  slot.className = 'board-slot';
  slot.setAttribute('aria-hidden', 'true');
  const panels = document.createElement('aside');
  panels.className = 'play-panels';
  const dawn = createDawnDialog({ onRestart, onNext: options.onNext, onPicker: options.onPicker, onClose: () => hud.results.focus() });
  const hud = createGameHud(initial.game, () => dawn.show(session.state.game));
  const visitors = createVisitorPanel(initial.game, null, hollow ? QUIET_HOLLOW_CLUE : undefined);
  visitors.element.classList.add('visitor-panel');
  panels.append(visitors.element, hud.element);
  let lastGame = initial.game, report: string | undefined, dawnShown = false;
  const session = createEveningSession(initial, app.canvas, app.screen, island, {
    onChange(state, _message, home) {
      const game = state.game;
      const homes = homePickerModel(game);
      if (game !== lastGame) {
        // Nightfall moved the rules on: report who arrived, from the authoritative residents.
        if (game.night !== lastGame.night || game.phase !== lastGame.phase) report = arrival(lastGame, game);
        else report = game.history.length ? plantedMessage(game) : undefined;
        hud.update(game);
      }
      lastGame = game;
      // Explicit-home islands: after planting, say what is outstanding or what the chosen home does.
      if (homes && game.history.length) report = chosenSummary(game, homes, home ?? null) || homePrompt(homes);
      const prediction = livePreview(state);
      if (prediction?.visitor.status === 'settled') {
        island.showLanding(prediction.visitor.at, game.island.visitors[game.night - 1].kind);
      }
      // The pre-plant forecast is only a possible home: the player picks the real one after planting.
      const tentative = prediction?.homes && prediction.visitor.status === 'settled'
        ? `That is only a possible home: after planting you choose where ${game.island.visitors[game.night - 1].name ?? 'the visitor'} settles.` : undefined;
      visitors.update(game, prediction, tentative ? [report, tentative].filter(Boolean).join('\n') : report);
      // Dawn results open once per run; the HUD's Dawn results button reopens them.
      if (game.phase === 'dawn' && !dawnShown) { dawnShown = true; dawn.show(game); }
    },
  });
  // Explicit-home choices sit first in the side column (hidden unless the island asks for one).
  panels.prepend(session.homes);
  // Visitor wishes and the HUD legend replace the shell's generic critter cue during a run.
  session.shell.querySelector<HTMLElement>('.critter-cue')!.hidden = true;
  session.shell.querySelector('h1')!.textContent = options.dealLabel ? `${content.shape.name} — ${options.dealLabel}` : content.shape.name;
  composition.append(session.shell, slot, session.element, panels, dawn.element);
  overlay.append(composition);

  function layout() {
    const canvas = app.canvas.getBoundingClientRect(), rect = slot.getBoundingClientRect();
    if (!canvas.width || !canvas.height || !rect.width || !rect.height) return;
    // The compact layout scrolls hints and visitor details independently of the board.
    // Include those regions in keyboard navigation only in that layout.
    const compact = getComputedStyle(session.shell).overflowY === 'auto';
    for (const panel of [session.shell, visitors.element]) {
      if (compact) panel.tabIndex = 0;
      else panel.removeAttribute('tabindex');
    }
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
      dawn.destroy();
      session.destroy();
      hud.destroy();
      visitors.destroy();
      composition.remove();
      stage.removeChild(island.view);
      island.view.destroy({ children: true });
    },
  };
}
