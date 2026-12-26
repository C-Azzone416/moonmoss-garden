import { describe, expect, it } from 'vitest';
import {
  allHearts, createBoard, dawnScore, endEvening, eveningHomes, hex, hexKey, homeChoices, isLegalPlacement, legalPlacements,
  newGame, playGarden, noPodFits, placePod, plantEvening, podFits, podFootprint, preview, undo, validateIsland,
  type Cell, type CritterKind, type GardenIsland, type Placement, type Pod,
} from '../src/rules';

const moss: Cell = { terrain: 'moss', chime: false };
const pond: Cell = { terrain: 'pond', chime: false };
const line = (n: number) => Array.from({ length: n }, (_, q) => hex(q, 0));
const shape = (n: number, extra = {}) => ({ id: 'l', name: 'L', nights: 3, stars: [1, 2, 3] as [number, number, number], mooring: hex(0, 0), hexes: line(n), ...extra });
const tri: Pod = { id: 'tri', halves: [moss, pond], extension: { cell: moss, turn: 1 } };
const straight: Pod = { id: 'st', halves: [moss, pond], extension: { cell: moss, turn: 0 } };
const duo = (i: number): Pod => ({ id: `d${i}`, halves: [moss, moss] });
const garden = (extra: Partial<GardenIsland> = {}, kinds: CritterKind[] = ['axolotl', 'goat-kid', 'roly-poly'], sh = shape(8)): GardenIsland => ({
  shape: sh, visitors: kinds.map((kind, i) => ({ id: `v${i}`, kind })), pods: Array.from({ length: 6 }, (_, i) => duo(i)), ...extra });

describe('trihex pods', () => {
  it('footprints: straight and bent, shared with legality and planting', () => {
    const a = hex(1, 0);
    const s = podFootprint({ pod: straight, anchor: a, direction: 0 })!;
    expect(s.map(f => hexKey(f.hex))).toEqual(['1,0', '2,0', '3,0']);
    const b = podFootprint({ pod: tri, anchor: a, direction: 0 })!;
    expect(b.map(f => hexKey(f.hex))).toEqual(['1,0', '2,0', '3,-1']);
    expect(b.map(f => f.cell.terrain)).toEqual(['moss', 'pond', 'moss']);
    expect(podFootprint({ pod: duo(0), anchor: a, direction: 0 })).toHaveLength(2);
  });
  it('wraps the bend from direction 5 to east and keeps the extension cell last', () => {
    const cell: Cell = { terrain: 'moonflower', chime: true };
    const pod: Pod = { ...tri, extension: { cell, turn: 1 } };
    expect(podFootprint({ pod, anchor: hex(1, 0), direction: 5 })).toEqual([
      { hex: hex(1, 0), cell: moss }, { hex: hex(1, 1), cell: pond }, { hex: hex(2, 1), cell },
    ]);
  });
  it('rejects malformed directions and turns before applying rotation', () => {
    const anchor = hex(1, 0);
    for (const direction of [-1, 0.5, 6, 7, NaN]) {
      expect(podFootprint({ pod: tri, anchor, direction: direction as never })).toBeUndefined();
    }
    for (const turn of [-1, 0.5, 2, NaN]) {
      const pod = { ...tri, extension: { cell: moss, turn: turn as never } };
      expect(podFootprint({ pod, anchor, direction: 0 })).toBeUndefined();
    }
  });
  it('legality requires every cell wild and on island; plants three', () => {
    const board = createBoard(shape(4));
    expect(isLegalPlacement(board, { pod: straight, anchor: hex(1, 0), direction: 0 })).toBe(true);
    expect(isLegalPlacement(board, { pod: straight, anchor: hex(2, 0), direction: 0 })).toBe(false); // third off island
    expect(isLegalPlacement(board, { pod: tri, anchor: hex(1, 0), direction: 0 })).toBe(false); // bent third off island (r=-1)
    const next = placePod(board, { pod: straight, anchor: hex(1, 0), direction: 0 });
    expect(next.cells.size).toBe(4);
    expect(next.cells.get('3,0')).toEqual(moss);
    // touching planted only through the third hex still counts
    expect(isLegalPlacement(board, { pod: straight, anchor: hex(3, 0), direction: 3 })).toBe(true); // only the third hex (1,0) touches the mooring
    expect(legalPlacements(board, tri)).toEqual([]);
  });
  it('bent shape on a hex field fits and is adjacent via third hex only', () => {
    const hexes = [hex(0, 0), hex(1, 0), hex(0, 1), hex(1, 1), hex(2, 0), hex(2, 1), hex(-1, 2), hex(0, 2), hex(1, 2)];
    const board = createBoard({ ...shape(1), hexes });
    const placements = legalPlacements(board, tri);
    // (1,2) -> (1,1) -> (0,1) touches the mooring only at the bend's end.
    expect(placements).toContainEqual({ pod: tri, anchor: hex(1, 2), direction: 2 });
    for (const p of placements) {
      expect(isLegalPlacement(board, p)).toBe(true);
      expect(podFootprint(p)).toHaveLength(3);
    }
  });
});

