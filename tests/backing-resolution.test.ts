import { describe, expect, it, vi } from 'vitest';
import type { Application } from 'pixi.js';
import { backingResolution, fitBackingToWindow } from '../src/game/backing-resolution';

describe('backingResolution', () => {
  it('keeps the native ratio at ordinary desktop sizes', () => {
    expect(backingResolution(1280, 800, 1)).toBe(1);
    expect(backingResolution(1440, 900, 2)).toBe(2);
    expect(backingResolution(1920, 1080, 1.5)).toBe(1.5);
  });
  it('keeps all 2,500,000 CSS pixels native and caps one row above that', () => {
    expect(backingResolution(2000, 1250, 2)).toBe(2);
    expect(backingResolution(2000, 1251, 2)).toBeCloseTo(0.84818892968, 10);
  });
  it('bounds the physical pixel count of large viewports', () => {
    const r = backingResolution(2722, 1534, 1);
    expect(r).toBeCloseTo(0.6565676979, 10);
    expect(2722 * 1534 * r * r).toBeCloseTo(1_800_000, 6);
    expect(r).toBeLessThan(1);
    const hi = backingResolution(3200, 1800, 2);
    expect(3200 * 1800 * hi * hi).toBeCloseTo(1_800_000, 6);
  });
  it('never exceeds the native ratio and honors the cap at extreme sizes', () => {
    expect(backingResolution(2722, 1534, 0.5)).toBe(0.5);
    const huge = backingResolution(8000, 6000, 1);
    expect(8000 * 6000 * huge * huge).toBeCloseTo(1_800_000, 6);
    expect(backingResolution(100, 100, 0)).toBe(1);
    expect(backingResolution(100, 100, -1)).toBe(1);
  });
});

it('queues display changes once per ratio and uses the current window when Pixi resizes', () => {
  const queries: (EventTarget & { media: string })[] = [];
  const viewport = {
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    matchMedia(media: string) {
      const query = Object.assign(new EventTarget(), { media });
      queries.push(query);
      return query;
    },
  };
  const calls: (string | number[])[] = [];
  const app = {
    queueResize: () => calls.push('queue'),
    resize: () => calls.push('original'),
    renderer: { resize: (...args: number[]) => calls.push(args) },
    render: () => calls.push('render'),
  };
  vi.stubGlobal('window', viewport);
  try {
    fitBackingToWindow(app as unknown as Application);
    expect(calls).toEqual([]);
    expect(queries[0].media).toBe('(resolution: 1dppx)');
    viewport.devicePixelRatio = 2;
    queries[0].dispatchEvent(new Event('change'));
    queries[0].dispatchEvent(new Event('change')); // the old listener was one-shot
    expect(calls).toEqual(['queue']);
    expect(queries[1].media).toBe('(resolution: 2dppx)');

    Object.assign(viewport, { innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1.25 });
    app.resize();
    expect(calls).toEqual(['queue', [1440, 900, 1.25], 'render']);
    calls.length = 0;
    queries[1].dispatchEvent(new Event('change'));
    expect(queries.map(q => q.media)).toEqual(['(resolution: 1dppx)', '(resolution: 2dppx)', '(resolution: 1.25dppx)']);
    expect(calls).toEqual(['queue']);
    Object.assign(viewport, { innerWidth: 3600, innerHeight: 2000 });
    app.resize();
    expect(calls).toEqual(['queue', [3600, 2000, 0.5], 'render']);
  } finally {
    vi.unstubAllGlobals();
  }
});
