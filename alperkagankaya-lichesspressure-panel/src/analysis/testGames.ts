import { readFileSync } from 'fs';
import { join } from 'path';
import { Game, Position } from '../data/games';

const MATE = 10000;

/**
 * Builds games straight from a Lichess NDJSON export (same rules as the data source's parser,
 * without replaying FENs, which the analysis does not need). Test helper only.
 */
export function gamesFromNdjson(text: string, username: string): Game[] {
  return text
    .split('\n')
    .filter((l) => l.trim())
    .map((line) => {
      const g = JSON.parse(line);
      const me = username.toLowerCase();
      const playerColor = g.players.white.user?.id === me ? 'white' : g.players.black.user?.id === me ? 'black' : '';
      const sans: string[] = g.moves.split(' ');
      const positions: Position[] = [
        {
          ply: 0,
          moveNumber: 0,
          color: '',
          san: '',
          fen: '',
          eval: null,
          mate: null,
          clock: g.clock.initial,
          judgment: '',
          isPlayerMove: false,
        },
      ];
      sans.forEach((san, i) => {
        const color = i % 2 === 0 ? 'white' : 'black';
        const a = g.analysis?.[i] ?? {};
        const mateEval =
          a.mate === undefined
            ? undefined
            : a.mate === 0
              ? color === 'white'
                ? MATE
                : -MATE
              : Math.sign(a.mate) * MATE;
        positions.push({
          ply: i + 1,
          moveNumber: Math.floor(i / 2) + 1,
          color,
          san,
          fen: '',
          eval: mateEval ?? a.eval ?? null,
          mate: a.mate ?? null,
          clock: g.clocks?.[i] !== undefined ? g.clocks[i] / 100 : null,
          judgment: a.judgment?.name ?? '',
          isPlayerMove: color === playerColor,
        });
      });
      return {
        id: g.id,
        start: g.createdAt,
        white: g.players.white.user?.name ?? 'White',
        black: g.players.black.user?.name ?? 'Black',
        result: '',
        speed: g.speed,
        opening: '',
        playerColor,
        positions,
      };
    });
}

export function realGames(): Game[] {
  const text = readFileSync(join(__dirname, '../../tests/fixtures/ericrosen-blitz-3games.ndjson'), 'utf8');
  return gamesFromNdjson(text, 'EricRosen');
}

/**
 * A synthetic game where the analysed player (White, 100 s clock) makes one move per entry,
 * thinking with `clock` seconds left (the first move always has the full 100 s); `error: true` makes that move lose 25 points of winning chances.
 * Black's replies always bring the evaluation back to 0.
 */
export function syntheticGame(id: string, moves: Array<{ clock: number; error: boolean }>): Game {
  if (moves[0]?.clock !== 100) {
    throw new Error('The first move is always made with the full 100 s clock');
  }
  const positions: Position[] = [
    {
      ply: 0,
      moveNumber: 0,
      color: '',
      san: '',
      fen: '',
      eval: null,
      mate: null,
      clock: 100,
      judgment: '',
      isPlayerMove: false,
    },
  ];
  moves.forEach((m, i) => {
    const nextClock = moves[i + 1]?.clock ?? m.clock;
    const base = { moveNumber: i + 1, san: 'x', fen: '', mate: null, judgment: '' };
    positions.push({
      ...base,
      ply: 2 * i + 1,
      color: 'white',
      eval: m.error ? -300 : 0,
      clock: nextClock,
      isPlayerMove: true,
    });
    positions.push({ ...base, ply: 2 * i + 2, color: 'black', eval: 0, clock: 100, isPlayerMove: false });
  });
  return {
    id,
    start: 0,
    white: 'Hero',
    black: 'Villain',
    result: '',
    speed: 'blitz',
    opening: '',
    playerColor: 'white',
    positions,
  };
}
