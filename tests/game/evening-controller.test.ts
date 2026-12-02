import { describe, expect, it } from 'vitest';
import { eveningController, select, rotate, snap, ghost, place, undoPlacement } from '../../src/game/evening-controller';
import { hexCenter } from '../../src/game/geometry';
import { newGame, endEvening, type GardenIsland } from '../../src/rules/game';
import { PLACEHOLDER_ISLAND } from '../../src/rules/islands';
import { legalPlacements } from '../../src/rules/pods';
import { preview } from '../../src/rules/preview';

const island: GardenIsland = { shape: PLACEHOLDER_ISLAND,
  visitors: Array.from({ length: PLACEHOLDER_ISLAND.nights }, (_, i) => ({ id: String(i), kind: 'goat-kid' as const })),
  pods: Array.from({ length: PLACEHOLDER_ISLAND.nights + 3 }, (_, i) => ({ id: String(i), halves: [{ terrain: 'moss' as const, chime: false }, { terrain: 'pond' as const, chime: false }] })) };
const start = () => eveningController(newGame(island, 42));
const size = 40;

describe('evening controller', () => {
  it('rejects invalid actions without changing state', () => {
    const s = start();
    for (const slot of [-1, 3, 0.5, NaN]) expect(select(s, slot)).toBe(s);
    expect(rotate(s)).toBe(s); expect(snap(s, { x: 0, y: 0 }, size)).toBe(s);
    expect(ghost(s)).toBeNull(); expect(place(s)).toBe(s); expect(undoPlacement(s)).toBe(s);
    const selected = select(s, 1);
    expect(selected.selection?.pod).toBe(s.game.drift.pods[1]);
    expect(snap(selected, { x: NaN, y: 0 }, size)).toBe(selected);
    expect(snap(selected, { x: 0, y: 0 }, 0)).toBe(selected);
    const illegal = snap(selected, { x: 0, y: 0 }, size);
    expect(ghost(illegal)?.legal).toBe(false); expect(place(illegal)).toBe(illegal);
    expect(ghost(snap(illegal, null, size))).toBeNull();
  });
  it('snaps and places every rotation using the rules, preserving preview compatibility', () => {
    for (let direction = 0; direction < 6; direction++) {
      const initial = start(); let s = select(initial, 2);
      for (let i = 0; i < direction; i++) s = rotate(s);
      const legal = legalPlacements(s.game.board, s.selection!.pod).find(p => p.direction === direction)!;
      expect(legal).toBeDefined();
      const center = hexCenter(legal.anchor, size);
      s = snap(s, { x: center.x + 1, y: center.y + 1 }, size);
      expect(ghost(s)).toEqual({ placement: legal, legal: true });
      const prediction = preview(s.game, 2, ghost(s)!.placement);
      const placed = place(s);
      expect(placed.selection).toBeNull(); expect(placed.game.board.cells.size).toBe(3);
      expect(initial.game.board.cells.size).toBe(1);
      const settled = endEvening(placed.game);
      expect(prediction.visitor.status === 'settled' ? settled.residents[0].hex : undefined)
        .toEqual(prediction.visitor.status === 'settled' ? prediction.visitor.at : undefined);
      expect(select(placed, 0)).toBe(placed); expect(place(placed)).toBe(placed);
      const restored = undoPlacement(placed);
      expect(restored.game.board).toBe(initial.game.board);
      expect(restored.game.drift).toBe(initial.game.drift);
      expect(restored.game.drift.pods[2]).toBe(initial.game.drift.pods[2]);
      expect(initial.selection).toBeNull();
      expect(undoPlacement(eveningController(settled)).game).toBe(settled);
    }
  });
  it('wraps rotation and resets selection when choosing another slot', () => {
    let s = select(start(), 0);
    for (let i = 0; i < 6; i++) { expect(s.selection?.direction).toBe(i); s = rotate(s); }
    expect(s.selection?.direction).toBe(0);
    s = snap(rotate(s), { x: 10, y: 10 }, size);
    s = select(s, 1);
    expect(s.selection).toMatchObject({ slot: 1, direction: 0, anchor: null });
  });
});
