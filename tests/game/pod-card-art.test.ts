import { describe, expect, it } from 'vitest';
import { podArtLabel, podArtModel, podCardArtSvg, podShape, POD_ART_HEX_SIZE } from '../../src/game/pod-card-art';
import type { Direction, Pod } from '../../src/rules/pods';

const pair: Pod = { id: 'p', halves: [{ terrain: 'moss', chime: false }, { terrain: 'pond', chime: true }] };
const straight: Pod = { ...pair, id: 's', extension: { cell: { terrain: 'stone', chime: false }, turn: 0 } };
const bent: Pod = { ...pair, id: 'b', extension: { cell: { terrain: 'moonflower', chime: true }, turn: 1 } };
const dirs: Direction[] = [0, 1, 2, 3, 4, 5];
const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('pod card art', () => {
  it('classifies shapes', () => {
    expect([pair, straight, bent].map(podShape)).toEqual(['pair', 'straight', 'bent']);
  });

  it('keeps one extent and in-bounds hexes for every rotation and size', () => {
    for (const size of ['desktop', 'compact'] as const) for (const pod of [pair, straight, bent]) {
      const extents = new Set(dirs.map(dir => podArtModel(pod, dir, size).extent));
      expect(extents.size).toBe(1);
      for (const dir of dirs) {
        const m = podArtModel(pod, dir, size), w = POD_ART_HEX_SIZE[size] * Math.sqrt(3) / 2, h = POD_ART_HEX_SIZE[size];
        for (const c of m.cells) {
          expect(c.x - w).toBeGreaterThanOrEqual(0); expect(c.x + w).toBeLessThanOrEqual(m.extent);
          expect(c.y - h).toBeGreaterThanOrEqual(0); expect(c.y + h).toBeLessThanOrEqual(m.extent);
        }
      }
    }
  });

  it('uses real topology: adjacent cells, straight is collinear, bent is not', () => {
    for (const dir of dirs) {
      const s = podArtModel(straight, dir).cells, b = podArtModel(bent, dir).cells;
      const step = POD_ART_HEX_SIZE.desktop * Math.sqrt(3);
      for (const cells of [s, b]) { expect(d(cells[0], cells[1])).toBeCloseTo(step, 1); expect(d(cells[1], cells[2])).toBeCloseTo(step, 1); }
      expect(d(s[0], s[2])).toBeCloseTo(step * 2, 1);
      expect(d(b[0], b[2])).toBeCloseTo(step * Math.sqrt(3), 1);
    }
  });

  it('rotation turns the pod without changing its terrain order', () => {
    const a = podArtModel(bent, 0), b = podArtModel(bent, 2);
    expect(a.cells.map(c => c.terrain)).toEqual(b.cells.map(c => c.terrain));
    expect(a.cells[0].x).not.toBe(b.cells[0].x);
  });

  it('renders decorative svg with terrain, chime and shape cue', () => {
    const svg = podCardArtSvg(bent, { marks: { moss: 'M0 0' }, size: 'compact' });
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain('data-shape="bent"');
    expect(svg).toContain('pod-art-spine');
    expect(svg).toContain('pod-art-cell moss"');
    expect(svg).toContain('pod-art-cell moonflower has-chime');
    expect(svg.match(/pod-art-chime/g)).toHaveLength(2);
    expect(svg.match(/pod-art-mark/g)).toHaveLength(1);
  });

  it('labels terrain, chimes and shape', () => {
    expect(podArtLabel(pair)).toBe('moss and pond with wind chime, a pair of tiles');
    expect(podArtLabel(straight)).toBe('moss, pond with wind chime and stone, three tiles in a straight line');
    expect(podArtLabel(bent)).toContain('moonflower with wind chime, three tiles in a bent line');
  });
});
