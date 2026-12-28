import './home-picker.css';
import { CRITTERS } from '../rules/critters';
import { dawnScore } from '../rules/dawn';
import { eveningHomes, type GameState } from '../rules/game';
import { hexEquals, hexKey, type Hex } from '../rules/hex';
import { noPodFits } from '../rules/pods';
import { heartsText } from './heart-reasons';
import { planNightfall } from './nightfall-motion';
import { cellName } from './placement-fit';

export interface HomeOption { readonly at: Hex; readonly hearts: number; readonly key: string; readonly label: string }
export interface HomePickerModel {
  /** Why the choice is being asked now: the pod is planted, or no offered pod fits. */
  readonly reason: 'planted' | 'no-fit';
  readonly visitor: string;
  /** Eligible homes, best first. Empty means tonight's visitor floats away and nothing needs choosing. */
  readonly homes: readonly HomeOption[];
  /** True when Nightfall must wait for a choice. */
  readonly required: boolean;
  /** Changes whenever the set of choices changes (night, board). Used to keep the DOM stable otherwise. */
  readonly signature: string;
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const visitorName = (game: GameState) => {
  const visitor = game.island.visitors[game.night - 1];
  return visitor.name ?? CRITTERS[visitor.kind].nickname;
};

/** "Row 2, spot 3 · 2 hearts" — also the accessible name of the choice. */
export function homeLabel(game: GameState, at: Hex, hearts: number): string {
  return `${sentence(cellName(game.island.shape, at))} · ${heartsText(hearts)}`;
}

/**
 * The explicit-home question, or null when it is not being asked: only 'choose' islands, only in
 * evening, and only once the pod is planted or no offered pod can be (the rules' own no-fit test).
 */
const models = new WeakMap<GameState, HomePickerModel | null>();
export function homePickerModel(game: GameState): HomePickerModel | null {
  // GameState is immutable, so the (fit-scanning) answer is computed once per snapshot.
  if (models.has(game)) return models.get(game)!;
  const model = computeModel(game);
  models.set(game, model);
  return model;
}

function computeModel(game: GameState): HomePickerModel | null {
  if (game.island.settlement !== 'choose' || game.phase !== 'evening') return null;
  const planted = game.history.length > 0;
  if (!planted && !noPodFits(game.board, game.drift.pods)) return null;
  const homes = eveningHomes(game).map(spot => Object.freeze({ at: spot.at, hearts: spot.hearts,
    key: hexKey(spot.at), label: homeLabel(game, spot.at, spot.hearts) }));
  return Object.freeze({ reason: planted ? 'planted' : 'no-fit', visitor: visitorName(game), homes: Object.freeze(homes),
    required: homes.length > 0, signature: `${game.night}|${planted}|${homes.map(h => h.key).join(';')}` });
}

/** One authoritative choice: it survives only while it is still an eligible home. */
export function reconcileHome(model: HomePickerModel | null, chosen: Hex | null): Hex | null {
  if (!model || !chosen) return null;
  return model.homes.find(h => hexEquals(h.at, chosen))?.at ?? null;
}

/** Whether Nightfall may start, and the exact home to hand the rules. */
export function nightfallGate(game: GameState, chosen: Hex | null):
  { readonly ok: true; readonly home?: Hex } | { readonly ok: false; readonly reason: string } {
  if (game.phase !== 'evening') return { ok: false, reason: 'The garden is complete.' };
  const model = homePickerModel(game);
  if (game.island.settlement === 'choose') {
    if (!model) return { ok: false, reason: 'Plant a pod first.' };
    if (!model.required) return { ok: true };
    const home = reconcileHome(model, chosen);
    return home ? { ok: true, home } : { ok: false, reason: `Choose a home for ${model.visitor} first.` };
  }
  return game.history.length ? { ok: true } : { ok: false, reason: 'Plant a pod first.' };
}

/** The picker's short note. On no-fit the tray says the rest, so this only explains a disabled Nightfall. */
export function homePrompt(model: HomePickerModel, chosen = false): string {
  if (model.reason === 'no-fit') return model.homes.length && !chosen ? 'Choose a home to enable Nightfall.' : '';
  if (!model.homes.length) return `${sentence(model.visitor)} has no free home and will float away. Press Nightfall.`;
  // The legend says whose home is being chosen and the tray says the pod is planted.
  return 'Press Nightfall once a home is chosen.';
}

/** The tray's next step on an evening when no offered pod can be planted. */
export function noFitStatus(model: HomePickerModel, chosen = false): string {
  const next = !model.homes.length ? `${sentence(model.visitor)} has no free home and will float away. Press Nightfall.`
    : chosen ? `Home picked for ${model.visitor}. Press Nightfall.`
    : `Pick a glowing hex or a listed home for ${model.visitor}, then press Nightfall.`;
  return `No pod fits tonight. ${next}`;
}

/** What the chosen home would do, straight from the rules' own Nightfall. Null when nothing is chosen. */
export function chosenSummary(game: GameState, model: HomePickerModel, chosen: Hex | null): string {
  const home = reconcileHome(model, chosen);
  if (!home) return '';
  const option = model.homes.find(h => hexEquals(h.at, home))!;
  const plan = planNightfall(game, home);
  const parts = [`${model.visitor} would settle at ${option.label}.`];
  for (const change of plan.residents) {
    const name = game.residents.find(r => r.id === change.id);
    const visitor = name ? (game.island.visitors.find(v => v.id === name.id)?.name ?? CRITTERS[name.kind].nickname) : change.id;
    parts.push(`${visitor}: ${heartsText(change.before)} → ${heartsText(change.after)}.`);
  }
  if (plan.finalState.phase === 'dawn') parts.push(`Final score would be ${dawnScore(plan.finalState).total}.`);
  return parts.join(' ');
}

let pickerId = 0;

export interface HomePickerOptions {
  /** The tray explains the next step, including a no-home departure. */
  readonly statusId: string;
  onChoose(home: Hex): void;
  /** The picker's own Nightfall button is the one used in choose mode, planted or no-fit. */
  onNightfall(): void;
}

/**
 * Native radio group for tonight's home. The DOM is rebuilt only when the set of choices changes, so
 * hover, rerenders and status updates never move focus. Nothing is selected until the player chooses.
 */
export function createHomePicker(options: HomePickerOptions) {
  const id = ++pickerId;
  const element = document.createElement('fieldset');
  element.className = 'home-picker';
  element.hidden = true;
  const legend = document.createElement('legend');
  const note = document.createElement('p');
  note.className = 'home-picker-note';
  note.id = `home-picker-note-${id}`;
  const list = document.createElement('div');
  list.className = 'home-picker-options';
  const summary = document.createElement('p');
  summary.className = 'home-picker-summary';
  summary.setAttribute('role', 'status');
  summary.setAttribute('aria-live', 'polite');
  const nightfall = document.createElement('button');
  nightfall.type = 'button'; nightfall.className = 'home-picker-nightfall primary'; nightfall.hidden = true;
  nightfall.textContent = 'Nightfall';
  element.setAttribute('aria-describedby', note.id);
  element.append(legend, note, list, nightfall, summary);
  nightfall.addEventListener('click', () => options.onNightfall());
  let signature = '', inputs: HTMLInputElement[] = [], busy = false;

  function rebuild(model: HomePickerModel) {
    signature = model.signature;
    inputs = model.homes.map(home => {
      const label = document.createElement('label');
      label.className = 'home-picker-option';
      const input = document.createElement('input');
      input.type = 'radio'; input.name = `home-picker-${id}`; input.value = home.key;
      input.addEventListener('change', () => { if (input.checked && !busy) options.onChoose(home.at); });
      const text = document.createElement('span');
      text.textContent = home.label;
      label.append(input, text);
      return input;
    });
    list.replaceChildren(...inputs.map(input => input.parentElement!));
    // A previous night's choice can leave the new best home above the list viewport.
    list.scrollTop = 0;
    // On no-fit the note sits below the scrolling choices, so the reason stays beside Nightfall.
    element.insertBefore(note, model.reason === 'no-fit' ? nightfall : list);
  }

  return {
    element,
    /** Cheap and idempotent; call after any state change. */
    update(model: HomePickerModel | null, chosen: Hex | null, state: { busy?: boolean; summary?: string } = {}) {
      busy = !!state.busy;
      element.hidden = !model;
      if (!model) { if (signature) { list.replaceChildren(); inputs = []; signature = ''; } summary.textContent = ''; nightfall.hidden = true; return; }
      if (model.signature !== signature) rebuild(model);
      legend.textContent = model.homes.length ? `Choose tonight's home for ${model.visitor}` : `${model.visitor} has nowhere to settle`;
      note.textContent = homePrompt(model, !!chosen);
      note.hidden = !note.textContent;
      const key = chosen ? hexKey(chosen) : null;
      model.homes.forEach((home, i) => { inputs[i].checked = home.key === key; inputs[i].disabled = busy; });
      element.disabled = busy;
      const text = state.summary ?? '';
      if (summary.textContent !== text) summary.textContent = text;
      nightfall.hidden = false;
      if (model.reason === 'no-fit') nightfall.setAttribute('aria-describedby', options.statusId);
      else nightfall.removeAttribute('aria-describedby');
      nightfall.disabled = busy || (model.required && !chosen);
    },
    /** Focus the first choice (or the checked one) for a new keyboard flow. */
    focus(): boolean {
      if (element.hidden) return false;
      const target = inputs.find(i => i.checked && !i.disabled) ?? inputs.find(i => !i.disabled) ?? (nightfall.hidden ? null : nightfall);
      target?.focus();
      return !!target && document.activeElement === target;
    },
    contains(node: Node | null) { return !!node && element.contains(node); },
    destroy() { element.remove(); },
  };
}
