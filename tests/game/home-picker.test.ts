import { describe, expect, it } from 'vitest';
import { createBoardView } from '../../src/game/board-view';
import { BOARD_HEX_SIZE as size } from '../../src/game/critter-presentation';
import { hexCenter } from '../../src/game/geometry';
import { visitorPanelContent } from '../../src/game/visitor-panel';
import { chosenSummary, homePickerModel, homePrompt, nightfallGate, noFitStatus, reconcileHome } from '../../src/game/home-picker';
import { trayControls, trayPresentation } from '../../src/game/drift-tray';
import { eveningController } from '../../src/game/evening-controller';
import { planNightfall } from '../../src/game/nightfall-motion';
import {
  dawnScore, endEvening, eveningHomes, hex, hexEquals, legalPlacements, newGame, plantEvening, undo,
  type Cell, type CritterKind, type GameState, type GardenIsland, type Pod,
} from '../../src/rules';

const moss: Cell = { terrain: 'moss', chime: false };
const pond: Cell = { terrain: 'pond', chime: false };
const duo = (i: number): Pod => ({ id: `d${i}`, halves: [moss, pond] });
const tri: Pod = { id: 'tri', halves: [moss, pond], extension: { cell: moss, turn: 1 } };
const shape = (n: number) => ({ id: 'l', name: 'L', nights: 3, stars: [1, 2, 3] as [number, number, number], mooring: hex(0, 0),
  hexes: Array.from({ length: n }, (_, q) => hex(q, 0)) });
const island = (settlement: 'auto' | 'choose' | undefined, kinds: CritterKind[], pods: Pod[] = Array.from({ length: 6 }, (_, i) => duo(i)), n = 8): GardenIsland =>
  ({ shape: shape(n), visitors: kinds.map((kind, i) => ({ id: `v${i}`, kind, name: `V${i}` })), pods, ...(settlement ? { settlement } : {}) });
const planted = (g: GameState) => plantEvening(g, 0, legalPlacements(g.board, g.drift.pods[0])[0]);
const freshChoice = () => newGame(island('choose', ['goat-kid', 'axolotl', 'roly-poly']), 2);
// A three-hex line leaves only two wild spots, so none of the trihexes fits.
const stuck = (kinds: CritterKind[]) => newGame(island('choose', kinds, [tri, tri, tri, tri, tri, tri], 3), 1);

describe('home picker model', () => {
  it('is dormant outside choose islands, before planting, and at dawn', () => {
    const auto = planted(newGame(island(undefined, ['axolotl', 'axolotl', 'axolotl']), 1));
    expect(homePickerModel(auto)).toBeNull();
    const choose = newGame(island('choose', ['axolotl', 'axolotl', 'axolotl']), 1);
    expect(homePickerModel(choose)).toBeNull(); // pods still fit: nothing to choose yet
    expect(homePickerModel({ ...planted(choose), phase: 'dawn' })).toBeNull();
  });

  it('after planting lists exactly the rules\' eligible homes, best first, zero hearts included, no default', () => {
    const g = planted(freshChoice());
    const model = homePickerModel(g)!;
    expect(model.reason).toBe('planted');
    expect(model.required).toBe(true);
    expect(model.homes.map(h => [h.at, h.hearts])).toEqual(eveningHomes(g).map(s => [s.at, s.hearts]));
    expect(model.homes.some(h => h.hearts === 0)).toBe(true); // goat-kid with no chimes
    expect(model.homes[0].label).toMatch(/^(Row 1, spot \d+|The mooring) · \d hearts?$/);
    expect(reconcileHome(model, null)).toBeNull(); // nothing is chosen for the player
  });

  it('keeps one authoritative choice and drops it when it is not eligible', () => {
    const g = planted(freshChoice());
    const model = homePickerModel(g)!;
    const second = model.homes[1].at;
    expect(reconcileHome(model, second)).toEqual(second);
    expect(reconcileHome(model, hex(40, 40))).toBeNull();
    expect(reconcileHome(null, second)).toBeNull();
  });

  it('resets on Undo: a different question has a different signature and no model', () => {
    const g = planted(freshChoice());
    const model = homePickerModel(g)!;
    const back = undo(g);
    expect(homePickerModel(back)).toBeNull();
    expect(reconcileHome(homePickerModel(back), model.homes[0].at)).toBeNull();
    const again = planted(back);
    expect(again.board).not.toBe(g.board); // the session keys its choice on board identity
  });
});

