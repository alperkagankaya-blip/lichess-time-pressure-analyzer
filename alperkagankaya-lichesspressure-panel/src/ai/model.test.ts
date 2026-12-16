import { framesToGames } from '../data/games';
import { DEFAULT_THRESHOLDS } from '../analysis/blunders';
import { realGames, syntheticGame } from '../analysis/testGames';
import { makeLichessFrame, scholarsMateBlack } from '../testUtils';
import { buildSamples, FEATURES, legalMoveCount, Sample } from './features';
import { crossValidate, trainModel, usableFeatures } from './model';
import { describeModel } from './describeModel';
import { logistic, simulatedGames } from './testData';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('features', () => {
  it('counts legal moves', () => {
    expect(legalMoveCount(START)).toBe(20);
    expect(legalMoveCount('not a fen')).toBeNull();
  });

  it('builds one sample per player move, describing the position before the move', () => {
    const [game] = framesToGames([makeLichessFrame([scholarsMateBlack])]);
    const samples = buildSamples([game], DEFAULT_THRESHOLDS);
    // Black (the player) moved at plies 2, 4 and 6; 6…Nf6?? allowed mate.
    expect(samples.map((s) => s.ply)).toEqual([2, 4, 6]);
    expect(samples.map((s) => s.error)).toEqual([0, 0, 1]);
    // After 1.e4 Black has 20 legal moves.
    expect(samples[0].values.mobility).toBe(20);
    expect(samples[0].values.moveNumber).toBe(1);
    expect(samples.every((s) => s.values.clockShare > 0 && s.values.clockShare <= 1)).toBe(true);
  });

  it('marks the mobility as unknown when the FEN is missing', () => {
    const samples = buildSamples([syntheticGame('g', [{ clock: 100, error: false }])], DEFAULT_THRESHOLDS);
    expect(samples[0].values.mobility).toBeNaN();
  });
});

describe('usableFeatures', () => {
  const sample = (values: Partial<Sample['values']>): Sample => ({
    gameId: 'g',
    ply: 1,
    error: 0,
    values: { clockShare: 0.5, moveNumber: 1, oneSided: 0, mobility: 20, ...values },
  });

  it('drops features that are unknown or constant', () => {
    const samples = [
      sample({ clockShare: 0.9, moveNumber: 1, mobility: NaN }),
      sample({ clockShare: 0.5, moveNumber: 2, mobility: 30 }),
    ];
    // oneSided is always 0 and mobility is missing once.
    expect(usableFeatures(samples).map((f) => f.key)).toEqual(['clockShare', 'moveNumber']);
  });
});

describe('crossValidate', () => {
  it('predicts every move exactly once, from a model that never saw its game', () => {
    const games = simulatedGames(10, () => 0.1);
    const samples = buildSamples(games, DEFAULT_THRESHOLDS);
    const features = FEATURES.filter((f) => f.key === 'clockShare');
    const cv = crossValidate(samples, features, 5);
    expect(cv.probabilities).toHaveLength(samples.length);
    expect(cv.labels.reduce((a, b) => a + b, 0)).toBe(samples.filter((s) => s.error).length);
  });
});

describe('trainModel', () => {
  it('finds a real clock effect', () => {
    // Error chance rises from about 3% with a full clock to about 40% with an empty one.
    const games = simulatedGames(60, (share) => logistic(-3.5 + 3 * (1 - share)));
    const report = trainModel(games, DEFAULT_THRESHOLDS);
    expect(report.status).toBe('ok');
    expect(report.converged).toBe(true);
    // Synthetic games have no FEN and always start equal: only the clock and move number are usable.
    expect(report.features.map((f) => f.key)).toEqual(['clockShare', 'moveNumber']);
    const clock = report.coefficients[0];
    // True effect per 10% less clock: e^0.3 ≈ 1.35.
    expect(clock.ciLow).toBeLessThan(1.35);
    expect(clock.ciHigh).toBeGreaterThan(1.35);
    expect(report.verdict).toBe('more-errors');
    expect(report.cvAuc!).toBeGreaterThan(0.65);
    // The risk curve goes up as the clock runs down, and the band contains the curve.
    expect(report.riskCurve[0].clockShare).toBe(1);
    expect(report.riskCurve[20].p).toBeGreaterThan(report.riskCurve[0].p);
    expect(report.riskCurve.every((r) => r.low <= r.p && r.p <= r.high)).toBe(true);
    expect(report.predictions.size).toBe(report.samples);
  });

  it('does not blame the clock when the errors come from the game phase (confounding)', () => {
    // Errors only depend on the move number; the clock simply runs down at the same time.
    const games = simulatedGames(60, (_share, move) => logistic(-4 + 0.07 * move));
    const report = trainModel(games, DEFAULT_THRESHOLDS);
    // Looking at the clock alone, it seems to matter...
    expect(report.naiveClock!.pValue).toBeLessThan(0.05);
    expect(report.naiveClock!.oddsRatio).toBeGreaterThan(1);
    // ...but with the move number in the model the clock effect disappears.
    const clock = report.coefficients.find((c) => c.feature.key === 'clockShare')!;
    expect(clock.ciLow).toBeLessThan(1);
    expect(clock.ciHigh).toBeGreaterThan(1);
    expect(report.verdict).toBe('no-clear-effect');
    expect(describeModel(report, 'Hero').comparison).toContain('explained by the other factors');
  });

  it('reports a clock effect as no clear effect when there is none', () => {
    const report = trainModel(
      simulatedGames(60, () => 0.08),
      DEFAULT_THRESHOLDS
    );
    expect(report.verdict).toBe('no-clear-effect');
    expect(report.cvAuc!).toBeLessThan(0.6);
  });

  it('refuses to train on too little data', () => {
    const report = trainModel(realGames(), DEFAULT_THRESHOLDS);
    expect(report.status).toBe('not-enough-data');
    expect(report.games).toBe(3);
    expect(report.coefficients).toEqual([]);
    expect(describeModel(report, 'EricRosen').headline).toBe('Not enough data to train the model');
  });

  it('describes the result in plain words', () => {
    const report = trainModel(
      simulatedGames(60, (share) => logistic(-3.5 + 3 * (1 - share))),
      DEFAULT_THRESHOLDS
    );
    const text = describeModel(report, 'Hero');
    expect(text.headline).toBe('Yes – once the position is taken into account, less time means more errors for Hero');
    expect(text.detail).toMatch(
      /^Each 10% less of the starting clock multiplies the odds of a mistake or blunder by ×1\.\d\d/
    );
    // Synthetic games only have the clock and the move number, so only the stage of the game is held equal.
    expect(text.detail).toContain(', comparing moves at the same stage of the game. ');
    expect(text.comparison).toMatch(/^With all moves mixed together, less time gives/);
    expect(text.validation).toContain('5-fold cross-validation by game');
  });
});
