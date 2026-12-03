import { visibleVisitors, type GameState } from '../rules/game';
import { CRITTERS, type CritterKind } from '../rules/critters';
import { type Preview } from '../rules/preview';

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

/** Text-only presentation data, also useful to non-DOM consumers. */
export function visitorPanelContent(state: GameState, preview?: Preview | null, message?: string) {
  const visitors = state.phase === 'dawn' ? [] : visibleVisitors(state).slice(0, 2);
  const entries = visitors.map(visitor => ({
    name: CRITTERS[visitor.kind].nickname,
    kind: CRITTERS[visitor.kind].name,
    initial: CRITTERS[visitor.kind].nickname[0],
    wish: wishes[visitor.kind],
  }));
  const details: string[] = [];
  if (message) details.push(message);
  if (preview && entries.length) {
    const v = preview.visitor;
    details.push(v.status === 'settled'
      ? `${entries[0].name} would settle here with ${v.hearts} ${v.hearts === 1 ? 'heart' : 'hearts'}.`
      : `${entries[0].name} would float away with 0 hearts.`);
    details.push(`Total hearts: ${preview.total.before} → ${preview.total.after}.`);
    for (const change of preview.residents) {
      const resident = state.residents.find(c => c.id === change.id);
      const name = resident ? CRITTERS[resident.kind].nickname : change.id;
      const delta = change.after - change.before;
      if (delta) details.push(`${name} would ${delta > 0 ? 'gain' : 'lose'} ${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'heart' : 'hearts'} (${change.before} → ${change.after}).`);
    }
  } else if (entries.length && !message) {
    details.push('Place a pod to preview tonight.');
  }
  return { entries, details };
}

export function createVisitorPanel(initial: GameState, preview?: Preview | null): {
  element: HTMLElement;
  update(state: GameState, preview?: Preview | null, message?: string): void;
  destroy(): void;
} {
  const element = document.createElement('section');
  element.setAttribute('aria-label', 'Visitors');
  const update = (state: GameState, nextPreview?: Preview | null, message?: string) => {
    const { entries, details } = visitorPanelContent(state, nextPreview, message);
    element.replaceChildren();
    const heading = document.createElement('h2');
    heading.textContent = 'Visitors';
    element.append(heading);
    if (entries.length) {
      const list = document.createElement('ol');
      entries.forEach((entry, index) => {
        const item = document.createElement('li');
        const title = document.createElement('h3');
        title.textContent = `${index === 0 ? 'Tonight' : 'Coming up'}: ${entry.name} (${entry.kind})`;
        const wish = document.createElement('p');
        wish.textContent = entry.wish;
        item.append(title, wish);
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
