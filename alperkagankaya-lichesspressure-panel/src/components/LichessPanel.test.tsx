import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DataFrame, getDefaultTimeRange, LoadingState, PanelProps } from '@grafana/data';
import { LichessPanel } from './LichessPanel';
import { computeLayout, GameView, nextErrorPly } from './GameView';
import { ModelView } from './ModelView';
import { lastMoveSquares } from './ChessBoardView';
import { plyFromX } from './EvalChart';
import { LichessPanelOptions } from '../types';
import { makeLichessFrame, scholarsMate, scholarsMateBlack, shortGame } from '../testUtils';
import { framesToGames } from '../data/games';
import { DEFAULT_THRESHOLDS } from '../analysis/blunders';
import { trainModel } from '../ai/model';
import { logistic, simulatedGames } from '../ai/testData';

// The real board library draws a lot of DOM; a stand-in is enough to check what we pass to it.
jest.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: { boardOrientation: string } }) => (
    <div data-testid="mock-board" data-orientation={options.boardOrientation} />
  ),
}));

const defaultOptions: LichessPanelOptions = {
  defaultView: 'game',
  boardTheme: 'brown',
  orientation: 'player',
  showClock: true,
  mistakeThreshold: 10,
  blunderThreshold: 15,
};
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function renderPanel(
  series: DataFrame[],
  options: Partial<LichessPanelOptions> = {},
  errors?: Array<{ message: string }>
) {
  const props = {
    data: { series, state: LoadingState.Done, timeRange: getDefaultTimeRange(), errors },
    options: { ...defaultOptions, ...options },
    width: 900,
    height: 400,
  } as unknown as PanelProps<LichessPanelOptions>;
  return render(<LichessPanel {...props} />);
}

const board = () => screen.getByTestId('lichess-board');

describe('LichessPanel', () => {
  it('always shows the developer credit line', () => {
    renderPanel([]);
    expect(screen.getByTestId('lichess-credit')).toHaveTextContent('Developed by Alper Kağan Kaya, Fall 2026');
  });

  it('explains what to do when there is no data', () => {
    renderPanel([]);
    expect(screen.getByTestId('lichess-empty')).toBeInTheDocument();
  });

  it('shows data source errors inside the panel', () => {
    renderPanel([], {}, [{ message: 'Could not reach Lichess.' }]);
    expect(screen.getByTestId('lichess-query-error')).toHaveTextContent('Could not reach Lichess.');
  });

  it('starts at the initial position of the first game', () => {
    renderPanel([makeLichessFrame([scholarsMate, shortGame])]);
    expect(board()).toHaveAttribute('data-fen', START_FEN);
    expect(screen.getByTestId('lichess-move-info')).toHaveTextContent('Start position');
  });

  it('steps through the moves with the buttons and the keyboard', () => {
    renderPanel([makeLichessFrame([scholarsMate])]);
    fireEvent.click(screen.getByRole('button', { name: 'Next move' }));
    expect(screen.getByTestId('lichess-move-info')).toHaveTextContent('1. e4');
    expect(screen.getByTestId('lichess-move-info')).toHaveTextContent('Eval +0.3');

    fireEvent.keyDown(screen.getByLabelText(/Game viewer/), { key: 'End' });
    expect(screen.getByTestId('lichess-move-info')).toHaveTextContent('4. Qxf7#');
    expect(screen.getByTestId('lichess-ply-counter')).toHaveTextContent('7 / 7');

    fireEvent.keyDown(screen.getByLabelText(/Game viewer/), { key: 'ArrowLeft' });
    expect(screen.getByTestId('lichess-move-info')).toHaveTextContent('3… Nf6');
    expect(screen.getByTestId('lichess-move-info')).toHaveTextContent('Clock 0:15');
    expect(screen.getByTestId('lichess-move-info')).toHaveTextContent('Blunder (−49% win chance, 2:52 to think)');
  });

  it('jumps to the clicked move on the evaluation chart', () => {
    renderPanel([makeLichessFrame([scholarsMate])]);
    const chart = screen.getByTestId('eval-chart');
    const width = Number(chart.getAttribute('width'));
    // jsdom has no layout, so tell the chart where it is on screen.
    chart.getBoundingClientRect = () => ({ left: 0, top: 0, width, height: 100 }) as DOMRect;

    fireEvent.click(chart, { clientX: width - 4 }); // right edge = last move
    expect(screen.getByTestId('lichess-ply-counter')).toHaveTextContent('7 / 7');
    expect(board().getAttribute('data-fen')).toContain('Qpp'); // queen on f7
  });

  it('shows the board from the analysed player’s side by default', () => {
    const { rerender } = renderPanel([makeLichessFrame([shortGame])]);
    expect(screen.getByTestId('mock-board')).toHaveAttribute('data-orientation', 'black');
    rerender(
      <LichessPanel
        {...({
          data: { series: [makeLichessFrame([shortGame])], state: LoadingState.Done, timeRange: getDefaultTimeRange() },
          options: { ...defaultOptions, orientation: 'white' },
          width: 900,
          height: 400,
        } as unknown as PanelProps<LichessPanelOptions>)}
      />
    );
    expect(screen.getByTestId('mock-board')).toHaveAttribute('data-orientation', 'white');
  });
});

