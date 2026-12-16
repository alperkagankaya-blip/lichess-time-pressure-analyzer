import { Chess } from 'chess.js';
import { Game } from '../data/games';
import { classifyGame, isError, Thresholds } from '../analysis/blunders';

/**
 * One input of the model. `unit` is the change used to report the effect in plain words,
 * e.g. the odds ratio for "10% less of the starting clock".
 */
export interface FeatureDef {
  key: FeatureKey;
  label: string;
  unit: number;
  unitLabel: string;
  /** How the model compares moves when this factor is held equal, e.g. "at the same stage of the game". */
  heldEqual: string;
  description: string;
}

export type FeatureKey = 'clockShare' | 'moveNumber' | 'oneSided' | 'mobility';

export const FEATURES: FeatureDef[] = [
  {
    key: 'clockShare',
    label: 'Less time — like-for-like',
    unit: -0.1,
    unitLabel: '10% less of the starting clock',
    heldEqual: 'with the same time left',
    description: 'Time left before the move, as a share of the starting time',
  },
  {
    key: 'moveNumber',
    label: 'Later in the game',
    unit: 10,
    unitLabel: '10 moves later',
    heldEqual: 'at the same stage of the game',
    description: 'Move number (game phase)',
  },
  {
    key: 'oneSided',
    label: 'One side clearly ahead',
    unit: 10,
    unitLabel: '10 points further from 50–50',
    heldEqual: 'in games that are equally decided',
    description:
      "Distance of the mover's winning chances from 50% before the move (a decided game leaves little to lose)",
  },
  {
    key: 'mobility',
    label: 'More complex position',
    unit: 10,
    unitLabel: '10 more possible moves',
    heldEqual: 'in equally complex positions',
    description: 'Number of legal moves in the position (a simple complexity measure)',
  },
];

/** One training example: a move by the analysed player. */
export interface Sample {
  gameId: string;
  ply: number;
  values: Record<FeatureKey, number>;
  /** 1 if the move was a mistake or blunder. */
  error: 0 | 1;
}

/** Number of legal moves in a FEN position, or null if the FEN cannot be read. */
export function legalMoveCount(fen: string): number | null {
  try {
    return new Chess(fen).moves().length;
  } catch {
    return null;
  }
}

/**
 * Builds the training data: every move of the analysed player with a known clock and evaluation.
 * Features describe the situation BEFORE the move (what the player faced while thinking).
 */
export function buildSamples(games: Game[], thresholds: Thresholds): Sample[] {
  const samples: Sample[] = [];
  for (const game of games) {
    const fenBefore = new Map(game.positions.map((p) => [p.ply + 1, p.fen]));
    for (const move of classifyGame(game.positions, thresholds)) {
      const p = move.position;
      if (!p.isPlayerMove || move.clockShare === null) {
        continue;
      }
      samples.push({
        gameId: game.id,
        ply: p.ply,
        values: {
          clockShare: move.clockShare,
          moveNumber: p.moveNumber,
          oneSided: Math.abs(move.moverWinBefore - 50),
          mobility: legalMoveCount(fenBefore.get(p.ply) ?? '') ?? NaN,
        },
        error: isError(move) ? 1 : 0,
      });
    }
  }
  return samples;
}
