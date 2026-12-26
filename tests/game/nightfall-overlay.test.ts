import { expect, it } from 'vitest';
import { Container, Text } from 'pixi.js';
import { createNightfallOverlay } from '../../src/game/nightfall-overlay';
import { planNightfall } from '../../src/game/nightfall-motion';
import { eveningFixture } from '../../src/game/evening-fixture';
import { BOARD_HEX_SIZE } from '../../src/game/critter-presentation';
import { hexCenter } from '../../src/game/geometry';

it('renders deterministic settling, resident badges and cleans up', () => {
  const state = eveningFixture('placed', BOARD_HEX_SIZE).game;
  const plan = planNightfall(state);
  expect(plan.visitor.status).toBe('settled');
  if (plan.visitor.status !== 'settled') return;
  const resident = { id: 'old', kind: 'tortoise' as const, hex: { q: 1, r: 0 } };
  const overlay = createNightfallOverlay([resident]);
  const changed = { ...plan, residents: [{ id: 'old', before: 2, after: 1 }] };
  overlay.render({ plan: changed, progress: 0 });
  const start = hexCenter(plan.visitor.path[0], BOARD_HEX_SIZE);
  expect([overlay.view.children[0].x, overlay.view.children[0].y]).toEqual([start.x, start.y]);
  expect(overlay.view.children).toHaveLength(1);
  overlay.render({ plan: changed, progress: 0.75 });
  expect(overlay.view.children[1].scale.x).toBeGreaterThan(1);
  expect((overlay.view.children[1].children[1] as Text).text).toBe('♥ 1');
  overlay.render({ plan: changed, progress: 1 });
  const end = hexCenter(plan.visitor.at, BOARD_HEX_SIZE);
  expect([overlay.view.children[0].x, overlay.view.children[0].y, overlay.view.children[0].alpha]).toEqual([end.x, end.y, 1]);
  expect(overlay.view.children[1].scale.x).toBeCloseTo(1);
  const parent = new Container(); parent.addChild(overlay.view); expect(parent.children[0]).toBe(overlay.view);
  overlay.clear(); overlay.clear(); expect(overlay.view.children).toHaveLength(0);
  overlay.destroy(); overlay.destroy();
});

it('rises and fades a floated visitor and returns its message', () => {
  const state = eveningFixture('placed', BOARD_HEX_SIZE).game;
  const plan = planNightfall(state);
  const floated = { ...plan, visitor: { status: 'floated' as const, hearts: 0 as const, path: [plan.visitor.path[0]] } };
  const overlay = createNightfallOverlay([]);
  const result = overlay.render({ plan: floated, progress: 0 });
  const startY = overlay.view.children[0].y;
  expect(result?.message).toMatch(/ found nowhere it liked$/);
  overlay.render({ plan: floated, progress: 0.5 });
  expect(overlay.view.children[0].alpha).toBe(0.5); expect(overlay.view.children[0].y).toBe(startY - 15);
  overlay.render({ plan: floated, progress: 1 });
  expect(overlay.view.children[0].alpha).toBe(0); expect(overlay.view.children[0].y).toBe(startY - 30);
  overlay.destroy();
});
