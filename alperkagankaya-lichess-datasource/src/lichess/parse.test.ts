import { readFileSync } from 'fs';
import { join } from 'path';
import { DEFAULT_POSITION } from 'chess.js';
import { evalToCentipawns, gameToRows, MATE_SCORE, parseNdjson, rowsToFrame } from './parse';
import { scholarsMate } from '../__fixtures__/scholarsMate';

describe('parseNdjson', () => {
  it('reads one game per line and ignores blank lines', () => {
    const text = `${JSON.stringify(scholarsMate)}\n\n${JSON.stringify({ ...scholarsMate, id: 'test0002' })}\n`;
    expect(parseNdjson(text).map((g) => g.id)).toEqual(['test0001', 'test0002']);
  });

  it('returns no games for an empty response', () => {
    expect(parseNdjson('')).toEqual([]);
  });
});

describe('evalToCentipawns', () => {
  it('keeps normal evaluations as they are', () => {
    expect(evalToCentipawns({ eval: 42 }, true)).toBe(42);
  });

  it('maps mate to ±MATE_SCORE from White’s point of view', () => {
    expect(evalToCentipawns({ mate: 3 }, false)).toBe(MATE_SCORE);
    expect(evalToCentipawns({ mate: -2 }, true)).toBe(-MATE_SCORE);
  });

  it('gives "mate 0" (checkmate on the board) to the side that just moved', () => {
    expect(evalToCentipawns({ mate: 0 }, true)).toBe(MATE_SCORE);
    expect(evalToCentipawns({ mate: 0 }, false)).toBe(-MATE_SCORE);
  });

  it('returns null when there is no evaluation', () => {
    expect(evalToCentipawns(undefined, true)).toBeNull();
  });
});

describe('gameToRows (Scholar’s mate)', () => {
  const rows = gameToRows(scholarsMate, 'HERO'); // username match is case-insensitive

  it('has the start position plus one row per move', () => {
    expect(rows).toHaveLength(8);
    expect(rows[0]).toMatchObject({ ply: 0, fen: DEFAULT_POSITION, clock: 180, eval: null, isPlayerMove: false });
  });

  it('numbers moves and colours correctly', () => {
    expect(rows.map((r) => r.moveNumber)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
    expect(rows.slice(1).map((r) => r.color)).toEqual(['white', 'black', 'white', 'black', 'white', 'black', 'white']);
  });

  it('marks the analysed user’s moves', () => {
    expect(rows.every((r) => r.playerColor === 'white')).toBe(true);
    expect(rows.filter((r) => r.isPlayerMove).map((r) => r.san)).toEqual(['e4', 'Bc4', 'Qh5', 'Qxf7#']);
  });

  it('captures the blunder with eval, judgment and clock', () => {
    expect(rows[6]).toMatchObject({
      san: 'Nf6',
      color: 'black',
      eval: MATE_SCORE,
      mate: 1,
      judgment: 'Blunder',
      clock: 15,
    });
  });

  it('replays the moves to get the final FEN', () => {
    expect(rows[7].fen).toBe('r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4');
    expect(rows[7].eval).toBe(MATE_SCORE);
    expect(rows[7].result).toBe('1-0');
  });
});

describe('real Lichess export', () => {
  const text = readFileSync(join(__dirname, '../__fixtures__/ericrosen-blitz-3games.ndjson'), 'utf8');
  const games = parseNdjson(text);
  const rows = games.flatMap((g) => gameToRows(g, 'EricRosen'));

  it('replays every game without errors', () => {
    expect(games).toHaveLength(3);
    const expectedRows = games.reduce((sum, g) => sum + g.moves.split(' ').length + 1, 0);
    expect(rows).toHaveLength(expectedRows);
  });

  it('finds the player in every game and gives every move a clock and an evaluation', () => {
    expect(rows.every((r) => r.playerColor !== '')).toBe(true);
    const moves = rows.filter((r) => r.ply > 0);
    // 5+0 blitz: clocks start at ~300 s (Lichess reports 300.03) and only go down.
    expect(moves.every((r) => r.clock !== null && r.clock >= 0 && r.clock < 301)).toBe(true);
    expect(moves[0].clock).toBeCloseTo(300, 0);
    expect(moves.every((r) => r.eval !== null)).toBe(true);
  });
});

describe('rowsToFrame', () => {
  it('creates one column per property and one row per move', () => {
    const frame = rowsToFrame(gameToRows(scholarsMate, 'hero'), 'A');
    expect(frame.refId).toBe('A');
    expect(frame.length).toBe(8);
    expect(frame.fields.map((f) => f.name)).toEqual(
      expect.arrayContaining(['gameId', 'ply', 'fen', 'eval', 'clock', 'isPlayerMove'])
    );
  });
});
