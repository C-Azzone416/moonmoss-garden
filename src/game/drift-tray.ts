import type { Direction, Pod } from '../rules/pods';
import { livePreview, rotate, select, type EveningController } from './evening-controller';
import { homePickerModel, noFitStatus } from './home-picker';
import { footprintDescription } from './placement-fit';
import { podArtLabel, podCardArtSvg, podShape, type PodShape } from './pod-card-art';
import './pod-card-art.css';

export const CHIME_MARK = '✦';

// SVG paths echo the board's terrain vocabulary; the chime remains a separate mark.
export const TERRAIN_MARKS: Record<string, string> = {
  moss: 'M8 23 L12 12 L16 23 L21 10 L24 23',
  pond: 'M6 14 Q11 9 16 14 T26 14 M8 22 Q16 17 24 22',
  moonflower: 'M16 11 a2 2 0 1 0 0.01 0 M9 17 a2 2 0 1 0 0.01 0 M23 17 a2 2 0 1 0 0.01 0 M16 23 a2 2 0 1 0 0.01 0 M16 17 a3 3 0 1 0 0.01 0',
  stone: 'M6 18 Q6 12 16 12 Q26 12 26 18 Q26 24 16 24 Q6 24 6 18 M12 18 H20',
};

export const LOCKED_STATUS = 'Pod planted for tonight.';
export const DAWN_STATUS = 'Dawn has arrived.';
export const DAWN_HEADING = 'Garden complete';
export const DAWN_HINT = 'Dawn has arrived. Your garden is complete.';

/** Terrain and chime only; what a placement does for visitors is the visitor panel's live preview. */
export const podTerrainText = (pod: Pod) => pod.halves.map(half => `${half.terrain}${half.chime ? ' with wind chime' : ''}`).join(' and ');

const cap = (terrain: string) => `${terrain[0].toUpperCase()}${terrain.slice(1)}`;
// Trihex tile art already carries its own chime mark, so the text detail does not repeat it.
const cellDetail = (cell: { terrain: string; chime: boolean }) => `${cap(cell.terrain)}${cell.chime ? ` ${CHIME_MARK}` : ''}`;

/** The tray derives all labels and hooks from the live controller offer. */
export function trayPresentation(state: EveningController, homeChosen = false) {
  const stuck = noFitModel(state);
  const selection = stuck ? null : state.selection;
  const slot = selection?.slot ?? null;
  const direction = selection?.direction ?? null;
  const locked = state.game.history.length > 0;
  const dawn = state.game.phase === 'dawn';
  // Only the aimed card gains placement text, and only when the aim cannot be planted.
  const misfit = !locked && !dawn && !!selection?.anchor && !livePreview(state) ? selection.slot : -1;
  const reason = dawn ? 'the garden is complete at dawn' : stuck ? 'no pod fits tonight' : 'tonight\'s pod is planted';
  return {
    slot, direction, locked, dawn, noFit: !!stuck,
    offers: state.game.drift.pods.map((pod, i) => {
      const aimed = slot === i && !dawn;
      const shape: PodShape = podShape(pod);
      const cells = pod.extension ? [...pod.halves, pod.extension.cell] : [...pod.halves];
      return {
        id: pod.id, selected: aimed, shape,
        // Trihex art is drawn at the real direction, so the card needs no CSS rotation.
        art: pod.extension ? podCardArtSvg(pod, { direction: (aimed && direction ? direction : 0) as Direction, size: 'desktop', marks: TERRAIN_MARKS }) : null,
        shapeWord: shape === 'pair' ? '' : ` · ${shape}`,
        // Trihex art carries its own chime mark on the tile; only pair cards get the legend chip.
        chime: !pod.extension && pod.halves.some(half => half.chime),
        halves: pod.halves.map(half => ({ terrain: half.terrain, chime: half.chime, mark: TERRAIN_MARKS[half.terrain] })),
        angle: !pod.extension && aimed && direction ? -direction * 60 : 0,
        detail: misfit === i ? 'Does not fit' : cells.map(cell => pod.extension ? cap(cell.terrain) : cellDetail(cell)).join(' + '),
        label: `Pod ${i + 1}: ${pod.extension ? podArtLabel(pod) : podTerrainText(pod)}.${misfit === i ? ' Does not fit.' : ''}${locked || dawn || stuck ? ` Unavailable: ${reason}.` : ''}`,
      };
    }),
    status: dawn ? DAWN_STATUS : stuck ? noFitStatus(stuck, homeChosen) : locked ? LOCKED_STATUS : slot === null ? 'Choose a pod from the drift.' : `Pod ${slot + 1} selected. Direction ${direction! + 1} of 6.`,
  };
}

