import { expect, it } from 'vitest';
import { arrivalReason, bestOfferedHearts } from '../../src/game/heart-reasons';
import {
  endEvening, hex, legalPlacements, newGame, plantEvening, preview,
  type Cell, type CritterKind, type Drift, type GameState, type Pod,
} from '../../src/rules';

const moss: Cell = { terrain: 'moss', chime: false };
const pond: Cell = { terrain: 'pond', chime: false };
const chime: Cell = { terrain: 'moonflower', chime: true };
const grass: Pod = { id: 'grass', halves: [moss, moss] };
const water: Pod = { id: 'water', halves: [pond, pond] };
const bank: Pod = { id: 'bank', halves: [moss, pond] };
const trio: Pod = { id: 'trio', halves: [chime, chime], extension: { cell: chime, turn: 0 } };
const bend: Pod = { id: 'bend', halves: [chime, chime], extension: { cell: chime, turn: 1 } };
const line = Array.from({ length: 5 }, (_, q) => hex(q, 0));

// Fix the order of the offers independently of the shuffle. Each replacement is water.
function deal(kinds: CritterKind[], offers: Drift['pods'], settlement: 'auto' | 'choose' = 'auto', hexes = line): GameState {
  const game = newGame({
    shape: { id: 'test', name: 'Test', nights: kinds.length, stars: [1, 2, 3], mooring: hex(0, 0), hexes },
    visitors: kinds.map((kind, i) => ({ id: String(i), kind })),
    pods: [...offers, ...kinds.map(() => water)], settlement,
  }, 1);
  const [a, b, c, ...bag] = game.island.pods;
  return { ...game, drift: { pods: [a, b, c], bag } };
}

// Exhaust every legal move on this evening only. Pin the individual outcomes as well as the max.
function checkOffers(game: GameState, expected: number[][]) {
  const scores = game.drift.pods.map((pod, slot) => legalPlacements(game.board, pod).map(move => {
    const visitor = preview(game, slot, move).visitor;
    return visitor.status === 'settled' ? visitor.hearts : -1;
  }));
  expect(scores).toEqual(expected);
  expect(bestOfferedHearts(game)).toBe(Math.max(-1, ...scores.flat()));
}

function plantFirst(game: GameState, slot: number) {
  return plantEvening(game, slot, legalPlacements(game.board, game.drift.pods[slot])[0]);
}

it('finds a strictly better offer in the last slot after a float and a zero', () => {
  const game = deal(['roly-poly'], [water, bank, grass]);
  checkOffers(game, [[-1, -1], [0, 0], [1, 1]]);
  const planted = plantFirst(game, 1);
  expect(arrivalReason(planted, endEvening(planted))).toEqual({
    hearts: 0, reason: 'Pip settled with 0 hearts because its moss patch is 1 hex.',
    tip: "Would have helped: 1 more moss hex joined to Pip's patch (+1 heart).",
  });
});

it('counts zero as better than floating and rejects ties and replacement pods as improvements', () => {
  const game = deal(['axolotl'], [grass, grass, bank]);
  checkOffers(game, [[-1, -1], [-1, -1], [0, 0]]);
  const floated = plantFirst(game, 0);
  expect(arrivalReason(floated, endEvening(floated)).tip).toBe('Would have helped: an open Pond hex for Nib to live on.');
  const settled = plantFirst(game, 2);
  expect(arrivalReason(settled, endEvening(settled))).toEqual({
    hearts: 0, reason: 'Nib settled with 0 hearts because no other Pond hex is next to it.',
    tip: 'No pod on offer that night could give Nib more hearts.',
  });
});

it('uses the best eligible trihex home even when the player chose a weaker one', () => {
  const corner = [hex(0, 0), hex(1, 0), hex(2, 0), hex(3, -1)];
  const game = deal(['goat-kid'], [water, trio, bend], 'choose', corner);
  checkOffers(game, [[0, 0], [], [3]]);
  const planted = plantFirst(game, 2);
  const edge = arrivalReason(planted, endEvening(planted, hex(1, 0)));
  expect(edge.hearts).toBe(2);
  expect(edge.tip).toMatch(/^Would have helped:/);
  expect(arrivalReason(planted, endEvening(planted, hex(2, 0)))).toEqual({
    hearts: 3, reason: 'Ringo settled with 3 hearts because 3 wind chimes are on or next to its spot.',
    tip: 'Ringo has the most hearts a critter can have.',
  });
});

it('excludes occupied moss and accounts for neighbours on both rotations', () => {
  const ringingBank: Pod = { id: 'ringing-bank', halves: [moss, { ...pond, chime: true }] };
  const game = deal(['goat-kid', 'tortoise'], [bank, ringingBank, water], 'choose');
  const first = plantEvening(game, 0, { pod: game.drift.pods[0], anchor: hex(2, 0), direction: 3 });
  const second = endEvening(first, hex(2, 0));
  // The old moss would score three, but is taken. New moss loses one to the chime and, at q=3, one to the neighbour.
  checkOffers(second, [[1, 2], [-1, -1], [-1, -1]]);
});

it('returns -1 with no playable offer even if the visitor can settle on the existing board', () => {
  const game = deal(['goat-kid'], [bend, bend, bend]);
  checkOffers(game, [[], [], []]);
  const after = endEvening(game);
  expect(after.residents[0].hex).toEqual(hex(0, 0));
  expect(arrivalReason(game, after).tip).toBe('No pod on offer that night could give Ringo more hearts.');
  expect(bestOfferedHearts({ ...game, drift: { ...game.drift, pods: [] as never } })).toBe(-1);
});

it('returns -1 when every legal move floats the visitor', () => {
  const game = deal(['axolotl'], [grass, grass, grass]);
  checkOffers(game, [[-1, -1], [-1, -1], [-1, -1]]);
  const planted = plantFirst(game, 0);
  expect(arrivalReason(planted, endEvening(planted)).tip).toBe('No pod on offer that night could give Nib a place to live.');
});

it('preserves preview errors only when there is a placement to try', () => {
  const game = deal(['roly-poly'], [grass, bank, water]);
  const planted = plantFirst(game, 0);
  expect(() => bestOfferedHearts(planted)).toThrow(/already planted/i);
  expect(() => bestOfferedHearts(endEvening(planted))).toThrow(/not evening/i);
  expect(() => bestOfferedHearts({ ...game, drift: { ...game.drift, bag: [] } })).toThrow(/bag is empty/i);
  const later = deal(['roly-poly'], [bend, grass, water]);
  checkOffers(later, [[], [1, 1], [-1, -1]]);
  expect(() => bestOfferedHearts({ ...later, drift: { ...later.drift, bag: [] } })).toThrow(/bag is empty/i);
  const blocked = plantFirst(deal(['goat-kid'], [trio, grass, water]), 0);
  expect(bestOfferedHearts(blocked)).toBe(-1);
  expect(bestOfferedHearts(endEvening(blocked))).toBe(-1);
});
