import { Chess } from 'chess.js';
import { DataFrame, FieldType, toDataFrame } from '@grafana/data';

interface TestGame {
  id: string;
  sans: string[];
  evals: Array<number | null>;
  clocks: number[];
  judgments?: Record<number, string>;
  playerColor: 'white' | 'black';
  white?: string;
  black?: string;
}

/**
 * Builds a data frame in the same shape the Lichess data source returns (one row per ply),
 * replaying the moves with chess.js to get real FENs.
 */
export function makeLichessFrame(games: TestGame[]): DataFrame {
  const cols: Record<string, unknown[]> = {};
  const push = (row: Record<string, unknown>) => Object.entries(row).forEach(([k, v]) => (cols[k] ??= []).push(v));

  for (const g of games) {
    const chess = new Chess();
    const shared = {
      gameId: g.id,
      playerColor: g.playerColor,
      white: g.white ?? 'Hero',
      black: g.black ?? 'Villain',
      result: '1-0',
      speed: 'blitz',
      opening: "King's Pawn Game",
      gameStart: 0,
    };
    push({
      ...shared,
      ply: 0,
      moveNumber: 0,
      color: '',
      san: '',
      fen: chess.fen(),
      eval: null,
      mate: null,
      clock: 180,
      judgment: '',
      isPlayerMove: false,
    });
    g.sans.forEach((san, i) => {
      chess.move(san);
      const color = i % 2 === 0 ? 'white' : 'black';
      push({
        ...shared,
        ply: i + 1,
        moveNumber: Math.floor(i / 2) + 1,
        color,
        san,
        fen: chess.fen(),
        eval: g.evals[i],
        mate: null,
        clock: g.clocks[i],
        judgment: g.judgments?.[i + 1] ?? '',
        isPlayerMove: color === g.playerColor,
      });
    });
  }

  const types: Record<string, FieldType> = { gameStart: FieldType.time, isPlayerMove: FieldType.boolean };
  const numeric = ['ply', 'moveNumber', 'eval', 'mate', 'clock'];
  return toDataFrame({
    fields: Object.entries(cols).map(([name, values]) => ({
      name,
      values,
      type: types[name] ?? (numeric.includes(name) ? FieldType.number : FieldType.string),
    })),
  });
}

/** 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6?? 4.Qxf7# – Black blunders on ply 6 with 15 s left. */
export const scholarsMate: TestGame = {
  id: 'game-1',
  sans: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'],
  evals: [30, 25, 20, 30, 10, 10000, 10000],
  clocks: [180, 180, 175, 172, 170, 15, 165],
  judgments: { 6: 'Blunder' },
  playerColor: 'white',
};

export const shortGame: TestGame = {
  id: 'game-2',
  sans: ['d4', 'd5'],
  evals: [20, 25],
  clocks: [60, 60],
  playerColor: 'black',
  white: 'Someone',
  black: 'Hero',
};

/** Same moves, but the analysed player is Black and blunders 3…Nf6 with only 10 s of 180 s left. */
export const scholarsMateBlack: TestGame = {
  ...scholarsMate,
  id: 'game-3',
  clocks: [180, 170, 175, 10, 170, 8, 165],
  judgments: {},
  playerColor: 'black',
};
