import React, { MouseEvent } from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { useStyles2, useTheme2 } from '@grafana/ui';
import { Position } from '../data/games';
import { winChance } from '../analysis/winChance';
import { ClassifiedMove } from '../analysis/blunders';
import { formatClock, formatDrop, moveLabel } from '../utils/format';

interface Props {
  positions: Position[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
  width: number;
  height: number;
  showClock: boolean;
  /** Our classification of each move, keyed by ply. */
  classified: Map<number, ClassifiedMove>;
}

const PAD = { left: 4, right: 4, top: 6, bottom: 6 };
const LEGEND_HEIGHT = 20;
const MARKER_COLORS: Record<string, string> = { blunder: '#e02f44', mistake: '#ff9830' };

/** Maps an x pixel position inside the chart to the nearest ply. */
export function plyFromX(x: number, width: number, maxPly: number): number {
  const innerWidth = Math.max(1, width - PAD.left - PAD.right);
  const ply = Math.round(((x - PAD.left) / innerWidth) * maxPly);
  return Math.min(maxPly, Math.max(0, ply));
}

/** White's winning chances for every position; a missing evaluation keeps the previous value. */
export function winChanceSeries(positions: Position[]): Array<{ ply: number; win: number }> {
  const points: Array<{ ply: number; win: number }> = [];
  let lastWin = 50;
  for (const p of positions) {
    if (p.eval !== null) {
      lastWin = winChance(p.eval);
    }
    points.push({ ply: p.ply, win: lastWin });
  }
  return points;
}

/** Evaluation chart: White's winning chances over the game, plus the player's clock. Click to jump to a move. */
export const EvalChart = ({ positions, currentPly, onSelectPly, width, height, showClock, classified }: Props) => {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  const chartHeight = Math.max(40, height - LEGEND_HEIGHT);
  const innerW = Math.max(1, width - PAD.left - PAD.right);
  const innerH = chartHeight - PAD.top - PAD.bottom;
  const maxPly = Math.max(1, positions[positions.length - 1]?.ply ?? 1);

  const x = (ply: number) => PAD.left + (ply / maxPly) * innerW;
  const yWin = (win: number) => PAD.top + (1 - win / 100) * innerH;

  const winPoints = winChanceSeries(positions);
  const line = winPoints.map((p) => `${x(p.ply)},${yWin(p.win)}`).join(' L ');
  const bottom = PAD.top + innerH;
  const area = `M ${x(0)},${bottom} L ${line} L ${x(maxPly)},${bottom} Z`;

  // Player's clock (ply 0 holds the starting time), scaled to the highest value.
  const clockPoints = positions.filter((p) => p.clock !== null && (p.ply === 0 || p.isPlayerMove));
  const maxClock = Math.max(1, ...clockPoints.map((p) => p.clock!));
  const yClock = (c: number) => PAD.top + (1 - c / maxClock) * innerH;
  const clockLine = clockPoints.map((p) => `${x(p.ply)},${yClock(p.clock!)}`).join(' L ');

  // Mistakes and blunders found by our own analysis (filled = analysed player, ring = opponent).
  const markers = positions
    .map((p, i) => ({ p, win: winPoints[i].win, move: classified.get(p.ply) }))
    .filter(({ move }) => move && move.moveClass !== 'ok');

  const selectAt = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = rect.width > 0 ? width / rect.width : 1;
    onSelectPly(plyFromX((e.clientX - rect.left) * scale, width, maxPly));
  };

  return (
    <div className={styles.wrapper} style={{ width, height }}>
      <div className={styles.legend}>
        <span>
          <span className={styles.swatch} style={{ background: '#d9d9d9' }} /> White&apos;s winning chances
        </span>
        {showClock && (
          <span>
            <span className={styles.swatch} style={{ background: theme.colors.primary.main }} /> Player&apos;s clock
          </span>
        )}
        <span>
          <span className={styles.dot} style={{ background: MARKER_COLORS.blunder }} /> Blunder
          <span className={styles.dot} style={{ background: MARKER_COLORS.mistake, marginLeft: 6 }} /> Mistake
        </span>
      </div>
      <svg
        width={width}
        height={chartHeight}
        className={styles.svg}
        data-testid="eval-chart"
        onClick={selectAt}
        onMouseMove={(e) => e.buttons === 1 && selectAt(e)}
      >
        <rect
          x={PAD.left}
          y={PAD.top}
          width={innerW}
          height={innerH}
          fill="#404040"
          stroke={theme.colors.border.medium}
        />
        <path d={area} fill="#d9d9d9" />
        <line x1={PAD.left} x2={PAD.left + innerW} y1={yWin(50)} y2={yWin(50)} stroke="#888" strokeDasharray="3 3" />
        {showClock && clockLine && (
          <path d={`M ${clockLine}`} fill="none" stroke={theme.colors.primary.main} strokeWidth={1.5} />
        )}
        {markers.map(({ p, win, move }) => {
          const color = MARKER_COLORS[move!.moveClass];
          return (
            <circle
              key={p.ply}
              data-testid={`eval-marker-${p.ply}`}
              cx={x(p.ply)}
              cy={yWin(win)}
              r={4}
              fill={p.isPlayerMove ? color : 'none'}
              stroke={color}
              strokeWidth={p.isPlayerMove ? 0 : 1.5}
            >
              <title>{`${moveLabel(p.moveNumber, p.color, p.san)} – ${move!.moveClass} (${formatDrop(move!.drop)}, ${formatClock(move!.clockBefore)} on the clock)`}</title>
            </circle>
          );
        })}
        <line
          data-testid="eval-chart-cursor"
          x1={x(currentPly)}
          x2={x(currentPly)}
          y1={PAD.top}
          y2={PAD.top + innerH}
          stroke={theme.colors.warning.main}
          strokeWidth={2}
        />
      </svg>
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  wrapper: css({ display: 'flex', flexDirection: 'column' }),
  legend: css({
    height: LEGEND_HEIGHT,
    display: 'flex',
    gap: theme.spacing(2),
    fontSize: theme.typography.bodySmall.fontSize,
    color: theme.colors.text.secondary,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
  }),
  swatch: css({ display: 'inline-block', width: 10, height: 10, marginRight: 4, verticalAlign: 'middle' }),
  dot: css({
    display: 'inline-block',
    width: 8,
    height: 8,
    borderRadius: '50%',
    marginRight: 4,
    verticalAlign: 'middle',
  }),
  svg: css({ cursor: 'crosshair', display: 'block' }),
});
