import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGameHud, dawnTip, scoreExplanation, scoreSentence } from '../../src/game/game-hud';
import { eveningFixture } from '../../src/game/evening-fixture';
import { dawnScore, type DawnScore } from '../../src/rules/dawn';
import { newGame } from '../../src/rules/game';
import { FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED } from '../../src/content/first-playable';

class ElementStub {
  className = ''; textContent = ''; hidden = false; type = ''; title = ''; innerHTML = '';
  dataset: Record<string, string> = {}; attributes: Record<string, string> = {};
  children: ElementStub[] = []; listeners = new Map<string, () => void>(); removed = false;
  constructor(public tag: string) {}
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  append(...children: ElementStub[]) { this.children.push(...children); }
  addEventListener(name: string, fn: () => void) { this.listeners.set(name, fn); }
  removeEventListener(name: string) { this.listeners.delete(name); }
  remove() { this.removed = true; }
  click() { this.listeners.get('click')?.(); }
  /** All visible text, as a browser would render textContent; icon SVG is decorative. */
  text(): string { return this.textContent + this.children.map(c => c.text()).join(''); }
}
vi.stubGlobal('document', { createElement: (tag: string) => new ElementStub(tag) });
afterEach(() => vi.clearAllMocks());

const parts = (hud: { element: HTMLElement }) => {
  const [heading, hearts, total, stars, message, tip, help, results] = (hud.element as unknown as ElementStub).children;
  const [summary, reference] = help.children;
  const [explanation, key] = reference.children;
  return { heading, hearts, total, stars, message, tip, help, summary, explanation, key, results };
};

