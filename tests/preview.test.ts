import { expect, it } from 'vitest';
import { allHearts, bestSpot, createBoard, dawnScore, hex, plant, withinRange, endEvening, legalPlacements, newGame, plantEvening, preview, type GardenIsland, type CritterKind, type Critter, type Cell, type Hex } from '../src/rules';

const kinds: CritterKind[] = ['tortoise', 'goat-kid', 'roly-poly', 'axolotl'];
const island: GardenIsland = {
  shape: { id: 'line', name: 'Line', nights: 9, stars: [1, 2, 3], mooring: { q: 0, r: 0 }, hexes: Array.from({ length: 22 }, (_, q) => ({ q, r: 0 })) },
  visitors: Array.from({ length: 9 }, (_, i) => ({ id: `${i}`, kind: kinds[i % 4] })),
  pods: Array.from({ length: 12 }, (_, i) => ({ id: `${i}`, halves: [{ terrain: i % 2 ? 'pond' : 'moss', chime: i % 3 === 0 }, { terrain: 'moss', chime: false }] })) as GardenIsland['pods'],
};

it('matches actual nightfall for every offered move across seeded games', () => {
  // Invariant: compare every legal move from each reachable pre-plant state without advancing it.
  const shapes = [island.shape, { ...island.shape, id: 'grid', hexes: Array.from({ length: 24 }, (_, i) => hex(i % 6, Math.floor(i / 6))) }];
  for (const shape of shapes) for (let seed = 0; seed < 8; seed++) {
    let state = newGame({ ...island, shape }, seed);
    for (let night = 1; night <= 9; night++) {
      for (let index = 0; index < 3; index++) for (const move of legalPlacements(state.board, state.drift.pods[index])) {
        const p = preview(state, index, move);
        const before = allHearts(state.board, state.residents);
        const actual = endEvening(plantEvening(state, index, move));
        expect(p.dawn).toEqual(actual.phase === 'dawn' ? dawnScore(actual) : undefined);
        const after = allHearts(actual.board, actual.residents);
        const visitor = actual.residents.find(c => c.id === `${night - 1}`);
        expect(p.visitor).toEqual(visitor ? { status: 'settled', at: visitor.hex, hearts: after.get(visitor.id) } : { status: 'floated', hearts: 0 });
        expect(p.residents).toEqual(state.residents.flatMap(c => before.get(c.id) === after.get(c.id) ? [] : [{ id: c.id, before: before.get(c.id), after: after.get(c.id) }]));
        expect(p.total).toEqual({ before: [...before.values()].reduce((a, b) => a + b, 0), after: [...after.values()].reduce((a, b) => a + b, 0) });
        expect(Object.isFrozen(p)).toBe(true); expect(Object.isFrozen(p.visitor)).toBe(true); expect(Object.isFrozen(p.residents)).toBe(true);
      }
      const move = legalPlacements(state.board, state.drift.pods[0])[0];
      expect(move, `${shape.id}, seed ${seed}, night ${night}`).toBeDefined();
      state = endEvening(plantEvening(state, 0, move));
    }
  }
});

it('rejects invalid moves through the transition validation', () => {
  const state = newGame(island, 1); const move = legalPlacements(state.board, state.drift.pods[0])[0];
  expect(() => preview(state, -1, move)).toThrow();
  expect(() => preview(state, 3, move)).toThrow();
  expect(() => preview(state, 0.5, move)).toThrow();
  expect(() => preview(state, 0, undefined as never)).toThrow();
  expect(() => preview(state, 0, { ...move, anchor: hex(999, 999) })).toThrow();
  expect(() => preview(state, 1, move)).toThrow();
  expect(() => preview(state, 0, { ...move, pod: { ...move.pod } })).toThrow();
  expect(() => preview(state, 0, { ...move, direction: 9 as 0 })).toThrow();
  expect(() => preview({ ...state, phase: 'dawn' }, 0, move)).toThrow();
  expect(() => preview(plantEvening(state, 0, move), 0, move)).toThrow();
});

it('measures preview on a 22-hex island', () => {
  let state = newGame(island, 1);
  for (let night = 0; night < 7; night++) state = endEvening(plantEvening(state, 0, legalPlacements(state.board, state.drift.pods[0])[0]));
  const move = legalPlacements(state.board, state.drift.pods[0])[0];
  for (let i = 0; i < 100; i++) preview(state, 0, move);
  // Individual samples expose tail latency; a batch amortizes clock resolution.
  const samples: number[] = [];
  for (let i = 0; i < 200; i++) {
    const start = performance.now();
    for (let j = 0; j < 10; j++) preview(state, 0, move);
    samples.push((performance.now() - start) / 10);
  }
  const average = samples.reduce((a, b) => a + b, 0) / samples.length;
  const p95 = samples.slice().sort((a, b) => a - b)[189];
  console.log(`22-hex desktop preview: mean ${average.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms (200 batches of 10)`);
  expect(p95).toBeLessThan(2);
});

