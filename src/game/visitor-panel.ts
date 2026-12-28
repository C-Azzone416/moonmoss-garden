import { visibleVisitors, type GameState } from '../rules/game';
import { allHearts, CRITTERS, type CritterKind } from '../rules/critters';
import { type Preview } from '../rules/preview';
import { type Terrain } from '../rules/island';
import { createCritterIcon } from './critter-art';
import { CHIME_MARK, TERRAIN_MARKS } from './drift-tray';
import { departedNotes, habitatText, HEART_RULES, heartsText } from './heart-reasons';
import { homePickerModel } from './home-picker';
import { cellName } from './placement-fit';
import { residentName } from './resident-detail';

type PrefIcon = Terrain | 'chime';
const earnIcons: Record<CritterKind, readonly PrefIcon[]> = { 'roly-poly': ['moss'], axolotl: ['pond'], 'goat-kid': ['chime'], tortoise: [] };

/** Where a visitor can settle, then how it earns hearts, as short icon-and-text lines from the rules. */
export function visitorPrefs(kind: CritterKind) {
  const habitat = habitatText(kind), anywhere = habitat === 'anywhere planted';
  return [
    { icons: anywhere ? [] : CRITTERS[kind].terrains,
      text: anywhere ? 'Settles on any free planted tile.' : `Needs a free ${habitat} tile to settle.` },
    { icons: earnIcons[kind], text: HEART_RULES[kind].gives },
  ];
}

function prefIcon(icon: PrefIcon): HTMLElement {
  const span = document.createElement('span');
  span.setAttribute('aria-hidden', 'true');
  if (icon === 'chime') { span.className = 'chime-key'; span.textContent = CHIME_MARK; return span; }
  span.className = `pod-half ${icon}`;
  span.innerHTML = `<svg viewBox="0 0 32 36" aria-hidden="true"><path d="${TERRAIN_MARKS[icon]}"/></svg>`;
  return span;
}

/** Choose islands in the picker's phase: the pod is planted, or no offered pod fits. The picker owns the prompt then. */
export function homePickerOwnsPrompt(state: GameState): boolean {
  return homePickerModel(state) !== null;
}

/** After planting, the panel points at the next step instead of the preview prompt. */
export function plantedMessage(state: GameState): string | undefined {
  // On choose islands the home picker owns the planted prompt; say nothing here.
  if (state.island.settlement === 'choose') return undefined;
  return `Press Nightfall to see if ${(state.island.visitors[state.night - 1].name ?? CRITTERS[state.island.visitors[state.night - 1].kind].nickname)} settles.`;
}

/** A rules preview plus the biggest moss patch before and after, for the score half of dawn. */
export type PanelPreview = Preview & { readonly moss?: { readonly before: number; readonly after: number } };

const signed = (n: number) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
const change = (before: number, after: number) => after === before ? `${before} (no change)` : `${before} → ${after} (${signed(after - before)})`;

