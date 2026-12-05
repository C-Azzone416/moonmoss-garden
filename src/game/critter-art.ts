import { CRITTERS, type CritterKind } from '../rules/critters';
import { PALETTE } from './palette';

/**
 * One paper-cut drawing per critter, as plain shape data in a 40×40 box centred on (0, 0).
 * The Pixi board token and the DOM SVG icon both render these same shapes, so the board
 * and the panels can never disagree about what a critter looks like.
 */
export type ArtShape =
  | { readonly type: 'circle'; readonly x: number; readonly y: number; readonly r: number; readonly fill?: number; readonly line?: number; readonly alpha?: number }
  | { readonly type: 'ellipse'; readonly x: number; readonly y: number; readonly rx: number; readonly ry: number; readonly fill?: number; readonly line?: number }
  /** Absolute M/L/Q/Z commands only, so both renderers parse it identically. `color` strokes an open path. */
  | { readonly type: 'path'; readonly d: string; readonly fill?: number; readonly line?: number; readonly color?: number; readonly alpha?: number };

export interface CritterArt {
  /** The round paper backing behind the critter. */
  readonly backing: number;
  readonly shapes: readonly ArtShape[];
}

/** Radius of the paper backing disc in art units. */
export const ART_RADIUS = 19;
const INK = PALETTE.ink;

export const CRITTER_ART: Readonly<Record<CritterKind, CritterArt>> = {
  // Pip, top-down: a banded oval shell, a little head, antennae and legs.
  'roly-poly': {
    backing: 0xf6e3b0,
    shapes: [
      { type: 'path', d: 'M-9 -3 L-13.5 -5.5 M-9.8 2 L-14.5 2 M-9 7 L-13.5 9.5 M9 -3 L13.5 -5.5 M9.8 2 L14.5 2 M9 7 L13.5 9.5', color: INK, line: 1.8 },
      { type: 'path', d: 'M-2.5 -11 Q-6 -17 -11 -15.5 M2.5 -11 Q6 -17 11 -15.5', color: INK, line: 1.8 },
      { type: 'ellipse', x: 0, y: 2, rx: 10, ry: 12, fill: 0x9c97c9, line: 1.8 },
      { type: 'path', d: 'M-9.1 -3 Q0 0.5 9.1 -3 M-10 2.5 Q0 6 10 2.5 M-8.7 8 Q0 11.5 8.7 8', color: INK, line: 1.4, alpha: 0.85 },
      { type: 'ellipse', x: 0, y: -9.5, rx: 6.5, ry: 4, fill: 0xc9c5ea, line: 1.6 },
      { type: 'circle', x: -2.4, y: -10, r: 1.2, fill: INK },
      { type: 'circle', x: 2.4, y: -10, r: 1.2, fill: INK },
    ],
  },
  // Nib, face on: a wide pink face with three feathery coral gills on each side.
  axolotl: {
    backing: 0xbfe0ef,
    shapes: [
      { type: 'path', d: 'M-9 -3 L-16 -11 M-11 1 L-18.5 -1 M-10 5 L-16.5 10 M9 -3 L16 -11 M11 1 L18.5 -1 M10 5 L16.5 10', color: INK, line: 5.6 },
      { type: 'path', d: 'M-9 -3 L-16 -11 M-11 1 L-18.5 -1 M-10 5 L-16.5 10 M9 -3 L16 -11 M11 1 L18.5 -1 M10 5 L16.5 10', color: PALETTE.coral, line: 3.2 },
      { type: 'ellipse', x: 0, y: 2, rx: 12, ry: 9.5, fill: 0xf7b9c8, line: 1.8 },
      { type: 'circle', x: -8, y: 5, r: 1.8, fill: PALETTE.coral, alpha: 0.55 },
      { type: 'circle', x: 8, y: 5, r: 1.8, fill: PALETTE.coral, alpha: 0.55 },
      { type: 'circle', x: -5.5, y: 0, r: 1.9, fill: INK },
      { type: 'circle', x: 5.5, y: 0, r: 1.9, fill: INK },
      { type: 'path', d: 'M-4 5.5 Q0 9 4 5.5', color: INK, line: 1.5 },
    ],
  },
  // Ringo, face on: a cream kid with curved horns, sideways ears, pink muzzle and a chin tuft.
  'goat-kid': {
    backing: 0xcfe6c4,
    shapes: [
      { type: 'path', d: 'M-5 -8 Q-8.5 -15 -4.5 -17.5 Q-3.5 -12.5 -1.5 -9 Z M5 -8 Q8.5 -15 4.5 -17.5 Q3.5 -12.5 1.5 -9 Z', fill: 0xd9bf8f, line: 1.5 },
      { type: 'path', d: 'M-7 -4 Q-15 -8 -18.5 -2.5 Q-13 1.5 -7 1 Z M7 -4 Q15 -8 18.5 -2.5 Q13 1.5 7 1 Z', fill: 0xf1e2c8, line: 1.6 },
      { type: 'path', d: 'M-2.6 10 L0 15 L2.6 10 Z', fill: 0xf1e2c8, line: 1.4 },
      { type: 'path', d: 'M-8 -7 Q0 -12.5 8 -7 Q10 3 5 10 Q0 13 -5 10 Q-10 3 -8 -7 Z', fill: 0xfbf3e4, line: 1.8 },
      { type: 'circle', x: -4, y: -2, r: 1.5, fill: INK },
      { type: 'circle', x: 4, y: -2, r: 1.5, fill: INK },
      { type: 'ellipse', x: 0, y: 6.3, rx: 4.3, ry: 3.1, fill: PALETTE.moonflower, line: 1.3 },
      { type: 'circle', x: -1.5, y: 6, r: 0.8, fill: INK },
      { type: 'circle', x: 1.5, y: 6, r: 0.8, fill: INK },
    ],
  },
  // Pebble, side on: a domed green shell with plates, stubby legs and a head peeking out.
  tortoise: {
    backing: 0xf8d9c6,
    shapes: [
      { type: 'path', d: 'M-10 5 L-10 11 Q-7.5 12.5 -5 11 L-5 5 Z M4 5 L4 11 Q6.5 12.5 9 11 L9 5 Z', fill: 0xb5cf8f, line: 1.5 },
      { type: 'path', d: 'M-14 3 L-18 5.5 L-14 6.5 Z', fill: 0xb5cf8f, line: 1.3 },
      { type: 'path', d: 'M8 1 Q11 -6.5 15 -5.5 Q18.8 -4.5 18.3 -0.5 Q17.5 3 13.5 3 L8 4 Z', fill: 0xb5cf8f, line: 1.6 },
      { type: 'circle', x: 15, y: -2.3, r: 1.2, fill: INK },
      { type: 'path', d: 'M-15 5 Q-14 -12.5 0 -12.5 Q13 -12.5 13.5 5 Z', fill: 0x7fb38a, line: 1.8 },
      { type: 'path', d: 'M-5 -0.5 L-3 -6.5 L3 -6.5 L5 -0.5 L3 4.5 L-3 4.5 Z', fill: 0xa8d1a3, line: 1.3 },
      { type: 'path', d: 'M-5 -0.5 L-12 -1.5 M5 -0.5 L11.5 -1.5 M-3 -6.5 L-6 -11.5 M3 -6.5 L6 -11.5', color: INK, line: 1.3, alpha: 0.8 },
      { type: 'path', d: 'M-16.5 5 L15 5 Q15 8 12 8 L-13.5 8 Q-16.5 8 -16.5 5 Z', fill: 0x5f9a6c, line: 1.5 },
    ],
  },
};

