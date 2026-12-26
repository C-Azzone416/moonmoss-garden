import type { Page } from '@playwright/test';

/** One expected render feature, in CSS pixels of the viewport screenshot. `r` is the sampled disc radius. */
export interface Probe { x: number; y: number; r: number }
export interface HexProbe extends Probe { key: string; terrain: string | null }
export interface TokenProbe { kind: string; hearts: number; art: Probe; badge: Probe; backing: number }
export type Shot = Awaited<ReturnType<Page['screenshot']>>;
/** Explicit CSS-pixel screenshots, so probe coordinates match the viewport at any device scale factor. */
export const shoot = (page: Page): Promise<Shot> => page.screenshot({ scale: 'css' });
export interface BoardGeometry { palette: Record<string, number>; scale: number; hexSize: number; hexes: HexProbe[]; tokens: TokenProbe[] }

/**
 * Fixture `evening:<state>` mirrors the stationary (no sway) `?evening=<state>` route. Derives expected screen geometry from the real rules/geometry modules and the dev layout in main.ts
 * (62% x 57% fit, island centred at 37%/43%), so no screen coordinate is hard-coded. The view rotates
 * (sway) about the centre hex, which stays fixed; other hexes move by at most 0.02 rad * distance, which the
 * sampled radii below tolerate.
 */
export async function boardGeometry(page: Page, fixture: string): Promise<BoardGeometry> {
  return page.evaluate(async fixture => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const [boardMod, islands, fixtures, presentation, geo, art, tokenMod, paletteMod, eveningMod] = await Promise.all([
      load('/src/rules/board.ts'), load('/src/rules/islands.ts'), load('/src/game/critter-fixtures.ts'),
      load('/src/game/critter-presentation.ts'), load('/src/game/geometry.ts'), load('/src/game/critter-art.ts'),
      load('/src/game/critter-token.ts'), load('/src/game/palette.ts'), load('/src/game/evening-fixture.ts'),
    ]);
    const size: number = presentation.BOARD_HEX_SIZE;
    let board = boardMod.createBoard(islands.PLACEHOLDER_ISLAND);
    let critters: { id: string; kind: string; hex: { q: number; r: number } }[] = [];
    if (fixture.startsWith('evening:')) board = eveningMod.eveningFixture(fixture.slice(8), size).game.board;
    else if (fixture.startsWith('critters')) ({ board, critters } = fixtures.critterFixture(fixture === 'critters-three'));
    else {
      const terrains = ['moss', 'pond', 'moonflower', 'stone'];
      const count = fixture === 'empty' ? 0 : fixture === 'full' ? Infinity : 7;
      const others = board.island.hexes.filter((h: { q: number; r: number }) => h.q !== 0 || h.r !== 0);
      for (const [i, h] of others.entries()) {
        if (i >= count) break;
        board = boardMod.plant(board, h, { terrain: terrains[i % terrains.length], chime: i === 2 });
      }
    }
    const hexes = board.island.hexes as { q: number; r: number }[];
    const centers = hexes.map(h => geo.hexCenter(h, size));
    const xs = centers.map((p: { x: number }) => p.x), ys = centers.map((p: { y: number }) => p.y);
    const minX = Math.min(...xs) - size, maxX = Math.max(...xs) + size, minY = Math.min(...ys) - size, maxY = Math.max(...ys) + size;
    const w = innerWidth, h = innerHeight, phone = w < 650;
    const scale = Math.min((phone ? w * 0.88 : w * 0.62) / (maxX - minX), (phone ? h * 0.43 : h * 0.57) / (maxY - minY), 1.25);
    const ox = (phone ? w * 0.5 : w * 0.37) - (minX + maxX) / 2 * scale, oy = (phone ? h * 0.31 : h * 0.43) - (minY + maxY) / 2 * scale;
    const at = (p: { x: number; y: number }, dx = 0, dy = 0, r = 0) => ({ x: ox + (p.x + dx) * scale, y: oy + (p.y + dy) * scale, r: r * scale });
    return {
      palette: { ...paletteMod.PALETTE } as Record<string, number>, scale, hexSize: size * scale,
      // The centre (mooring) hex is skipped by callers that match terrain colour.
      hexes: hexes.map((hex, i) => ({ ...at(centers[i], 0, 0, size * 0.5), key: `${hex.q},${hex.r}`, terrain: boardMod.cellAt(board, hex)?.terrain ?? null })),
      tokens: presentation.critterPresentation(board, critters).map((c: { kind: string; hearts: number; position: { x: number; y: number } }) => ({
        kind: c.kind, hearts: c.hearts, backing: art.CRITTER_ART[c.kind].backing,
        art: at(c.position, 0, tokenMod.TOKEN_ART_Y, art.ART_RADIUS * tokenMod.TOKEN_ART_SCALE * 0.7), badge: at(c.position, 0, 20.5, 9),
      })),
    };
  }, fixture);
}

