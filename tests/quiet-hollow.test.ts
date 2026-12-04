import { describe, expect, it } from 'vitest';
import { QUIET_HOLLOW_ISLAND as island, QUIET_HOLLOW_SEED as seed } from '../src/content/quiet-hollow';
import { FIRST_PLAYABLE_ISLAND } from '../src/content/first-playable';
import { dawnTip } from '../src/game/game-hud';
import { trayPresentation } from '../src/game/drift-tray';
import { eveningController } from '../src/game/evening-controller';
import { visitorPanelContent } from '../src/game/visitor-panel';
import { allHearts, createBoard, dawnScore, endEvening, largestPatchSize, legalPlacements, newGame, placePod, plantEvening, preview, validateIsland, type Direction, type Hex } from '../src/rules';

type Step = { take: string; anchor: Hex; direction: Direction };
const opening: Step = { take: 'still-water', anchor: { q: 1, r: -2 }, direction: 4 };
const moss: Step = { take: 'moss-bank', anchor: { q: 2, r: -2 }, direction: 4 };
const chime: Step = { take: 'chiming-flowers', anchor: { q: -1, r: -1 }, direction: 4 };
const best: Step[] = [opening, { take: 'pond-bank', anchor: { q: -1, r: -1 }, direction: 4 },
  { take: 'chiming-flowers', anchor: { q: 2, r: -2 }, direction: 4 }];

function replay(steps: readonly Step[]) {
  let state = newGame(island, seed);
  const log = steps.map(step => {
    const offers = state.drift.pods.map(p => p.id), slot = offers.indexOf(step.take);
    expect(slot).toBeGreaterThanOrEqual(0);
    const placement = { pod: state.drift.pods[slot], anchor: step.anchor, direction: step.direction };
    const shown = preview(state, slot, placement);
    state = endEvening(plantEvening(state, slot, placement));
    expect(shown.total.after).toBe([...allHearts(state.board, state.residents).values()].reduce((a, b) => a + b, 0));
    return { offers, shown, after: state.drift.pods.map(p => p.id), residents: state.residents,
      hearts: [...allHearts(state.board, state.residents).values()], moss: largestPatchSize(state.board, 'moss') };
  });
  expect(state.phase).toBe('dawn');
  return { state, log, score: dawnScore(state) };
}

