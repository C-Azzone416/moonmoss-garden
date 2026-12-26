import { createBoard, plant, PLACEHOLDER_ISLAND, hex, type Critter, type Terrain } from '../../src/rules';
export const center = hex(1, 0);
export const spots = [center, hex(1,-1), hex(2,-1), hex(2,0), hex(1,1), hex(0,1), hex(0,-1)];
export function board(terrain: Terrain, count: number, chime = false) {
  return spots.slice(0, count).reduce((b, h) => plant(b, h, { terrain, chime }), createBoard(PLACEHOLDER_ISLAND));
}
export const critter = (kind: Critter['kind'], id = 'a', at = center): Critter => ({ id, kind, hex: at });
