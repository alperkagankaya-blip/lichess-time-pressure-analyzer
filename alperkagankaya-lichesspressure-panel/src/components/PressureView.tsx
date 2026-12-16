import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { useStyles2, useTheme2 } from '@grafana/ui';
import { Game } from '../data/games';
import { PressureReport, worstLowTimeMoves } from '../analysis/timePressure';
import { Thresholds } from '../analysis/blunders';
import { describeReport } from '../analysis/describe';
import { formatClock, formatDrop, formatPercent, moveLabel } from '../utils/format';
import { useElementHeight } from '../utils/useElementHeight';

interface Props {
  report: PressureReport;
  games: Game[];
  name: string;
  thresholds: Thresholds;
  width: number;
  height: number;
  /** Open the game viewer at this move. */
  onSelectMove: (gameId: string, ply: number) => void;
}

// From plenty of time (green) to almost none (red).
const BUCKET_COLORS = ['#73bf69', '#fade2a', '#ff9830', '#f2495c'];
const VERDICT_COLORS = {
  'more-errors': 'error',
  'slightly-more': 'warning',
  'no-increase': 'success',
  'not-enough-data': 'secondary',
} as const;
// Fixed heights of the parts around the bar chart, so the chart gets exactly the space that is left.
// Expected height of the verdict + explanation; the real height is measured, as long names wrap.
const HEADER_HEIGHT = 76;
const TITLE_HEIGHT = 22;
const FOOTNOTE_HEIGHT = 36;
const GAPS = 3 * 8;

/** Bar chart: error rate of the player's moves for each clock bucket. */
const BucketChart = ({ report, width, height }: { report: PressureReport; width: number; height: number }) => {
  const theme = useTheme2();
  const pad = { top: 22, bottom: 34, side: 8 };
  const maxRate = Math.max(0.05, ...report.buckets.map((b) => b.rate ?? 0)) * 1.1;
  const slot = (width - 2 * pad.side) / report.buckets.length;
  const barWidth = Math.min(64, slot * 0.6);
  const innerH = Math.max(10, height - pad.top - pad.bottom);

  return (
    <svg width={width} height={height} data-testid="pressure-chart" role="img" aria-label="Error rate by clock left">
      {report.buckets.map((b, i) => {
        const h = ((b.rate ?? 0) / maxRate) * innerH;
        const cx = pad.side + slot * i + slot / 2;
        const top = pad.top + innerH - h;
        return (
          <g key={b.label} data-testid={`pressure-bar-${i}`}>
            <rect x={cx - barWidth / 2} y={top} width={barWidth} height={h} fill={BUCKET_COLORS[i]} rx={2} />
            <text x={cx} y={top - 6} textAnchor="middle" fill={theme.colors.text.primary} fontSize={12}>
              {formatPercent(b.rate, 0)}
            </text>
            <text x={cx} y={pad.top + innerH + 14} textAnchor="middle" fill={theme.colors.text.primary} fontSize={12}>
              {b.label}
            </text>
            <text x={cx} y={pad.top + innerH + 28} textAnchor="middle" fill={theme.colors.text.secondary} fontSize={11}>
              {b.errors}/{b.moves} moves
            </text>
          </g>
        );
      })}
    </svg>
  );
};

