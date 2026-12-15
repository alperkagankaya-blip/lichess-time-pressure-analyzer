// Options the user can change in the panel editor (right-hand side in Grafana).

export type BoardTheme = 'brown' | 'blue' | 'green' | 'grey';

/** "player" shows the board from the side of the user whose games were loaded. */
export type BoardOrientation = 'player' | 'white' | 'black';

/** Which tab the panel opens with. */
export type PanelView = 'game' | 'pressure' | 'model';

export interface LichessPanelOptions {
  defaultView: PanelView;
  boardTheme: BoardTheme;
  orientation: BoardOrientation;
  /** Draw the analysed player's remaining clock on the evaluation chart. */
  showClock: boolean;
  /** Winning-chance drop (percentage points) that makes a move a mistake. */
  mistakeThreshold: number;
  /** Winning-chance drop (percentage points) that makes a move a blunder. */
  blunderThreshold: number;
}

/** Light / dark square colours of each board theme. */
export const BOARD_THEMES: Record<BoardTheme, { light: string; dark: string }> = {
  brown: { light: '#f0d9b5', dark: '#b58863' },
  blue: { light: '#dee3e6', dark: '#8ca2ad' },
  green: { light: '#eeeed2', dark: '#769656' },
  grey: { light: '#e0e0e0', dark: '#9e9e9e' },
};