describe('certified Quiet Hollow content', () => {
  it('pins the shape, reused pods, visitors, seed, targets and authored deal', () => {
    expect(validateIsland(island.shape)).toEqual([]);
    expect(island.shape).toMatchObject({ id: 'quiet-hollow', name: 'Quiet Hollow', mooring: { q: 0, r: 0 }, nights: 3, stars: [5, 8, 10] });
    expect(island.shape.hexes.map(h => [h.q, h.r])).toEqual([[1,-2],[2,-2],[-1,-1],[0,-1],[1,-1],[2,-1],[-2,0],[-1,0],[0,0],[1,0],[2,0],[-2,1],[-1,1]]);
    expect(island.visitors).toEqual([{ id: 'nib', kind: 'axolotl' }, { id: 'pebble', kind: 'tortoise' }, { id: 'ringo', kind: 'goat-kid' }]);
    expect(seed).toBe(3);
    expect(island.pods.map(p => p.id)).toEqual(['stone-bank', 'moss-bank', 'chiming-flowers', 'pond-bank', 'still-water', 'flower-bank']);
    for (const pod of island.pods) expect(pod).toBe(FIRST_PLAYABLE_ISLAND.pods.find(p => p.id === pod.id));
    const state = newGame(island, seed);
    expect(state.drift.pods.map(p => p.id)).toEqual(['still-water', 'moss-bank', 'stone-bank']);
    expect(state.drift.bag.map(p => p.id)).toEqual(['pond-bank', 'chiming-flowers', 'flower-bank']);
    expect(visitorPanelContent(state, null, undefined, true).entries.map(e => e.name)).toEqual(['Nib', 'Pebble', 'Ringo']);
    expect(trayPresentation(eveningController(state)).offers.map(p => p.helps).join(' ')).not.toContain('Pip');
  });

  it('replays the exact best 11 route, previews and surviving offer order', () => {
    const { log, score } = replay(best);
    expect(log.map(s => s.offers)).toEqual([['still-water','moss-bank','stone-bank'], ['moss-bank','stone-bank','pond-bank'], ['moss-bank','stone-bank','chiming-flowers']]);
    expect(log.map(s => s.after)).toEqual([['moss-bank','stone-bank','pond-bank'], ['moss-bank','stone-bank','chiming-flowers'], ['moss-bank','stone-bank','flower-bank']]);
    expect(log.map(s => s.shown.visitor)).toEqual([
      { status: 'settled', at: { q: 0, r: -1 }, hearts: 1 }, { status: 'settled', at: { q: -2, r: 0 }, hearts: 3 }, { status: 'settled', at: { q: 1, r: -1 }, hearts: 1 },
    ]);
    expect(log[1].shown.residents).toEqual([{ id: 'nib', before: 1, after: 2 }]);
    expect(log.map(s => s.hearts)).toEqual([[1], [2,3], [2,3,1]]);
    expect(log.map(s => s.moss)).toEqual([0,1,1]);
    expect(score).toEqual({ hearts: 6, quilt: 1, fullMoon: 4, total: 11, stars: 3 });
  });

  it.each([
    ['Moss trades one Nib heart for one Moss point', [opening, moss, chime], [5,2,4,11,3]],
    ['Stone is a viable point below perfection', [opening, { take: 'stone-bank', anchor: { q: 2, r: -2 }, direction: 5 }, chime], [5,1,4,10,3]],
    ['the compact L1 recipe loses Nib', [{ take: 'moss-bank', anchor: { q: 0, r: -1 }, direction: 0 }, { take: 'still-water', anchor: { q: -1, r: 0 }, direction: 5 }, { take: 'chiming-flowers', anchor: { q: 2, r: 0 }, direction: 3 }], [4,2,0,6,1]],
  ] as const)('%s', (_, steps, expected) => {
    const { score } = replay([...steps]);
    expect([score.hearts, score.quilt, score.fullMoon, score.total, score.stars]).toEqual(expected);
  });

  it.each([[{ q: 2, r: 0 }, 2, 2, 10], [{ q: 2, r: -1 }, 4, 1, 9]] as const)('previews the certified crowding penalty at %j', (anchor, direction, after, total) => {
    const result = replay([opening, moss, { take: 'chiming-flowers', anchor, direction }]);
    expect(result.log[2].shown.residents).toEqual([{ id: 'pebble', before: 3, after }]);
    expect(result.score.total).toBe(total);
    expect(dawnTip(result.state)).not.toContain('Pip');
  });

  it('the visible-only policy chooses the exact best route without future offers', () => {
    let state = newGame(island, seed);
    const steps = [];
    while (state.phase === 'evening') {
      const choices = state.drift.pods.flatMap((pod, slot) => legalPlacements(state.board, pod).map(placement => {
        const shown = preview(state, slot, placement);
        return { slot, placement, value: [Number(shown.visitor.hearts > 0), shown.total.after, largestPatchSize(placePod(state.board, placement), 'moss')] };
      }));
      choices.sort((a, b) => { const i = a.value.findIndex((v, i) => v !== b.value[i]); return i < 0 ? 0 : b.value[i] - a.value[i]; });
      const { slot, placement } = choices[0];
      steps.push({ take: placement.pod.id, anchor: placement.anchor, direction: placement.direction });
      state = endEvening(plantEvening(state, slot, placement));
    }
    expect(steps).toEqual(best);
    expect(dawnScore(state).total).toBe(11);
  });

  it('no reachable geometric prefix can strand the next planting', () => {
    let boards = [createBoard(island.shape)];
    const masks = [];
    for (let night = 0; night < 3; night++) {
      masks.push(boards.length);
      const next = new Map<string, typeof boards[number]>();
      for (const board of boards) {
        const placements = legalPlacements(board, island.pods[0]);
        expect(placements.length).toBeGreaterThan(0);
        for (const placement of placements) {
          const planted = placePod(board, placement);
          next.set([...planted.cells.keys()].sort().join(';'), planted);
        }
      }
      boards = [...next.values()];
    }
    expect(masks).toEqual([1,15,89]);
  });
});
