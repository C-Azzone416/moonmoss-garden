import { hexCenter, hexCorners } from './geometry';
import { podFootprint, type Direction, type Pod } from '../rules/pods';

/**
 * Standalone tray mini-art for pods. Pure and DOM-free: it returns an SVG string
 * (decorative, aria-hidden) plus a model and accessible wording for the host.
 * The shape is the real podFootprint at the origin, so a bent pod bends exactly
 * as it will on the board. Pair pods work too, but hosts may keep their legacy
 * `.pod-pair` markup and only call this for trihex pods.
 */
export type PodShape = 'pair' | 'straight' | 'bent';
export type PodArtSize = 'desktop' | 'compact';

/** Hex circumradius: desktop gives the legacy 32x36 tile, compact the 20x23 one. */
export const POD_ART_HEX_SIZE: Record<PodArtSize, number> = { desktop: 18, compact: 11.5 };
export const POD_ART_CHIME_MARK = '✦';

export function podShape(pod: Pod): PodShape {
  return !pod.extension ? 'pair' : pod.extension.turn === 0 ? 'straight' : 'bent';
}

export interface PodArtCell {
  readonly terrain: string;
  readonly chime: boolean;
  /** Centre in SVG user units, already rotated and recentred on the pod. */
  readonly x: number;
  readonly y: number;
}
export interface PodArtModel {
  readonly shape: PodShape;
  readonly size: number;
  readonly direction: Direction;
  readonly cells: readonly PodArtCell[];
  /** Square side. Constant across all 6 rotations, so rotating never reflows the card. */
  readonly extent: number;
  /** Union of cell hexes (extent-square, origin top-left) is always inside [0, extent]. */
  readonly viewBox: string;
}

/** Cells from podFootprint at the origin, rotated by `direction`, centred in a rotation-proof square. */
export function podArtModel(pod: Pod, direction: Direction = 0, size: PodArtSize = 'desktop'): PodArtModel {
  const footprint = podFootprint({ pod, anchor: { q: 0, r: 0 }, direction });
  if (!footprint) throw new Error('Malformed pod for card art');
  const s = POD_ART_HEX_SIZE[size];
  const centres = footprint.map(f => hexCenter(f.hex, s));
  const mx = centres.reduce((a, c) => a + c.x, 0) / centres.length;
  const my = centres.reduce((a, c) => a + c.y, 0) / centres.length;
  // Distances between cells never change under rotation, so the farthest corner from the
  // centroid is the same for every direction; a square of 2R always holds the pod.
  const corners = hexCorners(s);
  let radius = 0;
  for (const c of centres) for (let i = 0; i < corners.length; i += 2) {
    radius = Math.max(radius, Math.hypot(c.x - mx + corners[i], c.y - my + corners[i + 1]));
  }
  const extent = Math.ceil(radius * 2 * 100) / 100 + 2; // +2 for stroke room
  const half = extent / 2;
  return {
    shape: podShape(pod), size: s, direction, extent,
    viewBox: `0 0 ${extent} ${extent}`,
    cells: footprint.map((f, i) => ({
      terrain: f.cell.terrain, chime: f.cell.chime,
      x: round(centres[i].x - mx + half), y: round(centres[i].y - my + half),
    })),
  };
}
const round = (n: number) => Math.round(n * 100) / 100;

const SAFE = /^[a-z][a-z-]*$/;

export interface PodArtOptions {
  direction?: Direction;
  size?: PodArtSize;
  /** Pass drift-tray's TERRAIN_MARKS (avoids an import cycle). Missing marks are skipped. */
  marks?: Readonly<Record<string, string>>;
}

/**
 * Decorative SVG (aria-hidden) for a pod card. Classes: `pod-art` + shape/size,
 * `pod-art-cell <terrain>` (+ `has-chime`), `pod-art-spine` (visible shape cue),
 * `pod-art-mark`, `pod-art-chime`. Style with pod-card-art.css.
 */
export function podCardArtSvg(pod: Pod, options: PodArtOptions = {}): string {
  const { direction = 0, size = 'desktop', marks = {} } = options;
  const m = podArtModel(pod, direction, size);
  const outline = hexCorners(m.size).reduce<string[]>((p, v, i, a) => (i % 2 ? p : [...p, `${v.toFixed(2)},${a[i + 1].toFixed(2)}`]), []).join(' ');
  const scale = m.size / 18;
  const cells = m.cells.map(c => {
    const terrain = SAFE.test(c.terrain) ? c.terrain : 'stone';
    const mark = marks[c.terrain];
    // Legacy marks live in a 32x36 box centred on (16, 18).
    return `<g class="pod-art-cell ${terrain}${c.chime ? ' has-chime' : ''}" transform="translate(${c.x} ${c.y})">` +
      `<polygon points="${outline}"/>` +
      (mark ? `<path class="pod-art-mark" transform="scale(${scale}) translate(-16 -18)" d="${mark.replace(/"/g, '')}"/>` : '') +
      (c.chime ? `<text class="pod-art-chime" x="${round(m.size * 0.5)}" y="${round(-m.size * 0.3)}" font-size="${round(m.size * 0.8)}" text-anchor="middle">${POD_ART_CHIME_MARK}</text>` : '') +
      `</g>`;
  }).join('');
  // Spine through the cell centres: straight reads as a line, bent as an elbow, pair as a short bar.
  const spine = `<polyline class="pod-art-spine" points="${m.cells.map(c => `${c.x},${c.y}`).join(' ')}"/>`;
  return `<svg class="pod-art ${m.shape} ${size}" viewBox="${m.viewBox}" width="${m.extent}" height="${m.extent}" aria-hidden="true" focusable="false" data-shape="${m.shape}">${cells}${spine}</svg>`;
}

const SHAPE_WORDS: Record<PodShape, string> = {
  pair: 'a pair of tiles',
  straight: 'three tiles in a straight line',
  bent: 'three tiles in a bent line',
};
/** Accessible shape wording, e.g. for aria-label/status text ("tile" wording for trios). */
export const podShapeLabel = (pod: Pod): string => SHAPE_WORDS[podShape(pod)];

/** Terrain + chime wording in pod order, e.g. "moss, pond with wind chime and stone". */
export function podTerrainLabel(pod: Pod): string {
  const parts = [...pod.halves, ...(pod.extension ? [pod.extension.cell] : [])]
    .map(c => `${c.terrain}${c.chime ? ' with wind chime' : ''}`);
  return parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** "moss and pond, a pair of tiles" / "moss, pond and stone, three tiles in a straight line". */
export const podArtLabel = (pod: Pod): string => `${podTerrainLabel(pod)}, ${podShapeLabel(pod)}`;
