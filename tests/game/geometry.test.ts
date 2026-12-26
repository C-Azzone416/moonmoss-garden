import { describe, expect, it } from 'vitest';
import { hexCenter, pixelHex } from '../../src/game/geometry';

describe('pointy axial pixel geometry', () => {
  it('round trips centers and points near their edges across negative coordinates', () => {
    for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
      const center = hexCenter({ q, r }, 40);
      expect(pixelHex(center.x, center.y, 40)).toEqual({ q, r });
      expect(pixelHex(center.x + 33, center.y, 40)).toEqual({ q, r });
      expect(pixelHex(center.x, center.y - 39, 40)).toEqual({ q, r });
    }
  });
  it.each([
    { axis: 'q', x: -80, y: -80, expected: { q: -1, r: -1 } },
    { axis: 'r', x: -109, y: -29, expected: { q: -1, r: -1 } },
  ])('corrects the rounded $axis when it has the greatest cube error', ({ x, y, expected }) => {
    expect(pixelHex(x, y, 40)).toEqual(expected);
  });

  it('crosses into an adjacent hex beyond the shared edge', () => {
    expect(pixelHex(36, 0, 40)).toEqual({ q: 1, r: 0 });
  });
});
