import { describe, expect, it } from 'vitest';
import { newGame, plantEvening, undo, endEvening, legalPlacements, allHearts, type GardenIsland } from '../src/rules';

function game(nights = 2) {
  const island: GardenIsland = { shape: { id: 'x', name: 'x', nights, stars: [1, 2, 3],
    mooring: { q: 0, r: 0 }, hexes: [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 }, { q: 3, r: 0 }, { q: 4, r: 0 }] },
    visitors: Array.from({ length: nights }, (_, i) => ({ id: String(i), kind: i === 1 ? 'goat-kid' as const : 'tortoise' as const })),
    pods: Array.from({ length: nights + 3 }, (_, i) => ({ id: String(i), halves: [{ terrain: 'moss' as const, chime: false }, { terrain: 'moss' as const, chime: false }] })) };
  return newGame(island, 1);
}

describe('evening transitions', () => {
  it('validates the selected offer, index, placement and phase', () => {
    const s = game(); const p = legalPlacements(s.board, s.drift.pods[0])[0];
    expect(() => plantEvening(s, -1, p)).toThrow();
    expect(() => plantEvening(s, 0.5, p)).toThrow();
    expect(() => plantEvening(s, 1, p)).toThrow();
    expect(() => plantEvening(s, 0, { ...p, pod: { ...p.pod } })).toThrow();
    expect(() => plantEvening(s, 0, { ...p, direction: 9 as 0 })).toThrow();
    expect(() => endEvening(s)).toThrow();
    expect(() => undo(s)).toThrow();
    const planted = plantEvening(s, 0, p);
    expect(() => plantEvening(planted, 0, p)).toThrow();
    const next = endEvening(planted);
    expect(() => undo(next)).toThrow();
    expect(next.night).toBe(2);
  });
  it('owns cells and preserves exact undo and deterministic replay', () => {
    const s = game(); const p = legalPlacements(s.board, s.drift.pods[0])[0];
    const placed = plantEvening(s, 0, p); const restored = undo(placed);
    expect(restored).toEqual(s);
    const replay = plantEvening(restored, 0, p);
    expect([...replay.board.cells]).toEqual([...placed.board.cells]);
    expect(replay.drift).toEqual(placed.drift);
    (p.anchor as { q: number }).q = 99;
    expect(placed.board.cells.size).toBe(3);
    expect((placed.board.cells as Map<string, unknown>).set).toBeUndefined();
    for (const cell of placed.board.cells.values()) expect(Object.isFrozen(cell)).toBe(true);
    expect(Object.isFrozen(placed.history[0])).toBe(true);
    expect(s.board.cells.size).toBe(1);
  });
  it('settles visitors and recomputes hearts as neighbours arrive, then reaches dawn', () => {
    const s = game(); const a = plantEvening(s, 0, legalPlacements(s.board, s.drift.pods[0])[0]);
    const b = endEvening(a); expect(b.residents).toHaveLength(1);
    const before = allHearts(b.board, b.residents).get('0');
    const c = plantEvening(b, 0, legalPlacements(b.board, b.drift.pods[0])[0]);
    const d = endEvening(c); expect(d.phase).toBe('dawn');
    expect(d.residents).toHaveLength(2);
    expect(allHearts(d.board, d.residents).get('0')).toBeLessThan(before!);
    expect(() => undo(d)).toThrow(); expect(() => endEvening(d)).toThrow();
    expect(() => plantEvening(d, 0, legalPlacements(d.board, d.drift.pods[0])[0])).toThrow();
  });
  it('permits a forced skip and counts float-away', () => {
    const s = game(3); const a = endEvening(plantEvening(s, 0, legalPlacements(s.board, s.drift.pods[0])[0]));
    const b = endEvening(plantEvening(a, 0, legalPlacements(a.board, a.drift.pods[0])[0]));
    const c = endEvening(b); expect(c.phase).toBe('dawn');
    // All four moss cells are available, so the third tortoise settles too.
    expect(c.residents).toHaveLength(3); expect(c.history).toHaveLength(0);
    const full = { ...b, residents: [1, 2, 3, 4].map(q => ({ id: `extra${q}`, kind: 'tortoise' as const, hex: { q, r: 0 } })) };
    expect(endEvening(full).floated).toBe(1);
  });
});
