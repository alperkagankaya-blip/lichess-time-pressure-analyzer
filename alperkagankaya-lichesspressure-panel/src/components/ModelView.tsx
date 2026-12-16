import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { useStyles2, useTheme2 } from '@grafana/ui';
import { Coefficient, ModelReport } from '../ai/model';
import { describeModel } from '../ai/describeModel';
import { formatPValue } from '../utils/format';
import { useElementHeight } from '../utils/useElementHeight';

interface Props {
  report: ModelReport;
  name: string;
  width: number;
  height: number;
}

const VERDICT_COLORS = { 'more-errors': 'error', 'no-clear-effect': 'success', 'fewer-errors': 'success' } as const;
// Expected height of the verdict + explanation; the real height is measured, as long names wrap.
const HEADER_HEIGHT = 76;
const TITLE_HEIGHT = 22;
const NOTES_HEIGHT = 84;
const FOOTNOTE_HEIGHT = 36;
const GAPS = 4 * 8;
const ROW_HEIGHT = 30;
const MAX_CURVE_HEIGHT = 260;
const LABEL_WIDTH = 190;
const VALUE_WIDTH = 150;

const pct = (p: number) => `${Math.round(p * 100)}%`;

/**
 * Forest plot: one row per factor, the odds ratio as a dot and its 95% confidence interval as a line,
 * on a log scale around 1 (= no effect). The last row is the clock effect of the clock-only model.
 */
