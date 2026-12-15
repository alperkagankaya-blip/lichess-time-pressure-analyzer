import { Position } from '../data/games';
import { winChance } from './winChance';

export type MoveClass = 'blunder' | 'mistake' | 'ok';

/**
 * How many percentage points of winning chances a move must lose to count as a mistake / blunder.
 * Defaults match Lichess: on 50 analysed EricRosen games, every move Lichess labelled
 * Mistake lost 10-15 points and almost every Blunder lost 15+ points.
 */
export interface Thresholds {
  mistake: number;
  blunder: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { mistake: 10, blunder: 15 };

export interface ClassifiedMove {
  position: Position;
  /** Winning chances lost by the side that moved, in percentage points (negative = the move improved things). */
  drop: number;
  /** The mover's own winning chances before the move, 0-100. */
  moverWinBefore: number;
  moveClass: MoveClass;
  /** Mover's clock before the move, i.e. the time they had while thinking (seconds). */
  clockBefore: number | null;
  /** clockBefore as a share of the starting clock, 0-1. */
  clockShare: number | null;
}

export function classifyDrop(drop: number, t: Thresholds = DEFAULT_THRESHOLDS): MoveClass {
  if (drop >= t.blunder) {
    return 'blunder';
  }
  if (drop >= t.mistake) {
    return 'mistake';
  }
  return 'ok';
}

/**
 * Classifies every move of a game by the drop in the mover's winning chances.
 * Moves whose position before or after has no evaluation are skipped.
 */
export function classifyGame(positions: Position[], t: Thresholds = DEFAULT_THRESHOLDS): ClassifiedMove[] {
  const startClock = positions[0]?.clock ?? null;
  // Last known clock of each side; both start with the full starting time.
  const lastClock: Record<string, number | null> = { white: startClock, black: startClock };
  // The start position has no evaluation in the export; treat it as equal (50%).
  let winBefore: number | null = 50;
  const result: ClassifiedMove[] = [];

  for (const p of positions) {
    if (p.ply === 0) {
      continue;
    }
    const mover = p.color || 'white';
    const winAfter = p.eval === null ? null : winChance(p.eval);
    const clockBefore = lastClock[mover] ?? null;

    if (winBefore !== null && winAfter !== null) {
      // Winning chances are stored from White's view; flip them for Black.
      const drop = mover === 'white' ? winBefore - winAfter : winAfter - winBefore;
      result.push({
        position: p,
        drop,
        moverWinBefore: mover === 'white' ? winBefore : 100 - winBefore,
        moveClass: classifyDrop(drop, t),
        clockBefore,
        clockShare: clockBefore !== null && startClock ? Math.min(1, clockBefore / startClock) : null,
      });
    }

    winBefore = winAfter;
    if (p.clock !== null) {
      lastClock[mover] = p.clock;
    }
  }
  return result;
}

export function isError(move: ClassifiedMove): boolean {
  return move.moveClass !== 'ok';
}
