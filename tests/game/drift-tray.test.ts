import { describe, expect, it } from 'vitest';
import { eveningFixture } from '../../src/game/evening-fixture';
import { rotate, select } from '../../src/game/evening-controller';
import { trayPresentation } from '../../src/game/drift-tray';

describe('drift tray presentation', () => {
  it('reflects the live three-pod offer and controller selection and rotation', () => {
    const initial = eveningFixture('initial', 40);
    const first = trayPresentation(initial);
    expect(first.offers).toHaveLength(3);
    expect(first.offers.map(p => p.id)).toEqual(initial.game.drift.pods.map(p => p.id));
    expect(first.offers.every(p => p.halves.length === 2 && !p.selected)).toBe(true);
    expect(first.direction).toBeNull();
    let state = select(initial, 2);
    expect(trayPresentation(state).offers.map(p => p.selected)).toEqual([false, false, true]);
    for (let direction = 1; direction <= 6; direction++) {
      state = rotate(state);
      const model = trayPresentation(state);
      expect(model.direction).toBe(direction % 6);
      expect(model.status).toContain(`Direction ${direction % 6}`);
      expect(model.offers.map(p => p.id)).toEqual(first.offers.map(p => p.id));
    }
  });
});
