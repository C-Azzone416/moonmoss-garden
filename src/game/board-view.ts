import { Container, Graphics } from 'pixi.js';
import { cellAt, isOnIsland, wildHexes, type Board } from '../rules/board';
import type { Critter, CritterKind } from '../rules/critters';
import { BOARD_HEX_SIZE, critterPresentation } from './critter-presentation';
import { critterArtGraphics, critterToken } from './critter-token';
import { podFootprint } from '../rules/pods';
import { hexKey, type Hex } from '../rules/hex';
import { ghost, snap, type EveningController } from './evening-controller';
import { hexCenter, hexCorners, pixelHex } from './geometry';
import { PALETTE } from './palette';
import { terrainDetails } from './terrain-details';

const SIZE = BOARD_HEX_SIZE;

function terrainMark(half: ReturnType<typeof cellAt>) {
  const mark = new Graphics();
  if (half?.terrain === 'moss') mark.moveTo(-8, 5).lineTo(-4, -5).lineTo(0, 5).lineTo(5, -7).lineTo(8, 5);
  if (half?.terrain === 'pond') mark.moveTo(-11, -3).quadraticCurveTo(-5, -8, 0, -3).quadraticCurveTo(5, 2, 11, -3).moveTo(-9, 5).quadraticCurveTo(0, 0, 9, 5);
  if (half?.terrain === 'moonflower') mark.circle(0, 0, 3).circle(-7, 0, 2).circle(7, 0, 2).circle(0, -7, 2).circle(0, 7, 2);
  if (half?.terrain === 'stone') mark.ellipse(0, 0, 10, 6).moveTo(-4, 0).lineTo(4, 0);
  mark.stroke({ color: PALETTE.ink, alpha: 0.5, width: 1.5 });
  return mark;
}

/** The same gold key and hanging pipes mark a chime before and after planting. */
function chimeKey() {
  const key = new Graphics({ label: 'chime-key' });
  key.moveTo(-5, -6).lineTo(0, -13).lineTo(5, -6).stroke({ color: PALETTE.ink, width: 1.5, join: 'round' });
  for (const [x, length] of [[-5, 5], [0, 10], [5, 7]]) {
    key.moveTo(x, 5).lineTo(x, 10).stroke({ color: PALETTE.ink, width: 1.5 });
    key.roundRect(x - 1.5, 10, 3, length, 1).fill(PALETTE.chime).stroke({ color: PALETTE.ink, width: 1.3 });
  }
  key.circle(0, 0, CHIME_KEY.r).fill(PALETTE.chime).stroke({ color: PALETTE.ink, width: 1.5 });
  key.moveTo(0, -5.5).quadraticCurveTo(0.8, -0.8, 5.5, 0).quadraticCurveTo(0.8, 0.8, 0, 5.5).quadraticCurveTo(-0.8, 0.8, -5.5, 0).quadraticCurveTo(-0.8, -0.8, 0, -5.5).fill(PALETTE.ink);
  key.position.set(CHIME_KEY.x, CHIME_KEY.y);
  return key;
}
/** Opaque dark X with a narrow pale halo: legible over any tile colour, drawn above the terrain mark. */
export const INVALID_MARK = { halo: 0xfffdf8, haloWidth: 6.5, width: 3.5, reach: 18 };
function invalidMark() {
  const { reach: a } = INVALID_MARK;
  const mark = new Graphics({ label: 'invalid-mark' });
  for (const [color, width] of [[INVALID_MARK.halo, INVALID_MARK.haloWidth], [PALETTE.ink, INVALID_MARK.width]] as const) {
    mark.moveTo(-a, -a).lineTo(a, a).moveTo(a, -a).lineTo(-a, a).stroke({ color, width, cap: 'round' });
  }
  return mark;
}
/** Off both invalid-cross strokes and clear of every terrain mark; the X's pale halo may extend behind the key, which is drawn above it. */
export const CHIME_KEY = { x: 20, y: -7, r: 8 };

