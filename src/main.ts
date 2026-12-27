import { Application, type Container } from 'pixi.js';
import './style.css';
import { critterFixture } from './game/critter-fixtures';
import { createAtmosphere } from './game/atmosphere';
import { backingResolution, fitBackingToWindow } from './game/backing-resolution';
import { createBoardView } from './game/board-view';
import { eveningFixture, EVENING_FIXTURE_STATES, type EveningFixtureState } from './game/evening-fixture';
import { ghost } from './game/evening-controller';
import { resolveRoute } from './game/route';
import { mountPlayRun } from './game/play-run';
import { FIRST_PLAYABLE_ISLAND } from './content/first-playable';
import type { GardenIsland } from './rules';
import { generateGarden, type GardenSize } from './content/certified-garden';
import { freshGardenSeed, nameGardenVisitors } from './game/garden-choice';
import { createStartScreen } from './game/start-screen';
import { BOARD_HEX_SIZE } from './game/critter-presentation';
import { createBoard, plant } from './rules/board';
import { PLACEHOLDER_ISLAND } from './rules/islands';
import type { Critter } from './rules/critters';
import type { Terrain } from './rules/island';

/** One current frame of the Pixi stage only (no DOM, desktop or microphone), scaled down, as a PNG. */
async function captureGameFrame(app: Application): Promise<Blob | null> {
  const source = app.renderer.extract.canvas({ target: app.stage, clearColor: PALETTE.sky, resolution: 1 });
  const scale = Math.min(1, 1280 / source.width);
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(source.width * scale));
  out.height = Math.max(1, Math.round(source.height * scale));
  out.getContext('2d')?.drawImage(source as CanvasImageSource, 0, 0, out.width, out.height);
  return new Promise(resolve => out.toBlob(resolve, 'image/png'));
}

async function start() {
  const app = new Application();
  await app.init({ backgroundAlpha: 0, resizeTo: window, antialias: true, autoDensity: false, resolution: backingResolution(window.innerWidth, window.innerHeight, window.devicePixelRatio) });
  fitBackingToWindow(app);
  document.getElementById('stage')!.appendChild(app.canvas);
  const atmosphere = createAtmosphere(app);
  let board = createBoard(PLACEHOLDER_ISLAND);
  const route = resolveRoute(import.meta.env.DEV ? location.search : '', import.meta.env.DEV, EVENING_FIXTURE_STATES);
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
  const evening = fixtureName ? eveningFixture(fixtureName as EveningFixtureState, BOARD_HEX_SIZE) : null;
  if (evening) board = evening.game.board;
  const overlay = document.getElementById('overlay')!;
  // The play route mounts runs on demand; other routes show one static development board.
  let island: { view: Container; bounds: { minX: number; maxX: number; minY: number; maxY: number }; hover(p: { x: number; y: number } | null): unknown } | null = null;
  let run: ReturnType<typeof mountPlayRun> | null = null;
  let picker: ReturnType<typeof createStartScreen> | null = null;
  // Each mount replaces the previous run or picker; player-started runs move focus to the first pod.
  const startRun = (content: GardenIsland = FIRST_PLAYABLE_ISLAND, focus = false, seed?: number, size?: GardenSize) => {
    run?.destroy();
    run = mountPlayRun(app, app.stage, overlay, () => startRun(content, true, seed, size), {
      setDawnAtmosphere: dawn => atmosphere.setDawn(dawn),
      island: content, seed,
      onNew: size ? () => startGarden(size) : undefined,
      onPicker: showPicker,
    });
    island = run.island;
    if (focus) overlay.querySelector<HTMLElement>('.pod-card')?.focus();
  };
  function startGarden(size: GardenSize) {
    const seed = freshGardenSeed();
    const garden = generateGarden(size, seed);
    startRun(nameGardenVisitors(garden.island), true, seed, size);
  }
  function showPicker() {
    run?.destroy(); run = null; island = null;
    picker = createStartScreen(choice => {
      picker = null;
      if (typeof choice === 'string') startGarden(choice);
      else startRun(choice, true);
    });
    overlay.append(picker.element);
    picker.button.focus();
  }
  if (route.kind === 'play') {
    // DEV-only `?debug=1&evening=play` skips the Start screen for focused session tests.
    if (route.autostart && import.meta.env.DEV) startRun(); else showPicker();
    window.addEventListener('pagehide', () => { picker?.destroy(); run?.destroy(); }, { once: true });
  } else if (import.meta.env.DEV) {
    // Development fixtures: compiled out of production builds.
    const view = createBoardView(board, critters);
    app.stage.addChild(view.view);
    island = view;
    if (evening) {
      view.update(evening);
      const label = document.createElement('output');
      label.className = 'fixture-label';
      label.setAttribute('aria-label', 'Development evening fixture');
      label.dataset.fixture = fixtureName!;
      label.dataset.ghost = ghost(evening) ? (ghost(evening)!.legal ? 'legal' : 'illegal') : 'none';
      label.dataset.selected = String(evening.selection?.slot ?? 'none');
      label.dataset.placed = String(evening.game.history.length > 0);
      label.textContent = `Development fixture: ${fixtureName} (board only)`;
      overlay.appendChild(label);
    }
  }
  // Private playtest builds only: public builds drop this branch (and the panel chunk with its CSS).
  // The board keeps initializing while the chunk loads; no modal is opened until the player asks.
  if (__MOONMOSS_PRIVATE_FEEDBACK__) {
    void Promise.all([import('./feedback/framebriar'), import('./feedback/playtest-feedback-panel')]).then(([adapter, ui]) => {
      const port = adapter.createPlaytestFeedbackPort();
      if (!port) return;
      const panel = ui.mountFeedbackPanel(document.body, port, { capture: () => captureGameFrame(app) });
      // A bfcache-persisted page keeps its UI (the adapter suspends and restores); only a real unload tears down.
      window.addEventListener('pagehide', e => { if (!e.persisted) panel.destroy(); });
    });
  }
  const layout = () => {
    const w = app.screen.width, h = app.screen.height, phone = w < 650;
    if (play || !island) return; // A mounted run fits its own board.
    const b = island.bounds;
    const width = b.maxX - b.minX, height = b.maxY - b.minY;
    const scale = Math.min((phone ? w * 0.88 : w * 0.62) / width, (phone ? h * 0.43 : h * 0.57) / height, 1.25);
    island.view.scale.set(scale);
    island.view.position.set((phone ? w * 0.5 : w * 0.37) - (b.minX + b.maxX) / 2 * scale, (phone ? h * 0.31 : h * 0.43) - (b.minY + b.maxY) / 2 * scale);
  };
  layout();
  window.addEventListener('resize', layout);
  let pointer: { x: number; y: number } | null = null;
  app.canvas.addEventListener('pointermove', e => {
    const rect = app.canvas.getBoundingClientRect();
    pointer = { x: (e.clientX - rect.left) * app.screen.width / rect.width, y: (e.clientY - rect.top) * app.screen.height / rect.height };
  });
  app.canvas.addEventListener('pointerleave', () => { pointer = null; });
  // This readout measures ticker cadence over a rolling one-second window, only in dev builds.
  let fps: HTMLElement | undefined;
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('debug') === '1' && new URLSearchParams(location.search).get('perf') === '1') {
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
    if (!island) return;
    island.view.rotation = evening || play ? 0 : Math.sin(t * 0.8) * 0.02;
    island.hover(pointer);
  });
}
void start();
