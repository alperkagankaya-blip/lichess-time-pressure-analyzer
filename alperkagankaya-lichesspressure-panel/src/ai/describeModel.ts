import { formatPValue } from '../utils/format';
import { Coefficient, FOLDS, MIN_ERRORS, MIN_GAMES, MIN_SAMPLES, ModelReport } from './model';

export function formatOdds(c: Coefficient): string {
  return `×${c.oddsRatio.toFixed(2)} (95% CI ${c.ciLow.toFixed(2)}–${c.ciHigh.toFixed(2)})`;
}

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;

/** "a", "a and b", "a, b and c" */
function listOf(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * Plain-language summary of the model: the answer, how the naive and adjusted views differ,
 * and how well the model predicts unseen games.
 */
export function describeModel(report: ModelReport, name: string) {
  if (report.status !== 'ok') {
    return {
      headline: 'Not enough data to train the model',
      detail:
        `The model needs at least ${MIN_SAMPLES} moves, ${MIN_ERRORS} mistakes or blunders and ${MIN_GAMES} games ` +
        `by ${name}; it got ${report.samples} moves, ${report.errors} errors and ${report.games} games. Load more games.`,
      comparison: '',
      validation: '',
    };
  }

  const clock = report.coefficients.find((c) => c.feature.key === 'clockShare')!;
  // e.g. "comparing moves at the same stage of the game, in games that are equally decided and in equally complex positions"
  const held = listOf(report.features.filter((f) => f.key !== 'clockShare').map((f) => f.heldEqual));
  const full = report.riskCurve[0];
  const none = report.riskCurve[report.riskCurve.length - 1];
  const effect =
    `Each 10% less of the starting clock multiplies the odds of a mistake or blunder by ${formatOdds(clock)}, ` +
    `${formatPValue(clock.pValue)}${held ? `, comparing moves ${held}` : ''}. ` +
    `Predicted risk in an average position: ${pct(full.p)} with a full clock, ${pct(none.p)} with none.`;

  const headline =
    report.verdict === 'more-errors'
      ? `Yes – once the position is taken into account, less time means more errors for ${name}`
      : report.verdict === 'fewer-errors'
        ? `Surprisingly, ${name} makes fewer errors with less time, once the position is taken into account`
        : `No clear clock effect for ${name} once the position is taken into account`;

  // Like-for-like comparison vs. all moves mixed: how much the position changes the clock effect.
  const naive = report.naiveClock!;
  const naiveText = `With all moves mixed together, less time gives ${formatOdds(naive)}, ${formatPValue(naive.pValue)}.`;
  let comparison: string;
  if (naive.pValue >= 0.05 && clock.pValue < 0.05) {
    comparison = `${naiveText} The other factors were hiding the effect: when time runs low the game is often already decided, and decided positions leave little room for measurable errors.`;
  } else if (naive.pValue < 0.05 && clock.pValue >= 0.05) {
    comparison = `${naiveText} The apparent clock effect is explained by the other factors (stage of the game, how decided it is, complexity), not by the clock itself.`;
  } else {
    comparison = `${naiveText} Adjusting for the position does not change the conclusion.`;
  }

  const validation =
    `On games it has not seen (${FOLDS}-fold cross-validation by game), the model ranks error moves ` +
    `above other moves with AUC ${report.cvAuc?.toFixed(2) ?? '–'} (0.50 = guessing; a model that only knows the time: ` +
    `${report.cvAucClockOnly?.toFixed(2) ?? '–'}). Single errors are hard to predict from these signals, ` +
    `so read the effect sizes rather than the risk of one move.`;

  return { headline, detail: effect, comparison, validation };
}
