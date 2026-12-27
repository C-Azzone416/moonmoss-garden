import type { GardenIsland } from '../rules';
import type { CritterKind } from '../rules/critters';

// Module lifetime spans picker/run remounts; no persisted state or URL inputs.
let previousSeed: number | undefined;
export function freshGardenSeed(): number {
  const value = crypto.getRandomValues(new Uint32Array(1))[0];
  const seed = value === previousSeed ? (value + 1) >>> 0 : value;
  previousSeed = seed;
  return seed;
}

const names: Record<CritterKind, readonly string[]> = {
  'roly-poly': ['Pip', 'Dew', 'Fern', 'Clover', 'Sprig', 'Moss'],
  axolotl: ['Nib', 'Ripple', 'Brook', 'Bubbles', 'Drizzle', 'Rain'],
  'goat-kid': ['Ringo', 'Bell', 'Caper', 'Coco', 'Bramble', 'Cedar'],
  tortoise: ['Pebble', 'Sage', 'Willow', 'Hazel', 'Acorn', 'Olive'],
};

/** Presentation names only: preserve IDs, order, draws, targets and all rule fields. */
export function nameGardenVisitors(island: GardenIsland): GardenIsland {
  const counts = new Map<CritterKind, number>();
  return { ...island, visitors: island.visitors.map(visitor => {
    const count = counts.get(visitor.kind) ?? 0;
    counts.set(visitor.kind, count + 1);
    return { ...visitor, name: names[visitor.kind][count] };
  }) };
}
