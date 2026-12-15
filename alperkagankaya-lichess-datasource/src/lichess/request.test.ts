import { buildGamesRequest, clampMaxGames, describeRequestError, isValidUsername } from './request';

describe('buildGamesRequest', () => {
  it('calls the games export through the data proxy route', () => {
    const req = buildGamesRequest('/api/datasources/proxy/uid/abc', {
      username: 'EricRosen',
      maxGames: 10,
      speed: 'blitz',
    });
    expect(req.url).toBe('/api/datasources/proxy/uid/abc/lichess/api/games/user/EricRosen');
    expect(req.params).toEqual({
      max: 10,
      perfType: 'blitz',
      analysed: true,
      evals: true,
      clocks: true,
      opening: true,
    });
    expect(req.headers.Accept).toBe('application/x-ndjson');
  });

  it('asks for all three speeds when "all" is selected', () => {
    expect(buildGamesRequest('', { username: 'x1', maxGames: 5, speed: 'all' }).params.perfType).toBe(
      'bullet,blitz,rapid'
    );
  });
});

describe('clampMaxGames', () => {
  it('keeps the game count between 1 and 100', () => {
    expect(clampMaxGames(0)).toBe(20); // missing value -> default
    expect(clampMaxGames(-5)).toBe(1);
    expect(clampMaxGames(500)).toBe(100);
    expect(clampMaxGames(7.6)).toBe(8);
  });
});

describe('isValidUsername', () => {
  it('accepts normal names and rejects anything that could change the URL', () => {
    expect(isValidUsername('EricRosen')).toBe(true);
    expect(isValidUsername('some_user-1')).toBe(true);
    expect(isValidUsername('a')).toBe(false);
    expect(isValidUsername('../admin')).toBe(false);
    expect(isValidUsername('bob?max=1000')).toBe(false);
  });
});

describe('describeRequestError', () => {
  it('explains a missing user', () => {
    expect(describeRequestError({ status: 404 }, 'nobody')).toBe('Lichess user "nobody" was not found.');
  });

  it('explains rate limiting', () => {
    expect(describeRequestError({ status: 429 }, 'x')).toContain('rate limit');
  });

  it('says Lichess is unreachable for network and gateway errors', () => {
    for (const err of [{ status: 502 }, { status: 504 }, { status: 0 }, new Error('offline')]) {
      expect(describeRequestError(err, 'x')).toContain('Could not reach Lichess');
    }
  });

  it('shows the HTTP status for anything else', () => {
    expect(describeRequestError({ status: 500, statusText: 'Internal Server Error' }, 'x')).toBe(
      'Lichess request failed (HTTP 500 Internal Server Error).'
    );
  });
});
