import { Container, FillGradient, Graphics, type Application } from 'pixi.js';
import { PALETTE } from './palette';
import './atmosphere.css';

/**
 * Moonlit backdrop behind the garden: sky wash, moon with halo, paper stars, drifting cloud cut-outs,
 * layered hills and a few fireflies. It lives at the bottom of the stage, never takes pointer events,
 * and never touches canvas size, so board geometry and hit-testing are unchanged.
 * With reduced motion it draws one still frame.
 */
const DUSK = 0xb9c0e6;      // deeper lavender, derived from the sky for the top of the wash
const HILL_FAR = 0xc4c9e8;
const HILL_NEAR = 0xb4bddf;
const CLOUD = 0xe9ecf9;

// Small seeded generator so every load and screenshot places the same stars.
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

interface Star { g: Graphics; nx: number; ny: number; phase: number; speed: number; size: number }
interface Cloud { g: Graphics; ny: number; speed: number; offset: number; scale: number }
interface Fly { g: Graphics; nx: number; ny: number; phase: number; reach: number }

export interface Atmosphere { destroy(): void }

export function createAtmosphere(app: Application): Atmosphere {
  const root = new Container();
  root.label = 'atmosphere';
  root.eventMode = 'none';
  const sky = new Graphics(), halo = new Graphics(), moon = new Graphics(), hills = new Graphics(), vignette = new Graphics();
  // One local-space gradient (0..1 of the filled rect) reused by every layout, so resizing allocates no new texture.
  const skyWash = new FillGradient({ type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, colorStops: [{ offset: 0, color: DUSK }, { offset: 0.55, color: PALETTE.sky }, { offset: 1, color: 0xe4e4f4 }], textureSpace: 'local' });
  const rand = rng(1216);
  const stars: Star[] = Array.from({ length: 34 }, () => ({ g: new Graphics(), nx: rand(), ny: rand() * 0.5, phase: rand() * 6.28, speed: 0.6 + rand() * 1.2, size: 1.4 + rand() * 1.8 }));
  const clouds: Cloud[] = [0, 1, 2].map(i => ({ g: new Graphics(), ny: 0.12 + i * 0.1 + rand() * 0.04, speed: 4 + rand() * 4, offset: rand(), scale: 0.7 + rand() * 0.5 }));
  const flies: Fly[] = Array.from({ length: 9 }, () => ({ g: new Graphics(), nx: rand(), ny: 0.62 + rand() * 0.3, phase: rand() * 6.28, reach: 10 + rand() * 16 }));
  for (const s of stars) { s.g.poly([0, -s.size * 2, s.size, 0, 0, s.size * 2, -s.size, 0]).fill(PALETTE.cream); }
  for (const c of clouds) { c.g.roundRect(-70, -8, 140, 16, 8).roundRect(-40, -22, 70, 20, 10).fill(CLOUD); c.g.alpha = 0.7; }
  for (const f of flies) { f.g.circle(0, 0, 5).fill({ color: PALETTE.chime, alpha: 0.25 }).circle(0, 0, 2.2).fill(PALETTE.chime); }
  root.addChild(sky, ...stars.map(s => s.g), halo, moon, ...clouds.map(c => c.g), hills, ...flies.map(f => f.g), vignette);
  app.stage.addChildAt(root, 0);

  let w = 0, h = 0, t = 0;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function hillPath(g: Graphics, baseY: number, amp: number, wave: number, phase: number, color: number) {
    g.moveTo(0, h);
    for (let x = 0; x <= w + 16; x += 16) g.lineTo(x, baseY - amp * (0.5 + 0.5 * Math.sin(x / wave + phase)));
    g.lineTo(w, h).closePath().fill(color);
  }

  function layout() {
    w = app.screen.width; h = app.screen.height;
    const compact = w < 650 || h < 560;
    sky.clear().rect(0, 0, w, h).fill(skyWash);
    // Desktop: the moon sits in the open sky left of the board; compact keeps it small in the top corner.
    const mx = w * (compact ? 0.84 : 0.16), my = h * (compact ? 0.13 : 0.3), mr = Math.min(w, h) * (compact ? 0.05 : 0.06);
    moon.clear().circle(mx, my, mr).fill(PALETTE.moon).circle(mx - mr * 0.3, my - mr * 0.2, mr * 0.18).fill({ color: PALETTE.chime, alpha: 0.18 }).circle(mx + mr * 0.25, my + mr * 0.3, mr * 0.12).fill({ color: PALETTE.chime, alpha: 0.18 });
    halo.clear(); for (const [k, a] of [[2.2, 0.08], [1.7, 0.1], [1.3, 0.14]] as const) halo.circle(mx, my, mr * k).fill({ color: PALETTE.moon, alpha: a });
    hills.clear();
    hillPath(hills, h * 0.9, h * 0.1, w / 5, 1.2, HILL_FAR);
    hillPath(hills, h * 0.97, h * 0.07, w / 8, 4, HILL_NEAR);
    // Soft paper-edge frame; it stays faint so the board and tray read first.
    vignette.clear().rect(0, 0, w, h).stroke({ width: Math.max(14, w * 0.02), color: PALETTE.cream, alpha: 0.18, alignment: 1 });
    for (const s of stars) { s.g.position.set(s.nx * w, s.ny * h); s.g.visible = !compact || s.nx * 7 % 1 < 0.5; }
    flies.forEach((f, i) => { f.g.visible = !compact || i < 4; });
    draw();
  }

  function draw() {
    const still = motion.matches;
    halo.scale.set(1); halo.alpha = still ? 1 : 0.85 + 0.15 * Math.sin(t * 0.7);
    for (const s of stars) s.g.alpha = still ? 0.65 : 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
    for (const c of clouds) {
      const span = w + 280;
      c.g.scale.set(c.scale);
      c.g.position.set(still ? c.offset * span - 140 : ((c.offset * span + t * c.speed) % span) - 140, c.ny * h);
    }
    for (const f of flies) {
      const a = still ? 0.6 : 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.3 + f.phase));
      f.g.alpha = a;
      f.g.position.set(f.nx * w + (still ? 0 : Math.sin(t * 0.4 + f.phase) * f.reach), f.ny * h + (still ? 0 : Math.cos(t * 0.5 + f.phase * 2) * f.reach * 0.6));
    }
  }

  const tick = (ticker: { deltaMS: number }) => { if (motion.matches) return; t += ticker.deltaMS / 1000; draw(); };
  app.ticker.add(tick);
  const onResize = () => layout();
  window.addEventListener('resize', onResize);
  motion.addEventListener('change', draw);
  layout();
  let destroyed = false;
  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      app.ticker.remove(tick);
      window.removeEventListener('resize', onResize);
      motion.removeEventListener('change', draw);
      root.destroy({ children: true });
      skyWash.destroy();
    },
  };
}
