import { allHearts, CRITTERS, type CritterKind } from '../rules/critters';
import { dawnScore, FULL_MOON_BONUS, type DawnScore } from '../rules/dawn';
import type { GameState } from '../rules/game';
import { createCritterIcon } from './critter-art';
import { HEART_RULES, heartsText, keyLine, livesText } from './heart-reasons';
import './game-hud.css';

export const KEY_ORDER: readonly CritterKind[] = ['roly-poly', 'axolotl', 'goat-kid', 'tortoise'];

/** How the dawn score is built, before it happens. Every number comes from the rules. */
export function scoreExplanation(state: GameState): string {
  return `Dawn score = all hearts + size of your biggest moss patch, +${FULL_MOON_BONUS} Full Moon if all ${state.island.visitors.length} visitors settle and keep a heart. Stars at ${state.island.shape.stars.join(' / ')}.`;
}

/** The plain Dawn sentence, e.g. "Score 4 = 1 heart + 3 for your biggest moss patch." */
export function scoreSentence(score: DawnScore): string {
  return `Score ${score.total} = ${heartsText(score.hearts)} + ${score.quilt} for your biggest moss patch${score.fullMoon ? ` + ${score.fullMoon} Full Moon bonus` : ''}.`;
}

/** One actionable line toward the next star, using the run's actual score and residents. */
export function dawnTip(state: GameState, score: DawnScore = dawnScore(state)): string {
  const stars = state.island.shape.stars;
  if (score.stars >= stars.length) return 'All 3 stars! Replay to try a new layout.';
  const need = stars[score.stars] - score.total;
  const lead = `Tip: ${need} more ${need === 1 ? 'point' : 'points'} for the next star.`;
  if (!score.fullMoon) {
    const hearts = allHearts(state.board, state.residents);
    const sad = state.island.visitors.filter(v => !hearts.get(v.id));
    if (sad.length) {
      const names = sad.map(v => CRITTERS[v.kind].nickname);
      const first = sad[0].kind;
      return `${lead} Give ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} a heart for the +${FULL_MOON_BONUS} Full Moon bonus. ${CRITTERS[first].nickname} ${livesText(first)}; ${HEART_RULES[first].gives}`;
    }
  }
  if (state.island.shape.id === 'quiet-hollow') return `${lead} Each hex in your biggest moss patch is +1 point. Keep Pebble away from neighbours and chimes to protect its hearts.`;
  return `${lead} Plant Moss pods touching one big moss patch: each hex is +1 point, and Pip gets +1 heart per 2 hexes.`;
}

/** Standalone game status, critter key and final score. The caller owns placement in the page. */
export function createGameHud(initial: GameState, onRestart: () => void, onNext?: () => void) {
  const element = document.createElement('section');
  element.className = 'game-hud';
  element.setAttribute('aria-label', 'Garden status');
  const heading = document.createElement('h2');
  const hearts = document.createElement('p');
  const total = document.createElement('p');
  const stars = document.createElement('p');
  const message = document.createElement('p');
  message.setAttribute('aria-live', 'polite');
  const tip = document.createElement('p');
  tip.className = 'dawn-tip';
  const explanation = document.createElement('p');
  explanation.className = 'score-explanation';
  const key = document.createElement('ul');
  key.className = 'critter-key';
  key.setAttribute('aria-label', 'Critter key');
  for (const kind of KEY_ORDER) {
    const item = document.createElement('li');
    item.dataset.kind = kind;
    const text = document.createElement('span');
    const name = document.createElement('strong');
    name.textContent = `${CRITTERS[kind].nickname} (${CRITTERS[kind].name})`;
    const line = document.createElement('span');
    line.textContent = ` ${keyLine(kind)}`;
    text.append(name, line);
    item.append(createCritterIcon(kind), text);
    key.append(item);
  }
  const restart = document.createElement('button');
  restart.type = 'button';
  restart.textContent = 'Replay';
  restart.addEventListener('click', onRestart);
  const next = document.createElement('button');
  next.type = 'button';
  next.textContent = 'Next garden';
  if (onNext) next.addEventListener('click', onNext);
  const help = document.createElement('details');
  help.className = 'how-to-play';
  const summary = document.createElement('summary');
  summary.textContent = 'How to play';
  const reference = document.createElement('div');
  reference.className = 'help-reference';
  reference.tabIndex = 0;
  reference.setAttribute('role', 'region');
  reference.setAttribute('aria-label', 'Scoring and creature reference');
  reference.append(explanation, key);
  help.append(summary, reference);
  element.append(heading, hearts, total, stars, message, tip, help, restart);
  if (onNext) element.append(next);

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
    message.textContent = notice ?? (score ? scoreSentence(score) : '');
    tip.textContent = score ? dawnTip(state, score) : '';
    explanation.textContent = scoreExplanation(state);
    total.hidden = stars.hidden = restart.hidden = tip.hidden = !complete;
    // At dawn the score sentence and tip replace the explanation, keeping the column within 720px.
    explanation.hidden = complete;
    next.hidden = !complete;
  }
  function destroy() {
    restart.removeEventListener('click', onRestart);
    if (onNext) next.removeEventListener('click', onNext);
    element.remove();
  }
  update(initial);
  return { element, update, destroy };
}
