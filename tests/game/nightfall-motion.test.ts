import { expect, it } from 'vitest';
import { createNightfallDriver, planNightfall, type MotionClock, type MotionFrame } from '../../src/game/nightfall-motion';
import { newGame, plantEvening, legalPlacements, preview, endEvening, type GameState, type GardenIsland } from '../../src/rules';

// @ts-expect-error A clock must return a cancellable handle.
const invalidRequest: MotionClock['request'] = () => undefined;
void invalidRequest;

const island: GardenIsland = { shape: { id: 'x', name: 'x', nights: 3, stars: [1, 2, 3], mooring: { q: 0, r: 0 }, hexes: [0, 1, 2, 3, 4].map(q => ({ q, r: 0 })) },
  visitors: [0, 1, 2].map(i => ({ id: String(i), kind: i === 1 ? 'goat-kid' : 'tortoise' })),
  pods: Array.from({ length: 6 }, (_, i) => ({ id: String(i), halves: [{ terrain: 'moss', chime: false }, { terrain: 'moss', chime: false }] })) };

it('derives deterministic plans from the rules and agrees with preview', () => {
  for (let seed = 0; seed < 20; seed++) {
    let state = newGame(island, seed);
    for (let night = 0; night < 2; night++) {
      const placement = legalPlacements(state.board, state.drift.pods[0])[0];
      const prediction = preview(state, 0, placement);
      const planted = plantEvening(state, 0, placement);
      const plan = planNightfall(planted);
      expect(plan.finalState).toEqual(endEvening(planted));
      expect(plan).toEqual(planNightfall(planted));
      expect(plan.residents).toEqual(prediction.residents);
      const { path, ...visitor } = plan.visitor;
      expect(visitor).toEqual(prediction.visitor);
      expect(path[0]).toEqual(island.shape.mooring);
      if (visitor.status === 'settled') expect(path.at(-1)).toEqual(visitor.at);
      expect(Object.isFrozen(path)).toBe(true);
      expect(planted.history).toHaveLength(1);
      state = plan.finalState;
    }
  }
});

it('describes a float-away without changing the rules result', () => {
  let state = newGame(island, 1);
  for (let i = 0; i < 2; i++) state = endEvening(plantEvening(state, 0, legalPlacements(state.board, state.drift.pods[0])[0]));
  const full = { ...state, residents: [1, 2, 3, 4].map(q => ({ id: `extra${q}`, kind: 'tortoise' as const, hex: { q, r: 0 } })) };
  const plan = planNightfall(full);
  expect(plan.visitor).toEqual({ status: 'floated', hearts: 0, path: [island.shape.mooring] });
  expect(plan.finalState).toEqual(endEvening(full));
  expect(full.floated).toBe(0);
});

class TestClock implements MotionClock<number> {
  private time = 250;
  private readonly callbacks: ((time: number) => void)[] = [];
  readonly pending = new Set<number>();
  readonly cancelled: number[] = [];

  now() { return this.time; }
  request(callback: (time: number) => void) {
    const id = this.callbacks.push(callback) - 1;
    this.pending.add(id);
    return id;
  }
  cancel(id: number) {
    this.cancelled.push(id);
    this.pending.delete(id);
  }
  // Keep cancelled callbacks available to simulate a frame already queued for delivery.
  fire(id: number, time: number) {
    this.time = time;
    this.pending.delete(id);
    this.callbacks[id](time);
  }
}

const nextPlan = (s: GameState) => planNightfall(plantEvening(s, 0, legalPlacements(s.board, s.drift.pods[0])[0]));
const first = nextPlan(newGame(island, 1));
const second = nextPlan(first.finalState);

