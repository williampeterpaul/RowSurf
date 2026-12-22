import { FunctionComponent } from 'react';
import { Input, Stack, Textarea } from '@mantine/core';

import type { Webhook } from '@/shared/actions/webhook/schema';
import type { EditorProps } from '@/renderer/components/fields/controls';

import { ColumnPairs } from './pairs';

/** A POST a row, its body a JSON object of a key to each column picked or text typed. */
export const WebhookEditor: FunctionComponent<EditorProps<Webhook>> = ({
  columns,
  metadata,
  errors = {},
  onChange
}) => (
  <Stack gap='xs'>
    <Textarea
      data-autofocus
      autosize
      minRows={1}
      maxRows={3}
      label='Endpoint'
      placeholder='https://example.com/hook'
      error={errors.endpoint}
      value={metadata.endpoint ?? ''}
      onChange={(e) => onChange({ endpoint: e.currentTarget.value })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.preventDefault();
      }}
    />
    <Input.Wrapper label='Body' error={errors.content}>
      <ColumnPairs
        columns={columns}
        pairs={metadata.content ?? []}
        errors={errors}
        invalid={!!errors.content}
        onChange={(content) => onChange({ content })}
      />
    </Input.Wrapper>
  </Stack>
);