describe('no-fit uses the actual offered pods', () => {
  it('a trihex that cannot fit lets Nightfall skip only when every offer fails', () => {
    const board = createBoard(shape(3)); // mooring + 2 wild in a line: duo fits, trihex does not
    expect(podFits(board, tri)).toBe(false);
    expect(podFits(board, duo(0))).toBe(true);
    expect(noPodFits(board, [tri, straight, tri])).toBe(true);
    expect(noPodFits(board, [tri, duo(0), tri])).toBe(false);
    const sh = shape(3, { nights: 3 });
    const pods = [tri, straight, tri, tri, tri, tri];
    const island = garden({ pods, shape: sh });
    const s = newGame(island, 1);
    expect(s.drift.pods).toHaveLength(3);
    expect(s.drift.pods.every(p => p.extension)).toBe(true);
    const after = endEvening(s); // no pod fits: allowed without planting
    expect(after.night).toBe(2);
    const fit = newGame(garden({ pods: [duo(0), duo(1), duo(2), duo(3), duo(4), duo(5)], shape: sh }), 1);
    expect(() => endEvening(fit)).toThrow(/plant/i);
    const mixed = newGame(garden({ pods: [tri, straight, duo(0), tri, tri, tri], shape: sh }), 1);
    expect(mixed.drift.pods.map(p => podFits(mixed.board, p))).toEqual([false, false, true]);
    expect(() => endEvening(mixed)).toThrow(/must plant/i);
  });
});

