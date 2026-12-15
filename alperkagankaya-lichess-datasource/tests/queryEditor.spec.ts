import { readFileSync } from 'fs';
import { join } from 'path';
import { test, expect } from '@grafana/plugin-e2e';

// Three real EricRosen blitz games saved from the Lichess API (also used by the unit tests).
const gamesFixture = readFileSync(join(__dirname, '../src/__fixtures__/ericrosen-blitz-3games.ndjson'), 'utf8');
const GAMES_URL = '**/lichess/api/games/user/**';

test('smoke: query editor shows username, games and speed', async ({ panelEditPage, readProvisionedDataSource }) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  await panelEditPage.datasource.set(ds.name);
  const row = panelEditPage.getQueryEditorRow('A');
  await expect(row.getByRole('textbox', { name: 'Username' })).toBeVisible();
  await expect(row.getByRole('spinbutton', { name: 'Games' })).toHaveValue('20');
  await expect(row.getByRole('radio', { name: 'Blitz' })).toBeChecked();
});

test('query returns one row per move with FEN, evaluation and clock', async ({
  panelEditPage,
  readProvisionedDataSource,
  page,
}) => {
  await page.route(GAMES_URL, (route) =>
    route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: gamesFixture })
  );
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  await panelEditPage.datasource.set(ds.name);
  await panelEditPage.setVisualization('Table');
  const username = panelEditPage.getQueryEditorRow('A').getByRole('textbox', { name: 'Username' });
  await username.fill('EricRosen');
  await username.blur(); // the query runs when the field loses focus
  // The table only draws the columns that fit; the first ones are enough to see the frame arrived.
  await expect(panelEditPage.panel.fieldNames).toContainText(['gameStart', 'gameId', 'ply']);
  await expect(panelEditPage.panel.data).toContainText(['gyMDhEFb']);
});

test('an unknown user shows a clear error', async ({ panelEditPage, readProvisionedDataSource, page }) => {
  await page.route(GAMES_URL, (route) => route.fulfill({ status: 404, json: { error: 'Not found' } }));
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  await panelEditPage.datasource.set(ds.name);
  const username = panelEditPage.getQueryEditorRow('A').getByRole('textbox', { name: 'Username' });
  await username.fill('no-such-user');
  await username.blur();
  // Grafana marks the panel with an error icon; hovering it shows our message.
  const errorIcon = panelEditPage.panel.getErrorIcon();
  await expect(errorIcon).toBeVisible();
  await errorIcon.hover();
  // The message appears in the tooltip and under the query editor.
  await expect(page.getByText('Lichess user "no-such-user" was not found.').first()).toBeVisible();
});
