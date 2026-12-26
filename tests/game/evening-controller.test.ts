import { describe, expect, it } from 'vitest';
import { eveningController, select, rotate, snap, ghost, place, undoPlacement, moveFootprint, focusFootprint } from '../../src/game/evening-controller';
import { hexCenter } from '../../src/game/geometry';
import { newGame, endEvening, type GardenIsland } from '../../src/rules/game';
import { PLACEHOLDER_ISLAND } from '../../src/rules/islands';
import { isOnIsland } from '../../src/rules/board';
import { legalPlacements } from '../../src/rules/pods';
import { preview } from '../../src/rules/preview';

const island: GardenIsland = { shape: PLACEHOLDER_ISLAND,
  visitors: Array.from({ length: PLACEHOLDER_ISLAND.nights }, (_, i) => ({ id: String(i), kind: 'goat-kid' as const })),
  pods: Array.from({ length: PLACEHOLDER_ISLAND.nights + 3 }, (_, i) => ({ id: String(i), halves: [{ terrain: 'moss' as const, chime: false }, { terrain: 'pond' as const, chime: false }] })) };
const start = () => eveningController(newGame(island, 42));
const size = 40;

// Compile-time contract: consumers cannot assign through the public types.
function readonlyContract(s: ReturnType<typeof select>, g: NonNullable<ReturnType<typeof ghost>>) {
  // @ts-expect-error controller fields are readonly
  s.selection = null;
  // @ts-expect-error selection fields are readonly
  s.selection!.direction = 1;
  // @ts-expect-error ghost placement coordinates are readonly
  g.placement.anchor.q = 1;
}
void readonlyContract;

describe('evening controller', () => {
  it('owns and freezes exposed records without copying the offered pod', () => {
    const initial = start();
    const selected = select(initial, 1);
    const legal = legalPlacements(selected.game.board, selected.selection!.pod)[0];
    const point = hexCenter(legal.anchor, size);
    const snapped = snap(selected, point, size);
    point.x = 9999;
    const first = ghost(snapped)!;
    const second = ghost(snapped)!;
    expect(first.placement.pod).toBe(initial.game.drift.pods[1]);
    expect(first.placement.anchor).toEqual(legal.anchor);
    expect(first.placement.anchor).not.toBe(snapped.selection!.anchor);
    expect(first.placement.anchor).not.toBe(second.placement.anchor);
    for (const [object, key, value] of [
      [initial, 'game', null], [snapped, 'selection', null],
      [snapped.selection!, 'slot', 0], [snapped.selection!, 'direction', 5],
      [snapped.selection!.anchor!, 'q', 999], [first, 'legal', false],
      [first.placement, 'direction', 5], [first.placement, 'pod', null],
      [first.placement.anchor, 'q', 999],
    ] as const) {
      expect(Object.isFrozen(object)).toBe(true);
      expect(Reflect.set(object, key, value)).toBe(false);
    }
    // Cast-based mutation must fail just like untyped JavaScript mutation.
    expect(() => { (snapped.selection!.anchor as { q: number }).q = 999; }).toThrow();
    expect(ghost(snapped)).toEqual(second);
    const rotated = rotate(snapped);
    expect(rotated.selection!.anchor).toEqual(snapped.selection!.anchor);
    expect(rotated.selection!.anchor).not.toBe(snapped.selection!.anchor);
    expect(snapped.selection!.direction).toBe(0);
    const placed = place(snapped);
    expect(Object.isFrozen(placed)).toBe(true);
    const restored = undoPlacement(placed);
    expect(Object.isFrozen(restored)).toBe(true);
    expect(restored.game.drift.pods[1]).toBe(initial.game.drift.pods[1]);
    expect(select(restored, 1).selection!.pod).toBe(initial.game.drift.pods[1]);
  });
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
  it('keeps an existing aim for invalid samples and movement inside the same hex', () => {
    const selected = select(start(), 0);
    const center = hexCenter({ q: 1, r: -1 }, size);
    const aimed = snap(selected, center, size);
    expect(aimed.selection?.anchor).toEqual({ q: 1, r: -1 });
    for (const bad of [NaN, Infinity, -Infinity]) {
      expect(snap(aimed, { x: bad, y: 0 }, size)).toBe(aimed);
      expect(snap(aimed, { x: 0, y: bad }, size)).toBe(aimed);
    }
    for (const bad of [0, -1, NaN, Infinity, -Infinity]) {
      expect(snap(aimed, { x: 0, y: 0 }, bad)).toBe(aimed);
    }
    expect(snap(aimed, { x: center.x + 2, y: center.y - 1 }, size)).toBe(aimed);
    for (const next of [{ q: 0, r: -1 }, { q: 1, r: 0 }]) {
      expect(snap(aimed, hexCenter(next, size), size).selection?.anchor).toEqual(next);
    }
    const cleared = snap(aimed, null, size);
    expect(cleared.selection).toEqual(selected.selection);
    expect(snap(cleared, null, size)).toBe(cleared);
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
  it('recovers off-island pointer aim only on arrows and preserves the selected pod and direction', () => {
    let selected = select(start(), 2);
    for (let turn = 0; turn < 6; turn++) {
      for (const point of [{ x: -999, y: 0 }, { x: 999, y: 0 }, { x: 0, y: -999 }, { x: 0, y: 999 }]) {
        const outside = snap(selected, point, size);
        expect(place(focusFootprint(outside))).toBe(outside);
        for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
          const recovered = moveFootprint(outside, key);
          expect(recovered.game).toBe(selected.game);
          expect(recovered.selection?.pod).toBe(selected.selection!.pod);
          expect(isOnIsland(recovered.game.board, recovered.selection!.anchor!)).toBe(true);
          expect(recovered.selection).toEqual(moveFootprint(selected, key).selection);
        }
      }
      selected = rotate(selected);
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
