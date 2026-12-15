import { fitLogistic, invert, predict, sigmoid, solve } from './logistic';
import { auc, logLoss } from './metrics';
import { seededRandom } from './testData';

describe('solve / invert', () => {
  it('solves a linear system', () => {
    // 2x + y = 5, x − y = 1  →  x = 2, y = 1
    const x = solve(
      [
        [2, 1],
        [1, -1],
      ],
      [5, 1]
    )!;
    expect(x[0]).toBeCloseTo(2, 10);
    expect(x[1]).toBeCloseTo(1, 10);
  });

  it('needs pivoting when the first pivot is zero', () => {
    const x = solve(
      [
        [0, 1],
        [1, 0],
      ],
      [3, 4]
    )!;
    expect(x).toEqual([4, 3]);
  });

  it('returns null for a singular matrix', () => {
    const singular = [
      [1, 2],
      [2, 4],
    ];
    expect(solve(singular, [1, 2])).toBeNull();
    expect(invert(singular)).toBeNull();
  });

  it('inverts a matrix (A · A⁻¹ = I)', () => {
    const A = [
      [4, 1, 0],
      [1, 3, 1],
      [0, 1, 2],
    ];
    const inv = invert(A)!;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const value = A[i].reduce((s, a, k) => s + a * inv[k][j], 0);
        expect(value).toBeCloseTo(i === j ? 1 : 0, 10);
      }
    }
  });
});

describe('fitLogistic', () => {
  it('recovers the coefficients that generated the data', () => {
    const random = seededRandom(1);
    const trueBeta = [-1, 0.8, -0.5];
    const X: number[][] = [];
    const y: number[] = [];
    for (let i = 0; i < 20000; i++) {
      const x = [1, random() * 4 - 2, random() * 4 - 2];
      X.push(x);
      y.push(random() < predict(trueBeta, x) ? 1 : 0);
    }
    const fit = fitLogistic(X, y);
    expect(fit.converged).toBe(true);
    fit.beta.forEach((b, i) => {
      const se = Math.sqrt(fit.covariance[i][i]);
      // Each estimate is within 3 standard errors of the truth, and the standard errors are small.
      expect(Math.abs(b - trueBeta[i])).toBeLessThan(3 * se);
      expect(se).toBeLessThan(0.05);
    });
  });

  it('fits an intercept-only model to the base rate', () => {
    const y = [1, 0, 0, 0, 1, 0, 0, 0, 0, 0];
    const fit = fitLogistic(
      y.map(() => [1]),
      y
    );
    expect(sigmoid(fit.beta[0])).toBeCloseTo(0.2, 6);
  });

  it('stays finite when a feature separates the classes perfectly (thanks to the ridge penalty)', () => {
    const X = [-2, -1, 1, 2].map((v) => [1, v]);
    const fit = fitLogistic(X, [0, 0, 1, 1]);
    expect(fit.beta.every(Number.isFinite)).toBe(true);
    expect(predict(fit.beta, [1, 2])).toBeGreaterThan(0.99);
  });
});

describe('auc / logLoss', () => {
  it('gives 1 for a perfect ranking, 0 for a reversed one and 0.5 for ties', () => {
    expect(auc([0.1, 0.2, 0.8, 0.9], [0, 0, 1, 1])).toBe(1);
    expect(auc([0.9, 0.8, 0.2, 0.1], [0, 0, 1, 1])).toBe(0);
    expect(auc([0.5, 0.5, 0.5, 0.5], [0, 1, 0, 1])).toBe(0.5);
  });

  it('counts how often an error is ranked above a non-error', () => {
    // Pairs (error, non-error): (0.4, 0.1) ✓, (0.4, 0.6) ✗, (0.7, 0.1) ✓, (0.7, 0.6) ✓ → 3/4
    expect(auc([0.1, 0.4, 0.6, 0.7], [0, 1, 0, 1])).toBe(0.75);
  });

  it('is undefined with only one class', () => {
    expect(auc([0.1, 0.2], [0, 0])).toBeNull();
  });

  it('computes the log-loss', () => {
    expect(logLoss([0.5, 0.5], [0, 1])).toBeCloseTo(Math.log(2), 10);
    expect(logLoss([0.9, 0.2], [1, 0])).toBeCloseTo(-(Math.log(0.9) + Math.log(0.8)) / 2, 10);
    expect(logLoss([], [])).toBeNull();
  });
});