describe('Nightfall gate', () => {
  const g = planted(freshChoice());
  const model = homePickerModel(g)!;

  it('is unavailable until a valid choice, then hands that exact home to the rules', () => {
    expect(nightfallGate(g, null)).toMatchObject({ ok: false, reason: expect.stringContaining('Choose a home for V0') });
    expect(nightfallGate(g, hex(40, 40)).ok).toBe(false);
    for (const choice of [model.homes[0], model.homes[model.homes.length - 1]]) {
      const gate = nightfallGate(g, choice.at);
      expect(gate).toEqual({ ok: true, home: choice.at });
      const plan = planNightfall(g, (gate as { home: typeof choice.at }).home);
      expect(plan.finalState).toEqual(endEvening(g, choice.at));
      expect(plan.visitor).toMatchObject({ status: 'settled', hearts: choice.hearts });
      expect(hexEquals((plan.visitor as { at: typeof choice.at }).at, choice.at)).toBe(true);
    }
    expect(() => planNightfall(g)).toThrow(/Choose a home/); // the rules still refuse an unchosen home
  });

  it('keeps auto islands exactly as before', () => {
    const auto = newGame(island(undefined, ['axolotl', 'axolotl', 'axolotl']), 1);
    expect(nightfallGate(auto, null).ok).toBe(false);
    expect(nightfallGate(planted(auto), null)).toEqual({ ok: true });
  });

  it('summarises the chosen home truthfully, and only for a valid choice', () => {
    const pick = model.homes[0];
    const text = chosenSummary(g, model, pick.at);
    expect(text).toContain(`V0 would settle at ${pick.label}`);
    expect(text).toBe('V0 would settle at The mooring · 0 hearts.');
    expect(chosenSummary(g, model, null)).toBe('');
    expect(chosenSummary(g, model, hex(40, 40))).toBe('');
    expect(nightfallGate(undo(g), pick.at)).toEqual({ ok: false, reason: 'Plant a pod first.' });
    expect(homePrompt(model)).toBe('Press Nightfall once a home is chosen.');
  });

  it('scores the selected home and shows both resident changes on the final night', () => {
    const pods = Array.from({ length: 6 }, (_, i): Pod => ({ id: String(i), halves: [moss, moss] }));
    const first = planted(newGame(island('choose', ['tortoise', 'roly-poly', 'tortoise'], pods), 1));
    const second = planted(endEvening(first, hex(2, 0)));
    const last = planted(endEvening(second, hex(4, 0)));
    const choices = homePickerModel(last)!;
    const top = hex(6, 0), between = hex(3, 0), occupied = hex(2, 0);
    expect(choices.homes[0]).toMatchObject({ at: top, hearts: 3 });
    expect(nightfallGate(last, occupied)).toEqual({ ok: false, reason: 'Choose a home for V2 first.' });
    expect(chosenSummary(last, choices, occupied)).toBe('');
    expect(nightfallGate(last, between)).toEqual({ ok: true, home: between });
    const selected = planNightfall(last, between);
    expect(selected.residents).toEqual([
      { id: 'v0', before: 3, after: 2 }, { id: 'v1', before: 2, after: 3 },
    ]);
    // Six moss + Full Moon give ten points. The three visitors earn 3+3+3 or 2+3+1.
    expect(dawnScore(endEvening(last, top)).total).toBe(19);
    expect(dawnScore(selected.finalState).total).toBe(16);
    expect(chosenSummary(last, choices, top)).toBe(
      'V2 would settle at Row 1, spot 7 · 3 hearts. V1: 2 hearts → 3 hearts. Final score would be 19.');
    expect(chosenSummary(last, choices, between)).toBe(
      'V2 would settle at Row 1, spot 4 · 1 heart. V0: 3 hearts → 2 hearts. V1: 2 hearts → 3 hearts. Final score would be 16.');
    expect(nightfallGate(selected.finalState, between)).toEqual({ ok: false, reason: 'The garden is complete.' });
  });
});

describe('no-fit', () => {
  it('asks for a home when the offers truly cannot fit, with no planting', () => {
    const g = stuck(['goat-kid', 'goat-kid', 'goat-kid']);
    const model = homePickerModel(g)!;
    expect(model.reason).toBe('no-fit');
    expect(model.homes.map(h => h.at)).toEqual(eveningHomes(g).map(s => s.at));
    expect(model.required).toBe(true);
    expect(homePrompt(model)).toBe('Choose a home to enable Nightfall.');
    expect(homePrompt(model, true)).toBe('');
    expect(noFitStatus(model)).toBe('No pod fits tonight. Pick a glowing hex or a listed home for V0, then press Nightfall.');
    expect(noFitStatus(model, true)).toBe('No pod fits tonight. Home picked for V0. Press Nightfall.');
    expect(nightfallGate(g, null).ok).toBe(false);
    const choice = model.homes[model.homes.length - 1];
    expect(nightfallGate(g, choice.at)).toEqual({ ok: true, home: choice.at });
    expect(planNightfall(g, choice.at).finalState.night).toBe(2);
  });

  it('floats automatically, with Nightfall possible, when no home is eligible', () => {
    const g = stuck(['axolotl', 'axolotl', 'axolotl']); // no pond planted: nowhere to settle
    const model = homePickerModel(g)!;
    expect(model.homes).toHaveLength(0);
    expect(model.required).toBe(false);
    expect(homePrompt(model)).toBe(''); // the tray says it once
    expect(trayPresentation(eveningController(g)).status).toBe('No pod fits tonight. V0 has no free home and will float away. Press Nightfall.');
    expect(nightfallGate(g, null)).toEqual({ ok: true });
    const plan = planNightfall(g);
    expect(plan.visitor.status).toBe('floated');
    expect(plan.finalState.floated).toBe(1);
  });
});

