import React, { ChangeEvent } from 'react';
import { InlineField, Input, RadioButtonGroup, Stack } from '@grafana/ui';
import { QueryEditorProps, SelectableValue } from '@grafana/data';
import { DataSource } from '../datasource';
import { LichessDataSourceOptions, LichessQuery, MAX_GAMES_LIMIT, SpeedFilter, withDefaults } from '../types';

type Props = QueryEditorProps<DataSource, LichessQuery, LichessDataSourceOptions>;

const SPEED_OPTIONS: Array<SelectableValue<SpeedFilter>> = [
  { label: 'Bullet', value: 'bullet' },
  { label: 'Blitz', value: 'blitz' },
  { label: 'Rapid', value: 'rapid' },
  { label: 'All', value: 'all', description: 'Bullet, blitz and rapid' },
];

// The form under a panel's query (Username / Games / Speed).
// Text fields run the query when they lose focus, so we don't call Lichess on every keystroke.
export function QueryEditor({ query: rawQuery, onChange, onRunQuery }: Props) {
  const query = withDefaults(rawQuery);
  const onUsernameChange = (e: ChangeEvent<HTMLInputElement>) => onChange({ ...query, username: e.target.value });
  const onMaxGamesChange = (e: ChangeEvent<HTMLInputElement>) =>
    onChange({ ...query, maxGames: parseInt(e.target.value, 10) });
  const onSpeedChange = (speed: SpeedFilter) => {
    onChange({ ...query, speed });
    onRunQuery();
  };

  return (
    <Stack gap={1} wrap="wrap">
      <InlineField
        label="Username"
        labelWidth={12}
        tooltip="Lichess username. Dashboard variables like $username work too."
      >
        <Input
          id="query-editor-username"
          value={query.username ?? ''}
          onChange={onUsernameChange}
          onBlur={onRunQuery}
          placeholder="e.g. EricRosen"
          width={24}
        />
      </InlineField>
      <InlineField
        label="Games"
        labelWidth={10}
        tooltip={`How many recent analysed games to load (1-${MAX_GAMES_LIMIT})`}
      >
        <Input
          id="query-editor-max-games"
          type="number"
          min={1}
          max={MAX_GAMES_LIMIT}
          value={Number.isNaN(query.maxGames) ? '' : query.maxGames}
          onChange={onMaxGamesChange}
          onBlur={onRunQuery}
          width={10}
        />
      </InlineField>
      <InlineField label="Speed" labelWidth={10}>
        <RadioButtonGroup options={SPEED_OPTIONS} value={query.speed} onChange={onSpeedChange} />
      </InlineField>
    </Stack>
  );
}
