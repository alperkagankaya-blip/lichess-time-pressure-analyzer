// force timezone to UTC to allow tests to work regardless of local timezone
// generally used by snapshots, but can affect specific tests
process.env.TZ = 'UTC';

module.exports = {
  // Jest configuration provided by Grafana scaffolding
  ...require('./.config/jest.config'),
  // Grafana's UI libraries leave a timer running after the tests finish,
  // which keeps Jest alive forever. Exit once all tests are done.
  forceExit: true,
};
