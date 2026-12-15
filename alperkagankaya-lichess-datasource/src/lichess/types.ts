// Shape of one game in the Lichess export (GET /api/games/user/{username}, NDJSON).
// Only the fields this plugin uses are listed.

export interface LichessPlayer {
  user?: { name: string; id: string };
  /** Set instead of `user` when the opponent is the Lichess computer. */
  aiLevel?: number;
  rating?: number;
}

/**
 * Engine evaluation of the position AFTER a move, from White's point of view.
 * Either `eval` (centipawns) or `mate` (moves to mate, positive = White mates) is set.
 */
export interface LichessAnalysisEntry {
  eval?: number;
  mate?: number;
  judgment?: { name: 'Inaccuracy' | 'Mistake' | 'Blunder'; comment: string };
}

export interface LichessGame {
  id: string;
  speed: string;
  createdAt: number;
  status: string;
  winner?: 'white' | 'black';
  initialFen?: string;
  players: { white: LichessPlayer; black: LichessPlayer };
  opening?: { eco: string; name: string };
  /** Moves in SAN, separated by spaces: "e4 e5 Nf3 ...". */
  moves: string;
  /** One entry per move (ply). Only present for analysed games. */
  analysis?: LichessAnalysisEntry[];
  /** Remaining clock of the player who just moved, in centiseconds. One entry per ply. */
  clocks?: number[];
  clock?: { initial: number; increment: number };
}