/** Board-local coordinates make pointer mapping independent of the scene transform. */
function buildBoardView(board: Board, critters: readonly Critter[] = []) {
  const view = new Container();
  const centers = board.island.hexes.map(h => hexCenter(h, SIZE));
  const minX = Math.min(...centers.map(p => p.x)) - SIZE;
  const maxX = Math.max(...centers.map(p => p.x)) + SIZE;
  const minY = Math.min(...centers.map(p => p.y)) - SIZE;
  const maxY = Math.max(...centers.map(p => p.y)) + SIZE;
  const tiles = new Map<string, Container>();
  const occupied = new Set(critters.map(c => hexKey(c.hex)));
  const foreground: Graphics[] = [];
  for (const h of board.island.hexes) {
    const p = hexCenter(h, SIZE), cell = cellAt(board, h);
    const tile = new Container();
    tile.position.set(p.x, p.y);
    const shadow = new Graphics().poly(hexCorners(SIZE - 1)).fill({ color: PALETTE.ink, alpha: 0.16 });
    shadow.position.set(3, 5);
    const paper = new Graphics().poly(hexCorners(SIZE - 2)).fill(cell ? PALETTE[cell.terrain] : PALETTE.cream);
    const mark = terrainMark(cell);
    tile.addChild(shadow, paper, terrainDetails(cell?.terrain, h.q, h.r), mark);
    if (cell?.chime) {
      const key = chimeKey();
      if (occupied.has(hexKey(h))) {
        // Leave the face and heart badge clear. Paint over the edge of the paper token.
        key.position.set(p.x + 25, p.y + CHIME_KEY.y);
        foreground.push(key);
      } else tile.addChild(key);
    }
    view.addChild(tile);
    tiles.set(hexKey(h), tile);
  }
  for (const critter of critterPresentation(board, critters)) {
    const token = critterToken(critter.kind, critter.hearts);
    token.position.copyFrom(critter.position);
    view.addChild(token);
  }
  for (const key of foreground) view.addChild(key);
  const highlight = new Graphics().poly(hexCorners(SIZE - 3)).stroke({ color: PALETTE.ink, width: 3, alpha: 0.7 });
  highlight.visible = false;
  view.addChild(highlight);
  return {
    view, tiles, bounds: { minX, maxX, minY, maxY },
    hover(global: { x: number; y: number } | null) {
      if (!global) { highlight.visible = false; return; }
      const local = view.toLocal(global);
      const h = pixelHex(local.x, local.y, SIZE);
      highlight.visible = isOnIsland(board, h);
      if (highlight.visible) highlight.position.copyFrom(hexCenter(h, SIZE));
      return highlight.visible ? hexKey(h) : undefined;
    },
  };
}

export interface SettleClock {
  now(): number;
  request(callback: () => void): number;
  cancel(id: number): void;
}

const browserClock: SettleClock = {
  now: () => performance.now(),
  request: callback => requestAnimationFrame(callback),
  cancel: id => cancelAnimationFrame(id),
};