describe('LichessPanel analysis', () => {
  it('marks our own errors on the chart and jumps to them with "Next error"', () => {
    renderPanel([makeLichessFrame([scholarsMateBlack])]);
    expect(screen.getByTestId('eval-marker-6')).toBeInTheDocument(); // 3…Nf6??
    fireEvent.click(screen.getByRole('button', { name: /Next error \(1\)/ }));
    expect(screen.getByTestId('lichess-ply-counter')).toHaveTextContent('6 / 7');
  });

  it('shows the time-pressure tab and opens a worst move on the board', () => {
    renderPanel([makeLichessFrame([scholarsMateBlack])]);
    fireEvent.click(screen.getByRole('tab', { name: /Time pressure/ }));

    expect(screen.getByTestId('pressure-verdict')).toHaveTextContent('Not enough data yet'); // only 3 moves
    expect(screen.getByTestId('pressure-chart')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /3… Nf6/ }));
    expect(screen.getByTestId('lichess-ply-counter')).toHaveTextContent('6 / 7');
    expect(screen.getByTestId('lichess-move-info')).toHaveTextContent('Blunder');
  });

  it('opens on the tab chosen in the panel options', () => {
    renderPanel([makeLichessFrame([scholarsMateBlack])], { defaultView: 'pressure' });
    expect(screen.getByTestId('pressure-view')).toBeInTheDocument();
  });
});

describe('AI model', () => {
  it('has its own tab that asks for more games when there is too little data', () => {
    renderPanel([makeLichessFrame([scholarsMateBlack])]);
    fireEvent.click(screen.getByRole('tab', { name: /AI model/ }));
    expect(screen.getByTestId('model-verdict')).toHaveAttribute('data-verdict', 'not-enough-data');
    expect(screen.getByTestId('model-view')).toHaveTextContent('Load more games');
  });

  it('shows the verdict, the effect of every factor and the risk curve', () => {
    const report = trainModel(
      simulatedGames(60, (share) => logistic(-3.5 + 3 * (1 - share))),
      DEFAULT_THRESHOLDS
    );
    render(<ModelView report={report} name="Hero" width={1000} height={500} />);
    expect(screen.getByTestId('model-verdict')).toHaveAttribute('data-verdict', 'more-errors');
    expect(screen.getByTestId('model-coef-clockShare')).toHaveTextContent('Less time — like-for-like');
    expect(screen.getByTestId('model-coef-moveNumber')).toBeInTheDocument();
    expect(screen.getByTestId('model-coef-naive')).toHaveTextContent('Less time — all moves mixed');
    expect(screen.getByTestId('model-risk-curve')).toBeInTheDocument();
    expect(screen.getByTestId('model-notes')).toHaveTextContent('AUC');
  });

  it("shows the model's risk for the player's move in the game viewer", () => {
    const games = framesToGames([makeLichessFrame([scholarsMateBlack])]);
    const props = {
      games,
      game: games[0],
      onSelect: () => {},
      options: defaultOptions,
      thresholds: DEFAULT_THRESHOLDS,
      predictions: new Map([['game-3:6', 0.123]]),
      width: 900,
      height: 330,
    };
    const { rerender } = render(<GameView {...props} ply={6} />);
    expect(screen.getByTestId('lichess-ai-risk')).toHaveTextContent('AI risk 12.3%');
    // The opponent's moves are not part of the model.
    rerender(<GameView {...props} ply={5} />);
    expect(screen.queryByTestId('lichess-ai-risk')).not.toBeInTheDocument();
  });
});

describe('nextErrorPly', () => {
  it('finds the next error and wraps around', () => {
    expect(nextErrorPly([6, 20, 41], 6)).toBe(20);
    expect(nextErrorPly([6, 20, 41], 41)).toBe(6);
    expect(nextErrorPly([], 3)).toBeUndefined();
  });
});

describe('lastMoveSquares', () => {
  it('finds the from/to squares of a move', () => {
    expect(lastMoveSquares(START_FEN, 'Nf3')).toEqual({ from: 'g1', to: 'f3' });
  });

  it('returns nothing for the start position or an impossible move', () => {
    expect(lastMoveSquares(undefined, '')).toBeUndefined();
    expect(lastMoveSquares(START_FEN, 'Qxf7')).toBeUndefined();
  });
});

describe('plyFromX', () => {
  it('maps the chart’s x position to the nearest move', () => {
    expect(plyFromX(4, 108, 10)).toBe(0); // left padding
    expect(plyFromX(54, 108, 10)).toBe(5); // middle
    expect(plyFromX(500, 108, 10)).toBe(10); // past the end is clamped
  });
});

describe('computeLayout', () => {
  it('puts the board beside the chart on wide panels', () => {
    const layout = computeLayout(900, 400);
    expect(layout.wide).toBe(true);
    expect(layout.board).toBe(400); // limited by the height it gets
    expect(layout.sideWidth).toBe(900 - 400 - 8);
  });

  it('stacks board and chart on narrow panels', () => {
    const layout = computeLayout(400, 800);
    expect(layout.wide).toBe(false);
    expect(layout.board).toBeLessThanOrEqual(400);
  });
});