it('clamps elapsed time around a nonzero start and finishes once at or beyond one second', () => {
  const clock = new TestClock();
  const progress: number[] = [];
  const driver = createNightfallDriver(clock, frame => progress.push(frame.progress));
  driver.start(first);
  expect([...clock.pending]).toEqual([0]);
  clock.fire(0, 200);
  clock.fire(1, 750);
  clock.fire(2, 1249);
  clock.fire(3, 1250);
  expect(clock.pending.size).toBe(0);
  driver.skip();
  expect(progress).toEqual([0, 0, 0.5, 0.999, 1]);
  driver.start(second);
  clock.fire(4, 2500);
  driver.skip();
  expect(progress).toEqual([0, 0, 0.5, 0.999, 1, 0, 1]);
  expect(clock.pending.size).toBe(0);
  expect(clock.cancelled).toEqual([]);
});

it('cancels handle zero and ignores stale frames across cancellation, replacement and skip', () => {
  const clock = new TestClock();
  const frames: MotionFrame[] = [];
  const driver = createNightfallDriver(clock, frame => frames.push(frame));
  driver.start(first);
  driver.cancel();
  driver.cancel();
  expect(clock.cancelled).toEqual([0]);
  driver.start(first);
  clock.fire(0, 500);
  driver.start(second);
  clock.fire(1, 600);
  driver.skip();
  clock.fire(2, 700);
  driver.skip();
  expect(clock.cancelled).toEqual([0, 1, 2]);
  expect(clock.pending.size).toBe(0);
  expect(frames).toEqual([
    { plan: first, progress: 0 }, { plan: first, progress: 0 },
    { plan: second, progress: 0 }, { plan: second, progress: 1 },
  ]);
});

it('replaces an active plan immediately without requesting a frame or finishing twice', () => {
  const clock = new TestClock();
  const frames: MotionFrame[] = [];
  const driver = createNightfallDriver(clock, frame => frames.push(frame));
  driver.start(first);
  driver.start(second, true);
  expect(clock.cancelled).toEqual([0]);
  expect(clock.pending.size).toBe(0);
  clock.fire(0, 1250);
  driver.skip();
  expect(frames).toEqual([{ plan: first, progress: 0 }, { plan: second, progress: 1 }]);
});

it('does not schedule a frame after cancellation during the initial render', () => {
  const clock = new TestClock();
  const progress: number[] = [];
  const driver = createNightfallDriver(clock, frame => {
    progress.push(frame.progress);
    driver.cancel();
  });
  driver.start(first);
  driver.skip();
  expect(progress).toEqual([0]);
  expect(clock.pending.size).toBe(0);
  expect(clock.cancelled).toEqual([]);
});

it.each([0, 0.5, 1])('keeps a replacement started from render at progress %s active and skippable', progress => {
  const clock = new TestClock();
  const frames: MotionFrame[] = [];
  const driver = createNightfallDriver(clock, frame => {
    frames.push(frame);
    if (frame.plan === first && frame.progress === progress) driver.start(second);
  });
  driver.start(first);
  if (progress !== 0) clock.fire(0, 250 + progress * 1000);
  const replacement = progress === 0 ? 0 : 1;
  expect([...clock.pending]).toEqual([replacement]);
  clock.fire(replacement, clock.now() + 250);
  driver.skip();
  expect(clock.cancelled).toEqual([replacement + 1]);
  expect(clock.pending.size).toBe(0);
  expect(frames).toEqual([
    { plan: first, progress: 0 }, ...(progress === 0 ? [] : [{ plan: first, progress }]),
    { plan: second, progress: 0 }, { plan: second, progress: 0.25 }, { plan: second, progress: 1 },
  ]);
});

it('disposes once and rejects queued frames and future animated or immediate starts', () => {
  const clock = new TestClock();
  const progress: number[] = [];
  const driver = createNightfallDriver(clock, frame => progress.push(frame.progress));
  driver.start(first);
  driver.dispose();
  driver.dispose();
  clock.fire(0, 1250);
  driver.skip();
  driver.start(second);
  driver.start(second, true);
  expect(progress).toEqual([0]);
  expect(clock.cancelled).toEqual([0]);
  expect(clock.pending.size).toBe(0);
});