describe('no-fit tray', () => {
  const g = stuck(['goat-kid', 'goat-kid', 'goat-kid']);

  it('shows no selection and disables rotation, keeping pod details, even for a stale selection', () => {
    const stale = { game: g, selection: { slot: 1, pod: g.drift.pods[1], direction: 2 as const, anchor: hex(1, 0) } };
    for (const state of [eveningController(g), stale]) {
      const tray = trayPresentation(state);
      expect(tray).toMatchObject({ noFit: true, slot: null, direction: null, status: noFitStatus(homePickerModel(g)!) });
      expect(tray.offers.map(o => [o.selected, o.detail])).toEqual(Array(3).fill([false, 'Moss + Pond + Moss']));
      for (const offer of tray.offers) expect(offer.label).toContain('Unavailable: no pod fits tonight.');
      expect(trayControls(state)).toMatchObject({ rotate: { disabled: true }, rotateHint: { hidden: true } });
    }
    expect(trayPresentation(eveningController(g), true).status).toBe(noFitStatus(homePickerModel(g)!, true));
  });

  it('leaves a fitting evening alone', () => {
    expect(trayPresentation(eveningController(freshChoice()), true)).toMatchObject({ noFit: false, status: 'Choose a pod from the drift.' });
  });
});

describe('board home markers', () => {
  const g = planted(freshChoice());
  const board = createBoardView(g.board, g.residents);
  const model = homePickerModel(g)!;

  it('marks only candidates, distinguishes the chosen one, and hit-tests them', () => {
    board.setHomes(model.homes.map(h => h.at), model.homes[1].at);
    const layer = board.view.children.find(c => c.label === 'home-markers')!;
    expect(layer.children).toHaveLength(model.homes.length);
    expect(layer.children.filter(c => c.label === 'home-marker-chosen')).toHaveLength(1);
    const at = model.homes[2].at;
    const hit = board.homeAt(hexCenter(at, size));
    expect(hit && hexEquals(hit, at)).toBe(true);
    const noHome = g.board.island.hexes.find(h => !model.homes.some(m => hexEquals(m.at, h)))!;
    expect(board.homeAt(hexCenter(noHome, size))).toBeNull();
    expect(board.homeAt(null)).toBeNull();
  });

  it('survives board updates and clears on demand', () => {
    board.setHomes(model.homes.map(h => h.at), null);
    const layer = board.view.children.find(c => c.label === 'home-markers')!;
    board.update(eveningController(g));
    expect(layer.children).toHaveLength(model.homes.length);
    board.setHomes([], null);
    expect(layer.destroyed).toBe(true);
    expect(board.view.children.some(c => c.label === 'home-markers')).toBe(false);
    expect(board.homeAt(hexCenter(model.homes[0].at, size))).toBeNull();
  });
});

describe('model caching', () => {
  it('computes once per immutable snapshot and never shares across snapshots', () => {
    const g = planted(freshChoice());
    expect(homePickerModel(g)).toBe(homePickerModel(g));
    expect(homePickerModel(planted(freshChoice()))).not.toBe(homePickerModel(g));
    const none = freshChoice();
    expect(homePickerModel(none)).toBeNull();
    expect(homePickerModel(none)).toBeNull();
  });
});

describe('panel prompt in the picker phase', () => {
  const none = 'Place a pod to preview tonight.';
  it('is silent once planted or when nothing fits on choose islands, and still prompts before planting', () => {
    const fresh = freshChoice();
    expect(visitorPanelContent(fresh).details).toContain(none);
    expect(visitorPanelContent(planted(fresh)).details).not.toContain(none);
    expect(visitorPanelContent(stuck(['goat-kid', 'goat-kid', 'goat-kid'])).details).not.toContain(none);
    const auto = planted(newGame(island(undefined, ['goat-kid', 'axolotl', 'roly-poly']), 2));
    expect(visitorPanelContent(auto).details).toContain(none);
  });
});
