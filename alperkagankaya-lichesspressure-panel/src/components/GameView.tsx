import React, { KeyboardEvent, useMemo } from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { Button, Combobox, IconButton, useStyles2 } from '@grafana/ui';
import { Game, gameLabel } from '../data/games';
import { classifyGame, Thresholds } from '../analysis/blunders';
import { formatClock, formatDrop, formatEval, formatPercent, moveLabel } from '../utils/format';
import { LichessPanelOptions } from '../types';
import { ChessBoardView } from './ChessBoardView';
import { EvalChart } from './EvalChart';

const TOOLBAR_HEIGHT = 36; // game picker
const INFO_HEIGHT = 64; // move info + navigation buttons
const GAP = 8;

/**
 * Splits the area into board + side column (wide) or board above chart (narrow).
 * Exported for unit tests.
 */
export function computeLayout(width: number, height: number) {
  const wide = width >= 560;
  if (wide) {
    const board = Math.max(120, Math.min(height, Math.floor(width * 0.45)));
    const sideWidth = width - board - GAP;
    const chartHeight = Math.max(60, height - TOOLBAR_HEIGHT - INFO_HEIGHT - GAP);
    return { wide, board, sideWidth, chartWidth: sideWidth, chartHeight };
  }
  const chartHeight = Math.max(60, Math.floor(height * 0.25));
  const board = Math.max(120, Math.min(width, height - TOOLBAR_HEIGHT - INFO_HEIGHT - chartHeight - 2 * GAP));
  return { wide, board, sideWidth: width, chartWidth: width, chartHeight };
}

/** Next ply after `ply` where the analysed player made a mistake or blunder; wraps around to the first one. */
export function nextErrorPly(errorPlies: number[], ply: number): number | undefined {
  return errorPlies.find((p) => p > ply) ?? errorPlies[0];
}

interface Props {
  games: Game[];
  game: Game;
  ply: number;
  onSelect: (gameId: string, ply: number) => void;
  options: LichessPanelOptions;
  thresholds: Thresholds;
  /** AI model risk of each of the player's moves, keyed by `${gameId}:${ply}`. */
  predictions?: Map<string, number>;
  width: number;
  height: number;
}

// "Game" tab: game picker, chessboard, evaluation chart and move navigation.
export const GameView = ({ games, game, ply, onSelect, options, thresholds, predictions, width, height }: Props) => {
  const styles = useStyles2(getStyles);
  const maxPly = game.positions[game.positions.length - 1].ply;
  const index = Math.max(
    0,
    game.positions.findIndex((p) => p.ply === ply)
  );
  const position = game.positions[index];

  // Our own classification of every move of this game, keyed by ply.
  const classified = useMemo(
    () => new Map(classifyGame(game.positions, thresholds).map((m) => [m.position.ply, m])),
    [game, thresholds]
  );
  const errorPlies = [...classified.values()]
    .filter((m) => m.position.isPlayerMove && m.moveClass !== 'ok')
    .map((m) => m.position.ply);
  const current = classified.get(ply);
  const risk = predictions?.get(`${game.id}:${ply}`);

  const go = (target: number) => onSelect(game.id, Math.min(maxPly, Math.max(0, target)));
  const onKeyDown = (e: KeyboardEvent) => {
    const moves: Record<string, number> = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: maxPly };
    if (e.key in moves) {
      e.preventDefault();
      go(moves[e.key]);
    }
  };

  const layout = computeLayout(width, height);
  const orientation = options.orientation === 'player' ? game.playerColor || 'white' : options.orientation;

  return (
    <div
      className={styles.main}
      style={{ width, height, flexDirection: layout.wide ? 'row' : 'column' }}
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label="Game viewer. Use the arrow keys to step through moves."
    >
      <ChessBoardView
        fen={position.fen}
        previousFen={game.positions[index - 1]?.fen}
        lastMoveSan={position.san}
        orientation={orientation}
        theme={options.boardTheme}
        size={layout.board}
      />
      <div className={styles.side} style={{ width: layout.sideWidth }}>
        <Combobox
          aria-label="Game"
          data-testid="lichess-game-picker"
          options={games.map((g) => ({ label: gameLabel(g), value: g.id, description: g.speed }))}
          value={game.id}
          onChange={(opt) => onSelect(opt.value, 0)}
        />
        <div className={styles.info}>
          <div className={styles.moveLine} data-testid="lichess-move-info">
            <strong>{moveLabel(position.moveNumber, position.color, position.san)}</strong>
            <span>Eval {formatEval(position.eval, position.mate)}</span>
            <span>Clock {formatClock(position.clock)}</span>
            {current && current.moveClass !== 'ok' && (
              <span className={styles.judgment}>
                {current.moveClass === 'blunder' ? 'Blunder' : 'Mistake'} ({formatDrop(current.drop)},{' '}
                {formatClock(current.clockBefore)} to think)
              </span>
            )}
            {risk !== undefined && (
              <span
                className={styles.risk}
                data-testid="lichess-ai-risk"
                title="Chance of a mistake or blunder that the AI model predicted for this move, from the clock and the position before it"
              >
                AI risk {formatPercent(risk)}
              </span>
            )}
          </div>
          <div className={styles.nav}>
            <IconButton name="angle-double-left" aria-label="First move" onClick={() => go(0)} />
            <IconButton name="angle-left" aria-label="Previous move" onClick={() => go(ply - 1)} />
            <span className={styles.plyCounter} data-testid="lichess-ply-counter">
              {ply} / {maxPly}
            </span>
            <IconButton name="angle-right" aria-label="Next move" onClick={() => go(ply + 1)} />
            <IconButton name="angle-double-right" aria-label="Last move" onClick={() => go(maxPly)} />
            <Button
              size="sm"
              variant="secondary"
              icon="exclamation-triangle"
              disabled={errorPlies.length === 0}
              onClick={() => go(nextErrorPly(errorPlies, ply)!)}
              tooltip="Jump to the analysed player's next mistake or blunder"
            >
              Next error ({errorPlies.length})
            </Button>
          </div>
        </div>
        <EvalChart
          positions={game.positions}
          currentPly={ply}
          onSelectPly={go}
          width={layout.chartWidth}
          height={layout.chartHeight}
          showClock={options.showClock}
          classified={classified}
        />
      </div>
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  main: css({ display: 'flex', gap: GAP, minHeight: 0, outline: 'none' }),
  side: css({ display: 'flex', flexDirection: 'column', gap: GAP / 2, minWidth: 0 }),
  info: css({ height: INFO_HEIGHT - GAP, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }),
  moveLine: css({ display: 'flex', gap: theme.spacing(2), alignItems: 'baseline', flexWrap: 'wrap' }),
  judgment: css({ color: theme.colors.error.text, fontWeight: theme.typography.fontWeightMedium }),
  risk: css({ color: theme.colors.text.secondary }),
  nav: css({ display: 'flex', alignItems: 'center', gap: theme.spacing(0.5) }),
  plyCounter: css({ margin: theme.spacing(0, 1), color: theme.colors.text.secondary }),
});