export interface WindowStats { match: number; ink: number; cream: number; total: number }

/** Decode a PNG screenshot in the page and count pixels near given colours inside each probe disc. */
export async function sampleDiscs(page: Page, png: Shot, discs: (Probe & { color?: number })[], inkColor: number, creamColor: number): Promise<WindowStats[]> {
  return page.evaluate(async ({ b64, discs }) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width; canvas.height = bmp.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0);
    const near = (r: number, g: number, b: number, c: number, tol: number) =>
      Math.abs(r - (c >> 16 & 255)) + Math.abs(g - (c >> 8 & 255)) + Math.abs(b - (c & 255)) <= tol;
    return discs.map(d => {
      const x0 = Math.max(0, Math.floor(d.x - d.r)), y0 = Math.max(0, Math.floor(d.y - d.r));
      const x1 = Math.min(bmp.width, Math.ceil(d.x + d.r)), y1 = Math.min(bmp.height, Math.ceil(d.y + d.r));
      const data = ctx.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
      const s = { match: 0, ink: 0, cream: 0, total: 0 };
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        if ((x + .5 - d.x) ** 2 + (y + .5 - d.y) ** 2 > d.r * d.r) continue;
        const i = ((y - y0) * data.width + (x - x0)) * 4, [r, g, b] = [data.data[i], data.data[i + 1], data.data[i + 2]];
        s.total++;
        if (d.color !== undefined && near(r, g, b, d.color, 24)) s.match++;
        if (near(r, g, b, d.inkColor, 90)) s.ink++;
        if (near(r, g, b, d.creamColor, 12)) s.cream++;
      }
      return s;
    });
  }, { b64: png.toString('base64'), discs: discs.map(d => ({ ...d, inkColor, creamColor })) });
}

/** Count pixels inside a disc that got markedly darker between two screenshots of the same viewport. */
export async function darkenedPixels(page: Page, before: Shot, after: Shot, disc: Probe): Promise<number> {
  return page.evaluate(async ({ a, b, disc }) => {
    const read = async (b64: string) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      const ctx = c.getContext('2d')!; ctx.drawImage(bmp, 0, 0);
      return ctx.getImageData(0, 0, bmp.width, bmp.height);
    };
    const [p, q] = await Promise.all([read(a), read(b)]);
    let n = 0;
    for (let y = Math.max(0, Math.floor(disc.y - disc.r)); y < Math.min(p.height, Math.ceil(disc.y + disc.r)); y++) {
      for (let x = Math.max(0, Math.floor(disc.x - disc.r)); x < Math.min(p.width, Math.ceil(disc.x + disc.r)); x++) {
        if ((x - disc.x) ** 2 + (y - disc.y) ** 2 > disc.r * disc.r) continue;
        const i = (y * p.width + x) * 4;
        if ((p.data[i] + p.data[i + 1] + p.data[i + 2]) - (q.data[i] + q.data[i + 1] + q.data[i + 2]) > 150) n++;
      }
    }
    return n;
  }, { a: before.toString('base64'), b: after.toString('base64'), disc });
}
