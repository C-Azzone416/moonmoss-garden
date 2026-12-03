import { Application, Graphics } from 'pixi.js';
import './style.css';
import { PALETTE } from './game/palette';
import { critterFixture } from './game/critter-fixtures';
import { createBoardView } from './game/board-view';
import { eveningFixture, EVENING_FIXTURE_STATES, type EveningFixtureState } from './game/evening-fixture';
import { ghost } from './game/evening-controller';
import { resolveRoute } from './game/route';
import { createEveningSession } from './game/evening-session';
import { BOARD_HEX_SIZE } from './game/critter-presentation';
import { createBoard, plant } from './rules/board';
import { PLACEHOLDER_ISLAND } from './rules/islands';
import type { Critter } from './rules/critters';
import type { Terrain } from './rules/island';

async function start() {
  const app = new Application();
  await app.init({ background: PALETTE.sky, resizeTo: window, antialias: true, autoDensity: true, resolution: window.devicePixelRatio });
  document.getElementById('stage')!.appendChild(app.canvas);
  let board = createBoard(PLACEHOLDER_ISLAND);
  const route = resolveRoute(location.search, import.meta.env.DEV, EVENING_FIXTURE_STATES);
  const fixture = route.kind === 'board' ? route.fixture : null;
  const terrains: Terrain[] = ['moss', 'pond', 'moonflower', 'stone'];
  const count = fixture === 'empty' ? 0 : fixture === 'full' ? Infinity : 7;
  for (const [i, h] of board.island.hexes.filter(h => h.q !== 0 || h.r !== 0).entries()) {
    if (i >= count) break;
    board = plant(board, h, { terrain: terrains[i % terrains.length], chime: i === 2 });
  }
  const critters: Critter[] = [];
  if (fixture === 'critters' || fixture === 'critters-three') {
    const fixed = critterFixture(fixture === 'critters-three');
    board = fixed.board;
    critters.push(...fixed.critters);
  }
  const play = route.kind === 'play';
  const fixtureName = route.kind === 'evening' ? route.fixture : null;
  const evening = play ? eveningFixture('initial', BOARD_HEX_SIZE) : fixtureName ? eveningFixture(fixtureName as EveningFixtureState, BOARD_HEX_SIZE) : null;
  if (evening) board = evening.game.board;
  const moon = new Graphics().circle(0, 0, 46).fill(PALETTE.moon);
  const island = createBoardView(board, critters);
  app.stage.addChild(moon, island.view);
  if (play && evening) {
    const session = createEveningSession(evening, app.canvas, app.screen, island);
    document.getElementById('overlay')!.append(session.shell, session.element);
    window.addEventListener('pagehide', () => session.destroy(), { once: true });
  } else if (evening) {
    island.update(evening);
    const label = document.createElement('output');
    label.className = 'fixture-label';
    label.setAttribute('aria-label', 'Development evening fixture');
    label.dataset.fixture = fixtureName!;
    label.dataset.ghost = ghost(evening) ? (ghost(evening)!.legal ? 'legal' : 'illegal') : 'none';
    label.dataset.selected = String(evening.selection?.slot ?? 'none');
    label.dataset.placed = String(evening.game.history.length > 0);
    label.textContent = `Development fixture: ${fixtureName} (board only)`;
    document.getElementById('overlay')!.appendChild(label);
  }
  const layout = () => {
    const w = app.screen.width, h = app.screen.height, phone = w < 650;
    moon.position.set(w * 0.86, h * 0.12);
    const b = island.bounds;
    const width = b.maxX - b.minX, height = b.maxY - b.minY;
    if (play) {
      // Fit the island into the gap between the shell above and the tray below.
      const top = (document.querySelector('.first-run-shell')?.getBoundingClientRect().bottom ?? 0) + 12;
      const bottom = (document.querySelector('.drift-tray')?.getBoundingClientRect().top ?? h) - 12;
      const scale = Math.max(0.2, Math.min((w - 32) / width, (bottom - top) / height, 3));
      island.view.scale.set(scale);
      island.view.position.set(w / 2 - (b.minX + b.maxX) / 2 * scale, (top + bottom) / 2 - (b.minY + b.maxY) / 2 * scale);
      return;
    }
    const scale = Math.min((phone ? w * 0.88 : w * 0.62) / width, (phone ? h * 0.43 : h * 0.57) / height, 1.25);
    island.view.scale.set(scale);
    island.view.position.set((phone ? w * 0.5 : w * 0.37) - (b.minX + b.maxX) / 2 * scale, (phone ? h * 0.31 : h * 0.43) - (b.minY + b.maxY) / 2 * scale);
  };
  layout();
  window.addEventListener('resize', layout);
  if (play) {
    // Shell and tray heights change with their text, so refit when either resizes.
    const observer = new ResizeObserver(layout);
    for (const el of document.querySelectorAll('.first-run-shell, .drift-tray')) observer.observe(el);
    window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
  }
  let pointer: { x: number; y: number } | null = null;
  app.canvas.addEventListener('pointermove', e => {
    const rect = app.canvas.getBoundingClientRect();
    pointer = { x: (e.clientX - rect.left) * app.screen.width / rect.width, y: (e.clientY - rect.top) * app.screen.height / rect.height };
  });
  app.canvas.addEventListener('pointerleave', () => { pointer = null; });
  // This readout measures ticker cadence over a rolling one-second window, only in dev builds.
  let fps: HTMLElement | undefined;
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('perf') === '1') {
    fps = document.createElement('output');
    fps.setAttribute('aria-label', 'Approximate live FPS');
    Object.assign(fps.style, { position: 'fixed', top: '8px', left: '8px', padding: '6px 10px', background: '#fffdf8', color: '#2e2a40', font: 'bold 14px sans-serif', borderRadius: '6px', zIndex: '10' });
    fps.textContent = 'Approx. live FPS: measuring…';
    document.body.appendChild(fps);
  }
  let frameCount = 0, frameStart = performance.now();
  let t = 0;
  app.ticker.add(tick => {
    if (fps) {
      frameCount++;
      const now = performance.now(), elapsed = now - frameStart;
      if (elapsed >= 1000) {
        fps.textContent = `Approx. live FPS: ${(frameCount * 1000 / elapsed).toFixed(0)}`;
        frameCount = 0; frameStart = now;
      }
    }
    t += tick.deltaMS / 1000;
    island.view.rotation = evening ? 0 : Math.sin(t * 0.8) * 0.02;
    island.hover(pointer);
  });
}
void start();
