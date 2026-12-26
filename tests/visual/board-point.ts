import type { Page } from '@playwright/test';

/** Screen point of a real island hex, mapped through the same desktop layout as the board slot. */
export async function pointAt(page: Page, hollow: boolean, q: number, r: number) {
  return page.evaluate(async ({ hollow, q, r }) => {
    const content = hollow ? '/src/content/quiet-hollow-v7.ts' : '/src/content/first-playable.ts';
    const module = await import(/* @vite-ignore */ content);
    const shape = (hollow ? module.QUIET_HOLLOW_V7_DEALS[0].island : module.FIRST_PLAYABLE_ISLAND).shape;
    const geometry = '/src/game/geometry.ts', presentation = '/src/game/critter-presentation.ts';
    const { hexCenter } = await import(/* @vite-ignore */ geometry);
    const { BOARD_HEX_SIZE: size } = await import(/* @vite-ignore */ presentation);
    const centers = shape.hexes.map((h: { q: number; r: number }) => hexCenter(h, size));
    const xs = centers.map((p: { x: number }) => p.x), ys = centers.map((p: { y: number }) => p.y);
    const minX = Math.min(...xs) - size, maxX = Math.max(...xs) + size, minY = Math.min(...ys) - size, maxY = Math.max(...ys) + size;
    const slot = document.querySelector('.board-slot')!.getBoundingClientRect();
    const scale = Math.min(slot.width / (maxX - minX), slot.height / (maxY - minY), 3), p = hexCenter({ q, r }, size);
    return { x: slot.left + slot.width / 2 + (p.x - (minX + maxX) / 2) * scale,
      y: slot.top + slot.height / 2 + (p.y - (minY + maxY) / 2) * scale };
  }, { hollow, q, r });
}
