import { Chess, DEFAULT_POSITION } from 'chess.js';
import { createDataFrame, DataFrame, FieldType } from '@grafana/data';
import { LichessAnalysisEntry, LichessGame, LichessPlayer } from './types';

/** Centipawn value used for "mate in N" positions, so they fit on the same numeric scale. */
export const MATE_SCORE = 10000;

/** One row of the data frame: the position after one move (ply) of one game. */
export interface MoveRow {
  gameStart: number;
  gameId: string;
  ply: number;
  moveNumber: number;
  color: 'white' | 'black' | '';
  san: string;
  fen: string;
  /** Centipawns from White's point of view; mate is ±MATE_SCORE. null when Lichess has no evaluation. */
  eval: number | null;
  mate: number | null;
  /** Seconds left on the mover's clock after the move. */
  clock: number | null;
  /** Lichess' own label for the move (Inaccuracy / Mistake / Blunder), or '' if none. */
  judgment: string;
  /** True when the move was made by the user we are analysing. */
  isPlayerMove: boolean;
  playerColor: 'white' | 'black' | '';
  white: string;
  black: string;
  result: string;
  speed: string;
  opening: string;
}

/** The export is NDJSON: one JSON object per line. */
export function parseNdjson(text: string): LichessGame[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as LichessGame);
}

/**
 * Converts one analysis entry into a centipawn number from White's point of view.
 * `mate: 0` means the side that just moved has delivered checkmate, so its sign comes from the mover.
 */
export function evalToCentipawns(entry: LichessAnalysisEntry | undefined, moverIsWhite: boolean): number | null {
  if (!entry) {
    return null;
  }
  if (typeof entry.mate === 'number') {
    if (entry.mate === 0) {
      return moverIsWhite ? MATE_SCORE : -MATE_SCORE;
    }
    return entry.mate > 0 ? MATE_SCORE : -MATE_SCORE;
  }
  return typeof entry.eval === 'number' ? entry.eval : null;
}

function playerName(player: LichessPlayer): string {
  if (player.user) {
    return player.user.name;
  }
  return player.aiLevel ? `Stockfish level ${player.aiLevel}` : 'Anonymous';
}

function resultOf(game: LichessGame): string {
  if (game.winner === 'white') {
    return '1-0';
  }
  if (game.winner === 'black') {
    return '0-1';
  }
  return '1/2-1/2';
}

/**
 * Replays a game move by move with chess.js to get the FEN of every position.
 * Returns one row for the starting position (ply 0) plus one row per move.
 */
export function gameToRows(game: LichessGame, username: string): MoveRow[] {
  const me = username.toLowerCase();
  const playerColor = game.players.white.user?.id === me ? 'white' : game.players.black.user?.id === me ? 'black' : '';
  const shared = {
    gameStart: game.createdAt,
    gameId: game.id,
    playerColor,
    white: playerName(game.players.white),
    black: playerName(game.players.black),
    result: resultOf(game),
    speed: game.speed,
    opening: game.opening?.name ?? '',
  } as const;

  const chess = new Chess(game.initialFen ?? DEFAULT_POSITION);
  // Games set up from a position may start with Black to move.
  const blackStarts = chess.turn() === 'b';

  const rows: MoveRow[] = [
    {
      ...shared,
      ply: 0,
      moveNumber: 0,
      color: '',
      san: '',
      fen: chess.fen(),
      eval: null,
      mate: null,
      clock: game.clock ? game.clock.initial : null,
      judgment: '',
      isPlayerMove: false,
    },
  ];

  const sans = game.moves.trim().length > 0 ? game.moves.trim().split(/\s+/) : [];
  sans.forEach((san, i) => {
    const moverIsWhite = blackStarts ? i % 2 === 1 : i % 2 === 0;
    const color = moverIsWhite ? 'white' : 'black';
    chess.move(san); // throws on an illegal move, which would mean the export is corrupt
    const entry = game.analysis?.[i];
    const clockCs = game.clocks?.[i];
    rows.push({
      ...shared,
      ply: i + 1,
      moveNumber: Math.floor((i + (blackStarts ? 1 : 0)) / 2) + 1,
      color,
      san,
      fen: chess.fen(),
      eval: evalToCentipawns(entry, moverIsWhite),
      mate: typeof entry?.mate === 'number' ? entry.mate : null,
      clock: typeof clockCs === 'number' ? clockCs / 100 : null,
      judgment: entry?.judgment?.name ?? '',
      isPlayerMove: color === playerColor,
    });
  });
  return rows;
}

/** Puts all rows into one Grafana data frame (one column per MoveRow property). */
export function rowsToFrame(rows: MoveRow[], refId: string): DataFrame {
  const col = <K extends keyof MoveRow>(key: K) => rows.map((r) => r[key]);
  return createDataFrame({
    refId,
    name: 'Lichess moves',
    fields: [
      { name: 'gameStart', type: FieldType.time, values: col('gameStart') },
      { name: 'gameId', type: FieldType.string, values: col('gameId') },
      { name: 'ply', type: FieldType.number, values: col('ply') },
      { name: 'moveNumber', type: FieldType.number, values: col('moveNumber') },
      { name: 'color', type: FieldType.string, values: col('color') },
      { name: 'san', type: FieldType.string, values: col('san') },
      { name: 'fen', type: FieldType.string, values: col('fen') },
      { name: 'eval', type: FieldType.number, values: col('eval'), config: { unit: 'none', displayName: 'eval (cp)' } },
      { name: 'mate', type: FieldType.number, values: col('mate') },
      { name: 'clock', type: FieldType.number, values: col('clock'), config: { unit: 's' } },
      { name: 'judgment', type: FieldType.string, values: col('judgment') },
      { name: 'isPlayerMove', type: FieldType.boolean, values: col('isPlayerMove') },
      { name: 'playerColor', type: FieldType.string, values: col('playerColor') },
      { name: 'white', type: FieldType.string, values: col('white') },
      { name: 'black', type: FieldType.string, values: col('black') },
      { name: 'result', type: FieldType.string, values: col('result') },
      { name: 'speed', type: FieldType.string, values: col('speed') },
      { name: 'opening', type: FieldType.string, values: col('opening') },
    ],
  });
}
