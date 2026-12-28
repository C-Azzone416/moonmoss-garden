import { cellAt, isWild, patchAt, terrainAt, type Board } from '../rules/board';
import { CRITTERS, heartsFor, type Critter } from '../rules/critters';
import { visibleVisitors, type GameState } from '../rules/game';
import { areNeighbours, hexEquals, hexKey, neighbours, withinRange, type Hex } from '../rules/hex';
import { legalPlacements, noPodFits, placePod } from '../rules/pods';
import { homeChoices } from '../rules/settling';
import { heartsText } from './heart-reasons';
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

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (items: readonly string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join('; ')} and ${items.at(-1)}`;

function explain(game: GameState, resident: Critter, hearts: number): { reason: string; marks: Hex[] } {
  const { board, residents, island } = game;
  const at = resident.hex, name = residentName(game, resident);
  const place = (h: Hex) => hexEquals(h, at) ? 'here' : cellName(island.shape, h);
  const chimes = withinRange(at, 1).filter(h => cellAt(board, h)?.chime);
  const total = `${heartsText(hearts)}${hearts === 3 ? ', the most possible' : ''}.`;
  if (resident.kind === 'roly-poly') {
    const marks = patchAt(board, at);
    return { reason: `${name}'s connected moss patch is ${count(marks.length, 'tile')}: ${total}`, marks };
  }
  if (resident.kind === 'tortoise') {
    const others = residents.filter(c => c.id !== resident.id && areNeighbours(c.hex, at));
    const shared = others.filter(c => cellAt(board, c.hex)?.chime);
    const losses = [
      others.length ? `Neighbours: ${others.map(c => residentName(game, c)).join(', ')} (−${others.length}).` : '',
      chimes.length ? `Wind chimes: ${list(chimes.map(place))} (−${chimes.length}).` : '',
      ...shared.map(c => `${residentName(game, c)} is on a chime tile, so that tile costs 2.`),
      others.length + chimes.length > 3 ? 'Hearts stop at 0.' : '',
    ].filter(Boolean);
    const marks = new Map([...others.map(c => c.hex), ...chimes].map(h => [hexKey(h), h]));
    return { reason: [`${name} starts at 3.`, ...(losses.length ? losses : ['No neighbours or wind chimes.']), `Now ${heartsText(hearts)}.`].join(' '), marks: [...marks.values()] };
  }
  const pond = resident.kind === 'axolotl';
  const marks = pond ? neighbours(at).filter(h => terrainAt(board, h) === 'pond') : chimes;
  const found = count(marks.length, pond ? 'Pond tile' : 'wind chime');
  const where = marks.length ? ` (${list(marks.map(place))})` : '';
  return { reason: `${found} ${pond ? 'next to' : 'on or next to'} ${name}${where}: ${total}`, marks };
}

/** Uses only what the player can see: the board, the offered pods and the shown visitors. */
function outlook(game: GameState, resident: Critter, hearts: number): string {
  const name = residentName(game, resident);
  if (game.phase === 'dawn') return `It is Dawn, so ${name}'s hearts are final.`;
  const tortoise = resident.kind === 'tortoise';
  if (!tortoise && hearts === 3) return `${name} is at the maximum. New planting can't take hearts away.`;
  if (tortoise && hearts === 0) return `${name} is at the minimum. Lost hearts never come back.`;

  const { board, residents, drift, night, island } = game;
  const planted = game.history.length > 0;
  const offersFit = !(planted && night === island.shape.nights) && !noPodFits(board, drift.pods);
  const plantings = island.shape.nights - night + (planted ? 0 : 1);
  const offered = () => drift.pods.flatMap(pod => legalPlacements(board, pod)).map(p => placePod(board, p));
  // Every pod covers at least two hexes, so a lone wild hex can never be filled.
  const fillable = (h: Hex) => isWild(board, h) && neighbours(h).some(n => isWild(board, n));
  const changes = (next: Board) => tortoise
    ? heartsFor(resident, next, residents) < hearts
    : heartsFor(resident, next, residents) > hearts;
  const region = resident.kind === 'roly-poly' ? patchAt(board, resident.hex) : [resident.hex];
  // The last planting must use the visible offers; before that, later pods are unknown.
  const canChange = offersFit && (plantings === 1 ? offered().some(changes) : region.some(h => neighbours(h).some(fillable)));

  if (!tortoise) {
    if (!canChange) return `No planting can raise ${name} from here. New planting can't lower it either.`;
    const need = resident.kind === 'roly-poly'
      ? `joining ${count(2 * (hearts + 1) - region.length, 'more moss tile')} to this patch`
      : resident.kind === 'axolotl' ? 'another Pond tile next to it' : 'another wind chime ✦ next to it';
    return `If a pod allows, ${need} would add a heart. New planting can't lower it.`;
  }

  const visitor = island.visitors[night - 1];
  const tonight = (!planted && offersFit ? offered() : [board]).some(next => {
    const homes = homeChoices(next, residents, visitor.kind);
    return (island.settlement === 'choose' ? homes : homes.slice(0, 1)).some(s => areNeighbours(s.at, resident.hex));
  });
  const shown = visibleVisitors(game).slice(1);
  const allShown = shown.length === island.shape.nights - night;
  const later = night < island.shape.nights && neighbours(resident.hex).some(h => {
    if (residents.some(c => hexEquals(c.hex, h))) return false;
    const terrain = terrainAt(board, h);
    if (terrain) return !allShown || shown.some(v => CRITTERS[v.kind].terrains.includes(terrain));
    return offersFit && fillable(h);
  });
  const risks = [
    canChange ? 'a new wind chime ✦ next to it' : '',
    tonight ? `${visitor.name ?? CRITTERS[visitor.kind].nickname} settling next to it tonight` : '',
    later ? 'a later visitor settling next to it' : '',
  ].filter(Boolean);
  const loss = risks.length ? `${name} could still lose hearts from ${list(risks)}.` : `Nothing left can lower ${name}'s hearts.`;
  return `${loss} Lost hearts never come back.`;
}

export function residentDetail(game: GameState, resident: Critter): ResidentDetail {
  const hearts = heartsFor(resident, game.board, game.residents);
  return { name: residentName(game, resident), hearts, ...explain(game, resident, hearts), advice: outlook(game, resident, hearts) };
}
