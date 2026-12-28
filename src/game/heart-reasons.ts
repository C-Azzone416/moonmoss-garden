import { cellAt, patchAt, terrainAt, type Board } from '../rules/board';
import { allHearts, CRITTERS, type Critter, type CritterKind } from '../rules/critters';
import { areNeighbours, neighbours, withinRange, type Hex } from '../rules/hex';
import { TERRAINS, type Terrain } from '../rules/island';
import { plant, undo, type GameState } from '../rules/game';
import { legalPlacements, placePod } from '../rules/pods';
import { bestSpot } from '../rules/settling';

/**
 * Plain-language heart explanations. Each kind's `hearts(inputs)` restates its rule from
 * counted inputs, and tests prove it equals the authoritative CRITTERS rule on many boards,
 * so these words cannot silently drift from scoring.
 */
export interface HeartInputs {
  readonly terrain: Terrain | undefined;
  /** Moss patch size at the spot, or 0 off moss. */
  readonly patch: number;
  /** Pond hexes next to the spot. */
  readonly ponds: number;
  /** Wind chimes on or next to the spot. */
  readonly chimes: number;
  /** Other critters next to the spot. */
  readonly neighbours: number;
}

export function heartInputs(board: Board, critters: readonly Critter[], at: Hex): HeartInputs {
  const terrain = terrainAt(board, at);
  return {
    terrain,
    patch: terrain === 'moss' ? patchAt(board, at).length : 0,
    ponds: neighbours(at).filter(h => terrainAt(board, h) === 'pond').length,
    chimes: withinRange(at, 1).filter(h => cellAt(board, h)?.chime).length,
    neighbours: critters.filter(c => areNeighbours(c.hex, at)).length,
  };
}

const MAX = 3;
/** How many more joined Moss hexes reach the next heart (zero at the cap). */
export const mossToNextHeart = (patch: number) => patch >= MAX * 2 ? 0 : 2 - patch % 2;
const clamp = (n: number) => Math.max(0, Math.min(MAX, n));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const heartsText = (n: number) => plural(n, 'heart');
const TERRAIN_NAMES: Record<Terrain, string> = { moss: 'Moss', pond: 'Pond', moonflower: 'Moonflower', stone: 'Stone' };

/** "Moss", "Moss or Moonflower", or "anywhere planted", straight from the rules' terrain list. */
export function habitatText(kind: CritterKind): string {
  const terrains = CRITTERS[kind].terrains;
  if (TERRAINS.every(t => terrains.includes(t))) return 'anywhere planted';
  return terrains.map(t => TERRAIN_NAMES[t]).join(' or ');
}

interface HeartRule {
  hearts(i: HeartInputs): number;
  /** The heart inputs, amounts and penalties, after the habitat. */
  readonly gives: string;
  because(i: HeartInputs): string;
  /** A concrete change that would have added a heart, or null at the maximum. */
  tip(i: HeartInputs, name: string): string | null;
}

export const HEART_RULES: Readonly<Record<CritterKind, HeartRule>> = {
  'roly-poly': {
    hearts: i => i.terrain === 'moss' ? clamp(Math.floor(i.patch / 2)) : 0,
    gives: '+1 heart per 2 hexes in its moss patch, up to 3.',
    because: i => `its moss patch is ${plural(i.patch, 'hex', 'hexes')}`,
    tip: (i, name) => {
      const needed = mossToNextHeart(i.patch);
      if (!needed) return null;
      return `${plural(needed, 'more moss hex', 'more moss hexes')} joined to ${name}'s patch (+1 heart).`;
    },
  },
  axolotl: {
    hearts: i => clamp(i.ponds),
    gives: '+1 heart per Pond hex next to it, up to 3.',
    because: i => i.ponds ? `${plural(i.ponds, 'Pond hex is', 'Pond hexes are')} next to it` : 'no other Pond hex is next to it',
    tip: (i, name) => i.ponds >= MAX ? null : `another Pond hex next to ${name}'s spot (+1 heart).`,
  },
  'goat-kid': {
    hearts: i => clamp(i.chimes),
    gives: '+1 heart per wind chime ✦ on or next to its spot, up to 3.',
    because: i => i.chimes ? `${plural(i.chimes, 'wind chime is', 'wind chimes are')} on or next to its spot` : 'no wind chime ✦ is on or next to its spot',
    tip: (i, name) => i.chimes >= MAX ? null : `a pod with a wind chime ✦ planted before Nightfall; ${name} moves to the spot with the most chimes (+1 heart each).`,
  },
  tortoise: {
    hearts: i => clamp(MAX - i.neighbours - i.chimes),
    gives: 'Starts at 3 hearts; −1 per critter next to it and −1 per wind chime ✦ on or next to it.',
    because: i => {
      const losses = [i.neighbours && plural(i.neighbours, 'critter') + ' next to it', i.chimes && plural(i.chimes, 'wind chime') + ' on or next to it'].filter(Boolean);
      return losses.length ? `it starts at 3 and loses 1 for each of: ${losses.join(' and ')}` : 'it has no critter or wind chime nearby';
    },
    tip: (i, name) => i.neighbours + i.chimes === 0 ? null : `a ${habitatText('tortoise')} spot for ${name} with no critter or wind chime next to it (+1 heart each).`,
  },
};

