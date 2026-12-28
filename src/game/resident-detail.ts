import { cellAt, isWild, patchAt, terrainAt, type Board } from '../rules/board';
import { CRITTERS, heartsFor, type Critter } from '../rules/critters';
import { visibleVisitors, type GameState } from '../rules/game';
import { areNeighbours, hexEquals, hexKey, neighbours, withinRange, type Hex } from '../rules/hex';
import { legalPlacements, noPodFits, placePod } from '../rules/pods';
import { homeChoices } from '../rules/settling';
import { heartsText, mossToNextHeart } from './heart-reasons';
import { cellName } from './placement-fit';

export interface ResidentDetail {
  readonly name: string;
  readonly hearts: number;
  readonly reason: string;
  readonly advice: string;
  /** Cells that affect the score right now, each listed once. */
  readonly marks: readonly Hex[];
}

export function residentName(game: GameState, resident: Critter): string {
  return game.island.visitors.find(v => v.id === resident.id)?.name ?? CRITTERS[resident.kind].nickname;
}

const list = new Intl.ListFormat('en');
const sentence = (s: string) => s[0].toUpperCase() + s.slice(1) + '.';

/** The same cells drive the board marks and the explanation. The rules supply the actual score. */
function explain(game: GameState, resident: Critter, hearts: number) {
  const { board, residents, island } = game;
  const at = resident.hex;
  if (resident.kind === 'roly-poly') {
    const marks = patchAt(board, at);
    return { reason: marks.length === 1 ? 'This Moss hex stands alone.'
      : `${marks.length} connected Moss hexes give ${heartsText(hearts)}.`, marks };
  }
  const place = (h: Hex) => hexEquals(h, at) ? 'here' : `at ${cellName(island.shape, h)}`;
  const chimes = withinRange(at, 1).filter(h => cellAt(board, h)?.chime);
  if (resident.kind === 'tortoise') {
    const others = residents.filter(c => areNeighbours(c.hex, at));
    const losses = [...others.map(c => residentName(game, c)), ...chimes.map(h => {
      const neighbour = others.find(c => hexEquals(c.hex, h));
      return neighbour ? `the chime under ${residentName(game, neighbour)}` : `the chime ${place(h)}`;
    })];
    const marks = new Map([...others.map(c => c.hex), ...chimes].map(h => [hexKey(h), h]));
    const reason = !losses.length ? 'No neighbours or chimes nearby.' :
      sentence(`${list.format(losses)} ${losses.length === 1 ? 'costs 1 heart' : 'each cost 1 heart'}`);
    return { reason: reason + (losses.length > 3 ? ' Hearts stop at zero.' : ''), marks: [...marks.values()] };
  }
  const pond = resident.kind === 'axolotl';
  const marks = pond ? neighbours(at).filter(h => terrainAt(board, h) === 'pond') : chimes;
  const source = pond ? 'Pond' : 'wind chime';
  const reason = marks.length
    ? sentence(`${heartsText(hearts)} from the ${source}${marks.length > 1 ? 's' : ''} ${list.format(marks.map(place))}`)
    : `No ${source}s nearby.`;
  return { reason, marks };
}

/** Uses only what the player can see: the board, the offered pods and the shown visitors. */
function outlook(game: GameState, resident: Critter, hearts: number): string {
  const name = residentName(game, resident);
  if (game.phase === 'dawn') return 'Hearts are final at Dawn.';
  const tortoise = resident.kind === 'tortoise';
  if (!tortoise && hearts === 3) return 'All 3 hearts are safe.';
  if (tortoise && hearts === 0) return 'New neighbours and chimes can’t take any more hearts.';

  const { board, residents, drift, night, island } = game;
  const planted = game.history.length > 0;
  const offersFit = !(planted && night === island.shape.nights) && !noPodFits(board, drift.pods);
  const plantings = island.shape.nights - night + (planted ? 0 : 1);
  const anyPlacement = (check: (next: Board) => boolean) =>
    drift.pods.some(pod => legalPlacements(board, pod).some(p => check(placePod(board, p))));
  // Every pod covers at least two hexes, so a lone wild hex can never be filled.
  const fillable = (h: Hex) => isWild(board, h) && neighbours(h).some(n => isWild(board, n));
  const changes = (next: Board) => tortoise
    ? heartsFor(resident, next, residents) < hearts
    : heartsFor(resident, next, residents) > hearts;
  const region = resident.kind === 'roly-poly' ? patchAt(board, resident.hex) : [resident.hex];
  // The last planting must use the visible offers; before that, later pods are unknown.
  const canChange = offersFit && (plantings === 1 ? anyPlacement(changes) : region.some(h => neighbours(h).some(fillable)));

  if (!tortoise) {
    if (!canChange) return 'No more placements can change these hearts.';
    const needed = mossToNextHeart(region.length);
    const gain = resident.kind === 'roly-poly'
      ? `Connect ${needed} more Moss ${needed === 1 ? 'hex' : 'hexes'} to this patch`
      : resident.kind === 'axolotl' ? 'Add a Pond next door' : 'Add a wind chime ✦ next door';
    return `${gain} for another heart. ${name} can’t lose hearts from new placements.`;
  }

  const visitor = island.visitors[night - 1];
  const nearbyHome = (next: Board) => {
    const homes = homeChoices(next, residents, visitor.kind);
    return (island.settlement === 'choose' ? homes : homes.slice(0, 1)).some(s => areNeighbours(s.at, resident.hex));
  };
  const tonight = !planted && offersFit ? anyPlacement(nearbyHome) : nearbyHome(board);
  const shown = visibleVisitors(game).slice(1);
  const allShown = shown.length === island.shape.nights - night;
  const later = night < island.shape.nights && neighbours(resident.hex).some(h => {
    if (residents.some(c => hexEquals(c.hex, h))) return false;
    const terrain = terrainAt(board, h);
    if (terrain) return !allShown || shown.some(v => CRITTERS[v.kind].terrains.includes(terrain));
    return offersFit && fillable(h);
  });
  const neighbour = tonight ? visitor.name ?? CRITTERS[visitor.kind].nickname : 'a new visitor';
  const risks = [canChange && 'a wind chime ✦', (tonight || later) && neighbour].filter(Boolean).join(' or ');
  return risks ? sentence(`${risks} next door would cost ${name} a heart`) + ' New placements can’t earn hearts back.'
    : 'These hearts are safe for the rest of the game.';
}

export function residentDetail(game: GameState, resident: Critter): ResidentDetail {
  const hearts = heartsFor(resident, game.board, game.residents);
  const prior = game.history[0]?.board;
  const before = prior ? heartsFor(resident, prior, game.residents) : hearts;
  const undo = before !== hearts ? ` Undo would bring ${residentName(game, resident)} back to ${heartsText(before)}.` : '';
  return { name: residentName(game, resident), hearts, ...explain(game, resident, hearts), advice: outlook(game, resident, hearts) + undo };
}