const ForestPlot = ({ rows, width }: { rows: Array<{ c: Coefficient; naive?: boolean }>; width: number }) => {
  const theme = useTheme2();
  const plotLeft = LABEL_WIDTH;
  const plotWidth = Math.max(60, width - LABEL_WIDTH - VALUE_WIDTH);
  const lo = Math.log(Math.min(0.5, ...rows.map((r) => r.c.ciLow)));
  const hi = Math.log(Math.max(2, ...rows.map((r) => r.c.ciHigh)));
  const x = (or: number) => plotLeft + ((Math.log(or) - lo) / (hi - lo)) * plotWidth;
  const height = rows.length * ROW_HEIGHT + 22;
  const ticks = [0.5, 1, 2].filter((t) => Math.log(t) >= lo && Math.log(t) <= hi);
  const colorOf = (c: Coefficient) =>
    c.ciLow > 1 ? theme.colors.error.text : c.ciHigh < 1 ? theme.colors.success.text : theme.colors.text.disabled;

  return (
    <svg
      width={width}
      height={height}
      data-testid="model-forest"
      role="img"
      aria-label="Effect of each factor on the odds of an error"
    >
      <line x1={x(1)} x2={x(1)} y1={0} y2={height - 20} stroke={theme.colors.border.strong} strokeDasharray="3 3" />
      {ticks.map((t) => (
        <text key={t} x={x(t)} y={height - 6} textAnchor="middle" fontSize={11} fill={theme.colors.text.secondary}>
          ×{t}
        </text>
      ))}
      {rows.map(({ c, naive }, i) => {
        const y = i * ROW_HEIGHT + ROW_HEIGHT / 2;
        const color = colorOf(c);
        return (
          <g
            key={`${c.feature.key}-${naive ? 'naive' : 'full'}`}
            data-testid={`model-coef-${naive ? 'naive' : c.feature.key}`}
          >
            <text x={0} y={y - 2} fontSize={12} fill={theme.colors.text.primary}>
              {naive ? 'Less time — all moves mixed' : c.feature.label}
            </text>
            <text x={0} y={y + 11} fontSize={10} fill={theme.colors.text.secondary}>
              per {c.feature.unitLabel}
            </text>
            <line x1={x(c.ciLow)} x2={x(c.ciHigh)} y1={y} y2={y} stroke={color} strokeWidth={2} />
            <circle
              cx={x(c.oddsRatio)}
              cy={y}
              r={5}
              fill={naive ? theme.colors.background.primary : color}
              stroke={color}
              strokeWidth={2}
            />
            <text x={plotLeft + plotWidth + 10} y={y + 4} fontSize={12} fill={theme.colors.text.primary}>
              ×{c.oddsRatio.toFixed(2)}
              <tspan fill={theme.colors.text.secondary} fontSize={11}>
                {' '}
                {formatPValue(c.pValue)}
              </tspan>
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/** Predicted error risk as the clock runs down (left: full clock, right: empty), with its 95% band. */
const RiskCurve = ({ report, width, height }: { report: ModelReport; width: number; height: number }) => {
  const theme = useTheme2();
  const pad = { left: 40, right: 12, top: 10, bottom: 30 };
  const curve = report.riskCurve;
  const maxP = Math.max(0.05, ...curve.map((r) => r.high)) * 1.1;
  const innerW = Math.max(10, width - pad.left - pad.right);
  const innerH = Math.max(10, height - pad.top - pad.bottom);
  const x = (share: number) => pad.left + (1 - share) * innerW;
  const y = (p: number) => pad.top + innerH - (p / maxP) * innerH;
  const line = curve.map((r) => `${x(r.clockShare)},${y(r.p)}`).join(' ');
  const band = [
    ...curve.map((r) => `${x(r.clockShare)},${y(r.high)}`),
    ...[...curve].reverse().map((r) => `${x(r.clockShare)},${y(r.low)}`),
  ].join(' ');
  const color = theme.visualization.getColorByName('orange');
  const step = maxP > 0.2 ? 0.1 : maxP > 0.1 ? 0.05 : 0.02;
  const yTicks = Array.from({ length: Math.floor(maxP / step) + 1 }, (_, i) => i * step);

  return (
    <svg
      width={width}
      height={height}
      data-testid="model-risk-curve"
      role="img"
      aria-label="Predicted error risk by clock left"
    >
      {yTicks.map((t) => (
        <g key={t}>
          <line x1={pad.left} x2={pad.left + innerW} y1={y(t)} y2={y(t)} stroke={theme.colors.border.weak} />
          <text x={pad.left - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill={theme.colors.text.secondary}>
            {pct(t)}
          </text>
        </g>
      ))}
      <polygon points={band} fill={color} opacity={0.2} />
      <polyline points={line} fill="none" stroke={color} strokeWidth={2} />
      {[1, 0.75, 0.5, 0.25, 0].map((s) => (
        <text
          key={s}
          x={x(s)}
          y={pad.top + innerH + 16}
          textAnchor="middle"
          fontSize={11}
          fill={theme.colors.text.secondary}
        >
          {pct(s)}
        </text>
      ))}
      <text
        x={pad.left + innerW / 2}
        y={height - 2}
        textAnchor="middle"
        fontSize={11}
        fill={theme.colors.text.secondary}
      >
        share of the starting clock left →
      </text>
    </svg>
  );
};

// "AI model" tab: logistic regression of mistake/blunder on the clock and the position.
export const ModelView = ({ report, name, width, height }: Props) => {
  const styles = useStyles2(getStyles);
  const [headerRef, headerHeight] = useElementHeight(HEADER_HEIGHT);
  const text = describeModel(report, name);

  if (report.status !== 'ok') {
    return (
      <div className={styles.wrapper} style={{ width, height }} data-testid="model-view">
        <div className={styles.headline} data-testid="model-verdict" data-verdict="not-enough-data">
          <span className={styles.badge('secondary')} />
          {text.headline}
        </div>
        <div className={styles.detail}>{text.detail}</div>
      </div>
    );
  }

  const wide = width >= 800;
  const bodyHeight = Math.max(160, height - headerHeight - NOTES_HEIGHT - FOOTNOTE_HEIGHT - GAPS);
  const forestWidth = wide ? Math.floor(width * 0.55) : width;
  const curveWidth = wide ? width - forestWidth - 16 : width;
  const rows = [...report.coefficients.map((c) => ({ c })), { c: report.naiveClock!, naive: true }];
  // Capped, so the curve keeps a readable shape in tall panels (e.g. in Grafana's "View panel" mode).
  const curveHeight = Math.min(
    MAX_CURVE_HEIGHT,
    (wide ? bodyHeight : Math.max(140, Math.floor(bodyHeight * 0.6))) - TITLE_HEIGHT
  );

  return (
    <div className={styles.wrapper} style={{ width, height }} data-testid="model-view">
      <div className={styles.header} ref={headerRef}>
        <div className={styles.headline} data-testid="model-verdict" data-verdict={report.verdict}>
          <span className={styles.badge(VERDICT_COLORS[report.verdict!])} />
          {text.headline}
        </div>
        <div className={styles.detail}>{text.detail}</div>
      </div>
      <div className={styles.body} style={{ flexDirection: wide ? 'row' : 'column' }}>
        <div>
          <div className={styles.sectionTitle}>Change in the odds of a mistake or blunder (95% CI)</div>
          <ForestPlot rows={rows} width={forestWidth} />
        </div>
        <div>
          <div className={styles.sectionTitle}>Predicted risk as the clock runs down</div>
          <RiskCurve report={report} width={curveWidth} height={curveHeight} />
        </div>
      </div>
      <div className={styles.notes} data-testid="model-notes">
        <div>{text.comparison}</div>
        <div>{text.validation}</div>
      </div>
      <div className={styles.footnote}>
        Logistic regression trained in your browser on {report.samples} moves by {name} ({report.errors} errors,{' '}
        {report.games} games) · factors describe the position before the move · cross-validated log-loss{' '}
        {report.cvLogLoss?.toFixed(3)} vs {report.baselineLogLoss?.toFixed(3)} for guessing the average rate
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
  badge: (color: 'error' | 'success' | 'secondary') =>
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
  notes: css({
    minHeight: NOTES_HEIGHT,
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
  }),
  footnote: css({
    minHeight: FOOTNOTE_HEIGHT,
    flexShrink: 0,
    color: theme.colors.text.secondary,
    fontSize: theme.typography.bodySmall.fontSize,
  }),
});