// "Time pressure" tab: the answer, the error rate per clock bucket and the worst moves under time pressure.
export const PressureView = ({ report, games, name, thresholds, width, height, onSelectMove }: Props) => {
  const styles = useStyles2(getStyles);
  const [headerRef, headerHeight] = useElementHeight(HEADER_HEIGHT);
  const { headline, detail } = describeReport(report, name);
  const worst = worstLowTimeMoves(report);
  const wide = width >= 700;
  const bodyHeight = Math.max(120, height - headerHeight - FOOTNOTE_HEIGHT - GAPS);
  const chartWidth = wide ? Math.floor(width * 0.55) : width;
  // In narrow panels the worst-moves list goes below the chart and the panel scrolls.
  const chartHeight = (wide ? bodyHeight : Math.max(140, Math.floor(bodyHeight * 0.6))) - TITLE_HEIGHT;
  const opponent = (gameId: string) => {
    const g = games.find((x) => x.id === gameId);
    return g ? (g.playerColor === 'white' ? g.black : g.white) : '';
  };

  return (
    <div className={styles.wrapper} style={{ width, height }} data-testid="pressure-view">
      <div className={styles.header} ref={headerRef}>
        <div className={styles.headline} data-testid="pressure-verdict" data-verdict={report.verdict}>
          <span className={styles.badge(VERDICT_COLORS[report.verdict])} />
          {headline}
        </div>
        <div className={styles.detail}>{detail}</div>
      </div>
      <div className={styles.body} style={{ flexDirection: wide ? 'row' : 'column' }}>
        <div>
          <div className={styles.sectionTitle}>Mistakes + blunders by share of the clock left</div>
          <BucketChart report={report} width={chartWidth} height={chartHeight} />
        </div>
        <div className={styles.list}>
          <div className={styles.sectionTitle}>Worst moves under time pressure</div>
          {worst.length === 0 && <div className={styles.detail}>No mistakes with less than 25% of the clock.</div>}
          {worst.map((m) => (
            <button
              key={`${m.gameId}-${m.position.ply}`}
              className={styles.moveButton}
              onClick={() => onSelectMove(m.gameId, m.position.ply)}
              title="Show this position on the board"
            >
              <span className={styles.moveName}>
                {moveLabel(m.position.moveNumber, m.position.color, m.position.san)}
              </span>
              <span>{formatDrop(m.drop)}</span>
              <span>{formatClock(m.clockBefore)} left</span>
              <span className={styles.opponent}>vs {opponent(m.gameId)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={styles.footnote}>
        {report.games} games · {report.lowTime.moves + report.normal.moves} moves by {name} · mistake = loses ≥
        {thresholds.mistake} points of winning chances, blunder ≥ {thresholds.blunder} · clock = time left before the
        move, as a share of the starting time
      </div>
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  wrapper: css({ display: 'flex', flexDirection: 'column', gap: theme.spacing(1), overflow: 'auto' }),
  header: css({ flexShrink: 0 }),
  headline: css({
    fontSize: theme.typography.h4.fontSize,
    fontWeight: theme.typography.fontWeightMedium,
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
  }),
  badge: (color: 'error' | 'warning' | 'success' | 'secondary') =>
    css({
      display: 'inline-block',
      flexShrink: 0,
      width: 12,
      height: 12,
      borderRadius: '50%',
      background: color === 'secondary' ? theme.colors.text.disabled : theme.colors[color].main,
    }),
  detail: css({ color: theme.colors.text.secondary, marginTop: theme.spacing(0.5) }),
  body: css({ display: 'flex', gap: theme.spacing(2), flexShrink: 0 }),
  sectionTitle: css({ height: TITLE_HEIGHT, fontWeight: theme.typography.fontWeightMedium }),
  list: css({ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: theme.spacing(0.5) }),
  moveButton: css({
    display: 'grid',
    gridTemplateColumns: '90px 130px 70px 1fr',
    gap: theme.spacing(1),
    textAlign: 'left',
    background: theme.colors.background.secondary,
    border: `1px solid ${theme.colors.border.weak}`,
    borderRadius: theme.shape.radius.default,
    padding: theme.spacing(0.5, 1),
    color: theme.colors.text.primary,
    cursor: 'pointer',
    '&:hover': { borderColor: theme.colors.primary.border },
  }),
  moveName: css({ fontWeight: theme.typography.fontWeightMedium }),
  opponent: css({
    color: theme.colors.text.secondary,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  }),
  footnote: css({
    minHeight: FOOTNOTE_HEIGHT,
    flexShrink: 0,
    color: theme.colors.text.secondary,
    fontSize: theme.typography.bodySmall.fontSize,
  }),
});
