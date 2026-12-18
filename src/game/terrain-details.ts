import { Graphics } from 'pixi.js';
import type { Terrain } from '../rules/island';
import { PALETTE } from './palette';

/**
 * Quiet peripheral anchors inside a hex of size 43. They keep clear of the centre terrain mark (about ±11),
 * the chime key (right, y -7), the invalid cross (reach 18) and the critter face and heart badge.
 */
export const DETAIL_SLOTS: readonly { x: number; y: number }[] = [
  { x: -25, y: -15 }, { x: -27, y: 12 }, { x: -6, y: -30 }, { x: -14, y: 29 }, { x: 11, y: 30 },
];

/** Small deterministic hash so a hex always draws the same flecks. */
export function detailSeed(q: number, r: number, terrain: string): number {
  let h = 2166136261 ^ (q * 73856093) ^ (r * 19349663);
  for (let i = 0; i < terrain.length; i++) h = Math.imul(h ^ terrain.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** Which slots a hex uses: two or three distinct, seeded. */
export function detailPlan(seed: number): { slot: number; angle: number; scale: number }[] {
  const next = rng(seed);
  const order = DETAIL_SLOTS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const count = 2 + (next() < 0.4 ? 1 : 0);
  return order.slice(0, count).map(slot => ({ slot, angle: (next() - 0.5) * 0.9, scale: 0.8 + next() * 0.4 }));
}

/** Seeded paper-cut flecks for one tile, drawn beneath the terrain mark. Decorative only. */
export function terrainDetails(terrain: Terrain | undefined, q: number, r: number): Graphics {
  const g = new Graphics({ label: 'terrain-details' });
  if (!terrain) return g;
  for (const { slot, angle, scale } of detailPlan(detailSeed(q, r, terrain))) {
    const { x, y } = DETAIL_SLOTS[slot];
    const part = new Graphics();
    if (terrain === 'moss') {
      part.moveTo(0, 5).lineTo(0, -4).moveTo(0, 1).lineTo(-3.5, -2).moveTo(0, -1).lineTo(3.5, -4)
        .stroke({ color: PALETTE.ink, alpha: 0.28, width: 1.2, cap: 'round', join: 'round' });
    } else if (terrain === 'pond') {
      part.moveTo(-6, 0).quadraticCurveTo(-3, -3, 0, 0).quadraticCurveTo(3, 3, 6, 0)
        .stroke({ color: PALETTE.cream, alpha: 0.7, width: 1.6, cap: 'round' });
    } else if (terrain === 'moonflower') {
      part.ellipse(-2.5, 0, 2.6, 1.4).ellipse(2.5, 0, 2.6, 1.4).fill({ color: PALETTE.cream, alpha: 0.75 });
    } else {
      part.poly([-5, 3, -1, -4, 5, 3]).moveTo(-1, -4).lineTo(0.5, 3)
        .stroke({ color: PALETTE.ink, alpha: 0.26, width: 1.2, join: 'round' });
    }
    part.position.set(x, y);
    part.rotation = angle;
    part.scale.set(scale);
    g.addChild(part);
  }
  return g;
}
