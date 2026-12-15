import { test, expect } from '@grafana/plugin-e2e';

test('smoke: config editor shows the Lichess URL field with the public default', async ({
  createDataSourceConfigPage,
  readProvisionedDataSource,
  page,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  await createDataSourceConfigPage({ type: ds.type });
  await expect(page.getByRole('textbox', { name: 'Lichess URL' })).toHaveValue('https://lichess.org');
});

test('"Save & test" succeeds when Lichess answers', async ({
  createDataSourceConfigPage,
  readProvisionedDataSource,
  selectors,
  page,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  const configPage = await createDataSourceConfigPage({ type: ds.type });
  const statusPath = `${selectors.apis.DataSource.proxy(configPage.datasource.uid, configPage.datasource.id.toString())}/lichess/api/users/status`;
  // Fake Lichess' answer so the test does not depend on the internet.
  await page.route(`**${statusPath}*`, (route) =>
    route.fulfill({ status: 200, json: [{ id: 'lichess', online: true }] })
  );
  await expect(configPage.saveAndTest({ path: statusPath })).toBeOK();
  await expect(configPage).toHaveAlert('success', { hasText: 'Connected to Lichess' });
});

test('"Save & test" explains when Lichess cannot be reached', async ({
  createDataSourceConfigPage,
  readProvisionedDataSource,
  selectors,
  page,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  const configPage = await createDataSourceConfigPage({ type: ds.type });
  const statusPath = `${selectors.apis.DataSource.proxy(configPage.datasource.uid, configPage.datasource.id.toString())}/lichess/api/users/status`;
  // 502 is what Grafana's data proxy returns when the target server is down.
  await page.route(`**${statusPath}*`, (route) => route.fulfill({ status: 502, body: 'Bad Gateway' }));
  await expect(configPage.saveAndTest({ path: statusPath })).not.toBeOK();
  await expect(configPage).toHaveAlert('error', { hasText: 'Could not reach Lichess' });
});
