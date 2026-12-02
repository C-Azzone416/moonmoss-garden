import { Application, Container, Graphics, Text } from 'pixi.js';
import './style.css';
import { PALETTE } from './game/palette';

/** Scaffold only: a paper sky, a cream paper moon and a hanging placeholder island. Real board arrives in milestone 0.1. */
async function start() {
  const app = new Application();
  await app.init({ background: PALETTE.sky, resizeTo: window, antialias: true, autoDensity: true, resolution: window.devicePixelRatio });
  document.getElementById('stage')!.appendChild(app.canvas);

  const scene = new Container();
  app.stage.addChild(scene);

  const moon = new Graphics().circle(0, 0, 46).fill(PALETTE.moon);
  const moonShadow = new Graphics().circle(4, 5, 46).fill({ color: PALETTE.ink, alpha: 0.12 });

  const island = new Container();
  const threads = new Graphics().moveTo(-60, -260).lineTo(-60, -40).moveTo(60, -260).lineTo(60, -40).stroke({ color: PALETTE.ink, alpha: 0.35, width: 1.5 });
  const hex = (r: number) => Array.from({ length: 6 }, (_, i) => [Math.cos((Math.PI / 3) * i) * r, Math.sin((Math.PI / 3) * i) * r]).flat();
  const shadow = new Graphics().poly(hex(110)).fill({ color: PALETTE.ink, alpha: 0.14 });
  shadow.position.set(6, 8);
  const stone = new Graphics().poly(hex(110)).fill(PALETTE.stone);
  const moss = new Graphics().poly(hex(80)).fill(PALETTE.moss);
  island.addChild(threads, shadow, stone, moss);

  const title = new Text({ text: 'Moonmoss Garden', style: { fontFamily: 'Fredoka, sans-serif', fontSize: 40, fontWeight: '600', fill: PALETTE.ink } });
  const sub = new Text({ text: 'Scaffold. The first island is on its way.', style: { fontFamily: 'Atkinson Hyperlegible, sans-serif', fontSize: 18, fill: PALETTE.ink } });
  title.anchor.set(0.5);
  sub.anchor.set(0.5);
  scene.addChild(moonShadow, moon, island, title, sub);

  const layout = () => {
    const w = app.screen.width;
    const h = app.screen.height;
    moon.position.set(w * 0.8, h * 0.18);
    moonShadow.position.copyFrom(moon.position);
    island.position.set(w / 2, h * 0.52);
    title.position.set(w / 2, h * 0.8);
    sub.position.set(w / 2, h * 0.8 + 40);
  };
  layout();
  window.addEventListener('resize', layout);

  // The island sways gently on its threads.
  let t = 0;
  app.ticker.add((tick) => {
    t += tick.deltaMS / 1000;
    island.rotation = Math.sin(t * 0.8) * 0.02;
  });
}

void start();
