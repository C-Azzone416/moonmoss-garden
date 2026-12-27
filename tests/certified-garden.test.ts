import { describe, expect, it } from 'vitest';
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
        expect(generateGarden(size, seed)).toEqual(garden);
        expect(garden.attempts).toBeLessThanOrEqual(8);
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
  it('keeps cached geometry independent of caller-owned output', () => {
    const expected = generateGarden('medium', 42);
    const changed = generateGarden('medium', 42);
    (changed.route[0].anchor as { q: number }).q = 999;
    (changed.island.shape.hexes[0] as { q: number }).q = 999;
    expect(generateGarden('medium', 42)).toEqual(expected);
  });
  it('rejects nonfinite seeds and unknown sizes', () => {
    for (const seed of [NaN, Infinity, -Infinity]) expect(() => generateGarden('small', seed)).toThrow();
    expect(() => generateGarden('invalid' as GardenSize, 0)).toThrow();
  });
});
