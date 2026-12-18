import { expect, it } from 'vitest';
import { visitorPanelContent, createVisitorPanel, plantedMessage } from '../../src/game/visitor-panel';
import { type GameState } from '../../src/rules/game';
import { type CritterKind } from '../../src/rules/critters';
import { FIRST_PLAYABLE_ISLAND } from '../../src/content/first-playable';

const kinds: CritterKind[] = ['roly-poly', 'axolotl', 'goat-kid', 'tortoise'];
const state = (night = 1) => ({
  phase: 'evening', night,
  island: { shape: FIRST_PLAYABLE_ISLAND.shape, visitors: kinds.map((kind, i) => ({ id: String(i), kind })) },
  // Every earlier visitor settled, so no departure notes; 'resident' is an extra settled tortoise.
  residents: [{ id: 'resident', kind: 'tortoise', hex: { q: 0, r: 0 } }, ...kinds.slice(0, night - 1).map((kind, i) => ({ id: String(i), kind, hex: { q: 9, r: i } }))],
} as unknown as GameState);

it('presents all kinds by name and night, with separate settling and scoring lines, in arrival order', () => {
  const names = kinds.map((_, i) => visitorPanelContent(state(i + 1)).entries[0]);
  expect(names.map(n => n.name)).toEqual(['Pip', 'Nib', 'Ringo', 'Pebble']);
  expect(names.map(n => n.critter)).toEqual(kinds);
  expect(names.map(n => n.title)).toEqual(['Pip · Night 1 · Tonight', 'Nib · Night 2 · Tonight', 'Ringo · Night 3 · Tonight', 'Pebble · Night 4 · Tonight']);
  expect(names.map(n => n.prefs.map(p => p.text))).toEqual([
    ['Needs a free Moss tile to settle.', '+1 heart per 2 hexes in its moss patch, up to 3.'],
    ['Needs a free Pond tile to settle.', '+1 heart per Pond hex next to it, up to 3.'],
    ['Settles on any free planted tile.', '+1 heart per wind chime ✦ on or next to its spot, up to 3.'],
    ['Needs a free Moss or Moonflower tile to settle.', 'Starts at 3 hearts; −1 per critter next to it and −1 per wind chime ✦ on or next to it.'],
  ]);
  expect(names.map(n => n.prefs.map(p => p.icons))).toEqual([[['moss'], ['moss']], [['pond'], ['pond']], [[], ['chime']], [['moss', 'moonflower'], []]]);
  expect(JSON.stringify(names.map(n => [n.title, n.prefs]))).not.toMatch(/Roly-poly|Axolotl|Goat kid|Tortoise/i);
  expect(visitorPanelContent(state()).entries.map(n => n.name)).toEqual(['Pip', 'Nib']);
  expect(visitorPanelContent(state()).details).toContain('Place a pod to preview tonight.');
});

it('tells the player what to do after planting', () => {
  expect(plantedMessage(state(2))).toBe('Press Nightfall to see if Nib settles.');
  const details = visitorPanelContent(state(2), null, plantedMessage(state(2))).details;
  expect(details).toEqual(['Press Nightfall to see if Nib settles.']);
});

