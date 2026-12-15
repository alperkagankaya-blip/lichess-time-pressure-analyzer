import { analyseTimePressure, normalCdf, oneSidedPValue, worstLowTimeMoves } from './timePressure';
import { describeReport, playerName } from './describe';
import { realGames, syntheticGame } from './testGames';

/** n moves with plenty of time (clock 100, 98, ...), `errors` of them mistakes. */
function plentyOfTime(n: number, errors: number) {
  return Array.from({ length: n }, (_, i) => ({ clock: 100 - 2 * i, error: i < errors }));
}

/** n moves with little time (clock 20, 19, ...), every `every`-th move a mistake. */
function shortOfTime(n: number, errorIndexes: number[]) {
  return Array.from({ length: n }, (_, i) => ({ clock: 20 - i, error: errorIndexes.includes(i) }));
}

describe('normalCdf / oneSidedPValue', () => {
  it('matches known values of the normal distribution', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1.96)).toBeCloseTo(0.025, 3);
  });

  it('gives a small p-value for a clearly higher rate', () => {
    // 10/20 vs 1/20: z ≈ 3.27
    expect(oneSidedPValue({ moves: 20, errors: 10, rate: 0.5 }, { moves: 20, errors: 1, rate: 0.05 })).toBeLessThan(
      0.001
    );
  });

  it('cannot test without any errors', () => {
    expect(oneSidedPValue({ moves: 20, errors: 0, rate: 0 }, { moves: 20, errors: 0, rate: 0 })).toBeNull();
  });
});

describe('analyseTimePressure', () => {
  it('answers "yes" when errors pile up as the clock runs low', () => {
    const game = syntheticGame('g', [...plentyOfTime(20, 1), ...shortOfTime(20, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18])]);
    const report = analyseTimePressure([game]);

    expect(report.normal).toEqual({ moves: 20, errors: 1, rate: 0.05 });
    expect(report.lowTime).toEqual({ moves: 20, errors: 10, rate: 0.5 });
    expect(report.ratio).toBeCloseTo(10);
    expect(report.verdict).toBe('more-errors');
    expect(report.buckets.map((b) => [b.label, b.moves, b.errors])).toEqual([
      ['> 50%', 20, 1],
      ['25–50%', 0, 0],
      ['10–25%', 11, 6], // clock 20 … 10 s of 100
      ['< 10%', 9, 4], //   clock 9 … 1 s
    ]);
  });

  it('answers "no" when the error rate does not go up', () => {
    const game = syntheticGame('g', [...plentyOfTime(20, 2), ...shortOfTime(20, [3, 9])]);
    expect(analyseTimePressure([game]).verdict).toBe('no-increase');
  });

  it('is careful when the difference could be chance', () => {
    const game = syntheticGame('g', [...plentyOfTime(20, 2), ...shortOfTime(20, [1, 5, 9])]);
    const report = analyseTimePressure([game]);
    expect(report.verdict).toBe('slightly-more');
    expect(report.pValue).toBeGreaterThan(0.05);
  });

  it('does not conclude anything from a handful of moves', () => {
    const game = syntheticGame('g', [...plentyOfTime(20, 0), ...shortOfTime(5, [0, 1, 2])]);
    expect(analyseTimePressure([game]).verdict).toBe('not-enough-data');
  });

  it('respects custom thresholds', () => {
    const game = syntheticGame('g', [...plentyOfTime(20, 1), ...shortOfTime(20, [0, 2, 4, 6, 8])]);
    // Our synthetic errors lose 25 points; with a 30-point threshold they are not errors any more.
    expect(analyseTimePressure([game], { mistake: 30, blunder: 40 }).lowTime.errors).toBe(0);
  });

  it('lists the worst low-time moves, biggest drop first', () => {
    const game = syntheticGame('g', [...plentyOfTime(20, 1), ...shortOfTime(20, [0, 2, 4, 6, 8, 10, 12])]);
    const worst = worstLowTimeMoves(analyseTimePressure([game]), 3);
    expect(worst).toHaveLength(3);
    expect(worst.every((m) => m.gameId === 'g' && m.clockShare! < 0.25)).toBe(true);
    expect(worst[0].drop).toBeGreaterThanOrEqual(worst[2].drop);
  });

  it('only counts the analysed player’s moves in real games', () => {
    const games = realGames();
    const report = analyseTimePressure(games);
    const playerMoves = games.flatMap((g) => g.positions.filter((p) => p.isPlayerMove)).length;
    expect(report.lowTime.moves + report.normal.moves).toBe(playerMoves);
    expect(report.moves.every((m) => m.position.isPlayerMove)).toBe(true);
  });
});

describe('describeReport', () => {
  const base = analyseTimePressure([
    syntheticGame('g', [...plentyOfTime(20, 1), ...shortOfTime(20, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18])]),
  ]);

  it('writes a clear "yes" with the numbers behind it', () => {
    const { headline, detail } = describeReport(base, 'Hero');
    expect(headline).toBe('Yes – Hero makes more errors when the clock runs low');
    expect(detail).toContain('50.0% of Hero');
    expect(detail).toContain('compared with 5.0% otherwise');
    expect(detail).toContain('10.0× as often');
  });

  it('asks for more games when there is not enough data', () => {
    const { headline } = describeReport({ ...base, verdict: 'not-enough-data' }, 'Hero');
    expect(headline).toBe('Not enough data yet');
  });

  it('names the analysed player', () => {
    expect(playerName(realGames())).toBe('EricRosen');
    expect(playerName([])).toBe('The player');
  });
});
