import { describe, expect, it } from 'vitest';
import { backingResolution, LARGE_BACKING_PIXELS } from '../src/game/backing-resolution';

describe('backingResolution', () => {
  it('keeps the native ratio at ordinary desktop sizes', () => {
    expect(backingResolution(1280, 800, 1)).toBe(1);
    expect(backingResolution(1440, 900, 2)).toBe(2);
    expect(backingResolution(1920, 1080, 1.5)).toBe(1.5);
  });
  it('bounds the physical pixel count of large viewports', () => {
    const r = backingResolution(2722, 1534, 1);
    expect(2722 * 1534 * r * r).toBeLessThanOrEqual(LARGE_BACKING_PIXELS * 1.001);
    expect(r).toBeLessThan(1);
    const hi = backingResolution(3200, 1800, 2);
    expect(3200 * 1800 * hi * hi).toBeLessThanOrEqual(LARGE_BACKING_PIXELS * 1.001);
  });
  it('never exceeds the native ratio and honors the cap at extreme sizes', () => {
    expect(backingResolution(2722, 1534, 0.5)).toBe(0.5);
    const huge = backingResolution(8000, 6000, 1);
    expect(8000 * 6000 * huge * huge).toBeLessThanOrEqual(LARGE_BACKING_PIXELS * 1.001);
    expect(backingResolution(100, 100, 0)).toBe(1);
  });
});
