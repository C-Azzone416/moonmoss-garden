import { describe, expect, it, vi } from 'vitest';
import { generateGarden, type GardenSize } from '../src/content/certified-garden';
import { fallbackGarden } from '../src/content/garden-fallback';
import { replay } from './certified-garden-replay';

const sizes: GardenSize[] = ['small', 'medium', 'large'];
describe('certified random gardens', () => {
  for (const size of sizes) {
    it(`${size}: independently replays diverse deterministic seeds`, () => {
      const signatures = new Set<string>();
      for (const seed of [0, 1, 2, 3, 4, 5, 17, 42, 99, -1, 0xffffffff, 123456]) {
        const garden = generateGarden(size, seed);
        replay(garden);
        if (size === 'large' && !garden.fallback) expect(garden.score.total).toBeGreaterThanOrEqual(20);
        expect(generateGarden(size, seed)).toEqual(garden);
        expect(garden.attempts).toBeLessThanOrEqual(24);
        signatures.add(JSON.stringify([garden.island.pods, garden.island.visitors]));
      }
      expect(signatures.size).toBeGreaterThan(9);
    }, 60000);
    it(`${size}: fallback source has a proven legal certificate`, () => {
      for (const seed of [0, -1, 123456]) {
        const fixed = fallbackGarden(size, seed);
        replay({ ...fixed, size, seed, attempts: 8, fallback: true });
        expect(fixed.score.fullMoon).toBe(4);
      }
    });
  }
  it('keeps a cold cache independent of the first caller-owned output', async () => {
    vi.resetModules();
    const { generateGarden: fresh } = await import('../src/content/certified-garden');
    const changed = fresh('medium', 0);
    expect(changed.attempts).toBe(1); // This first candidate populated the cache.
    const expected = structuredClone(changed);
    (changed.route[0].anchor as { q: number }).q = 999;
    (changed.island.shape.hexes[0] as { q: number }).q = 999;
    expect(fresh('medium', 0)).toEqual(expected);
  });
  it('rejects nonfinite seeds and unknown sizes', () => {
    for (const seed of [NaN, Infinity, -Infinity]) expect(() => generateGarden('small', seed)).toThrow();
    expect(() => generateGarden('invalid' as GardenSize, 0)).toThrow();
  });
});
