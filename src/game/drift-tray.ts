import { CRITTERS } from '../rules/critters';
import type { Visitor } from '../rules/settling';
import { rotate, select, type EveningController } from './evening-controller';
import { footprintDescription } from './placement-fit';

export const CHIME_MARK = '✦';

// SVG paths echo the board's terrain vocabulary; the chime remains a separate mark.
export const TERRAIN_MARKS: Record<string, string> = {
  moss: 'M8 23 L12 12 L16 23 L21 10 L24 23',
  pond: 'M6 14 Q11 9 16 14 T26 14 M8 22 Q16 17 24 22',
  moonflower: 'M16 11 a2 2 0 1 0 0.01 0 M9 17 a2 2 0 1 0 0.01 0 M23 17 a2 2 0 1 0 0.01 0 M16 23 a2 2 0 1 0 0.01 0 M16 17 a3 3 0 1 0 0.01 0',
  stone: 'M6 18 Q6 12 16 12 Q26 12 26 18 Q26 24 16 24 Q6 24 6 18 M12 18 H20',
};

export const LOCKED_STATUS = 'Pod planted. This night is complete—choose Nightfall to see who settles, or Undo to try again.';
export const DAWN_STATUS = 'Garden complete—dawn has arrived.';
export const DAWN_HEADING = 'Garden complete';
export const DAWN_HINT = 'Dawn has arrived. Your garden is complete.';
const HELPS: Record<string, readonly string[]> = { moss: ['Pip', 'Pebble'], pond: ['Nib'], moonflower: ['Pebble'], stone: ['Ringo'] };

/** Which critters a pod's halves help, by name, without promising a score before placement. */
export function helpsCue(halves: readonly { terrain: string; chime: boolean }[], visitors?: readonly Visitor[]): string {
  const names = new Set(halves.flatMap(half => [...HELPS[half.terrain], ...(half.chime ? ['Ringo'] : [])]));
  const display = visitors ? [...names].flatMap(name => visitors.filter(v => CRITTERS[v.kind].nickname === name).map(v => v.name ?? name)) : [...names];
  return `Helps ${display.join(', ')}`;
}

/** The tray derives all labels and hooks from the live controller offer. */
export function trayPresentation(state: EveningController) {
  const visitors = state.game.island.shape.id === 'quiet-hollow' ? state.game.island.visitors : undefined;
  const cue = (halves: Parameters<typeof helpsCue>[0]) => visitors && halves.some(half => half.chime)
    ? 'Ringo likes chimes · Pebble needs quiet' : helpsCue(halves, visitors);
  const slot = state.selection?.slot ?? null;
  const direction = state.selection?.direction ?? null;
  const locked = state.game.history.length > 0;
  const dawn = state.game.phase === 'dawn';
  const reason = dawn ? 'the garden is complete at dawn' : 'tonight\'s pod is planted';
  return {
    slot, direction, locked, dawn,
    offers: state.game.drift.pods.map((pod, i) => ({
      id: pod.id, selected: slot === i && !dawn,
      halves: pod.halves.map(half => ({ terrain: half.terrain, chime: half.chime, mark: TERRAIN_MARKS[half.terrain] })),
      angle: slot === i && direction && !dawn ? -direction * 60 : 0,
      helps: cue(pod.halves),
      label: `Pod ${i + 1}: ${pod.halves.map(half => `${half.terrain}${half.chime ? ' with wind chime' : ''}`).join(' and ')}. ${cue(pod.halves)}.${locked || dawn ? ` Unavailable: ${reason}.` : ''}`,
    })),
    status: dawn ? DAWN_STATUS : locked ? LOCKED_STATUS : slot === null ? 'Choose a pod from the drift.' : `Pod ${slot + 1} selected. Direction ${direction! + 1} of 6.`,
  };
}

/** Which tray controls exist right now. At dawn Rotate and Skip animations are removed, not just disabled. */
export function trayControls(state: EveningController, busy = false) {
  const dawn = state.game.phase === 'dawn';
  const planted = state.game.history.length > 0;
  return {
    rotate: { hidden: dawn, disabled: busy || !state.selection || dawn },
    rotateHint: { hidden: dawn },
    skip: { hidden: dawn, disabled: dawn },
    undo: { hidden: !planted, disabled: busy },
    nightfall: { hidden: !planted, disabled: busy },
  };
}

