import { isPlanted } from '../rules/board';
import { CRITTERS, heartsFor, type CritterKind } from '../rules/critters';
import type { GameState } from '../rules/game';
import { legalPlacements, placePod, type Pod } from '../rules/pods';
import type { Preview } from '../rules/preview';
import { bestSpot } from '../rules/settling';
import { livePreview, rotate, select, type EveningController } from './evening-controller';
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

const adviceOrder = Object.keys(CRITTERS) as CritterKind[];

/** Incoming visitors need a habitat. Residents keep their spots, so an offer must
 * be able to raise their hearts at that spot. The actual choice still needs aiming. */
function helpsCue(game: GameState, pod: Pod, aim?: Preview): string {
  if (game.phase === 'dawn' || game.history.length) return '';
  if (aim?.visitor.status === 'floated') {
    const tonight = game.island.visitors[game.night - 1];
    return `${tonight.name ?? CRITTERS[tonight.kind].nickname} would float away`;
  }
  const chime = pod.halves.some(half => half.chime);
  const names = new Set<string>(), notes = new Set<string>();
  for (const kind of adviceOrder) {
    const definition = CRITTERS[kind];
    const habitat = pod.halves.some(half => definition.terrains.includes(half.terrain));
    const quietWarning = kind === 'tortoise' && chime;
    // Ringo can settle on any terrain, but only chimes earn him hearts.
    if (kind === 'goat-kid' && !chime) continue;
    if (!habitat && !quietWarning) continue;
    for (const [index, visitor] of game.island.visitors.entries()) {
      if (visitor.kind !== kind) continue;
      const resident = game.residents.find(r => r.id === visitor.id);
      if (!resident && index < game.night - 1) continue;
      const name = visitor.name ?? definition.nickname;
      if (quietWarning) {
        notes.add(`${name} needs quiet`);
        continue;
      }
      if (aim) {
        // A general offer can help elsewhere. For this placement, use actual
        // resident gains and tonight's landing, not a different legal move.
        if (resident) {
          if (!aim.residents.some(c => c.id === visitor.id && c.after > c.before)) continue;
        } else {
          if (index !== game.night - 1 || !aim.visitor.hearts) continue;
          // Credit a new landing or a gain on older terrain (such as a nearby
          // chime). An unchanged landing can already score without this pod.
          if (isPlanted(game.board, aim.visitor.at) &&
            aim.visitor.hearts <= (bestSpot(game.board, game.residents, kind)?.hearts ?? 0)) continue;
        }
      } else if (resident) {
        if (kind === 'tortoise') continue; // Extra tiles cannot undo a neighbour or chime.
        const before = heartsFor(resident, game.board, game.residents);
        if (!legalPlacements(game.board, pod).some(move =>
          heartsFor(resident, placePod(game.board, move), game.residents) > before)) continue;
      }
      if (kind === 'goat-kid') notes.add(`${name} likes chimes`);
      else names.add(name);
    }
  }
  const cues = names.size ? [`Helps ${[...names].join(', ')}`, ...notes] : [...notes];
  return cues.join(' · ') || 'Adds terrain';
}

// Hover, focus and rotation all share an immutable evening snapshot.
const advice = new WeakMap<GameState, readonly string[]>();

function offerCues(game: GameState): readonly string[] {
  const cached = advice.get(game);
  if (cached) return cached;
  const cues = game.drift.pods.map(pod => helpsCue(game, pod));
  advice.set(game, cues);
  return cues;
}

/** The tray derives all labels and hooks from the live controller offer. */
export function trayPresentation(state: EveningController) {
  const cues = [...offerCues(state.game)];
  const slot = state.selection?.slot ?? null;
  const direction = state.selection?.direction ?? null;
  const locked = state.game.history.length > 0;
  const dawn = state.game.phase === 'dawn';
  if (!locked && !dawn && state.selection?.anchor) {
    const prediction = livePreview(state);
    cues[state.selection.slot] = prediction ? helpsCue(state.game, state.selection.pod, prediction) : 'Does not fit';
  }
  const reason = dawn ? 'the garden is complete at dawn' : 'tonight\'s pod is planted';
  return {
    slot, direction, locked, dawn,
    offers: state.game.drift.pods.map((pod, i) => ({
      id: pod.id, selected: slot === i && !dawn,
      halves: pod.halves.map(half => ({ terrain: half.terrain, chime: half.chime, mark: TERRAIN_MARKS[half.terrain] })),
      angle: slot === i && direction && !dawn ? -direction * 60 : 0,
      helps: cues[i],
      label: `Pod ${i + 1}: ${pod.halves.map(half => `${half.terrain}${half.chime ? ' with wind chime' : ''}`).join(' and ')}.${cues[i] ? ` ${cues[i]}.` : ''}${locked || dawn ? ` Unavailable: ${reason}.` : ''}`,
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
    if (e.defaultPrevented || e.key.toLowerCase() !== 'r' || e.repeat || e.isComposing ||
      e.ctrlKey || e.metaKey || e.altKey || busy || !state.selection) return;
    if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input, textarea, select'))) return;
    e.preventDefault();
    turn();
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