describe('game HUD', () => {
  it('puts long rules in a native, initially closed disclosure beside live status', () => {
    const { help, summary, hearts } = parts(createGameHud(eveningFixture('initial', 40).game, () => {}));
    expect(help.tag).toBe('details');
    expect(help.attributes.open).toBeUndefined();
    expect(summary.tag).toBe('summary');
    expect(summary.textContent).toBe('How to play');
    expect(help.text()).not.toContain(hearts.textContent);
  });
  it('shows a critter key with icons and accessible names but no per-species rule lines, and no letter initials', () => {
    const state = eveningFixture('initial', 40).game;
    const { key } = parts(createGameHud(state, () => {}));
    expect(key.attributes['aria-label']).toBe('Critter key');
    expect(key.children.map(item => item.text())).toEqual(['Pip (Roly-poly)', 'Nib (Axolotl)', 'Ringo (Goat kid)', 'Pebble (Tortoise)']);
    const icons = key.children.map(item => item.children[0]);
    expect(icons.map(icon => icon.attributes['aria-label'])).toEqual(['Pip the roly-poly', 'Nib the axolotl', 'Ringo the goat kid', 'Pebble the tortoise']);
    expect(icons.every(icon => icon.attributes.role === 'img' && icon.title === icon.attributes['aria-label'] && icon.innerHTML.startsWith('<svg'))).toBe(true);
    expect(icons.every(icon => !/<text/.test(icon.innerHTML))).toBe(true);
    for (const item of key.children) expect(item.text()).not.toMatch(/\b[RAGT] =/);
  });

  it('updates the garden heading, heart total and message, and explains the dawn score', () => {
    const state = eveningFixture('initial', 40).game;
    const hud = createGameHud(state, () => {});
    const { heading, hearts, message, explanation, tip } = parts(hud);
    expect(heading.textContent).toBe('Your garden');
    expect(hearts.textContent).toBe('Hearts: 0');
    expect(tip.hidden).toBe(true);
    hud.update({ ...state, night: 3, residents: [{ id: 't', kind: 'tortoise', hex: { q: 0, r: 0 } }] }, '<hello>');
    expect(hearts.textContent).toBe('Hearts: 3');
    expect(message.textContent).toBe('<hello>');
    hud.update(state);
    expect(message.textContent).toBe('');
    expect(explanation.textContent).toBe(scoreExplanation(state));
    expect(explanation.textContent).toBe(`Dawn score = all hearts + size of your biggest moss patch. Full Moon adds 4 points if all ${state.island.visitors.length} visitors are here at Dawn with at least one heart each. Stars at ${state.island.shape.stars.join(' / ')}.`);
  });

  it('writes the Dawn score as one plain sentence with plurals and Full Moon only when earned', () => {
    const s = (hearts: number, quilt: number, fullMoon: number): DawnScore => ({ hearts, quilt, fullMoon, total: hearts + quilt + fullMoon, stars: 0 });
    expect(scoreSentence(s(1, 3, 0))).toBe('Score 4 = 1 heart + 3 for your biggest moss patch.');
    expect(scoreSentence(s(0, 2, 0))).toBe('Score 2 = 0 hearts + 2 for your biggest moss patch.');
    expect(scoreSentence(s(3, 2, 4))).toBe('Score 9 = 3 hearts + 2 for your biggest moss patch + 4 Full Moon bonus.');
  });

  it('shows Dawn score, sentence, tip and equality at every star threshold, and a Dawn results button that reopens the dialog', () => {
    const base = { ...eveningFixture('initial', 40).game, phase: 'dawn' as const, floated: 1 };
    const points = dawnScore(base).total;
    const reopen = vi.fn();
    const hud = createGameHud(base, reopen);
    const { heading, hearts, total, stars, message, tip, results: button } = parts(hud);
    for (let count = 0; count <= 3; count++) {
      const targets = [0, 1, 2].map(i => points + (i < count ? 0 : 1)) as [number, number, number];
      hud.update({ ...base, island: { ...base.island, shape: { ...base.island.shape, stars: targets } } });
      expect(stars.textContent).toBe(`Stars: ${count} of 3`);
      expect(tip.textContent).toEqual(count === 3 ? 'All 3 stars! Restart to play this garden again.' : expect.stringMatching(/^Tip: 1 more point for the next star\. /));
    }
    expect(heading.textContent).toBe('Dawn');
    expect(hearts.textContent).toBe(`Hearts: ${dawnScore(base).hearts}`);
    expect(total.textContent).toBe(`Total: ${points}`);
    expect(message.textContent).toBe(scoreSentence(dawnScore(base)));
    expect(tip.hidden).toBe(false);
    expect(parts(hud).explanation.hidden).toBe(true);
    expect(button.textContent).toBe('Dawn results');
    expect(button.hidden).toBe(false);
    button.click(); expect(reopen).toHaveBeenCalledOnce();
    hud.destroy(); button.click(); expect(reopen).toHaveBeenCalledOnce();
    expect((hud.element as unknown as ElementStub).removed).toBe(true);
  });

  it('points the Dawn tip at the first visitor without a heart, using its actual rule', () => {
    const base = { ...newGame(FIRST_PLAYABLE_ISLAND, FIRST_PLAYABLE_SEED), phase: 'dawn' as const, floated: 3 };
    const tip = dawnTip(base);
    expect(tip).toMatch(/^Tip: \d+ more points? for the next star\. Give Pip, Nib and Ringo a heart for the \+4 Full Moon bonus\. Pip lives on Moss; \+1 heart per 2 hexes in its moss patch, up to 3\.$/);
  });
});

describe('game HUD fill line', () => {
  const target = (game: ReturnType<typeof newGame>) => ({ ...game, island: { ...game.island, shape: { ...game.island.shape, minimumFilled: 13 } } });
  it('adds a planted-progress line only on islands with a fill target', () => {
    const plain = createGameHud(eveningFixture('initial', 40).game, () => {}).element as unknown as ElementStub;
    expect(plain.children.some(c => c.className === 'fill-readout')).toBe(false);
    const game = target(eveningFixture('initial', 40).game);
    const hud = createGameHud(game, () => {}).element as unknown as ElementStub;
    const line = hud.children.find(c => c.className === 'fill-readout')!;
    expect(line.textContent).toBe(`Planted ${game.board.cells.size} of ${game.island.shape.hexes.length} hexes; the third star needs 13.`);
    expect(line.hidden).toBe(false);
  });
});