/** Keep the outer transform stable while replacing board content after a transition. */
export function createBoardView(board: Board, critters: readonly Critter[] = []) {
  const view = new Container();
  let currentBoard = board;
  const cellAtBoard = (key: string) => currentBoard.cells.has(key);
  let content = buildBoardView(board, critters);
  view.addChild(content.view);
  const overlay = new Container();
  view.addChild(overlay);
  // Home markers live apart from the ghost overlay so board updates never clear them.
  let homeLayer: Container | undefined;
  let homeKeys = new Set<string>();
  let active: { cancel(): void } | undefined;
  return {
    view, bounds: content.bounds,
    addNightfallOverlay(child: Container) { view.addChild(child); },
    /** Set after each update, from the same prediction as the visitor panel. */
    showLanding(at: Hex, kind: CritterKind) {
      const marker = new Container({ label: 'visitor-landing' });
      marker.position.copyFrom(hexCenter(at, SIZE));
      const portrait = critterArtGraphics(kind);
      portrait.scale.set(0.7);
      portrait.position.set(-17, 10);
      marker.addChild(new Graphics().circle(-17, 10, 16).fill(PALETTE.cream), portrait);
      overlay.addChild(marker);
    },
    hover(global: { x: number; y: number } | null) { return content.hover(global); },
    /** Mark the eligible homes (and the chosen one). Pass [] to clear. Presentation only; the rules own eligibility. */
    setHomes(candidates: readonly Hex[], chosen: Hex | null = null, glow = false) {
      homeKeys = new Set(candidates.map(hexKey));
      if (!candidates.length) {
        homeLayer?.destroy({ children: true });
        homeLayer = undefined;
        return;
      }
      if (!homeLayer) {
        homeLayer = new Container({ label: 'home-markers' });
        view.addChild(homeLayer);
      }
      homeLayer.removeChildren().forEach(child => child.destroy({ children: true }));
      for (const hex of candidates) {
        const picked = !!chosen && hexKey(chosen) === hexKey(hex);
        const marker = new Graphics({ label: picked ? 'home-marker-chosen' : 'home-marker' });
        const p = hexCenter(hex, SIZE);
        if (glow) {
          // No pod to aim tonight: a gold ring edged in ink leaves the terrain mark clear. The pick adds a second ring.
          if (picked) marker.poly(hexCorners(SIZE - 4)).fill({ color: PALETTE.cream, alpha: 0.35 });
          marker.poly(hexCorners(SIZE - 5)).stroke({ color: PALETTE.ink, width: picked ? 10 : 7 });
          marker.poly(hexCorners(SIZE - 5)).stroke({ color: PALETTE.chime, width: picked ? 5 : 3.5 });
          if (picked) marker.poly(hexCorners(SIZE - 13)).stroke({ color: PALETTE.ink, width: 2.5 });
        } else {
          marker.poly(hexCorners(SIZE - 4)).stroke({ color: PALETTE.ink, width: picked ? 4 : 2.5, alpha: picked ? 1 : 0.75 });
          if (picked) marker.poly(hexCorners(SIZE - 4)).fill({ color: PALETTE.cream, alpha: 0.35 });
          else marker.circle(0, 0, 5).fill({ color: PALETTE.ink, alpha: 0.6 });
        }
        marker.position.set(p.x, p.y);
        homeLayer.addChild(marker);
      }
    },
    /** The marked home under a global point, if any. */
    homeAt(global: { x: number; y: number } | null): Hex | null {
      if (!global || !homeKeys.size) return null;
      const local = view.toLocal(global);
      const h = pixelHex(local.x, local.y, SIZE);
      return homeKeys.has(hexKey(h)) ? h : null;
    },
    update(state: EveningController) {
      // Updates own cancellation so settling tiles finish before content is rebuilt.
      active?.cancel();
      view.removeChild(content.view);
      content.view.destroy({ children: true });
      currentBoard = state.game.board;
      content = buildBoardView(currentBoard, state.game.residents);
      view.addChildAt(content.view, 0);
      overlay.removeChildren().forEach(child => child.destroy({ children: true }));
      if (state.game.phase === 'evening' && state.selection && !state.game.history.length) {
        const guides = new Graphics({ label: 'empty-ground-guides' });
        for (const hex of wildHexes(currentBoard)) {
          const center = hexCenter(hex, SIZE);
          const corners = hexCorners(SIZE - 5);
          for (let i = 0; i < corners.length; i += 2) {
            const next = (i + 2) % corners.length;
            const x1 = center.x + corners[i], y1 = center.y + corners[i + 1];
            const x2 = center.x + corners[next], y2 = center.y + corners[next + 1];
            for (let t = 0; t < 1; t += 0.25) {
              guides.moveTo(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)
                .lineTo(x1 + (x2 - x1) * (t + 0.13), y1 + (y2 - y1) * (t + 0.13));
            }
          }
        }
        guides.stroke({ color: PALETTE.ink, alpha: 0.28, width: 1.5 });
        content.view.addChildAt(guides, currentBoard.island.hexes.length);
      }
      const candidate = ghost(state);
      if (!candidate) return;
      for (const { hex, cell } of podFootprint(candidate.placement) ?? []) {
        const p = hexCenter(hex, SIZE);
        const color = candidate.legal ? PALETTE[cell.terrain] : 0x96949c;
        const half = new Container();
        half.position.set(p.x, p.y);
        const shape = new Graphics().poly(hexCorners(SIZE - 2))
          .fill({ color, alpha: candidate.legal ? 0.78 : 0.22 }).stroke({ color: PALETTE.ink, alpha: candidate.legal ? 0.8 : 0.45, width: 2 });
        half.addChild(shape, terrainMark(cell));
        if (!candidate.legal) half.addChild(invalidMark());
        if (cell.chime) half.addChild(chimeKey());
        overlay.addChild(half);
      }
    },
    /** Animate the two or three occupied board hexes of a footprint. Call after updating the board. */
    settle(hexes: readonly Hex[], options: { clock?: SettleClock; reducedMotion?: boolean; duration?: number; onFinish?: () => void } = {}) {
      const keys = hexes.map(hexKey);
      const tiles = keys.map(key => content.tiles.get(key));
      if (hexes.length < 2 || hexes.length > 3 || new Set(keys).size !== keys.length || tiles.some((tile, i) => !tile || !cellAtBoard(keys[i]))) {
        throw new Error(`Settle requires ${hexes.length === 3 ? 'three' : 'two'} distinct occupied board hexes`);
      }
      active?.cancel();
      const targets = tiles as Container[];
      const clock = options.clock ?? browserClock;
      const duration = options.duration ?? 300;
      const reduced = options.reducedMotion ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
      let stopped = false, request: number | undefined;
      // A thin paper ring eases outward from each settled hex, under the critter tokens and clear of hit targets.
      const rings = targets.map(tile => {
        const ring = new Graphics({ label: 'settle-ring' });
        ring.position.copyFrom(tile.position);
        ring.eventMode = 'none';
        return ring;
      });
      const finish = () => {
        for (const tile of targets) { tile.alpha = 1; tile.scale.set(1); }
        for (const ring of rings) if (!ring.destroyed) ring.destroy();
      };
      const handle = { cancel() {
        if (stopped) return;
        stopped = true;
        if (request !== undefined) clock.cancel(request);
        finish();
        if (active === handle) active = undefined;
        options.onFinish?.();
      }, dispose() { handle.cancel(); } };
      active = handle;
      if (reduced || duration <= 0) { handle.cancel(); return handle; }
      for (const ring of rings) content.view.addChildAt(ring, currentBoard.island.hexes.length);
      const start = clock.now();
      const frame = () => {
        if (stopped) return;
        const progress = Math.max(0, Math.min(1, (clock.now() - start) / duration));
        for (const tile of targets) { tile.alpha = 0.5 + progress * 0.5; tile.scale.set(0.85 + progress * 0.15); }
        for (const ring of rings) {
          ring.clear().poly(hexCorners(SIZE - 2 + progress * 7)).stroke({ color: PALETTE.ink, alpha: 0.3 * (1 - progress), width: 2 });
        }
        if (progress === 1) handle.cancel();
        else request = clock.request(frame);
      };
      frame();
      return handle;
    },
    snap(state: EveningController, global: { x: number; y: number } | null) {
      return snap(state, global && view.toLocal(global), SIZE);
    },
  };
}
