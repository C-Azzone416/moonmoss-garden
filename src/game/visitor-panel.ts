import { visibleVisitors, type GameState } from '../rules/game';
import { allHearts, CRITTERS, type CritterKind } from '../rules/critters';
import { type Preview } from '../rules/preview';
import { createCritterIcon, critterLabel } from './critter-art';
import { heartsText } from './heart-reasons';

const wishes: Record<CritterKind, string> = {
  'roly-poly': 'Wishes for a large patch of moss.',
  axolotl: 'Wishes for pond tiles nearby.',
  'goat-kid': 'Wishes for wind chimes nearby.',
  tortoise: 'Wishes for a quiet spot away from neighbours and wind chimes.',
};

/** After planting, the panel points at the next step instead of the preview prompt. */
export function plantedMessage(state: GameState): string {
  return `Pod planted. Press Nightfall to see if ${CRITTERS[state.island.visitors[state.night - 1].kind].nickname} settles.`;
}

/** A rules preview plus the biggest moss patch before and after, for the score half of dawn. */
export type PanelPreview = Preview & { readonly moss?: { readonly before: number; readonly after: number } };

const signed = (n: number) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
const change = (before: number, after: number) => after === before ? `${before} (no change)` : `${before} → ${after} (${signed(after - before)})`;

/** Text-only presentation data, also useful to non-DOM consumers. */
export function visitorPanelContent(state: GameState, preview?: PanelPreview | null, message?: string, showLineup = false) {
  const visitors = state.phase === 'dawn' ? [] : visibleVisitors(state).slice(0, showLineup ? 3 : 2);
  const entries = visitors.map(visitor => ({
    critter: visitor.kind,
    name: CRITTERS[visitor.kind].nickname,
    kind: CRITTERS[visitor.kind].name,
    label: critterLabel(visitor.kind),
    wish: wishes[visitor.kind],
  }));
  const details: string[] = [];
  if (message) details.push(...message.split('\n'));
  if (preview && entries.length) {
    // Compare two authoritative snapshots: now, and after planting here plus tonight's Nightfall.
    details.push('If you plant here, after tonight:');
    const v = preview.visitor;
    details.push(v.status === 'settled'
      ? `${entries[0].name} would settle here with ${heartsText(v.hearts)}.`
      : `${entries[0].name} would float away with 0 hearts.`);
    const now = allHearts(state.board, state.residents);
    for (const resident of state.residents) {
      const before = now.get(resident.id)!;
      const after = preview.residents.find(c => c.id === resident.id)?.after ?? before;
      details.push(`${CRITTERS[resident.kind].nickname}: ${after === before ? `${heartsText(before)} (no change)` : `${before} → ${after} hearts (${signed(after - before)})`}.`);
    }
    details.push(`Garden hearts: ${change(preview.total.before, preview.total.after)}.`);
    if (preview.moss) details.push(`Biggest moss patch: ${change(preview.moss.before, preview.moss.after)}.`);
  } else if (entries.length && !message) {
    details.push('Place a pod to preview tonight.');
  }
  return { entries, details };
}

export function createVisitorPanel(initial: GameState, preview?: PanelPreview | null, planClue?: string): {
  element: HTMLElement;
  update(state: GameState, preview?: PanelPreview | null, message?: string): void;
  destroy(): void;
} {
  const element = document.createElement('section');
  element.setAttribute('aria-label', 'Visitors');
  const update = (state: GameState, nextPreview?: PanelPreview | null, message?: string) => {
    const { entries, details } = visitorPanelContent(state, nextPreview, message, !!planClue);
    element.replaceChildren();
    const heading = document.createElement('h2');
    heading.textContent = 'Visitors';
    element.append(heading);
    if (planClue && state.phase !== 'dawn') {
      const clue = document.createElement('p');
      clue.className = 'plan-clue';
      clue.textContent = planClue;
      element.append(clue);
    }
    if (entries.length) {
      const list = document.createElement('ol');
      entries.forEach((entry, index) => {
        const item = document.createElement('li');
        item.className = 'visitor-entry';
        item.dataset.kind = entry.critter;
        const title = document.createElement('h3');
        title.textContent = `${index === 0 ? 'Tonight' : 'Coming up'}${planClue ? ` · Night ${state.night + index}` : ''}: ${entry.name} (${entry.kind})`;
        const wish = document.createElement('p');
        wish.textContent = entry.wish;
        const text = document.createElement('div');
        text.append(title, wish);
        item.append(createCritterIcon(entry.critter), text);
        list.append(item);
      });
      element.append(list);
    }
    const outcome = document.createElement('div');
    outcome.setAttribute('aria-live', 'polite');
    for (const detail of details) {
      const paragraph = document.createElement('p');
      paragraph.textContent = detail;
      outcome.append(paragraph);
    }
    element.append(outcome);
  };
  update(initial, preview);
  return { element, update, destroy: () => element.remove() };
}
