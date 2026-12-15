import { DataSourceJsonData } from '@grafana/data';
import { DataQuery } from '@grafana/schema';

/** Game speeds the user can pick in the query editor. "all" means bullet + blitz + rapid. */
export type SpeedFilter = 'all' | 'bullet' | 'blitz' | 'rapid';

/** One query in a Grafana panel: whose games, how many and which speed. */
export interface LichessQuery extends DataQuery {
  username: string;
  maxGames: number;
  speed: SpeedFilter;
}

export const MAX_GAMES_LIMIT = 100;

export const DEFAULT_QUERY = {
  username: '',
  maxGames: 20,
  speed: 'blitz',
} satisfies Partial<LichessQuery>;

/**
 * Fills in missing fields. Grafana does not always apply getDefaultQuery
 * (e.g. when an existing query is switched to this data source), so we never rely on it alone.
 */
export function withDefaults(query: Partial<LichessQuery> & Pick<LichessQuery, 'refId'>): LichessQuery {
  return {
    ...query,
    username: query.username ?? DEFAULT_QUERY.username,
    maxGames: query.maxGames ?? DEFAULT_QUERY.maxGames, // NaN while the field is being edited; clampMaxGames handles it
    speed: query.speed ?? DEFAULT_QUERY.speed,
  };
}

/** Settings saved on the data source (Connections → Data sources → Lichess). */
export interface LichessDataSourceOptions extends DataSourceJsonData {
  /** Base URL of the Lichess server. Grafana's data proxy forwards requests here (see routes in plugin.json). */
  lichessUrl?: string;
}

export const DEFAULT_LICHESS_URL = 'https://lichess.org';