it('describes the visitor outcome, every resident\'s hearts now and after tonight, garden hearts and moss patch', () => {
  // The resident tortoise sits alone on the mooring (no board cells needed), so it has 3 hearts now.
  const base = { residents: [{ id: 'resident', before: 3, after: 2 }], total: { before: 3, after: 4 }, moss: { before: 2, after: 4 } };
  const withBoard = (night = 1) => ({ ...state(night), board: { island: {}, cells: new Map() } } as unknown as GameState);
  const settled = visitorPanelContent(withBoard(), { ...base, visitor: { status: 'settled', at: { q: 1, r: -2 }, hearts: 2 } });
  expect(settled.details).toEqual([
    'If you plant here, after tonight:',
    'Pip would settle at row 1, spot 2 with 2 hearts.',
    'Garden hearts: 3 → 4 (+1).',
    'Biggest moss patch: 2 → 4 (+2).',
    'Pebble: 3 → 2 hearts (−1).',
  ]);
  expect(settled.details.join(' ')).not.toMatch(/\(1, -2\)|because|caused/);
  const one = visitorPanelContent(withBoard(), { ...base, residents: [], total: { before: 3, after: 4 }, moss: { before: 2, after: 2 }, visitor: { status: 'settled', at: { q: 1, r: -2 }, hearts: 1 } });
  expect(one.details).toEqual([
    'If you plant here, after tonight:', 'Pip would settle at row 1, spot 2 with 1 heart.',
    'Garden hearts: 3 → 4 (+1).', 'Biggest moss patch: 2 (no change).', 'Pebble: 3 hearts (no change).',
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
    replaceChildren(...nodes: Element[]) { this.children = nodes; }
    remove() { this.removed = true; }
  }
  const old = globalThis.document;
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: (tag: string) => new Element(tag) } });
  try {
    const panel = createVisitorPanel(state());
    const root = panel.element as unknown as Element;
    expect(root.tag).toBe('section');
    expect(root.attributes['aria-label']).toBe('Visitors');
    const [lineup, live] = root.children;
    expect(live.attributes['aria-live']).toBe('polite');
    expect(lineup.children[1].tag).toBe('ol');
    const [tonight, next] = lineup.children[1].children;
    expect(tonight.dataset.kind).toBe('roly-poly');
    const [icon, text] = tonight.children;
    // The heading names the visitor, so the art is hidden with no species tooltip.
    expect(icon.attributes).toEqual({ 'aria-hidden': 'true' });
    expect(icon.title).toBe('');
    expect(icon.innerHTML).toMatch(/^<svg[^>]*aria-hidden="true"/);
    expect(text.children[0].textContent).toBe('Pip · Night 1 · Tonight');
    expect(text.children.slice(1).map(c => c.className)).toEqual(['visitor-pref', 'visitor-pref']);
    expect(next.children[0].attributes).toEqual({ 'aria-hidden': 'true' });
    expect(next.children[1].children[0].textContent).toBe('Nib · Night 2');
    expect(next.children[1].children).toHaveLength(1); // wishes are stated once, on the visitor's own night
    panel.update(state(2), null, '<img src=x>');
    expect(root.children[1]).toBe(live);
    expect(live.children[0].textContent).toBe('<img src=x>');
    expect(live.children[0].children).toHaveLength(0);
    panel.destroy();
    expect(root.removed).toBe(true);
  } finally { Object.defineProperty(globalThis, 'document', { configurable: true, value: old }); }
});

it('labels a choose-island preplant preview as the best tentative home, not the final result', () => {
  const choose = { ...state(2), board: { island: {}, cells: new Map() }, island: { ...state(2).island, settlement: 'choose' } } as unknown as GameState;
  const preview = { visitor: { status: 'settled', at: { q: 0, r: 0 }, hearts: 2 }, residents: [{ id: 'resident', before: 3, after: 2 }],
    total: { before: 3, after: 4 }, homes: [{ at: { q: 0, r: 0 }, hearts: 2 }] } as never;
  const details = visitorPanelContent(choose, preview).details;
  expect(details[0]).toBe('If you plant here, with the best home for tonight (not final):');
  expect(details.some(d => d.startsWith('Nib would settle at'))).toBe(true);
  expect(details.some(d => d.includes('3 → 2 hearts'))).toBe(true); // resident effects kept
  // Classic islands (no homes list) keep the original wording.
  expect(visitorPanelContent({ ...state(2), board: { island: {}, cells: new Map() } } as unknown as GameState, { ...(preview as object), homes: undefined } as never).details[0]).toBe('If you plant here, after tonight:');
});

it('leaves the planted prompt to the home picker on choose islands only', () => {
  const choose = { ...state(2), island: { ...state(2).island, settlement: 'choose' } } as unknown as GameState;
  expect(plantedMessage(choose)).toBeUndefined();
  expect(plantedMessage(state(2))).toBe('Press Nightfall to see if Nib settles.');
});
