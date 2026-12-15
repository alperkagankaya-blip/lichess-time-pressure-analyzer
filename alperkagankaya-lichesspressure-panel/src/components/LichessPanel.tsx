import React, { useMemo, useState } from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2, PanelProps } from '@grafana/data';
import { Alert, Tab, TabsBar, useStyles2 } from '@grafana/ui';
import { LichessPanelOptions, PanelView } from '../types';
import { framesToGames } from '../data/games';
import { DEFAULT_THRESHOLDS, Thresholds } from '../analysis/blunders';
import { analyseTimePressure } from '../analysis/timePressure';
import { playerName } from '../analysis/describe';
import { GameView } from './GameView';
import { PressureView } from './PressureView';
import { ModelView } from './ModelView';
import { trainModel } from '../ai/model';
import { CreditFooter } from './CreditFooter';

type Props = PanelProps<LichessPanelOptions>;

const FOOTER_HEIGHT = 24;
const TABS_HEIGHT = 40;

// Main panel: three tabs ("Game", "Time pressure" and "AI model") that share the selected game and move.
export const LichessPanel = ({ data, options, width, height }: Props) => {
  const styles = useStyles2(getStyles);
  const games = useMemo(() => framesToGames(data.series), [data.series]);

  const thresholds: Thresholds = useMemo(
    () => ({
      mistake: options.mistakeThreshold ?? DEFAULT_THRESHOLDS.mistake,
      blunder: options.blunderThreshold ?? DEFAULT_THRESHOLDS.blunder,
    }),
    [options.mistakeThreshold, options.blunderThreshold]
  );
  const report = useMemo(() => analyseTimePressure(games, thresholds), [games, thresholds]);
  // The AI model is trained in the browser whenever the games or thresholds change.
  const model = useMemo(() => trainModel(games, thresholds), [games, thresholds]);
  const name = playerName(games);

  // The tab the user clicked; until then the "Default view" option decides.
  const [clickedView, setClickedView] = useState<PanelView | undefined>(undefined);
  const view = clickedView ?? options.defaultView ?? 'game';

  // Selected game and move are kept together, so picking another game starts it at move 0.
  const [selection, setSelection] = useState<{ gameId?: string; ply: number }>({ ply: 0 });
  // Fall back to the first game when nothing (or a game that no longer exists) is selected.
  const game = games.find((g) => g.id === selection.gameId) ?? games[0];
  const maxPly = game ? game.positions[game.positions.length - 1].ply : 0;
  const ply = game && game.id === selection.gameId ? Math.min(selection.ply, maxPly) : 0;

  const select = (gameId: string, newPly: number) => setSelection({ gameId, ply: newPly });
  const errors = data.errors ?? [];
  const contentHeight = height - FOOTER_HEIGHT - TABS_HEIGHT;

  return (
    <div className={styles.wrapper} style={{ width, height }}>
      {errors.map((err, i) => (
        <Alert key={i} severity="error" title="Query failed" data-testid="lichess-query-error">
          {err.message}
        </Alert>
      ))}

      {!game ? (
        errors.length === 0 && (
          <div className={styles.empty} data-testid="lichess-empty">
            No Lichess games to show. Use the Lichess data source and enter a username.
          </div>
        )
      ) : (
        <>
          <TabsBar className={styles.tabs}>
            <Tab label="Game" icon="apps" active={view === 'game'} onChangeTab={() => setClickedView('game')} />
            <Tab
              label="Time pressure"
              icon="clock-nine"
              active={view === 'pressure'}
              onChangeTab={() => setClickedView('pressure')}
            />
            <Tab
              label="AI model"
              icon="ai-sparkle"
              active={view === 'model'}
              onChangeTab={() => setClickedView('model')}
            />
          </TabsBar>
          {view === 'game' ? (
            <GameView
              games={games}
              game={game}
              ply={ply}
              onSelect={select}
              options={options}
              thresholds={thresholds}
              predictions={model.predictions}
              width={width}
              height={contentHeight}
            />
          ) : view === 'model' ? (
            <ModelView report={model} name={name} width={width} height={contentHeight} />
          ) : (
            <PressureView
              report={report}
              games={games}
              name={name}
              thresholds={thresholds}
              width={width}
              height={contentHeight}
              onSelectMove={(gameId, movePly) => {
                select(gameId, movePly);
                setClickedView('game');
              }}
            />
          )}
        </>
      )}
      <div className={styles.spacer} />
      <CreditFooter />
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  wrapper: css({ display: 'flex', flexDirection: 'column', overflow: 'hidden' }),
  tabs: css({ height: TABS_HEIGHT - 8, marginBottom: theme.spacing(1) }),
  empty: css({ color: theme.colors.text.secondary, padding: theme.spacing(1) }),
  spacer: css({ flex: 1 }),
});
