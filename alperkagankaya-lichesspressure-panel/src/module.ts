import { PanelPlugin } from '@grafana/data';
import { LichessPanelOptions } from './types';
import { LichessPanel } from './components/LichessPanel';
import { DEFAULT_THRESHOLDS } from './analysis/blunders';

// Entry point: Grafana loads this file and reads the exported `plugin`.
// setPanelOptions builds the settings form in the panel editor.
export const plugin = new PanelPlugin<LichessPanelOptions>(LichessPanel).setPanelOptions((builder) => {
  return builder
    .addRadio({
      path: 'defaultView',
      name: 'Default view',
      description: 'Tab shown when the dashboard opens',
      defaultValue: 'game',
      settings: {
        options: [
          { value: 'game', label: 'Game' },
          { value: 'pressure', label: 'Time pressure' },
          { value: 'model', label: 'AI model' },
        ],
      },
    })
    .addRadio({
      path: 'boardTheme',
      name: 'Board theme',
      category: ['Board'],
      defaultValue: 'brown',
      settings: {
        options: [
          { value: 'brown', label: 'Brown' },
          { value: 'blue', label: 'Blue' },
          { value: 'green', label: 'Green' },
          { value: 'grey', label: 'Grey' },
        ],
      },
    })
    .addRadio({
      path: 'orientation',
      name: 'Board orientation',
      category: ['Board'],
      description: "Which side is at the bottom. 'Player' uses the side of the analysed user.",
      defaultValue: 'player',
      settings: {
        options: [
          { value: 'player', label: 'Player' },
          { value: 'white', label: 'White' },
          { value: 'black', label: 'Black' },
        ],
      },
    })
    .addBooleanSwitch({
      path: 'showClock',
      name: "Show player's clock",
      category: ['Board'],
      description: 'Draw the remaining clock time of the analysed player on the evaluation chart',
      defaultValue: true,
    })
    .addNumberInput({
      path: 'mistakeThreshold',
      name: 'Mistake threshold',
      category: ['Analysis'],
      description: 'A move is a mistake when it loses at least this many percentage points of winning chances',
      defaultValue: DEFAULT_THRESHOLDS.mistake,
      settings: { min: 1, max: 100, integer: true },
    })
    .addNumberInput({
      path: 'blunderThreshold',
      name: 'Blunder threshold',
      category: ['Analysis'],
      description: 'A move is a blunder when it loses at least this many percentage points of winning chances',
      defaultValue: DEFAULT_THRESHOLDS.blunder,
      settings: { min: 1, max: 100, integer: true },
    });
});
