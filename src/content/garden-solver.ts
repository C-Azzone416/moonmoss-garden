import { dawnScore, type DawnScore } from '../rules/dawn';
import { newGame, plant, eveningHomes, endEvening, type GardenIsland, type GameState } from '../rules/game';
import { hexKey, neighbours, type Hex } from '../rules/hex';
import { podFootprint, type Direction, type Pod } from '../rules/pods';
import { makeRng, hashSeed } from '../rules/rng';

export interface GardenStep {
  readonly slot: number;
  readonly anchor: Hex;
  readonly direction: Direction;
  readonly home: Hex;
}
interface Geometry { readonly mask: number; readonly touching: number; readonly anchor: Hex; readonly direction: Direction }
interface ShapeCache { readonly forms: readonly Geometry[][]; readonly viable: Map<string, boolean>; readonly full: number }
const caches = new Map<string, ShapeCache>();
const kind = (pod: Pod) => pod.extension ? pod.extension.turn + 1 : 0;
const dummy: Pod = { id: '', halves: [{ terrain: 'moss', chime: false }, { terrain: 'moss', chime: false }] };

function geometry(island: GardenIsland): ShapeCache {
  const hexes = island.shape.hexes;
  const key = hexes.map(hexKey).join(';');
  const cached = caches.get(key);
  if (cached) return cached;
  const indices = new Map(hexes.map((h, i) => [hexKey(h), i]));
  const bit = (h: Hex) => { const index = indices.get(hexKey(h)); return index === undefined ? 0 : 1 << index; };
  const forms = [0, 1, 2].map(k => {
    const pod: Pod = { ...dummy, ...(k ? { extension: { cell: dummy.halves[0], turn: (k - 1) as 0 | 1 } } : {}) };
    return hexes.flatMap(anchor => ([0, 1, 2, 3, 4, 5] as const).flatMap(direction => {
      const cells = podFootprint({ pod, anchor, direction })!;
      if (cells.some(c => !bit(c.hex))) return [];
      const mask = cells.reduce((m, c) => m | bit(c.hex), 0);
      const touching = cells.flatMap(c => neighbours(c.hex)).reduce((m, h) => m | bit(h), 0) & ~mask;
      return [{ mask, touching, anchor: { ...anchor }, direction }];
    }));
  });
  const result = { forms, viable: new Map<string, boolean>(), full: (1 << hexes.length) - 1 };
  caches.set(key, result);
  return result;
}
const popcount = (value: number): number => { let n = value, count = 0; while (n) { n &= n - 1; count++; } return count; };

/** Exact-cover oracle: even disconnected leftovers must tile with the remaining bag's shapes.
 * Arrival order and growth connectivity are checked separately by the real-rule search.
 */
function canTile(cache: ShapeCache, empty: number, counts: readonly number[], nights: number, spare = 1): boolean {
  const cells = popcount(empty);
  if (!nights) return cells <= spare;
  if (cells < nights * 2 || cells > nights * 3 + spare || counts.reduce((a, b) => a + b, 0) < nights) return false;
  const key = `${empty}/${counts}/${nights}/${spare}`;
  const known = cache.viable.get(key);
  if (known !== undefined) return known;
  const first = empty & -empty;
  for (let k = 0; k < 3; k++) {
    if (!counts[k]) continue;
    const next = counts.slice(); next[k]--;
    for (const form of cache.forms[k]) {
      if (!(form.mask & first) || (form.mask & empty) !== form.mask) continue;
      if (canTile(cache, empty ^ form.mask, next, nights - 1, spare)) { cache.viable.set(key, true); return true; }
    }
  }
  if (spare && canTile(cache, empty ^ first, counts, nights, 0)) { cache.viable.set(key, true); return true; }
  cache.viable.set(key, false);
  return false;
}

export interface SolvedGarden { readonly route: readonly GardenStep[]; readonly score: DawnScore }
/** Bounded bot: exact geometry pruning, seeded traversal, and real settlement/scoring rules. */
export function solveGarden(island: GardenIsland, seed: number): SolvedGarden | undefined {
  const cache = geometry(island);
  const rng = makeRng(hashSeed(seed, 'certify'));
  let left = 120;
  const initial = newGame(island, seed);
  const mooring = 1 << island.shape.hexes.findIndex(h => hexKey(h) === hexKey(island.shape.mooring));
  const search = (state: GameState, mask: number, route: readonly GardenStep[]): SolvedGarden | undefined => {
    if (--left < 0) return;
    if (state.phase === 'dawn') {
      const score = dawnScore(state);
      if (!state.floated && island.shape.hexes.length - state.board.cells.size <= 1 &&
        score.total >= island.shape.nights * 2) return { route, score };
      return;
    }
    const nights = island.shape.nights - state.night;
    const available = [...state.drift.pods, ...state.drift.bag.slice(0, -1)];
    const counts = [0, 0, 0]; available.forEach(p => counts[kind(p)]++);
    const options = rng.shuffle(state.drift.pods.flatMap((pod, slot) => cache.forms[kind(pod)]
      .filter(f => !(f.mask & mask) && (f.touching & mask))
      .map(form => ({ pod, slot, form }))));
    for (const { pod, slot, form } of options) {
      if (left < 0) return;
      const remaining = counts.slice(); remaining[kind(pod)]--;
      const nextMask = mask | form.mask;
      if (!canTile(cache, cache.full ^ nextMask, remaining, nights)) continue;
      const planted = plant(state, slot, { pod, anchor: form.anchor, direction: form.direction });
      const homes = eveningHomes(planted);
      // Best-first homes; a second choice lets a later visitor keep a scarce terrain.
      for (const home of homes.slice(0, 2)) {
        const result = search(endEvening(planted, home.at), nextMask,
          [...route, { slot, anchor: { ...form.anchor }, direction: form.direction, home: { ...home.at } }]);
        if (result) return result;
      }
    }
  };
  const result = search(initial, mooring, []);
  // Keep long sessions bounded as well as individual calls.
  if (cache.viable.size > 30000) cache.viable.clear();
  return result;
}
