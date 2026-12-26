import { Container, Graphics, GraphicsPath, Text } from 'pixi.js';
import type { CritterKind } from '../rules/critters';
import { ART_RADIUS, CRITTER_ART, type ArtShape } from './critter-art';
import { PALETTE } from './palette';

/** Board-local offset and scale of the art inside a hex: above the heart badge. */
export const TOKEN_ART_Y = -5;
export const TOKEN_ART_SCALE = 1.1;

function drawShape(g: Graphics, shape: ArtShape) {
  if (shape.type === 'circle') g.circle(shape.x, shape.y, shape.r);
  else if (shape.type === 'ellipse') g.ellipse(shape.x, shape.y, shape.rx, shape.ry);
  else g.path(new GraphicsPath(shape.d));
  const alpha = 'alpha' in shape ? shape.alpha ?? 1 : 1;
  if (shape.type === 'path' && shape.color !== undefined) {
    g.stroke({ color: shape.color, width: shape.line ?? 1.5, cap: 'round', join: 'round', alpha });
    return;
  }
  if (shape.fill !== undefined) g.fill({ color: shape.fill, alpha });
  if (shape.line) g.stroke({ color: PALETTE.ink, width: shape.line, join: 'round' });
}

/** The shared critter drawing as Pixi graphics, centred on (0, 0) in art units. */
export function critterArtGraphics(kind: CritterKind): Graphics {
  const art = CRITTER_ART[kind];
  const g = new Graphics().circle(0, 0, ART_RADIUS).fill(art.backing).stroke({ color: PALETTE.ink, width: 2 });
  for (const shape of art.shapes) drawShape(g, shape);
  return g;
}

/** The heart badge below a critter; kept separate so Nightfall can pop it. */
export function heartBadge(hearts: number) {
  const view = new Container();
  const paper = new Graphics().roundRect(-17, 12, 34, 17, 8).fill(PALETTE.cream).stroke({ color: PALETTE.ink, width: 1.5 });
  const score = new Text({ text: `♥ ${hearts}`, style: { fontFamily: 'Arial', fontSize: 12, fontWeight: 'bold', fill: PALETTE.ink } });
  score.anchor.set(0.5); score.position.set(0, 20.5);
  view.addChild(paper, score);
  return view;
}

/** One board token: critter art, plus the heart badge when hearts are known. */
export function critterToken(kind: CritterKind, hearts?: number) {
  const token = new Container();
  token.label = `critter:${kind}`;
  const art = critterArtGraphics(kind);
  art.position.set(0, TOKEN_ART_Y);
  art.scale.set(TOKEN_ART_SCALE);
  token.addChild(art);
  if (hearts !== undefined) token.addChild(heartBadge(hearts));
  return token;
}
