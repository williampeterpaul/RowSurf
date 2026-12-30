import { FunctionComponent } from 'react';
import { Group, Input, Select, Stack, Switch, Tooltip } from '@mantine/core';

import { parseJSON, unflatten } from '@/shared/util';
import {
  form,
  isQuery,
  methods,
  type Http,
  type Method
} from '@/shared/actions/http/schema';
import type { EditorProps } from '@/renderer/components/fields/controls';

import { Template } from '../template';
import { AccountSelect } from './account';
import { ColumnPairs } from './pairs';

const example = `{
  "name": "{{Name}}",
  "website": "{{Website}}"
}`;

/** A request through an HTTP connection, its method and path set here, its pairs or the JSON written sent as a body or a query. */
export const HttpEditor: FunctionComponent<EditorProps<Http>> = ({
  columns,
  metadata,
  errors = {},
  onChange
}) => {
  const method = metadata.method ?? 'POST';
  const format = metadata.format ?? 'form';
  const content = metadata.content ?? [];
  const body = metadata.body ?? '';
  const json = content.length
    ? JSON.stringify(
        unflatten(content.map(({ key, value }) => [key.trim(), value])),
        null,
        2
      )
    : '';
  const pairs = form.safeParse(
    parseJSON<unknown>(body.trim() || '{}', null)
  ).data;
  const locked = format === 'json' && !pairs;

  return (
    <Stack gap='xs'>
      <AccountSelect
        provider='HTTP'
        button='Connect an HTTP account'
        value={metadata.integration}
        error={errors.integration}
        onChange={(id) => onChange({ integration: id })}
      />
      <Group gap={4} wrap='nowrap' align='flex-start'>
        <Select
          w={96}
          label='Method'
          data={[...methods]}
          value={method}
          onChange={(value) => value && onChange({ method: value as Method })}
        />
        <Template
          columns={columns}
          className='flex-1'
          autoFocus
          label='Path'
          placeholder='/v1/companies/{{Domain}}'
          error={errors.path}
          minRows={1}
          value={metadata.path ?? ''}
          onChange={(path) => onChange({ path })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
      </Group>
      <Stack gap={8}>
        <Group justify='space-between' wrap='nowrap'>
          <Input.Label mb={0}>{isQuery(method) ? 'Query' : 'Body'}</Input.Label>
          <Tooltip
            label='Only a JSON object of text, nested or not, can switch back to a form'
            disabled={!locked}
          >
            <div>
              <Switch
                label={<span className='font-mono text-xs'>JSON</span>}
                labelPosition='left'
                disabled={locked}
                checked={format === 'json'}
                onChange={(e) =>
                  onChange(
                    e.currentTarget.checked
                      ? { format: 'json', content: [], body: json }
                      : { format: 'form', content: pairs ?? [], body: '' }
                  )
                }
              />
            </div>
          </Tooltip>
        </Group>
        {format === 'json' ? (
          <Template
            columns={columns}
            value={body}
            error={errors.body}
            placeholder={example}
            maxRows={16}
            maxLength={10_000}
            onChange={(body) => onChange({ body })}
          />
        ) : (
          <Input.Wrapper error={errors.content}>
            <ColumnPairs
              columns={columns}
              pairs={content}
              errors={errors}
              onChange={(content) => onChange({ content })}
            />
          </Input.Wrapper>
        )}
      </Stack>
    </Stack>
  );
};
