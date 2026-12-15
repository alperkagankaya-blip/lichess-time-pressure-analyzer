import React, { ChangeEvent, useEffect } from 'react';
import { InlineField, Input, Text } from '@grafana/ui';
import { DataSourcePluginOptionsEditorProps } from '@grafana/data';
import { DEFAULT_LICHESS_URL, LichessDataSourceOptions } from '../types';

type Props = DataSourcePluginOptionsEditorProps<LichessDataSourceOptions>;

// Settings page of the data source. The public Lichess API needs no token, so only the URL is configurable.
export function ConfigEditor({ options, onOptionsChange }: Props) {
  const { jsonData } = options;

  // A new data source starts with the public Lichess URL filled in.
  useEffect(() => {
    if (jsonData.lichessUrl === undefined) {
      onOptionsChange({ ...options, jsonData: { ...jsonData, lichessUrl: DEFAULT_LICHESS_URL } });
    }
  }, [jsonData, options, onOptionsChange]);

  const onUrlChange = (e: ChangeEvent<HTMLInputElement>) =>
    onOptionsChange({ ...options, jsonData: { ...jsonData, lichessUrl: e.target.value.trim() } });

  return (
    <>
      <InlineField
        label="Lichess URL"
        labelWidth={16}
        interactive
        tooltip="Grafana's server forwards requests to this address (data proxy)."
      >
        <Input
          id="config-editor-lichess-url"
          value={jsonData.lichessUrl ?? ''}
          onChange={onUrlChange}
          placeholder={DEFAULT_LICHESS_URL}
          width={40}
        />
      </InlineField>
      <Text color="secondary" element="p">
        Uses the public Lichess API; no account or token is needed.
      </Text>
    </>
  );
}