/** Accessible name used for every icon: nickname and species, e.g. "Pip the roly-poly". */
export function critterLabel(kind: CritterKind): string {
  return `${CRITTERS[kind].nickname} the ${CRITTERS[kind].name.toLowerCase()}`;
}

const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

function svgShape(shape: ArtShape): string {
  const stroke = shape.type === 'path' && shape.color !== undefined
    ? ` fill="none" stroke="${hex(shape.color)}" stroke-width="${shape.line ?? 1.5}" stroke-linecap="round" stroke-linejoin="round"`
    : ` fill="${shape.fill === undefined ? 'none' : hex(shape.fill)}"${shape.line ? ` stroke="${hex(INK)}" stroke-width="${shape.line}" stroke-linejoin="round"` : ''}`;
  const alpha = 'alpha' in shape && shape.alpha !== undefined ? ` opacity="${shape.alpha}"` : '';
  if (shape.type === 'circle') return `<circle cx="${shape.x}" cy="${shape.y}" r="${shape.r}"${stroke}${alpha}/>`;
  if (shape.type === 'ellipse') return `<ellipse cx="${shape.x}" cy="${shape.y}" rx="${shape.rx}" ry="${shape.ry}"${stroke}/>`;
  return `<path d="${shape.d}"${stroke}${alpha}/>`;
}

/** Decorative SVG markup for one critter; the wrapping element carries the accessible name. */
export function critterSvg(kind: CritterKind): string {
  const art = CRITTER_ART[kind];
  const backing = `<circle cx="0" cy="0" r="${ART_RADIUS}" fill="${hex(art.backing)}" stroke="${hex(INK)}" stroke-width="1.8"/>`;
  return `<svg viewBox="-21 -21 42 42" aria-hidden="true" focusable="false">${backing}${art.shapes.map(svgShape).join('')}</svg>`;
}

/** A DOM icon with an accessible name and a tooltip, or hidden art when text beside it names the critter. */
export function createCritterIcon(kind: CritterKind, decorative = false): HTMLElement {
  const icon = document.createElement('span');
  icon.className = `critter-icon critter-${kind}`;
  if (decorative) icon.setAttribute('aria-hidden', 'true');
  else {
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', critterLabel(kind));
    icon.title = critterLabel(kind);
  }
  icon.innerHTML = critterSvg(kind);
  return icon;
}
