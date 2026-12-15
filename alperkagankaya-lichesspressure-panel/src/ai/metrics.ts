/**
 * Area under the ROC curve: the probability that a random error gets a higher predicted risk
 * than a random non-error (ties count half). 0.5 = guessing, 1 = perfect.
 * Computed with ranks (Mann–Whitney U), O(n log n).
 */
export function auc(scores: number[], labels: number[]): number | null {
  const n = scores.length;
  const positives = labels.filter((l) => l === 1).length;
  const negatives = n - positives;
  if (positives === 0 || negatives === 0) {
    return null;
  }
  const order = scores.map((s, i) => ({ s, l: labels[i] })).sort((a, b) => a.s - b.s);
  let rankSumPositives = 0;
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && order[j + 1].s === order[i].s) {
      j++;
    }
    const averageRank = (i + j) / 2 + 1; // ranks start at 1; tied scores share the average rank
    for (let t = i; t <= j; t++) {
      if (order[t].l === 1) {
        rankSumPositives += averageRank;
      }
    }
    i = j + 1;
  }
  return (rankSumPositives - (positives * (positives + 1)) / 2) / (positives * negatives);
}

/** Mean negative log-likelihood of the labels under the predicted probabilities (lower is better). */
export function logLoss(probabilities: number[], labels: number[]): number | null {
  if (probabilities.length === 0) {
    return null;
  }
  const eps = 1e-12;
  const total = probabilities.reduce((sum, p, i) => {
    const q = Math.min(1 - eps, Math.max(eps, p));
    return sum - (labels[i] === 1 ? Math.log(q) : Math.log(1 - q));
  }, 0);
  return total / probabilities.length;
}
