import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGameHud } from '../../src/game/game-hud';
import { eveningFixture } from '../../src/game/evening-fixture';
import { dawnScore } from '../../src/rules/dawn';

class ElementStub {
  className = ''; textContent = ''; hidden = false; type = '';
  children: ElementStub[] = []; listeners = new Map<string, () => void>(); removed = false;
  setAttribute() {}
  append(...children: ElementStub[]) { this.children.push(...children); }
  addEventListener(name: string, fn: () => void) { this.listeners.set(name, fn); }
  removeEventListener(name: string) { this.listeners.delete(name); }
  remove() { this.removed = true; }
  click() { this.listeners.get('click')?.(); }
}
vi.stubGlobal('document', { createElement: () => new ElementStub() });
afterEach(() => vi.clearAllMocks());

describe('game HUD', () => {
  it('updates the garden heading, heart total, legend, and message', () => {
    const state = eveningFixture('initial', 40).game;
    const hud = createGameHud(state, () => {});
    const [heading, hearts, , , message, legend] = (hud.element as unknown as ElementStub).children;
    expect(heading.textContent).toBe('Your garden');
    expect(hearts.textContent).toBe('Hearts: 0');
    expect(legend.children.map(item => item.textContent)).toEqual([
      'R = Roly-poly (Pip)', 'A = Axolotl (Nib)', 'G = Goat kid (Ringo)', 'T = Tortoise (Pebble)',
    ]);
    hud.update({ ...state, night: 3, residents: [{ id: 't', kind: 'tortoise', hex: { q: 0, r: 0 } }] }, '<hello>');
    expect(heading.textContent).toBe('Your garden');
    expect(hearts.textContent).toBe('Hearts: 3');
    expect(message.textContent).toBe('<hello>');
    hud.update(state);
    expect(message.textContent).toBe('');
    const explanation = (hud.element as unknown as ElementStub).children[6];
    expect(explanation.textContent).toBe(`At dawn: total hearts + your largest Moss patch = score. Stars at ${state.island.shape.stars.join(' / ')} points.`);
  });
  it('shows Dawn score and equality at every star threshold, and cleans up restart', () => {
    const base = { ...eveningFixture('initial', 40).game, phase: 'dawn' as const, floated: 1 };
    const points = dawnScore(base).total;
    const restart = vi.fn();
    const hud = createGameHud(base, restart);
    const root = hud.element as unknown as ElementStub;
    const [heading, hearts, total, stars, , , , button] = root.children;
    for (let count = 0; count <= 3; count++) {
      const targets = [0, 1, 2].map(i => points + (i < count ? 0 : 1)) as [number, number, number];
      hud.update({ ...base, island: { ...base.island, shape: { ...base.island.shape, stars: targets } } });
      expect(stars.textContent).toBe(`Stars: ${count} of 3`);
    }
    expect(heading.textContent).toContain('game complete');
    expect(hearts.textContent).toBe(`Hearts: ${dawnScore(base).hearts}`);
    expect(total.textContent).toBe(`Total: ${points}`);
    button.click(); expect(restart).toHaveBeenCalledOnce();
    hud.destroy(); button.click(); expect(restart).toHaveBeenCalledOnce(); expect(root.removed).toBe(true);
  });
});
