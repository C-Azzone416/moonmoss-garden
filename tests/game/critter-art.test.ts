import { describe, expect, it, vi } from 'vitest';
import { Graphics, Text } from 'pixi.js';
import { ART_RADIUS, CRITTER_ART, createCritterIcon, critterLabel, critterSvg } from '../../src/game/critter-art';
import { critterArtGraphics, critterToken } from '../../src/game/critter-token';
import { CRITTERS, type CritterKind } from '../../src/rules/critters';

const KINDS = Object.keys(CRITTERS) as CritterKind[];

describe('critter art', () => {
  it('has one distinct drawing for each of the four critters', () => {
    expect(Object.keys(CRITTER_ART).sort()).toEqual([...KINDS].sort());
    expect(KINDS).toHaveLength(4);
    expect(new Set(KINDS.map(k => CRITTER_ART[k].backing)).size).toBe(4);
    expect(new Set(KINDS.map(k => JSON.stringify(CRITTER_ART[k].shapes))).size).toBe(4);
    for (const kind of KINDS) expect(CRITTER_ART[kind].shapes.length).toBeGreaterThanOrEqual(6);
  });

  it('keeps every shape inside the token so neighbours and the heart badge stay clear', () => {
    for (const kind of KINDS) for (const shape of CRITTER_ART[kind].shapes) {
      const points = shape.type === 'path' ? [...shape.d.matchAll(/-?\d+(?:\.\d+)?/g)].map(m => Number(m[0]))
        : shape.type === 'circle' ? [shape.x - shape.r, shape.x + shape.r, shape.y - shape.r, shape.y + shape.r]
          : [shape.x - shape.rx, shape.x + shape.rx, shape.y - shape.ry, shape.y + shape.ry];
      for (const value of points) expect(Math.abs(value), `${kind} ${JSON.stringify(shape)}`).toBeLessThanOrEqual(ART_RADIUS + 0.5);
      // Absolute M/L/Q/Z only, so Pixi and SVG parse the same path.
      if (shape.type === 'path') expect(shape.d).toMatch(/^[MLQZ\d\s.-]+$/);
    }
  });

  it('names each critter by nickname and species', () => {
    expect(KINDS.map(critterLabel)).toEqual(['Pip the roly-poly', 'Nib the axolotl', 'Ringo the goat kid', 'Pebble the tortoise']);
  });

  it('renders decorative SVG with no letters for the DOM', () => {
    for (const kind of KINDS) {
      const svg = critterSvg(kind);
      expect(svg).toMatch(/^<svg viewBox="-21 -21 42 42" aria-hidden="true" focusable="false">/);
      expect(svg).not.toMatch(/<text|<title/);
      // Only markup and numbers: no initials or names are drawn.
      expect(svg.replace(/<[^>]+>/g, '')).toBe('');
      expect((svg.match(/<(circle|ellipse|path) /g) ?? []).length).toBe(CRITTER_ART[kind].shapes.length + 1);
    }
  });

  it('wraps the SVG in an accessible, tooltipped DOM icon', () => {
    const created: Record<string, unknown>[] = [];
    vi.stubGlobal('document', { createElement: () => { const el = { attributes: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attributes[k] = v; } }; created.push(el); return el; } });
    try {
      for (const kind of KINDS) {
        const icon = createCritterIcon(kind) as unknown as { className: string; title: string; innerHTML: string; attributes: Record<string, string> };
        expect(icon.className).toBe(`critter-icon critter-${kind}`);
        expect(icon.attributes).toEqual({ role: 'img', 'aria-label': critterLabel(kind) });
        expect(icon.title).toBe(critterLabel(kind));
        expect(icon.innerHTML).toBe(critterSvg(kind));
      }
    } finally { vi.unstubAllGlobals(); }
  });

  it('draws the same shapes as a Pixi board token with no letter, keeping only the heart badge text', () => {
    for (const kind of KINDS) {
      const art = critterArtGraphics(kind);
      expect(art).toBeInstanceOf(Graphics);
      const bounds = art.getLocalBounds();
      expect(bounds.width).toBeGreaterThan(30);
      expect(bounds.width).toBeLessThanOrEqual(2 * ART_RADIUS + 6); // stroke widths included
      const token = critterToken(kind, 2);
      expect(token.label).toBe(`critter:${kind}`);
      const texts = token.children.flatMap(child => [child, ...child.children]).filter((c): c is Text => c instanceof Text);
      expect(texts.map(t => t.text)).toEqual(['♥ 2']);
      const bare = critterToken(kind);
      expect(bare.children).toHaveLength(1);
      expect(bare.children[0]).toBeInstanceOf(Graphics);
    }
  });
});
