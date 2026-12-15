import { Game } from '../data/games';
import { formatPercent, formatPValue } from '../utils/format';
import { LOW_TIME_SHARE, PressureReport } from './timePressure';

/** Name of the analysed user, taken from the first game where we know their colour. */
export function playerName(games: Game[]): string {
  const game = games.find((g) => g.playerColor !== '');
  if (!game) {
    return 'The player';
  }
  return game.playerColor === 'white' ? game.white : game.black;
}

/** Turns the numbers into a one-line answer and a sentence that explains it. */
export function describeReport(report: PressureReport, name: string): { headline: string; detail: string } {
  const low = `${Math.round(LOW_TIME_SHARE * 100)}%`;
  const comparison =
    `With less than ${low} of the starting clock left, ${formatPercent(report.lowTime.rate)} of ${name}'s moves ` +
    `were mistakes or blunders (${report.lowTime.errors} of ${report.lowTime.moves}), ` +
    `compared with ${formatPercent(report.normal.rate)} otherwise (${report.normal.errors} of ${report.normal.moves}).`;
  const times = report.ratio !== null ? ` That is ${report.ratio.toFixed(1)}× as often` : ' That is more often';

  switch (report.verdict) {
    case 'more-errors':
      return {
        headline: `Yes – ${name} makes more errors when the clock runs low`,
        detail: `${comparison}${times} (${formatPValue(report.pValue)}, unlikely to be chance).`,
      };
    case 'slightly-more':
      return {
        headline: 'Slightly, but not clearly',
        detail: `${comparison} The difference could still be chance (${formatPValue(report.pValue)}); load more games to be sure.`,
      };
    case 'no-increase':
      return {
        headline: `No – ${name} does not make more errors when the clock runs low`,
        detail: comparison,
      };
    case 'not-enough-data':
    default:
      return {
        headline: 'Not enough data yet',
        detail:
          `Only ${report.lowTime.moves} move(s) were played with less than ${low} of the clock ` +
          `and ${report.normal.moves} with more. Load more games (at least 10 moves in each group are needed).`,
      };
  }
}