describe('choose-home settlement', () => {
  // board: mooring stone + moss pods; axolotl wants pond.
  const choose = (kinds: CritterKind[], sh = shape(8)) => garden({ settlement: 'choose', pods: [
    { id: 'p0', halves: [pond, pond] }, ...Array.from({ length: 5 }, (_, i) => ({ id: `p${i + 1}`, halves: [pond, moss] as [Cell, Cell] }))] }, kinds, sh);
  const firstMove = (s: ReturnType<typeof newGame>) => { const p = s.drift.pods[0]; return { p, m: legalPlacements(s.board, p)[0] }; };

  it('lists scored homes, requires an explicit eligible one, and preview matches Nightfall', () => {
    const s0 = newGame(choose(['axolotl', 'goat-kid', 'roly-poly']), 3);
    const { m } = firstMove(s0);
    const planted = plantEvening(s0, 0, m);
    const homes = eveningHomes(planted);
    expect(homes.length).toBeGreaterThan(0);
    expect(homes).toEqual(homeChoices(planted.board, planted.residents, 'axolotl'));
    expect(homes.every(h => planted.board.cells.get(hexKey(h.at))!.terrain === 'pond')).toBe(true);
    expect(() => endEvening(planted)).toThrow(/home/i);
    expect(() => endEvening(planted, hex(0, 0))).toThrow(/eligible/i); // stone
    for (const h of homes) {
      const p = preview(s0, 0, m, h.at);
      const real = endEvening(planted, h.at);
      expect(p.visitor).toEqual({ status: 'settled', at: h.at, hearts: h.hearts });
      expect(real.residents[0].hex).toEqual(h.at);
      expect(p.homes).toEqual(homes);
      const after = allHearts(real.board, real.residents);
      expect(after.get('v0')).toBe(h.hearts);
    }
    expect(preview(s0, 0, m).visitor).toMatchObject({ status: 'settled', at: homes[0].at });
  });
  it('floats automatically only when no home is eligible; zero hearts is still a home', () => {
    const s0 = newGame(garden({ settlement: 'choose', pods: Array.from({ length: 6 }, (_, i) => duo(i)) }, ['axolotl', 'goat-kid', 'roly-poly']), 2);
    const planted = plantEvening(s0, 0, legalPlacements(s0.board, s0.drift.pods[0])[0]);
    expect(eveningHomes(planted)).toEqual([]); // no ponds anywhere
    const n = endEvening(planted);
    expect(n.floated).toBe(1);
    expect(n.residents).toHaveLength(0);
    // Night 2 goat-kid: no chimes, every moss/stone hex is eligible at 0 hearts; must choose.
    const s2 = n; const p2 = plantEvening(s2, 0, legalPlacements(s2.board, s2.drift.pods[0])[0]);
    const homes = eveningHomes(p2);
    expect(homes.length).toBeGreaterThan(0);
    expect(homes.every(h => h.hearts === 0)).toBe(true);
    const z = endEvening(p2, homes[homes.length - 1].at);
    expect(z.residents).toHaveLength(1);
    expect(z.floated).toBe(1);
  });
  it('excludes an occupied home even when the next visitor likes its terrain', () => {
    const s0 = newGame(choose(['goat-kid', 'goat-kid', 'goat-kid']), 5);
    const a = plantEvening(s0, 0, legalPlacements(s0.board, s0.drift.pods[0])[0]);
    const home = eveningHomes(a)[0].at;
    const n2 = endEvening(a, home);
    const b = plantEvening(n2, 0, legalPlacements(n2.board, n2.drift.pods[0])[0]);
    expect(eveningHomes(b).some(h => hexKey(h.at) === hexKey(home))).toBe(false);
    expect(() => endEvening(b, home)).toThrow(/eligible/i);
  });
  it('rejects an explicit home even when the auto visitor would float away', () => {
    const auto = newGame(garden(), 5);
    const move = legalPlacements(auto.board, auto.drift.pods[0])[0];
    const prediction = preview(auto, 0, move);
    expect(prediction.visitor).toEqual({ status: 'floated', hearts: 0 });
    expect(prediction.homes).toBeUndefined();
    const planted = plantEvening(auto, 0, move);
    expect(() => preview(auto, 0, move, hex(0, 0))).toThrow(/choice of home/);
    expect(() => endEvening(planted, hex(0, 0))).toThrow(/choice of home/);
  });
  it('undo restores board/drift and homes are not stored; replanting gives same homes', () => {
    const s0 = newGame(choose(['axolotl', 'goat-kid', 'roly-poly']), 3);
    const m = legalPlacements(s0.board, s0.drift.pods[0])[0];
    const planted = plantEvening(s0, 0, m);
    const back = undo(planted);
    expect(back.board).toBe(s0.board); expect(back.drift).toBe(s0.drift); expect(back.history).toEqual([]);
    expect(eveningHomes(plantEvening(back, 0, m))).toEqual(eveningHomes(planted));
  });
});

