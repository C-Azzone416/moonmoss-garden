import { allHearts, CRITTERS, type CritterKind } from '../rules/critters';
import { dawnScore } from '../rules/dawn';
import type { GameState } from '../rules/game';
import './game-hud.css';

const LEGEND: ReadonlyArray<readonly [string, CritterKind]> = [
  ['R', 'roly-poly'], ['A', 'axolotl'], ['G', 'goat-kid'], ['T', 'tortoise'],
];

/** Standalone game status and final score. The caller owns placement in the page. */
export function createGameHud(initial: GameState, onRestart: () => void) {
  const element = document.createElement('section');
  element.className = 'game-hud';
  element.setAttribute('aria-label', 'Garden status');
  const heading = document.createElement('h2');
  const hearts = document.createElement('p');
  const total = document.createElement('p');
  const stars = document.createElement('p');
  const message = document.createElement('p');
  message.setAttribute('aria-live', 'polite');
  const legend = document.createElement('ul');
  legend.setAttribute('aria-label', 'Critter legend');
  for (const [initial, kind] of LEGEND) {
    const item = document.createElement('li');
    item.textContent = `${initial} = ${CRITTERS[kind].name} (${CRITTERS[kind].nickname})`;
    legend.append(item);
  }
  const explanation = document.createElement('p');
  const restart = document.createElement('button');
  restart.type = 'button';
  restart.textContent = 'Restart';
  restart.addEventListener('click', onRestart);
  element.append(heading, hearts, total, stars, message, legend, explanation, restart);

  function update(state: GameState, notice?: string) {
    const complete = state.phase === 'dawn';
    element.setAttribute('data-phase', state.phase);
    const scores = complete ? null : allHearts(state.board, state.residents);
    const score = complete ? dawnScore(state) : null;
    const heartTotal = score?.hearts ?? [...scores!.values()].reduce((sum, value) => sum + value, 0);
    // The first-run shell owns the single Night counter; the HUD heading only marks Dawn.
    heading.textContent = complete ? 'Dawn — game complete!' : 'Your garden';
    hearts.textContent = `Hearts: ${heartTotal}`;
    total.textContent = score ? `Total: ${score.total}` : '';
    stars.textContent = score ? `Stars: ${score.stars} of 3` : '';
    message.textContent = notice ?? '';
    explanation.textContent = `At dawn: total hearts + your largest Moss patch = score. Stars at ${state.island.shape.stars.join(' / ')} points.`;
    total.hidden = stars.hidden = restart.hidden = !complete;
  }
  function destroy() {
    restart.removeEventListener('click', onRestart);
    element.remove();
  }
  update(initial);
  return { element, update, destroy };
}
