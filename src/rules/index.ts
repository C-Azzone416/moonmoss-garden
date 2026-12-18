/**
 * Moonmoss rules: pure TypeScript, no DOM, no rendering.
 * Typechecked on its own by tsconfig.rules.json so nothing browser-only can creep in.
 * Milestone 0.1 fills this in: hex island, pods and drift, critter wishes, settling, preview, the night loop and dawn scoring.
 */
export * from './rng';
export * from './hex';
export * from './island';
export * from './board';
export * from './islands';
export * from './pods';
export * from './critters';

export * from './settling';
export { newGame, visibleVisitors, plant as plantEvening, undo, endEvening, eveningHomes } from './game';
export type { GardenIsland, EveningSnapshot, GameState } from './game';
export * from './dawn';

export * from './preview';