/** "lives on Moss or Moonflower" or "lives anywhere planted". */
export function livesText(kind: CritterKind): string {
  const habitat = habitatText(kind);
  return habitat === 'anywhere planted' ? `lives ${habitat}` : `lives on ${habitat}`;
}

/** Both settlement modes preview the best open home. A tip only needs one result at or above stopAt. */
function searchOfferedHearts(evening: GameState, stopAt: number): number {
  const { board, drift, residents } = evening;
  const visitor = evening.island.visitors[evening.night - 1];
  let best = -1;
  let first = true;
  for (const [slot, pod] of drift.pods.entries()) {
    for (const placement of legalPlacements(board, pod)) {
      // Let the rules validate the turn and draw on the first playable move.
      // All other alternatives start from the same board and need only its new cells.
      const placed = first ? plant(evening, slot, placement).board : placePod(board, placement);
      first = false;
      const spot = bestSpot(placed, residents, visitor.kind);
      if (!spot) continue;
      if (spot.hearts >= stopAt) return spot.hearts;
      best = Math.max(best, spot.hearts);
    }
  }
  return best;
}

/** Most hearts across all legal offers, or -1 if none gives the visitor a home. */
export function bestOfferedHearts(evening: GameState): number {
  return searchOfferedHearts(evening, MAX);
}

/**
 * After Nightfall: why tonight's visitor has N hearts, and one change that would have helped.
 * `planted` is the evening state Nightfall ran from; `after` is the state it produced. The tip
 * is only offered when some pod actually on offer that night would have done better.
 */
export function arrivalReason(planted: GameState, after: GameState) {
  const visitor = planted.island.visitors[planted.night - 1];
  const name = (visitor.name ?? CRITTERS[visitor.kind].nickname);
  const habitat = habitatText(visitor.kind) === 'anywhere planted' ? 'planted' : habitatText(visitor.kind);
  const resident = after.residents.find(c => c.id === visitor.id);
  const evening = planted.history.length ? undo(planted) : null;
  const couldImprove = (actual: number) => evening !== null && searchOfferedHearts(evening, actual + 1) > actual;
  if (!resident) {
    return {
      hearts: 0,
      reason: `${name} floated away: there was no open ${habitat} hex to live on.`,
      tip: couldImprove(-1) ? `Would have helped: an open ${habitat} hex for ${name} to live on.` : `No pod on offer that night could give ${name} a place to live.`,
    };
  }
  const hearts = allHearts(after.board, after.residents).get(resident.id)!;
  const inputs = heartInputs(after.board, after.residents.filter(c => c.id !== resident.id), resident.hex);
  const rule = HEART_RULES[visitor.kind];
  const better = rule.tip(inputs, name);
  return {
    hearts,
    reason: `${name} settled with ${heartsText(hearts)} because ${rule.because(inputs)}.`,
    tip: !better ? `${name} has the most hearts a critter can have.`
      : couldImprove(hearts) ? `Would have helped: ${better}`
        : `No pod on offer that night could give ${name} more hearts.`,
  };
}

const ARRIVAL_PRONOUN: Partial<Record<CritterKind, string>> = { axolotl: 'he' };

/**
 * Lasting reasons for visitors who left: a visitor whose night has finished and who is not a
 * resident floated away. Settled critters stay residents even with 0 hearts, so they never appear.
 */
export function departedNotes(state: GameState): string[] {
  const finished = state.phase === 'dawn' ? state.island.visitors.length : state.night - 1;
  return state.island.visitors.slice(0, finished).filter(v => !state.residents.some(r => r.id === v.id)).map(v => {
    const habitat = habitatText(v.kind) === 'anywhere planted' ? 'planted' : habitatText(v.kind);
    return `${(v.name ?? CRITTERS[v.kind].nickname)} left because there was no open ${habitat} tile when ${ARRIVAL_PRONOUN[v.kind] ?? 'it'} arrived.`;
  });
}