/** Text-only presentation data, also useful to non-DOM consumers. */
export function visitorPanelContent(state: GameState, preview?: PanelPreview | null, message?: string) {
  const visitors = state.phase === 'dawn' ? [] : visibleVisitors(state).slice(0, 2);
  const entries = visitors.map((visitor, index) => ({
    critter: visitor.kind,
    name: visitor.name ?? CRITTERS[visitor.kind].nickname,
    title: `${visitor.name ?? CRITTERS[visitor.kind].nickname} · Night ${state.night + index}${index ? '' : ' · Tonight'}`,
    prefs: visitorPrefs(visitor.kind),
  }));
  // Put the current prediction and totals first, even when the panel has to scroll.
  const details: string[] = [];
  if (preview && entries.length) {
    // Compare two authoritative snapshots: now, and after planting here plus tonight's Nightfall.
    const v = preview.visitor;
    // Before the player chooses, the preview uses the home that earns the most hearts tonight.
    const choose = state.island.settlement === 'choose';
    details.push(choose && v.status === 'settled' ? 'Preview using the home with the most hearts:' : 'If you plant here, after tonight:');
    details.push(v.status === 'settled'
      ? `${entries[0].name} would settle at ${cellName(state.island.shape, v.at)} with ${heartsText(v.hearts)}.`
      : `${entries[0].name} would float away with 0 hearts.`);
    if (preview.dawn) {
      const { total, stars, fullMoon } = preview.dawn;
      details.push(`${choose ? 'Projected Dawn total' : 'Dawn total'} ${total} · ${stars} ${stars === 1 ? 'star' : 'stars'} · Full Moon +${fullMoon}`);
    }
    // Choose islands show only what this placement changes; classic keeps every row.
    const changed = (before: number, after: number) => !choose || before !== after;
    if (changed(preview.total.before, preview.total.after)) details.push(`Garden hearts: ${change(preview.total.before, preview.total.after)}.`);
    if (preview.moss && changed(preview.moss.before, preview.moss.after)) details.push(`Biggest moss patch: ${change(preview.moss.before, preview.moss.after)}.`);
    const now = allHearts(state.board, state.residents);
    for (const resident of state.residents) {
      const before = now.get(resident.id)!;
      const after = preview.residents.find(c => c.id === resident.id)?.after ?? before;
      if (choose && after === before) continue;
      details.push(`${residentName(state, resident)}: ${after === before ? `${heartsText(before)} (no change)` : `${before} → ${heartsText(after)} (${signed(after - before)})`}.`);
    }
  }
  details.push(...departedNotes(state));
  const reportStart = details.length;
  if (message && !preview?.dawn) details.push(...message.split('\n'));
  if (!preview && entries.length && !message && !homePickerOwnsPrompt(state)) {
    details.push('Place a pod to preview tonight.');
  }
  return { entries, details, reportStart };
}

export function createVisitorPanel(initial: GameState, preview?: PanelPreview | null): {
  element: HTMLElement;
  update(state: GameState, preview?: PanelPreview | null, message?: string): void;
  destroy(): void;
} {
  const element = document.createElement('section');
  element.setAttribute('aria-label', 'Visitors');
  const lineup = document.createElement('div');
  const outcome = document.createElement('div');
  outcome.setAttribute('aria-live', 'polite');
  element.append(lineup, outcome);
  let lastDetails: string[] = [];
  const update = (state: GameState, nextPreview?: PanelPreview | null, message?: string) => {
    const { entries, details, reportStart } = visitorPanelContent(state, nextPreview, message);
    lineup.replaceChildren();
    const heading = document.createElement('h2');
    heading.textContent = 'Visitors';
    lineup.append(heading);
    if (entries.length) {
      const list = document.createElement('ol');
      entries.forEach((entry, index) => {
        const item = document.createElement('li');
        item.className = 'visitor-entry';
        item.dataset.kind = entry.critter;
        const title = document.createElement('h3');
        title.textContent = entry.title;
        const text = document.createElement('div');
        // Only tonight's visitor states its wishes; later arrivals get theirs on their own night.
        text.append(title, ...(index ? [] : entry.prefs).map(pref => {
          const line = document.createElement('p');
          line.className = 'visitor-pref';
          line.append(...pref.icons.map(prefIcon), pref.text);
          return line;
        }));
        // The name is in the heading, so the art is decorative.
        item.append(createCritterIcon(entry.critter, true), text);
        list.append(item);
      });
      lineup.append(list);
    }
    // In compact layouts the prediction comes first, above the scrollable lineup.
    if (nextPreview) element.scrollTop = 0;
    // Keep the live region mounted and avoid repeating an unchanged prediction.
    if (details.length === lastDetails.length && details.every((line, i) => line === lastDetails[i])) return;
    lastDetails = details;
    outcome.replaceChildren(...details.map((detail, i) => {
      const paragraph = document.createElement('p');
      if (message && !state.history.length && i >= reportStart) paragraph.className = 'arrival-report';
      paragraph.textContent = detail;
      return paragraph;
    }));
  };
  update(initial, preview);
  return { element, update, destroy: () => element.remove() };
}
