import { Game } from '../data/games';
import { Thresholds } from '../analysis/blunders';
import { normalCdf } from '../analysis/timePressure';
import { buildSamples, FeatureDef, FEATURES, Sample } from './features';
import { fitLogistic, FitResult, predict } from './logistic';
import { auc, logLoss } from './metrics';

export const MIN_SAMPLES = 100;
export const MIN_ERRORS = 15;
export const MIN_GAMES = 5;
export const FOLDS = 5;
const Z95 = 1.959964;

/** Effect of one feature, in the units of FeatureDef.unit. */
export interface Coefficient {
  feature: FeatureDef;
  /** Coefficient on the original scale (log-odds per 1 unit of the feature). */
  beta: number;
  se: number;
  /** Multiplier of the odds of an error for one `unit` change (e.g. 10% less clock). */
  oddsRatio: number;
  ciLow: number;
  ciHigh: number;
  pValue: number;
}

export type ModelVerdict = 'more-errors' | 'no-clear-effect' | 'fewer-errors';

export interface ModelReport {
  status: 'ok' | 'not-enough-data';
  samples: number;
  errors: number;
  games: number;
  features: FeatureDef[];
  coefficients: Coefficient[];
  /** Clock effect when the model only knows the clock (no adjustment). */
  naiveClock: Coefficient | null;
  verdict: ModelVerdict | null;
  /** Out-of-fold AUC of the full model and of the clock-only model (cross-validated by game). */
  cvAuc: number | null;
  cvAucClockOnly: number | null;
  cvLogLoss: number | null;
  baselineLogLoss: number | null;
  /** Predicted error risk as the clock runs down, other features at their average. */
  riskCurve: Array<{ clockShare: number; p: number; low: number; high: number }>;
  /** Predicted risk of every analysed move, keyed by `${gameId}:${ply}`. */
  predictions: Map<string, number>;
  converged: boolean;
}

interface Scaling {
  mean: number[];
  sd: number[];
}

/** Features that can be used: known for every sample and not constant. */
export function usableFeatures(samples: Sample[]): FeatureDef[] {
  return FEATURES.filter((f) => {
    const values = samples.map((s) => s.values[f.key]);
    if (values.some((v) => !Number.isFinite(v))) {
      return false;
    }
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return values.some((v) => Math.abs(v - mean) > 1e-9);
  });
}

function scalingOf(samples: Sample[], features: FeatureDef[]): Scaling {
  const mean = features.map((f) => samples.reduce((s, x) => s + x.values[f.key], 0) / samples.length);
  const sd = features.map((f, j) => {
    const v = samples.reduce((s, x) => s + (x.values[f.key] - mean[j]) ** 2, 0) / samples.length;
    return Math.sqrt(v) || 1;
  });
  return { mean, sd };
}

/** Model input: intercept + standardised features (mean 0, sd 1). */
function row(sample: Sample, features: FeatureDef[], scaling: Scaling): number[] {
  return [1, ...features.map((f, j) => (sample.values[f.key] - scaling.mean[j]) / scaling.sd[j])];
}

function train(samples: Sample[], features: FeatureDef[]) {
  const scaling = scalingOf(samples, features);
  const fit = fitLogistic(
    samples.map((s) => row(s, features, scaling)),
    samples.map((s) => s.error)
  );
  return { fit, scaling };
}

function coefficients(fit: FitResult, features: FeatureDef[], scaling: Scaling): Coefficient[] {
  return features.map((feature, j) => {
    // Undo the standardisation: β_original = β_standardised / sd.
    const beta = fit.beta[j + 1] / scaling.sd[j];
    const se = Math.sqrt(fit.covariance[j + 1][j + 1]) / scaling.sd[j];
    const a = (beta - Z95 * se) * feature.unit;
    const b = (beta + Z95 * se) * feature.unit;
    return {
      feature,
      beta,
      se,
      oddsRatio: Math.exp(beta * feature.unit),
      ciLow: Math.exp(Math.min(a, b)),
      ciHigh: Math.exp(Math.max(a, b)),
      pValue: 2 * (1 - normalCdf(Math.abs(beta / se))),
    };
  });
}

/**
 * Cross-validation by game: each game is in exactly one test fold, so moves of the same game
 * are never in both the training and the test data. Returns out-of-fold predictions.
 */
