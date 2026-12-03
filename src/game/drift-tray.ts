import { rotate, select, type EveningController } from './evening-controller';

/** The tray derives all labels and hooks from the live controller offer. */
export function trayPresentation(state: EveningController) {
  const slot = state.selection?.slot ?? null;
  const direction = state.selection?.direction ?? null;
  return {
    slot, direction,
    offers: state.game.drift.pods.map((pod, i) => ({
      id: pod.id, selected: slot === i,
      halves: pod.halves.map(half => ({ terrain: half.terrain, chime: half.chime })),
      label: `Pod ${i + 1}: ${pod.halves.map(half => `${half.terrain}${half.chime ? ' with chime' : ''}`).join(' and ')}`,
    })),
    status: slot === null ? 'Choose a pod from the drift.' : `Pod ${slot + 1} selected. Direction ${direction} of 5.`,
  };
}

export function createDriftTray(initial: EveningController, update: (state: EveningController) => void) {
  let state = initial;
  const tray = document.createElement('section');
  tray.className = 'drift-tray';
  tray.setAttribute('aria-label', 'Development drift tray');
  tray.innerHTML = '<div class="drift-heading"><div><strong>Evening drift</strong><small>Development fixture · selection and rotation only</small></div><button type="button" class="rotate">Rotate</button></div><div class="drift-offers"></div><output class="drift-status" role="status" aria-live="polite"></output>';
  const offers = tray.querySelector<HTMLElement>('.drift-offers')!;
  const status = tray.querySelector<HTMLOutputElement>('.drift-status')!;
  const rotateButton = tray.querySelector<HTMLButtonElement>('.rotate')!;
  function render() {
    const model = trayPresentation(state);
    tray.dataset.selected = model.slot === null ? 'none' : String(model.slot);
    tray.dataset.direction = model.direction === null ? 'none' : String(model.direction);
    tray.dataset.offers = JSON.stringify(model.offers.map(offer => offer.id));
    status.textContent = model.status;
    rotateButton.disabled = model.slot === null;
    const focusedSlot = (document.activeElement as HTMLElement | null)?.dataset.slot;
    offers.replaceChildren(...model.offers.map((offer, i) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'pod-card';
      button.dataset.slot = String(i); button.dataset.podId = offer.id;
      button.setAttribute('aria-label', offer.label);
      button.setAttribute('aria-pressed', String(offer.selected));
      const pair = document.createElement('span'); pair.className = 'pod-pair'; pair.setAttribute('aria-hidden', 'true');
      for (const half of offer.halves) {
        const tile = document.createElement('span'); tile.className = `pod-half ${half.terrain}`;
        tile.textContent = half.chime ? '✦' : ''; pair.appendChild(tile);
      }
      const name = document.createElement('span'); name.textContent = `Pod ${i + 1}`;
      button.append(pair, name); button.addEventListener('click', () => change(select(state, i)));
      return button;
    }));
    if (focusedSlot !== undefined) offers.querySelector<HTMLButtonElement>(`[data-slot="${focusedSlot}"]`)?.focus();
  }
  function change(next: EveningController) { state = next; render(); update(state); }
  function turn() { if (state.selection) change(rotate(state)); }
  rotateButton.addEventListener('click', turn);
  window.addEventListener('keydown', e => {
    if (e.key.toLowerCase() === 'r' && !e.repeat && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); turn(); }
  });
  window.addEventListener('contextmenu', e => { if (state.selection) { e.preventDefault(); turn(); } });
  render();
  return tray;
}
