import type { Application, Container } from 'pixi.js';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../content/first-playable';
import type { GardenIsland } from '../rules';
import { newGame, type GameState } from '../rules/game';
import { arrivalReason } from './heart-reasons';
import { createBoardView } from './board-view';
import { eveningController, livePreview } from './evening-controller';
import { createEveningSession } from './evening-session';
import { createGameHud } from './game-hud';
import { createDawnDialog } from './dawn-dialog';
import { createResidentInspector } from './resident-inspector';
import { createVisitorPanel, plantedMessage } from './visitor-panel';

/** After Nightfall: who arrived, why they have their hearts, and one change that would have helped. */
function arrival(before: GameState, after: GameState): string {
  const { reason, tip } = arrivalReason(before, after);
  // A visitor who left already has a lasting reason in the panel; only the tip is new.
  return after.residents.length === before.residents.length ? tip : `${reason}\n${tip}`;
}

/**
 * One run of a garden. Everything it creates (board view, session,
 * HUD, visitor panel, observers, listeners) is released by destroy(), so replay or Garden picker can remount.
 */
export function mountPlayRun(app: Application, stage: Container, overlay: HTMLElement, onRestart: () => void,
  options: { setDawnAtmosphere?: (dawn: boolean) => void; island?: GardenIsland; seed?: number; onNew?: () => void; onPicker?: () => void } = {}) {
  const content = options.island ?? FIRST_PLAYABLE_ISLAND;
  const random = content.shape.id.startsWith('random-');
  const initial = eveningController(newGame(content, options.seed ?? FIRST_PLAYABLE_SEED));
  const island = createBoardView(initial.game.board, initial.game.residents);
  stage.addChild(island.view);
  const composition = document.createElement('div');
  composition.className = `play-composition${random ? ' random-garden' : ''}`;
  const slot = document.createElement('div');
  slot.className = 'board-slot';
  const panels = document.createElement('aside');
  panels.className = 'play-panels';
  const dawn = createDawnDialog({ onRestart, onNew: options.onNew, onPicker: options.onPicker, onClose: () => hud.results.focus() });
  const hud = createGameHud(initial.game, () => dawn.show(session.state.game), random ? options.seed : undefined);
  const visitors = createVisitorPanel(initial.game);
  visitors.element.classList.add('visitor-panel');
  const inspector = createResidentInspector(slot, island.bounds, hud.element);
  panels.append(visitors.element, hud.element, inspector.panel);
  function updateSky(game: GameState) {
    if (!random) return;
    const sky = game.phase === 'dawn' ? 'dawn' : game.night === 1 ? 'dusk' : game.night === game.island.shape.nights ? 'late-night' : 'moonlight';
    if (document.body.dataset.hollowSky === sky) return;
    document.body.dataset.hollowSky = sky;
    options.setDawnAtmosphere?.(sky === 'dawn');
  }
  updateSky(initial.game);
  let lastGame = initial.game, report: string | undefined, dawnShown = false;
  const session = createEveningSession(initial, app.canvas, app.screen, island, {
    onMotion: inspector.setBusy,
    onChange(state) {
      const game = state.game;
      if (game !== lastGame) {
        // Nightfall moved the rules on: report who arrived, from the authoritative residents.
        if (game.night !== lastGame.night || game.phase !== lastGame.phase) report = arrival(lastGame, game);
        else report = game.history.length ? plantedMessage(game) : undefined;
        hud.update(game);
      }
      updateSky(game);
      lastGame = game;
      const prediction = livePreview(state);
      if (prediction?.visitor.status === 'settled') {
        island.showLanding(prediction.visitor.at, game.island.visitors[game.night - 1].kind);
      }
      visitors.update(game, prediction, report);
      inspector.update(game, prediction);
      // Dawn results open once per run; the HUD's Dawn results button reopens them.
      if (game.phase === 'dawn' && !dawnShown) { dawnShown = true; dawn.show(game); }
    },
  });
  // Explicit-home choices sit first inside the Visitors section (hidden unless the island asks for one).
  visitors.element.prepend(session.homes);
  session.shell.querySelector('h1')!.textContent = content.shape.name;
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
    inspector.layout(rect.width * sx / scale, rect.height * sy / scale);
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
      inspector.destroy();
      hud.destroy();
      visitors.destroy();
      if (random) { delete document.body.dataset.hollowSky; options.setDawnAtmosphere?.(false); }
      composition.remove();
      stage.removeChild(island.view);
      island.view.destroy({ children: true });
    },
  };
}
