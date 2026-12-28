import { CRITTERS, type Critter } from '../rules/critters';
import type { GameState } from '../rules/game';
import type { Hex } from '../rules/hex';
import type { Preview } from '../rules/preview';
import { createCritterIcon } from './critter-art';
import { BOARD_HEX_SIZE } from './critter-presentation';
import { hexCenter } from './geometry';
import { heartsText } from './heart-reasons';
import { cellName } from './placement-fit';
import { residentDetail, residentName } from './resident-detail';
import { visitorPrefs } from './visitor-panel';
import './resident-inspector.css';

let inspectorId = 0;

/** Native buttons over the painted tokens. They receive the click instead of the planting/home canvas. */
export function createResidentInspector(slot: HTMLElement, bounds: { minX: number; minY: number; maxX: number; maxY: number }, hud: HTMLElement) {
  const layer = document.createElement('div');
  layer.className = 'resident-layer';
  slot.append(layer);
  // Map board-local units to the same centred rectangle as Pixi, including desktop zoom.
  const width = bounds.maxX - bounds.minX, height = bounds.maxY - bounds.minY;
  function layout(slotWidth: number, slotHeight: number) {
    layer.style.width = `${100 * width / slotWidth}%`;
    layer.style.height = `${100 * height / slotHeight}%`;
  }
  function position(el: HTMLElement, hex: Hex, diameter: number, dx = 0, dy = 0) {
    const p = hexCenter(hex, BOARD_HEX_SIZE);
    el.style.left = `${100 * (p.x + dx - bounds.minX) / width}%`;
    el.style.top = `${100 * (p.y + dy - bounds.minY) / height}%`;
    el.style.width = `${100 * diameter / width}%`;
    el.style.height = `${100 * diameter / height}%`;
  }

  const panel = document.createElement('section');
  panel.className = 'resident-inspector';
  panel.id = `resident-details-${++inspectorId}`;
  panel.setAttribute('aria-label', 'Settled visitor');
  panel.tabIndex = 0;
  panel.hidden = true;
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.setAttribute('aria-label', 'Close visitor details');
  dismiss.textContent = '×';
  const detail = document.createElement('div');
  detail.id = panel.id + '-summary';
  detail.setAttribute('aria-live', 'polite');
  detail.setAttribute('aria-atomic', 'true');
  const forecast = document.createElement('p');
  forecast.className = 'resident-preview';
  forecast.id = panel.id + '-preview';
  panel.append(dismiss, detail, forecast);
  let game: GameState, preview: Preview | null;
  let open: { button: HTMLButtonElement; resident: Critter; hearts: number } | undefined;

  function project() {
    if (!open) return;
    const { resident, hearts } = open;
    const after = preview?.residents.find(change => change.id === resident.id)?.after ?? hearts;
    forecast.textContent = preview ? `Preview after Nightfall · ${heartsText(after)}` : '';
    forecast.hidden = !preview;
  }
  function close(restoreFocus = false) {
    if (!open) return;
    const { button } = open;
    open = undefined;
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-describedby');
    panel.hidden = true;
    detail.replaceChildren();
    forecast.textContent = '';
    hud.hidden = false;
    layer.querySelectorAll('.resident-mark').forEach(mark => mark.remove());
    if (restoreFocus) button.focus({ preventScroll: true });
  }
  function toggle(button: HTMLButtonElement, resident: Critter) {
    if (button.disabled || !layer.contains(button)) return;
    const same = open?.button === button;
    close();
    if (same) return;
    const { name, hearts, reason, advice, marks } = residentDetail(game, resident);
    open = { button, resident, hearts };
    button.setAttribute('aria-expanded', 'true');
    // The Visitors live region already announces every aim. Include it here for re-reading.
    button.setAttribute('aria-describedby', `${detail.id} ${forecast.id}`);
    const title = document.createElement('h2');
    title.append(createCritterIcon(resident.kind, true), `${name} · ${heartsText(hearts)}`);
    const location = document.createElement('strong');
    location.textContent = `${CRITTERS[resident.kind].name} · ${cellName(game.island.shape, resident.hex)}`;
    const prefs = document.createElement('p'), why = document.createElement('p'), outlook = document.createElement('p');
    prefs.textContent = visitorPrefs(resident.kind).map(p => p.text).join(' ');
    why.className = 'resident-reason';
    why.textContent = reason;
    if (marks.length) {
      const locations = document.createElement('span');
      locations.className = 'resident-mark-list';
      locations.textContent = ` Marked tiles include ${marks.map(h => cellName(game.island.shape, h)).join('. ')}.`;
      why.append(locations);
    }
    outlook.textContent = advice;
    hud.hidden = true;
    panel.hidden = false;
    detail.replaceChildren(title, location, prefs, why, outlook);
    project();
    panel.scrollTop = 0;
    for (const hex of marks) {
      const mark = document.createElement('span');
      mark.className = 'resident-mark';
      mark.setAttribute('aria-hidden', 'true');
      position(mark, hex, 16, -20, -13);
      layer.append(mark);
    }
  }
  function update(next: GameState, prediction: Preview | null) {
    preview = prediction;
    if (game === next) { project(); return; }
    close();
    game = next;
    layer.replaceChildren(...game.residents.map(resident => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'resident-token';
      button.setAttribute('aria-label', `Inspect ${residentName(game, resident)}, ${CRITTERS[resident.kind].name}, ${cellName(game.island.shape, resident.hex)}`);
      button.setAttribute('aria-controls', panel.id);
      button.setAttribute('aria-expanded', 'false');
      button.onclick = () => toggle(button, resident);
      position(button, resident.hex, 66);
      return button;
    }));
  }
  function setBusy(busy: boolean) {
    if (busy) close();
    for (const button of layer.querySelectorAll('button')) button.disabled = busy;
  }
  const outside = (event: MouseEvent) => {
    if (open && event.target instanceof Node && !layer.contains(event.target) && !panel.contains(event.target)) close();
  };
  const escape = (event: KeyboardEvent) => {
    if (open && event.key === 'Escape') close(panel.contains(document.activeElement) || document.activeElement === document.body);
  };
  dismiss.onclick = () => close(true);
  layer.oncontextmenu = event => event.stopPropagation();
  document.addEventListener('click', outside, true);
  document.addEventListener('keydown', escape);
  return { panel, update, setBusy, layout, destroy() {
    document.removeEventListener('click', outside, true);
    document.removeEventListener('keydown', escape);
    layer.remove();
    panel.remove();
  } };
}
