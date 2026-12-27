import { expect, it } from 'vitest';
import { generateGarden, type GardenSize } from '../src/content/certified-garden';
import { replay } from './certified-garden-replay';

// Opt-in, no production hooks: GARDEN_SIM_SEEDS=3000 npx vitest run tests/certified-garden-simulation.test.ts
const runtime = (globalThis as unknown as { process: { env: Record<string, string | undefined>; stdout: { write(text: string): void } } }).process;
const count = Number(runtime.env.GARDEN_SIM_SEEDS ?? 0);
it.skipIf(!count)('wide seeded certification and distribution simulation', () => {
  expect(Number.isSafeInteger(count) && count > 0).toBe(true);
  for (const size of ['small', 'medium', 'large'] as GardenSize[]) {
    const times: number[] = [], signatures = new Set<string>();
    const draws: Record<string, number> = {}, visitors: Record<string, number> = {}, targets: Record<string, number> = {};
    const attempts: Record<string, number> = {}, fills: Record<string, number> = {};
    let firstFallbackSeed: number | undefined;
    let fallback = 0, fullMoon = 0, totalScore = 0, hearts = 0, rejected = 0;
    for (let seed = 0; seed < count; seed++) {
      const start = performance.now();
      const garden = generateGarden(size, seed);
      times.push(performance.now() - start);
      const state = replay(garden);
      expect(generateGarden(size, seed)).toEqual(garden);
      fallback += Number(garden.fallback);
      if (garden.fallback && firstFallbackSeed === undefined) firstFallbackSeed = seed;
      fullMoon += Number(garden.score.fullMoon > 0);
      totalScore += garden.score.total; hearts += garden.score.hearts;
      rejected += garden.attempts - Number(!garden.fallback);
      attempts[garden.attempts] = (attempts[garden.attempts] ?? 0) + 1;
      fills[state.board.cells.size] = (fills[state.board.cells.size] ?? 0) + 1;
      targets[garden.island.shape.stars.join('/')] = (targets[garden.island.shape.stars.join('/')] ?? 0) + 1;
      for (const pod of garden.island.pods) draws[pod.id] = (draws[pod.id] ?? 0) + 1;
      for (const visitor of garden.island.visitors) visitors[visitor.kind] = (visitors[visitor.kind] ?? 0) + 1;
      signatures.add(JSON.stringify([garden.island.pods, garden.island.visitors]));
    }
    times.sort((a, b) => a - b);
    const percentile = (p: number) => Number(times[Math.min(count - 1, Math.floor(count * p))].toFixed(2));
    runtime.stdout.write(JSON.stringify({ size, seeds: count, milliseconds: { p50: percentile(.5), p95: percentile(.95),
      p99: percentile(.99), worst: percentile(1) }, fallback, firstFallbackSeed, rejected, rejectionRate: rejected / (count + rejected),
      attempts, unique: signatures.size, fullMoon, averageTotal: totalScore / count, averageHearts: hearts / count,
      fills, targets, draws, visitors }) + '\n');
    expect(signatures.size).toBeGreaterThan(count * .95);
    expect(Object.keys(visitors)).toHaveLength(4);
    expect(Object.keys(draws)).toHaveLength(12);
  }
}, 1800000);
