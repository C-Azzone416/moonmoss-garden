import { expect, it } from 'vitest';
import { visitorPanelContent, createVisitorPanel, plantedMessage } from '../../src/game/visitor-panel';
import { type GameState } from '../../src/rules/game';
import { type CritterKind } from '../../src/rules/critters';

const kinds: CritterKind[] = ['roly-poly', 'axolotl', 'goat-kid', 'tortoise'];
const state = (night = 1) => ({
  phase: 'evening', night,
  island: { shape: { nights: 3 }, visitors: kinds.map((kind, i) => ({ id: String(i), kind })) },
  residents: [{ id: 'resident', kind: 'tortoise', hex: { q: 0, r: 0 } }],
} as unknown as GameState);

it('presents all kinds and their wishes in arrival order', () => {
  const names = kinds.map((_, i) => visitorPanelContent(state(i + 1)).entries[0]);
  expect(names.map(n => n.name)).toEqual(['Pip', 'Nib', 'Ringo', 'Pebble']);
  expect(names.map(n => n.initial)).toEqual(['P', 'N', 'R', 'P']);
  expect(names.every(n => n.wish.startsWith('Wishes'))).toBe(true);
  expect(visitorPanelContent(state()).entries.map(n => n.name)).toEqual(['Pip', 'Nib']);
  expect(visitorPanelContent(state()).details).toContain('Place a pod to preview tonight.');
});

it('tells the player what to do after planting', () => {
  expect(plantedMessage(state(2))).toBe('Pod planted. Press Nightfall to see if Nib settles.');
  const details = visitorPanelContent(state(2), null, plantedMessage(state(2))).details;
  expect(details).toEqual(['Pod planted. Press Nightfall to see if Nib settles.']);
});

it('describes settled and floated previews and resident changes', () => {
  const base = { residents: [{ id: 'resident', before: 3, after: 2 }], total: { before: 3, after: 4 } };
  const settled = visitorPanelContent(state(), { ...base, visitor: { status: 'settled', at: { q: 1, r: -2 }, hearts: 2 } });
  expect(settled.details.join(' ')).toContain('Pip would settle here with 2 hearts.');
  expect(settled.details.join(' ')).not.toMatch(/\(1, -2\)/);
  const one = visitorPanelContent(state(), { ...base, visitor: { status: 'settled', at: { q: 1, r: -2 }, hearts: 1 } });
  expect(one.details.join(' ')).toContain('Pip would settle here with 1 heart.');
  expect(settled.details.join(' ')).toContain('Pebble would lose 1 heart');
  expect(settled.details.join(' ')).toContain('3 → 4');
  expect(visitorPanelContent(state(), { ...base, visitor: { status: 'floated', hearts: 0 } }).details[0]).toContain('float away');
});

it('uses text nodes, updates, and removes its semantic section', () => {
  class Element {
    children: Element[] = []; textContent = ''; attributes: Record<string, string> = {}; removed = false;
    constructor(public tag: string) {}
    setAttribute(k: string, v: string) { this.attributes[k] = v; }
    append(...nodes: Element[]) { this.children.push(...nodes); }
    replaceChildren() { this.children = []; }
    remove() { this.removed = true; }
  }
  const old = globalThis.document;
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: (tag: string) => new Element(tag) } });
  try {
    const panel = createVisitorPanel(state());
    const root = panel.element as unknown as Element;
    expect(root.tag).toBe('section');
    expect(root.attributes['aria-label']).toBe('Visitors');
    expect(root.children[1].tag).toBe('ol');
    panel.update(state(2), null, '<img src=x>');
    expect(root.children[2].children[0].textContent).toBe('<img src=x>');
    expect(root.children[2].children[0].children).toHaveLength(0);
    panel.destroy();
    expect(root.removed).toBe(true);
  } finally { Object.defineProperty(globalThis, 'document', { configurable: true, value: old }); }
});
