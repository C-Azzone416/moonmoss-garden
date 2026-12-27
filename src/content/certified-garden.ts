import { type GardenIsland } from '../rules/game';
import { type DawnScore } from '../rules/dawn';
import { generateGardenCandidate, type GardenSize } from './random-garden';
import { solveGarden, type GardenStep } from './garden-solver';
import { fallbackGarden } from './garden-fallback';

export type { GardenSize } from './random-garden';
export type { GardenStep } from './garden-solver';
export interface CertifiedGarden {
  readonly island: GardenIsland;
  readonly seed: number;
  readonly size: GardenSize;
  readonly route: readonly GardenStep[];
  readonly score: DawnScore;
  /** Number of seeded candidates examined, excluding the fixed fallback. */
  readonly attempts: number;
  readonly fallback: boolean;
}

/** Targets track a demonstrated reachable score, with a small allowance for alternate homes. */
function certify(island: GardenIsland, seed: number, size: GardenSize, route: readonly GardenStep[],
  score: DawnScore, attempts: number, fallback: boolean): CertifiedGarden {
  const three = Math.max(3, score.total - (size === 'large' ? 1 : Math.max(1, Math.floor(score.total * 0.08))));
  const stars = [Math.max(1, Math.floor(three * 0.45)), Math.max(2, Math.floor(three * 0.72)), three] as const;
  return { island: { ...island, shape: { ...island.shape, stars } }, seed, size, route,
    score: { ...score, stars: 3 }, attempts, fallback };
}

/** Deterministic content and a complete legal three-star route; no UI or ambient randomness. */
export function generateGarden(size: GardenSize, seed: number): CertifiedGarden {
  if (!Number.isFinite(seed)) throw new Error('Seed must be a finite number');
  for (let attempt = 0; attempt < 24; attempt++) {
    const island = generateGardenCandidate(size, seed, attempt);
    const solved = solveGarden(island, seed);
    if (solved) return certify(island, seed, size, solved.route, solved.score, attempt + 1, false);
  }
  // Fixed seed fixtures are certified independently by tests, rather than searching indefinitely.
  const { island, route, score } = fallbackGarden(size, seed);
  return certify(island, seed, size, route, score, 24, true);
}
