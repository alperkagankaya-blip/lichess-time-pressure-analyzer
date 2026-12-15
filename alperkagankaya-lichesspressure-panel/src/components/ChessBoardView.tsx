import React, { useMemo } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { BOARD_THEMES, BoardTheme } from '../types';

interface Props {
  fen: string;
  /** FEN before the last move, used to find and highlight the last move's squares. */
  previousFen?: string;
  lastMoveSan?: string;
  orientation: 'white' | 'black';
  theme: BoardTheme;
  size: number;
}

/**
 * Finds the from/to squares of the last move by replaying it with chess.js.
 * Returns undefined at the start position or if the move cannot be replayed.
 */
export function lastMoveSquares(previousFen?: string, san?: string): { from: string; to: string } | undefined {
  if (!previousFen || !san) {
    return undefined;
  }
  try {
    const move = new Chess(previousFen).move(san);
    return { from: move.from, to: move.to };
  } catch {
    return undefined;
  }
}

// Read-only board: pieces cannot be dragged, it only shows the selected position.
export const ChessBoardView = ({ fen, previousFen, lastMoveSan, orientation, theme, size }: Props) => {
  const colors = BOARD_THEMES[theme];
  const squareStyles = useMemo(() => {
    const last = lastMoveSquares(previousFen, lastMoveSan);
    const highlight = { backgroundColor: 'rgba(155, 199, 0, 0.41)' };
    return last ? { [last.from]: highlight, [last.to]: highlight } : {};
  }, [previousFen, lastMoveSan]);

  return (
    <div
      style={{ width: size, height: size }}
      data-testid="lichess-board"
      data-fen={fen}
      data-orientation={orientation}
    >
      <Chessboard
        options={{
          id: 'lichess-time-pressure-board',
          position: fen,
          boardOrientation: orientation,
          lightSquareStyle: { backgroundColor: colors.light },
          darkSquareStyle: { backgroundColor: colors.dark },
          squareStyles,
          allowDragging: false,
          allowDrawingArrows: false,
          animationDurationInMs: 150,
        }}
      />
    </div>
  );
};