// These arrangements isolate the contract from traversal and random draw choices.
function fixture(kind: CritterKind, cells: Array<[Hex, Cell]>, residents: Critter[], halves: [Cell, Cell], anchor: Hex, direction: 0 | 1 | 2 | 3 | 4 | 5) {
  const shape = { ...island.shape, hexes: withinRange(hex(0, 0), 2) };
  const game = newGame({ ...island, shape, visitors: island.visitors.map((v, i) => i === 0 ? { ...v, kind } : v) }, 1);
  let board = createBoard(game.island.shape);
  for (const [at, cell] of cells) board = plant(board, at, cell);
  const pod = { id: 'fixture', halves };
  const state = { ...game, board, residents, drift: { ...game.drift, pods: [pod, game.drift.pods[1], game.drift.pods[2]] as const } };
  return { state, move: { pod, anchor, direction } };
}
const moss: Cell = { terrain: 'moss', chime: false };
const pond: Cell = { terrain: 'pond', chime: false };
const stone: Cell = { terrain: 'stone', chime: false };

it('reports a placement that flips the visitor best spot', () => {
  const { state, move } = fixture('goat-kid', [], [], [moss, { ...moss, chime: true }], hex(1, 0), 0);
  expect(bestSpot(state.board, state.residents, 'goat-kid')).toEqual({ at: hex(0, 0), hearts: 0 });
  const result = preview(state, 0, move);
  expect(result.visitor).toEqual({ status: 'settled', at: hex(1, 0), hearts: 1 });
  expect(result.total).toEqual({ before: 0, after: 1 });
});

it('reports float and zero hearts when no open accepted hex exists', () => {
  const { state, move } = fixture('axolotl', [], [], [moss, moss], hex(1, 0), 0);
  expect(preview(state, 0, move)).toEqual({ visitor: { status: 'floated', hearts: 0 }, residents: [], total: { before: 0, after: 0 } });
});

it('projects the final moss score without Full Moon when the last visitor floats', () => {
  const state = newGame({
    shape: { ...island.shape, nights: 1 },
    visitors: [{ id: 'nib', kind: 'axolotl' }],
    pods: island.pods.filter(p => p.halves.every(h => h.terrain === 'moss')),
  }, 1);
  const move = legalPlacements(state.board, state.drift.pods[0])[0];
  const shown = preview(state, 0, move);
  expect(shown.visitor.status).toBe('floated');
  expect(shown.dawn).toEqual({ hearts: 0, quilt: 2, fullMoon: 0, total: 2, stars: 2 });
  expect(Object.isFrozen(shown.dawn)).toBe(true);
  expect(state.phase).toBe('evening');
  expect(state.floated).toBe(0);
});

it('applies mooring distance then r and q tie breaks in the preview', () => {
  // Invariant: equal scores first prefer proximity, then the lowest r and q.
  const near = fixture('axolotl', [[hex(1, 0), pond], [hex(2, 0), pond]], [], [stone, stone], hex(-1, 0), 3);
  expect(preview(near.state, 0, near.move).visitor).toEqual({ status: 'settled', at: hex(1, 0), hearts: 1 });
  const r = fixture('axolotl', [[hex(0, 1), pond], [hex(0, -1), pond]], [], [stone, stone], hex(1, 0), 0);
  expect(preview(r.state, 0, r.move).visitor).toEqual({ status: 'settled', at: hex(0, -1), hearts: 0 });
  const q = fixture('axolotl', [[hex(0, 1), pond], [hex(-1, 1), pond]], [], [stone, stone], hex(1, 0), 0);
  expect(preview(q.state, 0, q.move).visitor).toEqual({ status: 'settled', at: hex(-1, 1), hearts: 1 });
});

it('includes the arriving visitor in ripple and totals, omitting unchanged residents', () => {
  const residents: Critter[] = [{ id: 't', kind: 'tortoise', hex: hex(1, 0) }, { id: 'g', kind: 'goat-kid', hex: hex(2, -1) }];
  const { state, move } = fixture('goat-kid', [[hex(1, 0), moss], [hex(2, -1), moss]], residents, [moss, moss], hex(-1, 0), 3);
  expect(preview(state, 0, move)).toEqual({ visitor: { status: 'settled', at: hex(0, 0), hearts: 0 }, residents: [{ id: 't', before: 2, after: 1 }], total: { before: 2, after: 1 } });
});

it('owns and freezes output deeply, without mutating or retaining caller aliases', () => {
  const residents: Critter[] = [{ id: 't', kind: 'tortoise', hex: hex(1, 0) }];
  const { state, move } = fixture('goat-kid', [[hex(1, 0), moss]], residents, [moss, moss], hex(-1, 0), 3);
  const before = JSON.stringify({ ...state, board: [...state.board.cells], move });
  const result = preview(state, 0, move);
  expect(JSON.stringify({ ...state, board: [...state.board.cells], move })).toBe(before);
  expect(result.residents).toEqual([{ id: 't', before: 3, after: 2 }]);
  expect(Object.isFrozen(result.total)).toBe(true);
  expect(Object.isFrozen(result.residents[0])).toBe(true);
  if (result.visitor.status !== 'settled') throw new Error('expected visitor');
  expect(Object.isFrozen(result.visitor.at)).toBe(true);
  expect(() => { (result.visitor as { hearts: number }).hearts = 99; }).toThrow();
  expect(() => { (result.visitor as { at: { q: number } }).at.q = 99; }).toThrow();
  expect(() => { (result.residents[0] as { after: number }).after = 99; }).toThrow();
  expect(() => { (result.total as { after: number }).after = 99; }).toThrow();
  expect(() => { (result.residents as unknown[]).push({}); }).toThrow();
  (move.anchor as { q: number }).q = 2;
  (residents[0].hex as { q: number }).q = 2;
  expect(result.visitor.at).toEqual(hex(0, 0));
  expect(result.residents[0].after).toBe(2);
});
