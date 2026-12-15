import { of, throwError } from 'rxjs';
import { DataQueryRequest, DataSourceInstanceSettings } from '@grafana/data';
import { DataSource } from './datasource';
import { LichessDataSourceOptions, LichessQuery } from './types';
import { scholarsMate } from './__fixtures__/scholarsMate';

// Replace Grafana's HTTP client so the tests never call the real Lichess.
const fetchMock = jest.fn();
jest.mock('@grafana/runtime', () => ({
  getBackendSrv: () => ({ fetch: fetchMock }),
  getTemplateSrv: () => ({ replace: (value: string) => value.replace('$username', 'hero') }),
}));

const settings = {
  id: 1,
  uid: 'lichess',
  url: '/api/datasources/proxy/uid/lichess',
  jsonData: { lichessUrl: 'https://lichess.org' },
} as unknown as DataSourceInstanceSettings<LichessDataSourceOptions>;

function request(targets: Array<Partial<LichessQuery>>) {
  return { targets, scopedVars: {} } as unknown as DataQueryRequest<LichessQuery>;
}

describe('DataSource.query', () => {
  beforeEach(() => fetchMock.mockReset());

  it('turns the Lichess response into a data frame', async () => {
    fetchMock.mockReturnValue(of({ data: JSON.stringify(scholarsMate) + '\n' }));
    const ds = new DataSource(settings);

    const res = await ds.query(request([{ refId: 'A', username: '$username', maxGames: 5, speed: 'blitz' }]));

    expect(fetchMock.mock.calls[0][0].url).toBe('/api/datasources/proxy/uid/lichess/lichess/api/games/user/hero');
    expect(res.errors).toBeUndefined();
    expect(res.data).toHaveLength(1);
    expect(res.data[0].length).toBe(8);
  });

  it('reports an unknown user as a query error', async () => {
    fetchMock.mockReturnValue(throwError(() => ({ status: 404, statusText: 'Not Found' })));
    const ds = new DataSource(settings);

    const res = await ds.query(request([{ refId: 'A', username: 'nobody', maxGames: 5, speed: 'blitz' }]));

    expect(res.data).toEqual([]);
    expect(res.errors).toEqual([{ refId: 'A', message: 'Lichess user "nobody" was not found.' }]);
  });

  it('reports that Lichess cannot be reached', async () => {
    fetchMock.mockReturnValue(throwError(() => ({ status: 502, statusText: 'Bad Gateway' })));
    const ds = new DataSource(settings);

    const res = await ds.query(request([{ refId: 'A', username: 'hero', maxGames: 5, speed: 'blitz' }]));

    expect(res.errors?.[0].message).toContain('Could not reach Lichess');
  });

  it('uses default games and speed when the query does not set them', async () => {
    fetchMock.mockReturnValue(of({ data: '' }));
    const ds = new DataSource(settings);

    const res = await ds.query(request([{ refId: 'A', username: 'hero' }]));

    expect(fetchMock.mock.calls[0][0].params).toMatchObject({ max: 20, perfType: 'blitz' });
    expect(res.data[0].meta?.notices?.[0].text).toBe('No computer-analysed blitz games found for hero.');
  });

  it('does not call Lichess when the username is empty', async () => {
    const ds = new DataSource(settings);
    const res = await ds.query(request([{ refId: 'A', username: '  ', maxGames: 5, speed: 'blitz' }]));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.data).toEqual([]);
  });
});

describe('DataSource.testDatasource', () => {
  beforeEach(() => fetchMock.mockReset());

  it('succeeds when Lichess answers', async () => {
    fetchMock.mockReturnValue(of({ data: [] }));
    const result = await new DataSource(settings).testDatasource();
    expect(result.status).toBe('success');
  });

  it('fails with a clear message when Lichess is down', async () => {
    fetchMock.mockReturnValue(throwError(() => ({ status: 502 })));
    const result = await new DataSource(settings).testDatasource();
    expect(result).toEqual({ status: 'error', message: expect.stringContaining('Could not reach Lichess') });
  });
});
