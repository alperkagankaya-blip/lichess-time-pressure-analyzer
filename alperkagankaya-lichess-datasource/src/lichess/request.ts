import { LichessQuery, MAX_GAMES_LIMIT, SpeedFilter } from '../types';

/** Path prefix of the data proxy route declared in plugin.json. */
export const ROUTE_PATH = '/lichess';

// Lichess usernames: 2-30 letters, digits, "_" or "-". Checking this also stops "../" tricks in the URL.
const USERNAME_PATTERN = /^[A-Za-z0-9_-]{2,30}$/;

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}

export function speedToPerfType(speed: SpeedFilter): string {
  return speed === 'all' ? 'bullet,blitz,rapid' : speed;
}

export function clampMaxGames(n: number | undefined): number {
  if (!n || !Number.isFinite(n)) {
    return 20;
  }
  return Math.min(MAX_GAMES_LIMIT, Math.max(1, Math.round(n)));
}

/**
 * Builds the request for GET /api/games/user/{username}.
 * `proxyUrl` is the Grafana data proxy URL of this data source instance.
 */
export function buildGamesRequest(proxyUrl: string, query: Pick<LichessQuery, 'username' | 'maxGames' | 'speed'>) {
  return {
    url: `${proxyUrl}${ROUTE_PATH}/api/games/user/${encodeURIComponent(query.username)}`,
    params: {
      max: clampMaxGames(query.maxGames),
      perfType: speedToPerfType(query.speed),
      analysed: true, // only games with computer analysis (we need the evaluations)
      evals: true,
      clocks: true,
      opening: true,
    },
    headers: { Accept: 'application/x-ndjson' },
    responseType: 'text' as const,
    showErrorAlert: false, // we show our own message in the panel instead of a toast
  };
}

/** The parts of a failed request we look at (Grafana's FetchError has these). */
interface FailedRequest {
  status?: number;
  statusText?: string;
}

/** Turns an HTTP failure into a message a user can act on. */
export function describeRequestError(err: unknown, username: string): string {
  const status = (err as FailedRequest | undefined)?.status;
  switch (status) {
    case 404:
      return `Lichess user "${username}" was not found.`;
    case 429:
      return 'Lichess rate limit reached (HTTP 429). Wait a minute and run the query again.';
    case undefined:
    case 0:
    case 502:
    case 503:
    case 504:
      return 'Could not reach Lichess. Check your internet connection and the Lichess URL in the data source settings.';
    default: {
      const text = (err as FailedRequest).statusText;
      return `Lichess request failed (HTTP ${status}${text ? ` ${text}` : ''}).`;
    }
  }
}
