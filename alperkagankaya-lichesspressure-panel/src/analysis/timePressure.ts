import { Game } from '../data/games';
import { ClassifiedMove, classifyGame, DEFAULT_THRESHOLDS, isError, Thresholds } from './blunders';

/** Clock buckets as a share of the starting time; shares compare bullet, blitz and rapid fairly. */
export const CLOCK_BUCKETS = [
  { label: '> 50%', min: 0.5, max: 1.01 },
  { label: '25–50%', min: 0.25, max: 0.5 },
  { label: '10–25%', min: 0.1, max: 0.25 },
  { label: '< 10%', min: 0, max: 0.1 },
];

/** Below this share of the starting clock a move counts as "under time pressure". */
export const LOW_TIME_SHARE = 0.25;

/** Fewer moves than this in either group and we do not draw a conclusion. */
export const MIN_MOVES_PER_GROUP = 10;

export interface Rate {
  moves: number;
  errors: number;
  /** errors / moves, or null without moves. */
  rate: number | null;
}

export interface BucketResult extends Rate {
  label: string;
  blunders: number;
}

/** A move of the analysed player, with the game it belongs to. */
export type PlayerMove = ClassifiedMove & { gameId: string };

export type Verdict = 'more-errors' | 'slightly-more' | 'no-increase' | 'not-enough-data';

/** The analysed player's biggest errors made with less than LOW_TIME_SHARE of the clock. */
export function worstLowTimeMoves(report: PressureReport, count = 5): PlayerMove[] {
  return report.moves
    .filter((m) => isError(m) && m.clockShare! < LOW_TIME_SHARE)
    .sort((a, b) => b.drop - a.drop)
    .slice(0, count);
}

export interface PressureReport {
  games: number;
  buckets: BucketResult[];
  lowTime: Rate;
  normal: Rate;
  /** lowTime.rate / normal.rate */
  ratio: number | null;
  /** One-sided p-value that errors are MORE likely under time pressure. */
  pValue: number | null;
  verdict: Verdict;
  /** The analysed player's moves, for the "worst moves" list. */
  moves: PlayerMove[];
}

function rate(moves: ClassifiedMove[]): Rate {
  const errors = moves.filter(isError).length;
  return { moves: moves.length, errors, rate: moves.length ? errors / moves.length : null };
}

/** Standard normal CDF (Abramowitz & Stegun 7.1.26 approximation of erf, error < 1.5e-7). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

/**
 * Two-proportion z-test: is the error rate in group A higher than in group B?
 * Returns the one-sided p-value, or null when there is no variation to test.
 */
export function oneSidedPValue(a: Rate, b: Rate): number | null {
  if (!a.moves || !b.moves) {
    return null;
  }
  const pooled = (a.errors + b.errors) / (a.moves + b.moves);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / a.moves + 1 / b.moves));
  if (se === 0) {
    return null;
  }
  const z = (a.errors / a.moves - b.errors / b.moves) / se;
  return 1 - normalCdf(z);
}

/**
 * Answers "does the player make more errors when the clock runs low?" over all loaded games.
 * Only the analysed player's own moves with a known clock count.
 */
export function analyseTimePressure(games: Game[], t: Thresholds = DEFAULT_THRESHOLDS): PressureReport {
  const moves: PlayerMove[] = games
    .flatMap((g) => classifyGame(g.positions, t).map((m) => ({ ...m, gameId: g.id })))
    .filter((m) => m.position.isPlayerMove && m.clockShare !== null);

  const buckets = CLOCK_BUCKETS.map((b) => {
    const inBucket = moves.filter((m) => m.clockShare! >= b.min && m.clockShare! < b.max);
    return { label: b.label, ...rate(inBucket), blunders: inBucket.filter((m) => m.moveClass === 'blunder').length };
  });

  const lowTime = rate(moves.filter((m) => m.clockShare! < LOW_TIME_SHARE));
  const normal = rate(moves.filter((m) => m.clockShare! >= LOW_TIME_SHARE));
  const ratio = lowTime.rate !== null && normal.rate ? lowTime.rate / normal.rate : null;
  const pValue = oneSidedPValue(lowTime, normal);

  let verdict: Verdict;
  if (lowTime.moves < MIN_MOVES_PER_GROUP || normal.moves < MIN_MOVES_PER_GROUP) {
    verdict = 'not-enough-data';
  } else if ((lowTime.rate ?? 0) <= (normal.rate ?? 0)) {
    verdict = 'no-increase';
  } else if (pValue !== null && pValue < 0.05) {
    verdict = 'more-errors';
  } else {
    verdict = 'slightly-more';
  }

  return { games: games.length, buckets, lowTime, normal, ratio, pValue, verdict, moves };
}
