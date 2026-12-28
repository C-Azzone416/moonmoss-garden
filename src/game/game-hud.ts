import { allHearts, CRITTERS, type CritterKind } from '../rules/critters';
import { dawnScore, FULL_MOON_BONUS, type DawnScore } from '../rules/dawn';
import type { GameState } from '../rules/game';
import { createCritterIcon } from './critter-art';
import { fillProgress, fillReadout } from './fill-progress';
import { HEART_RULES, heartsText, livesText } from './heart-reasons';
import './game-hud.css';

export const KEY_ORDER: readonly CritterKind[] = ['roly-poly', 'axolotl', 'goat-kid', 'tortoise'];

/** How the dawn score is built, before it happens. Every number comes from the rules. */
export function scoreExplanation(state: GameState): string {
  return `Dawn score = all hearts + size of your biggest moss patch. Full Moon adds ${FULL_MOON_BONUS} points if all ${state.island.visitors.length} visitors are here at Dawn with at least one heart each. Stars at ${state.island.shape.stars.join(' / ')}.`;
}

/** The plain Dawn sentence, e.g. "Score 4 = 1 heart + 3 for your biggest moss patch." */
export function scoreSentence(score: DawnScore): string {
  return `Score ${score.total} = ${heartsText(score.hearts)} + ${score.quilt} for your biggest moss patch${score.fullMoon ? ` + ${score.fullMoon} Full Moon bonus` : ''}.`;
}

/** One actionable line toward the next star, using the run's actual score and residents. */
export function dawnTip(state: GameState, score: DawnScore = dawnScore(state)): string {
  const stars = state.island.shape.stars;
  if (score.stars >= stars.length) return 'All 3 stars!';
  const need = stars[score.stars] - score.total;
  // Points can meet the next star while the planted-hex requirement is still short: say so, never "0 more points".
  const fill = fillProgress(state);
  if (need <= 0 && fill?.short) return `Tip: your points reach the next star, but ${fill.short} more ${fill.short === 1 ? 'hex' : 'hexes'} must be planted (${fill.filled} of ${fill.need}).`;
  const lead = `Tip: ${need} more ${need === 1 ? 'point' : 'points'} for the next star.`;
  if (!score.fullMoon) {
    const hearts = allHearts(state.board, state.residents);
    const sad = state.island.visitors.filter(v => !hearts.get(v.id));
    if (sad.length) {
      const names = sad.map(v => (v.name ?? CRITTERS[v.kind].nickname));
      const first = sad[0].kind;
      return `${lead} Give ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} a heart for the +${FULL_MOON_BONUS} Full Moon bonus. ${names[0]} ${livesText(first)}; ${HEART_RULES[first].gives}`;
    }
  }
  return `${lead} Each hex in your biggest moss patch is +1 point.`;
}

/** Standalone game status, critter key and final score. The caller owns placement in the page. */
export function createGameHud(initial: GameState, onResults: () => void = () => {}, seed?: number) {
  const element = document.createElement('section');
  element.className = 'game-hud';
  element.setAttribute('aria-label', 'Garden status');
  const heading = document.createElement('h2');
  const hearts = document.createElement('p');
  const total = document.createElement('p');
  const stars = document.createElement('p');
  const fill = document.createElement('p');
  fill.className = 'fill-readout';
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
    name.textContent = CRITTERS[kind].name;
    text.append(name);
    item.append(createCritterIcon(kind, true), text);
    key.append(item);
  }
  // At dawn this reopens the results dialog, which owns Restart and the next step.
  const results = document.createElement('button');
  results.type = 'button';
  results.className = 'dawn-results';
  results.textContent = 'Dawn results';
  results.addEventListener('click', onResults);
  const help = document.createElement('details');
  help.className = 'how-to-play';
  const summary = document.createElement('summary');
  summary.textContent = 'How to play';
  const reference = document.createElement('div');
  reference.className = 'help-reference';
  reference.tabIndex = 0;
  reference.setAttribute('role', 'region');
  reference.setAttribute('aria-label', 'Scoring and creature reference');
  const inspect = document.createElement('p');
  inspect.textContent = 'Click a settled visitor or Tab to it and press Enter to see what affects its hearts. Escape closes the details.';
  reference.append(inspect, explanation, key);
  if (initial.island.shape.id.startsWith('random-')) {
    const controls = document.createElement('p');
    controls.textContent = 'Choose a pod, then cover empty spots touching your garden. Arrows move, R or right-click rotates, Enter, Space or click plants. Choose a home before Nightfall. Undo lets you try again.';
    reference.prepend(controls);
  }
  if (seed !== undefined) {
    const readout = document.createElement('small');
    readout.className = 'garden-seed';
    readout.textContent = `Seed ${seed}`;
    reference.append(readout);
  }
  help.append(summary, reference);
  // The fill line exists only on islands with a planted-hex target; classic HUD structure is unchanged.
  element.append(heading, hearts, ...(fillProgress(initial) ? [fill] : []), total, stars, message, tip, help, results);

  function update(state: GameState, notice?: string) {
    const complete = state.phase === 'dawn';
    element.setAttribute('data-phase', state.phase);
    const scores = complete ? null : allHearts(state.board, state.residents);
    const score = complete ? dawnScore(state) : null;
    const heartTotal = score?.hearts ?? [...scores!.values()].reduce((sum, value) => sum + value, 0);
    // The first-run shell owns the single Night counter; the HUD heading only marks Dawn.
    heading.textContent = complete ? 'Dawn' : 'Your garden';
    hearts.textContent = `Hearts: ${heartTotal}`;
    // Shown only on islands with a planted-hex target (the same source as the Dawn results).
    fill.textContent = fillReadout(state) ?? ''; fill.hidden = !fill.textContent;
    total.textContent = score ? `Total: ${score.total}` : '';
    stars.textContent = score ? `Stars: ${score.stars} of 3` : '';
    message.textContent = notice ?? (score ? scoreSentence(score) : '');
    tip.textContent = score ? dawnTip(state, score) : '';
    explanation.textContent = scoreExplanation(state);
    total.hidden = stars.hidden = results.hidden = tip.hidden = !complete;
    // At dawn the score sentence and tip replace the explanation, keeping the column within 720px.
    explanation.hidden = complete;
  }
  function destroy() {
    results.removeEventListener('click', onResults);
    element.remove();
  }
  update(initial);
  return { element, update, destroy, results };
}