export function crossValidate(samples: Sample[], features: FeatureDef[], folds = FOLDS) {
  const gameIds = Array.from(new Set(samples.map((s) => s.gameId)));
  const foldOf = new Map(gameIds.map((id, i) => [id, i % folds]));
  const probabilities: number[] = [];
  const baseline: number[] = [];
  const labels: number[] = [];
  for (let k = 0; k < folds; k++) {
    const trainSet = samples.filter((s) => foldOf.get(s.gameId) !== k);
    const testSet = samples.filter((s) => foldOf.get(s.gameId) === k);
    if (testSet.length === 0 || trainSet.length === 0) {
      continue;
    }
    const { fit, scaling } = train(trainSet, features);
    const baseRate = trainSet.filter((s) => s.error === 1).length / trainSet.length;
    for (const s of testSet) {
      probabilities.push(predict(fit.beta, row(s, features, scaling)));
      baseline.push(baseRate);
      labels.push(s.error);
    }
  }
  return { probabilities, baseline, labels };
}

function verdictOf(clock: Coefficient | undefined): ModelVerdict | null {
  if (!clock) {
    return null;
  }
  if (clock.pValue >= 0.05) {
    return 'no-clear-effect';
  }
  return clock.oddsRatio > 1 ? 'more-errors' : 'fewer-errors';
}

/** Trains the time-pressure model on the analysed player's moves in all loaded games. */
export function trainModel(games: Game[], thresholds: Thresholds): ModelReport {
  const samples = buildSamples(games, thresholds);
  const errors = samples.filter((s) => s.error === 1).length;
  const gameCount = new Set(samples.map((s) => s.gameId)).size;
  const empty: ModelReport = {
    status: 'not-enough-data',
    samples: samples.length,
    errors,
    games: gameCount,
    features: [],
    coefficients: [],
    naiveClock: null,
    verdict: null,
    cvAuc: null,
    cvAucClockOnly: null,
    cvLogLoss: null,
    baselineLogLoss: null,
    riskCurve: [],
    predictions: new Map(),
    converged: false,
  };
  const features = usableFeatures(samples);
  const clockFeature = features.find((f) => f.key === 'clockShare');
  if (samples.length < MIN_SAMPLES || errors < MIN_ERRORS || gameCount < MIN_GAMES || !clockFeature) {
    return empty;
  }

  // 1. Full model on all data: coefficients and per-move risk.
  const { fit, scaling } = train(samples, features);
  const coefs = coefficients(fit, features, scaling);
  const predictions = new Map(
    samples.map((s) => [`${s.gameId}:${s.ply}`, predict(fit.beta, row(s, features, scaling))])
  );

  // 2. Naive model that only knows the clock, to show how much the other features change the picture.
  const naive = train(samples, [clockFeature]);
  const naiveClock = coefficients(naive.fit, [clockFeature], naive.scaling)[0];

  // 3. Cross-validated quality on games the model has not seen.
  const cv = crossValidate(samples, features);
  const cvClock = crossValidate(samples, [clockFeature]);

  // 4. Risk curve: vary the clock, keep the other (standardised) features at 0 = their average.
  const c = features.indexOf(clockFeature);
  const riskCurve = Array.from({ length: 21 }, (_, i) => {
    const clockShare = 1 - i * 0.05;
    const x = [1, ...features.map((_f, j) => (j === c ? (clockShare - scaling.mean[j]) / scaling.sd[j] : 0))];
    const eta = x.reduce((s, xi, a) => s + xi * fit.beta[a], 0);
    // Variance of the linear predictor: xᵀ Σ x (delta method for the 95% band).
    const variance = x.reduce((s, xa, a) => s + x.reduce((t, xb, b) => t + xa * fit.covariance[a][b] * xb, 0), 0);
    const half = Z95 * Math.sqrt(Math.max(0, variance));
    const sig = (z: number) => 1 / (1 + Math.exp(-z));
    return { clockShare, p: sig(eta), low: sig(eta - half), high: sig(eta + half) };
  });

  return {
    status: 'ok',
    samples: samples.length,
    errors,
    games: gameCount,
    features,
    coefficients: coefs,
    naiveClock,
    verdict: verdictOf(coefs.find((x) => x.feature.key === 'clockShare')),
    cvAuc: auc(cv.probabilities, cv.labels),
    cvAucClockOnly: auc(cvClock.probabilities, cvClock.labels),
    cvLogLoss: logLoss(cv.probabilities, cv.labels),
    baselineLogLoss: logLoss(cv.baseline, cv.labels),
    riskCurve,
    predictions,
    converged: fit.converged,
  };
}
