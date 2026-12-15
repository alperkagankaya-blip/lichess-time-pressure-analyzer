import { DataFrame, Field } from '@grafana/data';

/** One position of a game: the board after `ply` half-moves (ply 0 = start position). */
export interface Position {
  ply: number;
  moveNumber: number;
  color: 'white' | 'black' | '';
  san: string;
  fen: string;
  /** Centipawns from White's point of view (mate = ±10000), null if unknown. */
  eval: number | null;
  mate: number | null;
  /** Seconds left on the mover's clock after the move. */
  clock: number | null;
  /** Lichess' label: Inaccuracy / Mistake / Blunder, or ''. */
  judgment: string;
  isPlayerMove: boolean;
}

export interface Game {
  id: string;
  start: number;
  white: string;
  black: string;
  result: string;
  speed: string;
  opening: string;
  playerColor: 'white' | 'black' | '';
  positions: Position[];
}

function valueAt<T>(field: Field | undefined, i: number, fallback: T): T {
  const v = field?.values[i];
  return v === undefined || v === null ? fallback : (v as T);
}

function nullableNumber(field: Field | undefined, i: number): number | null {
  const v = field?.values[i];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * Turns the rows sent by the Lichess data source (one row per move) back into games.
 * Frames without the needed columns (e.g. from another data source) are ignored.
 */
export function framesToGames(series: DataFrame[]): Game[] {
  const games = new Map<string, Game>();

  for (const frame of series) {
    const f = (name: string) => frame.fields.find((field) => field.name === name);
    const gameId = f('gameId');
    const fen = f('fen');
    const ply = f('ply');
    if (!gameId || !fen || !ply) {
      continue;
    }

    for (let i = 0; i < frame.length; i++) {
      const id = String(gameId.values[i]);
      let game = games.get(id);
      if (!game) {
        game = {
          id,
          start: valueAt(f('gameStart'), i, 0),
          white: valueAt(f('white'), i, 'White'),
          black: valueAt(f('black'), i, 'Black'),
          result: valueAt(f('result'), i, ''),
          speed: valueAt(f('speed'), i, ''),
          opening: valueAt(f('opening'), i, ''),
          playerColor: valueAt(f('playerColor'), i, ''),
          positions: [],
        };
        games.set(id, game);
      }
      game.positions.push({
        ply: valueAt(ply, i, 0),
        moveNumber: valueAt(f('moveNumber'), i, 0),
        color: valueAt(f('color'), i, ''),
        san: valueAt(f('san'), i, ''),
        fen: valueAt(fen, i, ''),
        eval: nullableNumber(f('eval'), i),
        mate: nullableNumber(f('mate'), i),
        clock: nullableNumber(f('clock'), i),
        judgment: valueAt(f('judgment'), i, ''),
        isPlayerMove: valueAt(f('isPlayerMove'), i, false),
      });
    }
  }

  const result = Array.from(games.values());
  result.forEach((g) => g.positions.sort((a, b) => a.ply - b.ply));
  return result;
}

/** Short label for the game picker, e.g. "EricRosen – fairwelI · 1-0 · Caro-Kann Defense". */
export function gameLabel(game: Game): string {
  const parts = [`${game.white} – ${game.black}`, game.result];
  if (game.opening) {
    parts.push(game.opening);
  }
  return parts.join(' · ');
}
