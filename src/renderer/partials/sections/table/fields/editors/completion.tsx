import { FunctionComponent, useEffect } from 'react';
import { Select, Stack } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';

import { models, type Model } from '@/shared/fields/models';
import type { EditorProps } from '@/renderer/components/fields/controls';
import { trpc } from '@/renderer/trpc';

import { promptEditor } from './prompt';

const PromptEditor = promptEditor(
  'Write a one-line opener to {{Name}} about {{Headline}}'
);

export const CompletionEditor: FunctionComponent<EditorProps> = ({
  columns,
  metadata,
  errors,
  onChange
}) => {
  const list = useQuery(trpc.integration.list.queryOptions());

  const modelList = Object.entries(models).map(([id, { name, provider }]) => ({
    value: id,
    label: name,
    disabled: !list.data?.some(
      (integration) => integration.provider === provider
    )
  }));
  const connected = modelList.find(({ disabled }) => !disabled)?.value;

  useEffect(() => {
    if (!metadata.model && connected) onChange({ model: connected });
  }, [connected]);

  return (
    <Stack gap='xs'>
      <PromptEditor
        columns={columns}
        metadata={metadata}
        errors={errors}
        onChange={onChange}
      />
      <Select
        label='Model'
        error={errors?.model}
        data={modelList}
        value={(metadata.model as Model | undefined) ?? 'gpt-6-luna'}
        onChange={(model) => model && onChange({ model })}
      />
    </Stack>
  );
};
