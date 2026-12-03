import { describe, expect, it } from 'vitest';
import { HEART_RULES, habitatText, heartInputs, keyLine } from '../../src/game/heart-reasons';
import { createBoard, plant, type Board } from '../../src/rules/board';
import { CRITTERS, type Critter, type CritterKind } from '../../src/rules/critters';
import { hex, withinRange } from '../../src/rules/hex';
import { TERRAINS, type IslandShape } from '../../src/rules/island';
import { makeRng } from '../../src/rules/rng';

const KINDS = Object.keys(CRITTERS) as CritterKind[];
const shape: IslandShape = { id: 'test', name: 'Test', hexes: withinRange(hex(0, 0), 3), mooring: hex(0, 0), nights: 3, stars: [1, 2, 3] };
const inputs = (o: Partial<ReturnType<typeof heartInputs>>) => ({ terrain: 'moss' as const, patch: 0, ponds: 0, chimes: 0, neighbours: 0, ...o });

describe('heart reasons', () => {
  it('restates every critter rule exactly: explained hearts equal scored hearts on 400 random gardens', () => {
    const rng = makeRng(20261202);
    let checked = 0;
    for (let garden = 0; garden < 400; garden++) {
      let board: Board = createBoard(shape);
      for (const h of shape.hexes) {
        if (board.cells.has(`${h.q},${h.r}`) || rng.next() < 0.25) continue;
        board = plant(board, h, { terrain: TERRAINS[rng.int(0, 3)], chime: rng.next() < 0.2 });
      }
      const spots = rng.shuffle(shape.hexes).slice(0, rng.int(1, 6));
      const critters: Critter[] = spots.map((h, i) => ({ id: `c${i}`, kind: KINDS[rng.int(0, 3)], hex: h }));
      for (const critter of critters) for (const kind of KINDS) {
        const others = critters.filter(c => c !== critter);
        const self = { ...critter, kind };
        expect(HEART_RULES[kind].hearts(heartInputs(board, others, critter.hex))).toBe(CRITTERS[kind].hearts(board, [...others, self], critter.hex));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('derives habitat from the rules terrain lists and writes one key line per critter', () => {
    expect(KINDS.map(habitatText)).toEqual(['Moss', 'Pond', 'anywhere planted', 'Moss or Moonflower']);
    for (const kind of KINDS) {
      expect(keyLine(kind)).toMatch(/^Lives (on|anywhere)/);
      expect(keyLine(kind).length).toBeLessThan(120);
    }
  });

  it('explains why with the counted inputs, and suggests the next heart until the maximum', () => {
    expect(HEART_RULES['roly-poly'].because(inputs({ patch: 5 }))).toBe('its moss patch is 5 hexes');
    expect(HEART_RULES['roly-poly'].tip(inputs({ patch: 5 }), 'Pip')).toBe("1 more moss hex joined to Pip's patch (+1 heart).");
    expect(HEART_RULES['roly-poly'].tip(inputs({ patch: 2 }), 'Pip')).toBe("2 more moss hexes joined to Pip's patch (+1 heart).");
    expect(HEART_RULES['roly-poly'].tip(inputs({ patch: 7 }), 'Pip')).toBeNull();
    expect(HEART_RULES.axolotl.because(inputs({ terrain: 'pond', ponds: 0 }))).toBe('no other Pond hex is next to it');
    expect(HEART_RULES.axolotl.because(inputs({ terrain: 'pond', ponds: 2 }))).toBe('2 Pond hexes are next to it');
    expect(HEART_RULES.axolotl.tip(inputs({ ponds: 1 }), 'Nib')).toBe("another Pond hex next to Nib's spot (+1 heart).");
    expect(HEART_RULES['goat-kid'].because(inputs({ chimes: 1 }))).toBe('1 wind chime is on or next to its spot');
    expect(HEART_RULES['goat-kid'].tip(inputs({ chimes: 0 }), 'Ringo')).toMatch(/^a pod with a wind chime ✦ planted before Nightfall/);
    expect(HEART_RULES.tortoise.because(inputs({ neighbours: 1, chimes: 1 }))).toBe('it starts at 3 and loses 1 for each of: 1 critter next to it and 1 wind chime on or next to it');
    expect(HEART_RULES.tortoise.because(inputs({}))).toBe('it has no critter or wind chime nearby');
    expect(HEART_RULES.tortoise.tip(inputs({}), 'Pebble')).toBeNull();
  });
});
