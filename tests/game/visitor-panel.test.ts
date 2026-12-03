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
  expect(names.map(n => n.critter)).toEqual(kinds);
  expect(names.map(n => n.label)).toEqual(['Pip the roly-poly', 'Nib the axolotl', 'Ringo the goat kid', 'Pebble the tortoise']);
  expect(names.every(n => !('initial' in n))).toBe(true);
  expect(names.every(n => n.wish.startsWith('Wishes'))).toBe(true);
  expect(visitorPanelContent(state()).entries.map(n => n.name)).toEqual(['Pip', 'Nib']);
  expect(visitorPanelContent(state()).details).toContain('Place a pod to preview tonight.');
});

it('tells the player what to do after planting', () => {
  expect(plantedMessage(state(2))).toBe('Pod planted. Press Nightfall to see if Nib settles.');
  const details = visitorPanelContent(state(2), null, plantedMessage(state(2))).details;
  expect(details).toEqual(['Pod planted. Press Nightfall to see if Nib settles.']);
});

it('describes the visitor outcome, every resident\'s hearts now and after tonight, garden hearts and moss patch', () => {
  // The resident tortoise sits alone on the mooring (no board cells needed), so it has 3 hearts now.
  const base = { residents: [{ id: 'resident', before: 3, after: 2 }], total: { before: 3, after: 4 }, moss: { before: 2, after: 4 } };
  const withBoard = (night = 1) => ({ ...state(night), board: { island: {}, cells: new Map() } } as unknown as GameState);
  const settled = visitorPanelContent(withBoard(), { ...base, visitor: { status: 'settled', at: { q: 1, r: -2 }, hearts: 2 } });
  expect(settled.details).toEqual([
    'If you plant here, after tonight:',
    'Pip would settle here with 2 hearts.',
    'Pebble: 3 → 2 hearts (−1).',
    'Garden hearts: 3 → 4 (+1).',
    'Biggest moss patch: 2 → 4 (+2).',
  ]);
  expect(settled.details.join(' ')).not.toMatch(/\(1, -2\)|because|caused/);
  const one = visitorPanelContent(withBoard(), { ...base, residents: [], total: { before: 3, after: 4 }, moss: { before: 2, after: 2 }, visitor: { status: 'settled', at: { q: 1, r: -2 }, hearts: 1 } });
  expect(one.details).toEqual([
    'If you plant here, after tonight:', 'Pip would settle here with 1 heart.', 'Pebble: 3 hearts (no change).',
    'Garden hearts: 3 → 4 (+1).', 'Biggest moss patch: 2 (no change).',
  ]);
  expect(visitorPanelContent(withBoard(), { ...base, visitor: { status: 'floated', hearts: 0 } }).details[1]).toBe('Pip would float away with 0 hearts.');
});

it('shows a Nightfall report one sentence per line', () => {
  expect(visitorPanelContent(state(2), null, 'Pip settled with 1 heart because its moss patch is 2 hexes.\nWould have helped: 2 more moss hexes joined to Pip\'s patch (+1 heart).').details)
    .toEqual(['Pip settled with 1 heart because its moss patch is 2 hexes.', 'Would have helped: 2 more moss hexes joined to Pip\'s patch (+1 heart).']);
});

it('uses text nodes, updates, and removes its semantic section', () => {
  class Element {
    children: Element[] = []; textContent = ''; attributes: Record<string, string> = {}; removed = false;
    className = ''; title = ''; innerHTML = ''; dataset: Record<string, string> = {};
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
    const [tonight, next] = root.children[1].children;
    expect(tonight.dataset.kind).toBe('roly-poly');
    const [icon, text] = tonight.children;
    expect(icon.attributes).toMatchObject({ role: 'img', 'aria-label': 'Pip the roly-poly' });
    expect(icon.title).toBe('Pip the roly-poly');
    expect(icon.innerHTML).toMatch(/^<svg[^>]*aria-hidden="true"/);
    expect(text.children.map(c => c.textContent)).toEqual(['Tonight: Pip (Roly-poly)', 'Wishes for a large patch of moss.']);
    expect(next.children[0].attributes['aria-label']).toBe('Nib the axolotl');
    expect(next.children[1].children[0].textContent).toBe('Coming up: Nib (Axolotl)');
    panel.update(state(2), null, '<img src=x>');
    expect(root.children[2].children[0].textContent).toBe('<img src=x>');
    expect(root.children[2].children[0].children).toHaveLength(0);
    panel.destroy();
    expect(root.removed).toBe(true);
  } finally { Object.defineProperty(globalThis, 'document', { configurable: true, value: old }); }
});
