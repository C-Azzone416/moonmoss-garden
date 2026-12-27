import type { EveningController } from './evening-controller';
import { noPodFits } from '../rules/pods';
import { CHIME_MARK, DAWN_HINT, TERRAIN_MARKS } from './drift-tray';

export const GOAL = 'Add a piece each night, then see which critters settle.';
const TERRAINS = [['moss', 'Moss'], ['pond', 'Pond'], ['moonflower', 'Moonflower'], ['stone', 'Stone']] as const;

export function nightLabel(state: EveningController) {
  const { night, island, phase } = state.game;
  return phase === 'dawn' ? `Night ${night} of ${island.shape.nights} · Dawn` : `Night ${night} of ${island.shape.nights}`;
}

/** The hint follows the player's progress through tonight and states the terminal result at dawn. */
export function firstRunHint(state: EveningController): string | null {
  const { game, selection } = state;
  if (game.phase === 'dawn') return DAWN_HINT;
  if (game.phase !== 'evening') return null;
  if (game.island.settlement === 'choose') return chooseHint(state);
  if (game.history.length) return 'Press Nightfall to see who settles, or Undo to try again.';
  if (selection) return 'Cover two empty dashed spots. One half must touch your planted garden. Use Rotate, R or right-click. Hover to preview. Click to plant. On the board, arrows move and Enter or Space plants.';
  return game.night === 1 && !game.residents.length ? 'First: choose a pod below.' : 'Choose a pod below for tonight.';
}

/** The home picker owns the next step once planting is done or no pod fits. */
function chooseHint({ game, selection }: EveningController): string | null {
  if (game.history.length) return 'Undo to try again.';
  if (noPodFits(game.board, game.drift.pods)) return null;
  if (!selection) return 'Plant a pair or trio next to the garden, then choose a home.';
  const cells = game.drift.pods[selection.slot].extension ? 3 : 2;
  return `Cover ${cells} empty spots. At least one must touch your garden.`;
}

export function createFirstRunShell(initial: EveningController) {
  const el = document.createElement('header');
  el.className = 'first-run-shell';
  const legend = TERRAINS.map(([key, name]) => `<li><span class="pod-half ${key}"><svg viewBox="0 0 32 36" aria-hidden="true"><path d="${TERRAIN_MARKS[key]}"/></svg></span>${name}</li>`).join('');
  el.innerHTML = `<div class="shell-top"><h1>Moonmoss Garden</h1><output class="night-counter" aria-live="polite"></output></div><p class="goal">${GOAL}</p><p class="hint"></p><ul class="legend" aria-label="Terrain legend">${legend}<li><span class="chime-key" aria-hidden="true">${CHIME_MARK}</span>Chime</li></ul>`;
  const counter = el.querySelector<HTMLElement>('.night-counter')!;
  const hint = el.querySelector<HTMLElement>('.hint')!;
  function update(state: EveningController) {
    counter.textContent = nightLabel(state);
    const text = firstRunHint(state);
    hint.textContent = text ?? ''; hint.hidden = text === null;
  }
  update(initial);
  return { element: el, update };
}
