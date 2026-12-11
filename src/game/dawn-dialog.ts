import { dawnScore, FULL_MOON_BONUS } from '../rules/dawn';
import type { GameState } from '../rules/game';
import { dawnTip, scoreSentence } from './game-hud';
import { departedNotes } from './heart-reasons';

let dialogId = 0;

/** Every Dawn line, straight from the rules score; zero stars and a missed Full Moon are stated plainly. */
export function dawnSummary(state: GameState) {
  const score = dawnScore(state), count = state.island.shape.stars.length;
  return {
    title: `Dawn in ${state.island.shape.name}`,
    stars: `${score.stars} of ${count} stars · Total ${score.total}`,
    meter: '★'.repeat(score.stars) + '☆'.repeat(count - score.stars),
    lines: [
      scoreSentence(score),
      score.fullMoon ? `Full Moon: +${score.fullMoon}, every visitor settled with a heart.`
        : `Full Moon: not earned (+${FULL_MOON_BONUS} needs every visitor settled with a heart).`,
      ...departedNotes(state),
      dawnTip(state, score),
    ],
  };
}

/**
 * The Dawn results as a native modal dialog: the browser owns focus containment, inertness
 * and Escape. Closing returns focus through onClose; destroy() detaches that first.
 */
export function createDawnDialog(actions: { onRestart: () => void; onNext?: () => void; onPicker?: () => void; onClose: () => void }) {
  const id = `dawn-results-${++dialogId}`;
  const dialog = document.createElement('dialog');
  dialog.className = 'dawn-dialog';
  dialog.setAttribute('aria-labelledby', `${id}-title`);
  dialog.setAttribute('aria-describedby', `${id}-stars`);
  const title = document.createElement('h2');
  title.id = `${id}-title`;
  const stars = document.createElement('p');
  stars.id = `${id}-stars`;
  stars.className = 'dawn-stars';
  const body = document.createElement('div');
  const buttons = document.createElement('div');
  buttons.className = 'dawn-actions';
  const button = (label: string, action: () => void) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.addEventListener('click', action);
    buttons.append(element);
    return element;
  };
  button('Restart', actions.onRestart);
  const forward = actions.onNext ? button('Next Level', actions.onNext) : actions.onPicker ? button('Garden picker', actions.onPicker) : null;
  button('Close', () => dialog.close());
  if (forward) forward.autofocus = true;
  dialog.append(title, stars, body, buttons);
  // Keep Tab and Shift+Tab (WebKit also reaches buttons via Alt+Tab) cycling inside the Dawn controls.
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || event.ctrlKey || event.metaKey) return;
    const controls = [...buttons.querySelectorAll('button')].filter(b => !b.disabled);
    const first = controls[0], last = controls[controls.length - 1];
    if (!first) return;
    const current = document.activeElement;
    const edge = event.shiftKey ? current === first || !controls.includes(current as HTMLButtonElement) : current === last || !controls.includes(current as HTMLButtonElement);
    if (!edge) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  });
  const closed = () => actions.onClose();
  dialog.addEventListener('close', closed);
  return {
    element: dialog,
    show(state: GameState) {
      const summary = dawnSummary(state);
      title.textContent = summary.title;
      const meter = document.createElement('span');
      meter.className = 'dawn-meter';
      meter.setAttribute('aria-hidden', 'true');
      meter.textContent = summary.meter;
      stars.replaceChildren(meter, ` ${summary.stars}`);
      body.replaceChildren(...summary.lines.map(line => {
        const p = document.createElement('p');
        p.textContent = line;
        return p;
      }));
      if (!dialog.open) dialog.showModal();
    },
    destroy() {
      // A queued native close event must not move focus into a torn-down run.
      dialog.removeEventListener('close', closed);
      if (dialog.open) dialog.close();
      dialog.remove();
    },
  };
}
