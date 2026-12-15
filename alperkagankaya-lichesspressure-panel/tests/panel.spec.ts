import { readFileSync } from 'fs';
import { join } from 'path';
import { Page } from '@playwright/test';
import { test, expect } from '@grafana/plugin-e2e';

// Three real EricRosen blitz games from the Lichess API, served instead of the live API
// so the tests always see the same data.
const gamesFixture = readFileSync(join(__dirname, 'fixtures/ericrosen-blitz-3games.ndjson'), 'utf8');
const GAMES_URL = '**/lichess/api/games/user/**';
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

async function serveGames(page: Page) {
  await page.route(GAMES_URL, (route) =>
    route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: gamesFixture })
  );
}

test('shows the board, the chart and the developer credit', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  await serveGames(page);
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '1' });
  const panel = panelEditPage.panel.locator;

  await expect(panel.getByTestId('lichess-board')).toHaveAttribute('data-fen', START_FEN);
  await expect(panel.getByTestId('eval-chart')).toBeVisible();
  await expect(panel.getByTestId('lichess-credit')).toHaveText('Developed by Alper Kağan Kaya, Fall 2026');
});

test('clicking the evaluation chart moves the board to that position', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  await serveGames(page);
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panel = (await gotoPanelEditPage({ dashboard, id: '1' })).panel.locator;
  const chart = panel.getByTestId('eval-chart');
  const box = (await chart.boundingBox())!;

  await chart.click({ position: { x: box.width - 5, y: box.height / 2 } }); // right edge = final move
  await expect(panel.getByTestId('lichess-ply-counter')).toHaveText('95 / 95');
  await expect(panel.getByTestId('lichess-board')).not.toHaveAttribute('data-fen', START_FEN);

  await panel.getByRole('button', { name: 'First move' }).click();
  await expect(panel.getByTestId('lichess-board')).toHaveAttribute('data-fen', START_FEN);
});

test('board orientation option flips the board', async ({ gotoPanelEditPage, readProvisionedDashboard, page }) => {
  await serveGames(page);
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '1' });
  const board = panelEditPage.panel.locator.getByTestId('lichess-board');

  await expect(board).toHaveAttribute('data-orientation', 'white'); // EricRosen has White in the first game
  // Board options live in their own "Board" group of the options pane.
  const boardOptions = panelEditPage.getCustomOptions('Board');
  if (!(await boardOptions.isExpanded())) {
    await boardOptions.expand();
  }
  await boardOptions.getRadioGroup('Board orientation').check('Black');
  await expect(board).toHaveAttribute('data-orientation', 'black');
});

test('shows the data source error inside the panel', async ({ gotoPanelEditPage, readProvisionedDashboard, page }) => {
  await page.route(GAMES_URL, (route) => route.fulfill({ status: 404, json: { error: 'Not found' } }));
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panel = (await gotoPanelEditPage({ dashboard, id: '1' })).panel.locator;

  await expect(panel.getByTestId('lichess-query-error')).toContainText('Lichess user "EricRosen" was not found.');
  await expect(panel.getByTestId('lichess-credit')).toBeVisible();
});

test('time pressure tab answers the question and opens a move on the board', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  await serveGames(page);
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panel = (await gotoPanelEditPage({ dashboard, id: '1' })).panel.locator;

  await panel.getByRole('tab', { name: 'Time pressure' }).click();
  await expect(panel.getByTestId('pressure-verdict')).toBeVisible();
  await expect(panel.getByTestId('pressure-chart')).toBeVisible();
  await expect(panel.getByTestId('lichess-credit')).toBeVisible();

  // If there is a worst move, clicking it shows it on the board.
  const worst = panel.getByTestId('pressure-view').getByRole('button');
  if ((await worst.count()) > 0) {
    await worst.first().click();
    await expect(panel.getByTestId('lichess-move-info')).toContainText(/Mistake|Blunder/);
  }
});

test('AI model tab trains in the browser and explains when it needs more games', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  await serveGames(page);
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panel = (await gotoPanelEditPage({ dashboard, id: '1' })).panel.locator;

  await panel.getByRole('tab', { name: 'AI model' }).click();
  // The 3 mocked games are below the model's minimum, so it must say so instead of guessing.
  await expect(panel.getByTestId('model-verdict')).toHaveAttribute('data-verdict', 'not-enough-data');
  await expect(panel.getByTestId('model-view')).toContainText('Load more games');
  await expect(panel.getByTestId('lichess-credit')).toBeVisible();
});
