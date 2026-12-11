import type { EveningController } from './evening-controller';
import { CHIME_MARK, DAWN_HINT, TERRAIN_MARKS } from './drift-tray';

export const CRITTER_CUE = 'Pip likes big connected Moss. Nib likes Pond neighbors. Pebble lives on Moss or Moonflower and wants space and no nearby chime. Ringo lives anywhere and likes nearby chimes.';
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
  if (game.history.length) return 'Planted. Press Nightfall to see who settles, or Undo to try again.';
  if (selection) return 'A pod covers two touching empty spots (dashes). Press R or right-click to rotate, hover an open spot to check both halves, then click to plant. Or focus the board: arrows move, R rotates, Enter / Space plants.';
  return game.night === 1 && !game.residents.length ? 'First: choose a pod below.' : 'Choose a pod below for tonight.';
}

export function createFirstRunShell(initial: EveningController) {
  const el = document.createElement('header');
  el.className = 'first-run-shell';
  const legend = TERRAINS.map(([key, name]) => `<li><span class="pod-half ${key}"><svg viewBox="0 0 32 36" aria-hidden="true"><path d="${TERRAIN_MARKS[key]}"/></svg></span>${name}</li>`).join('');
  el.innerHTML = `<div class="shell-top"><h1>Moonmoss Garden</h1><output class="night-counter" aria-live="polite"></output></div><p class="goal">${GOAL}</p><p class="hint"></p><p class="critter-cue">${CRITTER_CUE}</p><ul class="legend" aria-label="Terrain legend">${legend}<li><span class="chime-key" aria-hidden="true">${CHIME_MARK}</span>Chime: some critters like it nearby</li></ul>`;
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
