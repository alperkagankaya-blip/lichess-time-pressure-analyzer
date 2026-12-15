import { lastValueFrom } from 'rxjs';
import {
  CoreApp,
  DataFrame,
  DataQueryError,
  DataQueryRequest,
  DataQueryResponse,
  DataSourceApi,
  DataSourceInstanceSettings,
  ScopedVars,
} from '@grafana/data';
import { getBackendSrv, getTemplateSrv } from '@grafana/runtime';

import { DEFAULT_QUERY, LichessDataSourceOptions, LichessQuery, withDefaults } from './types';
import { gameToRows, parseNdjson, rowsToFrame } from './lichess/parse';
import { buildGamesRequest, describeRequestError, isValidUsername, ROUTE_PATH } from './lichess/request';

export class DataSource extends DataSourceApi<LichessQuery, LichessDataSourceOptions> {
  /** Grafana data proxy URL for this data source, e.g. /api/datasources/proxy/uid/<uid>. */
  proxyUrl: string;
  lichessUrl?: string;

  constructor(instanceSettings: DataSourceInstanceSettings<LichessDataSourceOptions>) {
    super(instanceSettings);
    this.proxyUrl = instanceSettings.url ?? '';
    this.lichessUrl = instanceSettings.jsonData.lichessUrl;
  }

  getDefaultQuery(_: CoreApp): Partial<LichessQuery> {
    return DEFAULT_QUERY;
  }

  /** Skip queries without a username, so nothing is sent while the user is still typing. */
  filterQuery(query: LichessQuery): boolean {
    return !query.hide && !!query.username?.trim();
  }

  /** Called by Grafana every time a panel using this data source refreshes. */
  async query(options: DataQueryRequest<LichessQuery>): Promise<DataQueryResponse> {
    const data: DataFrame[] = [];
    const errors: DataQueryError[] = [];

    // Run all queries (A, B, ...) in parallel; one failing query does not hide the others.
    await Promise.all(
      options.targets
        .filter((t) => this.filterQuery(t))
        .map(async (target) => {
          try {
            data.push(await this.runQuery(target, options.scopedVars));
          } catch (err) {
            errors.push({ refId: target.refId, message: err instanceof Error ? err.message : String(err) });
          }
        })
    );

    return { data, errors: errors.length ? errors : undefined };
  }

  private async runQuery(rawTarget: LichessQuery, scopedVars: ScopedVars): Promise<DataFrame> {
    const target = withDefaults(rawTarget);
    // Replace dashboard variables such as $username.
    const username = getTemplateSrv().replace(target.username, scopedVars).trim();
    if (!isValidUsername(username)) {
      throw new Error(`"${username}" is not a valid Lichess username.`);
    }

    let text: string;
    try {
      const response = await lastValueFrom(
        getBackendSrv().fetch<string>(buildGamesRequest(this.proxyUrl, { ...target, username }))
      );
      text = response.data;
    } catch (err) {
      throw new Error(describeRequestError(err, username));
    }

    const games = parseNdjson(text);
    const frame = rowsToFrame(
      games.flatMap((game) => gameToRows(game, username)),
      target.refId
    );
    if (games.length === 0) {
      frame.meta = {
        notices: [{ severity: 'info', text: `No computer-analysed ${target.speed} games found for ${username}.` }],
      };
    }
    return frame;
  }

  /** "Save & test" button on the data source settings page. */
  async testDatasource() {
    if (!this.lichessUrl) {
      return { status: 'error', message: 'Enter the Lichess URL and save.' };
    }
    try {
      await lastValueFrom(
        getBackendSrv().fetch({
          url: `${this.proxyUrl}${ROUTE_PATH}/api/users/status`,
          params: { ids: 'lichess' },
          showErrorAlert: false,
        })
      );
      return { status: 'success', message: `Connected to Lichess at ${this.lichessUrl}` };
    } catch (err) {
      return { status: 'error', message: describeRequestError(err, 'lichess') };
    }
  }
}