export function createDriftTray(initial: EveningController, update: (state: EveningController, keyboardSelection?: boolean) => void, undo: () => void, nightfall: () => void = () => {}, skip: (enabled: boolean) => void = () => {}) {
  let state = initial;
  const tray = document.createElement('section');
  tray.className = 'drift-tray';
  tray.setAttribute('aria-label', 'Pod tray');
  tray.innerHTML = '<div class="drift-heading"><div><strong class="drift-title">Evening drift</strong><small class="rotate-hint">Press R or right-click to rotate</small></div><button type="button" class="rotate">Rotate</button><button type="button" class="undo" hidden>Undo</button><button type="button" class="nightfall" hidden>Nightfall</button><button type="button" class="skip-motion" aria-pressed="false">Skip animations: off</button></div><div class="drift-offers"></div><div class="drift-status" role="status" aria-live="polite"></div>';
  const offers = tray.querySelector<HTMLElement>('.drift-offers')!;
  // The canvas references this text via aria-describedby. A form output can resolve to its label instead.
  const status = tray.querySelector<HTMLDivElement>('.drift-status')!;
  const undoButton = tray.querySelector<HTMLButtonElement>('.undo')!;
  const rotateButton = tray.querySelector<HTMLButtonElement>('.rotate')!;
  const nightfallButton = tray.querySelector<HTMLButtonElement>('.nightfall')!;
  const skipButton = tray.querySelector<HTMLButtonElement>('.skip-motion')!;
  const rotateHint = tray.querySelector<HTMLElement>('.rotate-hint')!;
  let busy = false, skipping = false, wasLocked = false;
  function render(message?: string) {
    const model = trayPresentation(state);
    tray.dataset.selected = model.slot === null ? 'none' : String(model.slot);
    tray.dataset.direction = model.direction === null ? 'none' : String(model.direction);
    tray.dataset.offers = JSON.stringify(model.offers.map(offer => offer.id));
    const summary = message && !model.dawn ? message : model.status;
    const footprint = footprintDescription(state);
    if (footprint) {
      const detail = document.createElement('span');
      detail.className = 'footprint-description';
      detail.textContent = ` ${footprint}`;
      status.replaceChildren(summary, detail);
    } else status.textContent = summary;
    tray.dataset.locked = String(model.locked);
    tray.dataset.phase = state.game.phase;
    tray.querySelector('.drift-title')!.textContent = model.dawn ? DAWN_HEADING : 'Evening drift';
    const controls = trayControls(state, busy);
    for (const [button, control] of [[rotateButton, controls.rotate], [skipButton, controls.skip], [undoButton, controls.undo], [nightfallButton, controls.nightfall]] as const) {
      button.hidden = control.hidden; button.disabled = control.disabled;
    }
    rotateHint.hidden = controls.rotateHint.hidden;
    nightfallButton.classList.toggle('primary', model.locked);
    const justLocked = model.locked && !wasLocked;
    wasLocked = model.locked;
    const focusedSlot = (document.activeElement as HTMLElement | null)?.dataset.slot;
    offers.replaceChildren(...model.offers.map((offer, i) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'pod-card'; button.disabled = busy || model.locked || model.dawn;
      button.dataset.slot = String(i); button.dataset.podId = offer.id;
      button.setAttribute('aria-label', offer.label);
      button.setAttribute('aria-pressed', String(offer.selected));
      const pair = document.createElement('span'); pair.className = 'pod-pair'; pair.setAttribute('aria-hidden', 'true'); pair.style.transform = `rotate(${offer.angle}deg)`;
      for (const half of offer.halves) {
        const tile = document.createElement('span'); tile.className = `pod-half ${half.terrain}`;
        tile.innerHTML = `<svg viewBox="0 0 32 36" aria-hidden="true"><path d="${half.mark}"/></svg>`; pair.appendChild(tile);
      }
      const name = document.createElement('span'); name.className = 'pod-name'; name.innerHTML = `Pod ${i + 1}<small></small>`; name.querySelector('small')!.textContent = offer.helps;
      button.append(pair, name);
      // One decorative legend chip per chime-bearing card, fixed top-right and outside the rotating pair.
      if (offer.halves.some(half => half.chime)) {
        const chip = document.createElement('span'); chip.className = 'chime-key'; chip.setAttribute('aria-hidden', 'true'); chip.textContent = CHIME_MARK;
        button.classList.add('has-chime'); button.appendChild(chip);
      }
      button.addEventListener('click', event => {
        const keyboardSelection = event.detail === 0 && document.activeElement === button;
        const next = select(state, i); if (next !== state) update(next, keyboardSelection);
      });
      return button;
    }));
    if (justLocked && !busy) nightfallButton.focus();
    else if (focusedSlot !== undefined && !model.locked && !model.dawn) offers.querySelector<HTMLButtonElement>(`[data-slot="${focusedSlot}"]`)?.focus();
  }
  // The session calls tray.update with the final fit reason. Announce only that render.
  function turn() { if (!busy && state.selection) update(rotate(state)); }
  rotateButton.addEventListener('click', turn);
  const keydown = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() === 'r' && !e.repeat && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); turn(); }
  };
  const contextmenu = (e: MouseEvent) => { if (state.selection) { e.preventDefault(); turn(); } };
  window.addEventListener('keydown', keydown);
  window.addEventListener('contextmenu', contextmenu);
  undoButton.addEventListener('click', () => { if (!busy) undo(); });
  nightfallButton.addEventListener('click', () => { if (!busy) nightfall(); });
  skipButton.addEventListener('click', () => { skipping = !skipping; skipButton.setAttribute('aria-pressed', String(skipping)); skipButton.textContent = `Skip animations: ${skipping ? 'on' : 'off'}`; skip(skipping); });
  render();
  return { element: tray, setBusy(value: boolean) { busy = value; render(); }, update(next: EveningController, message?: string) { state = next; render(message); },
    destroy() { window.removeEventListener('keydown', keydown); window.removeEventListener('contextmenu', contextmenu); tray.remove(); } };
}
