import { CRITTERS, hashSeed, hex, makeRng, withinRange, type GardenIsland, type IslandShape, type Pod, type Visitor } from '../rules';
import { QUIET_HOLLOW_LAYOUT } from './quiet-hollow-layout';
import { GARDEN_PODS } from './pod-catalogue';

export type GardenSize = 'small' | 'medium' | 'large';

function shape(size: GardenSize, nights: number, hexes: IslandShape['hexes']): IslandShape {
  return Object.freeze({ id: `random-${size}`, name: `${size[0].toUpperCase()}${size.slice(1)} Garden`,
    hexes: Object.freeze(hexes.map(h => Object.freeze({ ...h }))), mooring: Object.freeze(hex(0, 0)),
    nights, minimumFilled: hexes.length - 1,
    // Provisional only: the solver must replace these with certified route-derived targets.
    stars: Object.freeze([1, 2, 3]) as IslandShape['stars'] });
}

/** Compact trims/extensions of Hollow and Tutorial; includes the planted (0,0) stone. */
export const RANDOM_GARDEN_SHAPES: Readonly<Record<GardenSize, IslandShape>> = Object.freeze({
  small: shape('small', 4, QUIET_HOLLOW_LAYOUT.hexes.filter(h =>
    ![[2, -2], [2, -1], [-2, 1]].some(([q, r]) => h.q === q && h.r === r))),
  medium: shape('medium', 6, [...QUIET_HOLLOW_LAYOUT.hexes, hex(1, 1), hex(-1, 2)]),
  large: shape('large', 8, [...withinRange(hex(0, 0), 2), hex(2, 1), hex(-2, -1)]),
});

const kinds = ['roly-poly', 'axolotl', 'goat-kid', 'tortoise'] as const;
const pool = Object.values(GARDEN_PODS);

/** Independent nested pod data, including repeated catalogue IDs. */
function copyPod(p: Pod): Pod {
  return { ...p, halves: [{ ...p.halves[0] }, { ...p.halves[1] }],
    ...(p.extension ? { extension: { ...p.extension, cell: { ...p.extension.cell } } } : {}) };
}

/**
 * Pure, bounded candidate generation, NOT a solvability certificate. Attempt is a deterministic
 * retry salt for the solver. Pods contain three opening offers followed by one draw per night.
 * Base weights: 50% pairs, 25% straight trios, 25% bends; kinds have equal base weight.
 * Filters forbid adjacent identical pod IDs, three identical geometries/kinds in succession,
 * and any duplicate ID within the opening trio. Filters adjust the base distribution locally.
 */
export function generateGardenCandidate(size: GardenSize, seed: number | string, attempt = 0): GardenIsland {
  if (!Object.hasOwn(RANDOM_GARDEN_SHAPES, size)) throw new Error('Unknown garden size');
  if (!Number.isSafeInteger(attempt) || attempt < 0) throw new Error('Attempt must be a nonnegative safe integer');
  if ((typeof seed !== 'string' && typeof seed !== 'number') || (typeof seed === 'number' && !Number.isFinite(seed))) {
    throw new Error('Seed must be a string or finite number');
  }
  const source = RANDOM_GARDEN_SHAPES[size];
  const rng = makeRng(hashSeed('garden-candidate-v1', size, seed, attempt));
  const pods: Pod[] = [];
  const geometry = (p: Pod) => p.extension ? p.extension.turn + 1 : 0;
  for (let i = 0; i < source.nights + 3; i++) {
    const previous = pods[i - 1];
    const repeatedGeometry = i > 1 && geometry(previous) === geometry(pods[i - 2]);
    const eligible = pool.filter(p => p.id !== previous?.id &&
      (i >= 3 || !pods.some(opening => opening.id === p.id)) &&
      (!repeatedGeometry || geometry(p) !== geometry(previous)));
    // Six pairs and three of each trio: uniform catalogue sampling gives the base weights.
    pods.push(copyPod(rng.pick(eligible)));
  }
  const visitors: Visitor[] = [];
  const counts = new Map<string, number>();
  for (let i = 0; i < source.nights; i++) {
    const previous = visitors[i - 1]?.kind;
    const eligible = kinds.filter(k => !(i > 1 && previous === visitors[i - 2].kind && k === previous));
    const kind = rng.pick(eligible);
    const count = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, count);
    visitors.push({ id: `${kind}-${count}`, kind, name: `${CRITTERS[kind].nickname} ${count}` });
  }
  return { shape: { ...source, hexes: source.hexes.map(h => ({ ...h })), mooring: { ...source.mooring },
    stars: [...source.stars] }, visitors, pods, settlement: 'choose', drawMode: 'ordered', visitorPreview: 'tonight' };
}
