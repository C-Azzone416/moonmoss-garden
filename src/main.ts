import { Application, Graphics } from 'pixi.js';
import './style.css';
import { PALETTE } from './game/palette';
import { createBoardView } from './game/board-view';
import { createBoard, plant } from './rules/board';
import { PLACEHOLDER_ISLAND } from './rules/islands';
import type { Critter } from './rules/critters';
import type { Terrain } from './rules/island';

async function start() {
  const app = new Application();
  await app.init({ background: PALETTE.sky, resizeTo: window, antialias: true, autoDensity: true, resolution: window.devicePixelRatio });
  document.getElementById('stage')!.appendChild(app.canvas);
  let board = createBoard(PLACEHOLDER_ISLAND);
  const fixture = import.meta.env.DEV ? new URLSearchParams(location.search).get('board') : null;
  const terrains: Terrain[] = ['moss', 'pond', 'moonflower', 'stone'];
  const count = fixture === 'empty' ? 0 : fixture === 'full' ? Infinity : 7;
  for (const [i, h] of board.island.hexes.filter(h => h.q !== 0 || h.r !== 0).entries()) {
    if (i >= count) break;
    board = plant(board, h, { terrain: terrains[i % terrains.length], chime: i === 2 });
  }
  const critters: Critter[] = [];
  if (fixture === 'critters') {
    board = createBoard(PLACEHOLDER_ISLAND);
    const hexes = board.island.hexes.filter(h => h.q !== 0 || h.r !== 0);
    const kinds = ['roly-poly', 'axolotl', 'goat-kid', 'tortoise'] as const;
    for (const [i, h] of hexes.entries()) {
      board = plant(board, h, { terrain: i === 0 ? 'moss' : i === 1 ? 'pond' : i === 2 ? 'stone' : i === 3 ? 'moonflower' : 'pond', chime: i === 2 });
      if (i < 4) critters.push({ id: kinds[i], kind: kinds[i], hex: h });
    }
  }
  const moon = new Graphics().circle(0, 0, 46).fill(PALETTE.moon);
  const island = createBoardView(board, critters);
  app.stage.addChild(moon, island.view);
  const layout = () => {
    const w = app.screen.width, h = app.screen.height, phone = w < 650;
    moon.position.set(w * 0.86, h * 0.12);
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
  let t = 0;
  app.ticker.add(tick => {
    t += tick.deltaMS / 1000;
    island.view.rotation = Math.sin(t * 0.8) * 0.02;
    island.hover(pointer);
  });
}
void start();
