/**
 * Logistic regression trained in the browser with IRLS (iteratively reweighted least squares,
 * i.e. Newton's method). No libraries: the model has only a handful of parameters.
 *
 *   P(error | x) = σ(β · x),   σ(z) = 1 / (1 + e^(−z))
 *
 * Newton step:  β ← β + (XᵀWX + λI)⁻¹ · (Xᵀ(y − p) − λβ),   W = diag(p(1 − p))
 * The inverse of (XᵀWX + λI) at the end is the covariance matrix of β, which gives
 * standard errors, confidence intervals and p-values for every coefficient.
 */

export function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    s += a[i] * b[i];
  }
  return s;
}

/** Solves A·x = b with Gaussian elimination and partial pivoting. Returns null if A is singular. */
export function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) {
        pivot = r;
      }
    }
    if (Math.abs(M[pivot][col]) < 1e-12) {
      return null;
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) {
        M[r][c] -= f * M[col][c];
      }
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let c = r + 1; c < n; c++) {
      s -= M[r][c] * x[c];
    }
    x[r] = s / M[r][r];
  }
  return x;
}

/** Inverse of a square matrix (column by column with `solve`). Returns null if singular. */
export function invert(A: number[][]): number[][] | null {
  const n = A.length;
  const columns: number[][] = [];
  for (let j = 0; j < n; j++) {
    const e = new Array(n).fill(0);
    e[j] = 1;
    const col = solve(A, e);
    if (!col) {
      return null;
    }
    columns.push(col);
  }
  return A.map((_, i) => columns.map((col) => col[i]));
}

export interface FitOptions {
  /** Small ridge penalty (not applied to the intercept) that keeps the fit stable. */
  l2?: number;
  maxIterations?: number;
}

export interface FitResult {
  beta: number[];
  /** Covariance matrix of beta (inverse of the penalised Hessian). */
  covariance: number[][];
  iterations: number;
  converged: boolean;
}

/**
 * Fits P(y = 1) = σ(X·β). The first column of X must be the intercept (all ones).
 */
export function fitLogistic(X: number[][], y: number[], options: FitOptions = {}): FitResult {
  const l2 = options.l2 ?? 1e-4;
  const maxIterations = options.maxIterations ?? 50;
  const k = X[0]?.length ?? 0;
  let beta = new Array(k).fill(0);
  let hessian: number[][] = [];
  let converged = false;
  let iterations = 0;

  for (; iterations < maxIterations; iterations++) {
    // Gradient g = Xᵀ(y − p) − λβ and Hessian H = XᵀWX + λI.
    const g = new Array(k).fill(0);
    hessian = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let i = 0; i < X.length; i++) {
      const p = sigmoid(dot(X[i], beta));
      const w = Math.max(p * (1 - p), 1e-10);
      for (let a = 0; a < k; a++) {
        g[a] += X[i][a] * (y[i] - p);
        for (let b = a; b < k; b++) {
          hessian[a][b] += w * X[i][a] * X[i][b];
        }
      }
    }
    for (let a = 0; a < k; a++) {
      for (let b = 0; b < a; b++) {
        hessian[a][b] = hessian[b][a];
      }
      if (a > 0) {
        hessian[a][a] += l2;
        g[a] -= l2 * beta[a];
      }
    }

    const step = solve(hessian, g);
    if (!step) {
      break;
    }
    beta = beta.map((b, i) => b + step[i]);
    if (Math.max(...step.map(Math.abs)) < 1e-8) {
      converged = true;
      iterations++;
      break;
    }
  }

  const covariance = invert(hessian) ?? hessian.map((row) => row.map(() => NaN));
  return { beta, covariance, iterations, converged };
}

export function predict(beta: number[], x: number[]): number {
  return sigmoid(dot(beta, x));
}
