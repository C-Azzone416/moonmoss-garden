import type { Page } from '@playwright/test';
import { FIRST_PLAYABLE_ISLAND } from '../../src/content/first-playable';
import { RANDOM_GARDEN_SHAPES } from '../../src/content/random-garden';
import { BOARD_HEX_SIZE as size } from '../../src/game/critter-presentation';
import { hexCenter } from '../../src/game/geometry';

const shapes = [FIRST_PLAYABLE_ISLAND.shape, ...Object.values(RANDOM_GARDEN_SHAPES)];

/** Map a real hex through the visible garden's board slot, including desktop zoom. */
export async function pointAt(page: Page, q: number, r: number) {
  const { title, slot } = await page.locator('.play-composition').evaluate(run => ({
    title: run.querySelector('.first-run-shell h1')!.textContent,
    slot: run.querySelector('.board-slot')!.getBoundingClientRect().toJSON(),
  }));
  const shape = shapes.find(s => s.name === title);
  if (!shape) throw new Error(`Unknown garden: ${title}`);
  const centers = shape.hexes.map(h => hexCenter(h, size));
  const xs = centers.map(p => p.x), ys = centers.map(p => p.y);
  const minX = Math.min(...xs) - size, maxX = Math.max(...xs) + size, minY = Math.min(...ys) - size, maxY = Math.max(...ys) + size;
  const scale = Math.min(slot.width / (maxX - minX), slot.height / (maxY - minY), 3), p = hexCenter({ q, r }, size);
  return { x: slot.left + slot.width / 2 + (p.x - (minX + maxX) / 2) * scale,
    y: slot.top + slot.height / 2 + (p.y - (minY + maxY) / 2) * scale };
}
