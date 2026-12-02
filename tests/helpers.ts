import { type Board, type Hex, type IslandShape, type Terrain, createBoard, plant, readHexMap, subtractHex } from '../src/rules';

const LETTERS: Record<string, Terrain> = { m: 'moss', p: 'pond', f: 'moonflower', s: 'stone' };

/**
 * Builds a board from a drawing (see readHexMap). `M` is the mooring stone, `.` a wild hex,
 * and m / p / f / s are hexes planted with moss / pond / moonflower / stone. A capital letter
 * (other than M) adds a wind chime. The mooring stone ends up at (0, 0).
 */
export function boardFromMap(map: string): Board {
  const found = readHexMap(map);
  const mooring = found.find((f) => f.char === 'M');
  if (!mooring) throw new Error('test map needs an M');
  const at = (h: Hex) => subtractHex(h, mooring.hex);
  const island: IslandShape = {
    id: 'test',
    name: 'Test island',
    hexes: found.map((f) => at(f.hex)),
    mooring: { q: 0, r: 0 },
    nights: 9,
    stars: [10, 20, 30],
  };
  let board = createBoard(island);
  for (const f of found) {
    const terrain = LETTERS[f.char.toLowerCase()];
    if (f.char === 'M' || f.char === '.') continue;
    if (!terrain) throw new Error(`test map: unknown "${f.char}"`);
    board = plant(board, at(f.hex), { terrain, chime: f.char !== f.char.toLowerCase() });
  }
  return board;
}