describe('minimumFilled', () => {
  const full = (minimumFilled?: number) => {
    const sh = shape(4, { nights: 1, stars: [1, 2, 3], ...(minimumFilled === undefined ? {} : { minimumFilled }) });
    return garden({ shape: sh, pods: Array.from({ length: 4 }, (_, i) => duo(i)) }, ['roly-poly']);
  };
  const play = (g: GardenIsland) => { const s = newGame(g, 1); return endEvening(plantEvening(s, 0, legalPlacements(s.board, s.drift.pods[0])[0])); };
  it('withholds only the third star until enough hexes are planted', () => {
    const base = dawnScore(play(full()));
    expect(base.stars).toBe(3); expect(base).not.toHaveProperty('filled');
    const ok = dawnScore(play(full(3)));
    expect(ok).toMatchObject({ stars: 3, filled: 3, total: base.total });
    const short = dawnScore(play(full(4)));
    expect(short.stars).toBe(2); expect(short.total).toBe(base.total); expect(short.filled).toBe(3);
  });
  it('validates the setting', () => {
    expect(validateIsland(shape(3, { minimumFilled: 4 }))).not.toEqual([]);
    expect(validateIsland(shape(3, { minimumFilled: 1.5 }))).not.toEqual([]);
    expect(validateIsland(shape(3, { minimumFilled: 3 }))).toEqual([]);
  });
});

it('scoring parity: preview dawn equals actual dawn with trihexes in a choose game', () => {
  const g = garden({ settlement: 'choose', pods: [tri, straight, duo(0), duo(1), duo(2), duo(3)] }, ['goat-kid', 'tortoise', 'roly-poly'], shape(14));
  for (let seed = 0; seed < 6; seed++) {
    let s = newGame(g, seed);
    while (s.phase === 'evening') {
      let moves: [number, Placement][] = [0, 1, 2].flatMap(i => legalPlacements(s.board, s.drift.pods[i]).map(m => [i, m] as [number, Placement]));
      if (!moves.length) { s = endEvening(s); continue; }
      const [i, m] = moves[seed % moves.length];
      const planted = plantEvening(s, i, m);
      const homes = eveningHomes(planted);
      const home = homes.length ? homes[seed % homes.length].at : undefined;
      const p = preview(s, i, m, home);
      s = endEvening(planted, home);
      expect(p.dawn).toEqual(s.phase === 'dawn' ? dawnScore(s) : undefined);
      expect(p.visitor.status).toBe(home ? 'settled' : 'floated');
    }
  }
});

it.each([{}, { settlement: 'auto' }] as const)('rejects a home that would be chosen automatically (%j)', options => {
  const s = newGame(garden(options, ['goat-kid', 'axolotl', 'roly-poly']), 5);
  const m = legalPlacements(s.board, s.drift.pods[0])[0];
  const planted = plantEvening(s, 0, m);
  const home = hex(0, 0);
  expect(endEvening(planted).residents[0].hex).toEqual(home);
  expect(() => preview(s, 0, m, home)).toThrow(/choice of home/);
  expect(() => endEvening(planted, home)).toThrow(/choice of home/);
});

describe('playGarden choose mode', () => {
  const g = garden({ settlement: 'choose', pods: Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, halves: [pond, moss] as [Cell, Cell] })) }, ['axolotl', 'goat-kid', 'roly-poly']);
  const mover = (s: ReturnType<typeof newGame>) => ({ driftIndex: 0, placement: legalPlacements(s.board, s.drift.pods[0])[0] });
  it('never chooses quietly, and replays an explicit chooser', () => {
    expect(() => playGarden(g, 4, mover)).toThrow(/home/i);
    const last = (s: ReturnType<typeof newGame>) => eveningHomes(s).at(-1)?.at;
    const a = playGarden(g, 4, mover, last), b = playGarden(g, 4, mover, last);
    expect(a.state.residents).toEqual(b.state.residents);
    expect(a.score).toEqual(dawnScore(a.state));
    const best = playGarden(g, 4, mover, s => eveningHomes(s)[0]?.at);
    expect(a.state.residents.map(c => c.hex)).toEqual([hex(1, 0), hex(4, 0), hex(6, 0)]);
    expect(best.state.residents.map(c => c.hex)).toEqual([hex(1, 0), hex(0, 0), hex(2, 0)]);
  });
  it('legacy three-argument callers still work in auto mode', () => {
    expect(playGarden(garden(), 4, mover).state.phase).toBe('dawn');
  });
});