/** The home question when no offered pod can be planted; cached per game snapshot by the picker. */
function noFitModel({ game }: EveningController) {
  const model = homePickerModel(game);
  return model?.reason === 'no-fit' ? model : null;
}

/** Which tray controls exist right now. At dawn Rotate and Skip animations are removed, not just disabled. */
export function trayControls(state: EveningController, busy = false) {
  const dawn = state.game.phase === 'dawn';
  const planted = state.game.history.length > 0;
  const stuck = !!noFitModel(state);
  return {
    rotate: { hidden: dawn, disabled: busy || !state.selection || dawn || stuck },
    rotateHint: { hidden: dawn || stuck },
    skip: { hidden: dawn, disabled: dawn },
    undo: { hidden: !planted, disabled: busy },
    // On 'choose' islands the home picker is the single Nightfall control.
    nightfall: { hidden: !planted || state.game.island.settlement === 'choose', disabled: busy },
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
  let busy = false, skipping = false, wasLocked = false, homeChosen = false;
  function render(message?: string) {
    const model = trayPresentation(state, homeChosen);
    tray.dataset.noFit = String(model.noFit);
    tray.dataset.selected = model.slot === null ? 'none' : String(model.slot);
    tray.dataset.direction = model.direction === null ? 'none' : String(model.direction);
    tray.dataset.offers = JSON.stringify(model.offers.map(offer => offer.id));
    // With no pod to plant, the next step outranks the last night's report (the visitor panel keeps it).
    const summary = message && !model.dawn && (busy || !model.noFit) ? message : model.status;
    const footprint = model.noFit ? '' : footprintDescription(state);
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
      button.type = 'button'; button.className = 'pod-card'; button.disabled = busy || model.locked || model.dawn || model.noFit;
      button.dataset.slot = String(i); button.dataset.podId = offer.id;
      button.setAttribute('aria-label', offer.label);
      button.setAttribute('aria-pressed', String(offer.selected));
      const pair = document.createElement('span'); pair.className = 'pod-pair'; pair.setAttribute('aria-hidden', 'true');
      if (offer.art) {
        // The SVG square is constant across rotations, so the card never reflows.
        pair.classList.add('pod-trihex'); pair.dataset.shape = offer.shape; pair.innerHTML = offer.art;
      } else {
        pair.style.transform = `rotate(${offer.angle}deg)`;
        for (const half of offer.halves) {
          const tile = document.createElement('span'); tile.className = `pod-half ${half.terrain}`;
          tile.innerHTML = `<svg viewBox="0 0 32 36" aria-hidden="true"><path d="${half.mark}"/></svg>`; pair.appendChild(tile);
        }
      }
      const name = document.createElement('span'); name.className = 'pod-name'; name.innerHTML = '<span class="pod-title"></span><small></small>'; name.querySelector('.pod-title')!.textContent = `Pod ${i + 1}${offer.shapeWord}`; name.querySelector('small')!.textContent = offer.detail;
      button.append(pair, name);
      // One decorative legend chip per chime-bearing card, fixed top-right and outside the rotating pair.
      if (offer.chime) {
        const chip = document.createElement('span'); chip.className = 'chime-key'; chip.setAttribute('aria-hidden', 'true'); chip.textContent = CHIME_MARK;
        button.classList.add('has-chime'); button.appendChild(chip);
      }
      button.addEventListener('click', event => {
        if (button.disabled || !offers.contains(button)) return;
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
  return { element: tray, setBusy(value: boolean) { busy = value; render(); },
    /** Only the no-fit status depends on the home choice; other statuses are left alone. */
    setHomeChosen(value: boolean) {
      if (value === homeChosen) return;
      homeChosen = value;
      const model = noFitModel(state);
      if (model && !busy) status.textContent = noFitStatus(model, value);
    },
    update(next: EveningController, message?: string) {
      if (state.game !== next.game) homeChosen = false;
      state = next;
      render(message);
    },
    destroy() { window.removeEventListener('keydown', keydown); window.removeEventListener('contextmenu', contextmenu); tray.remove(); } };
}
