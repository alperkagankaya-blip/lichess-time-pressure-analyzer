import { DataSourcePlugin } from '@grafana/data';
import { DataSource } from './datasource';
import { ConfigEditor } from './components/ConfigEditor';
import { QueryEditor } from './components/QueryEditor';
import { LichessQuery, LichessDataSourceOptions } from './types';

// Entry point: registers the data source class, its settings page and its query editor with Grafana.
export const plugin = new DataSourcePlugin<DataSource, LichessQuery, LichessDataSourceOptions>(DataSource)
  .setConfigEditor(ConfigEditor)
  .setQueryEditor(QueryEditor);
