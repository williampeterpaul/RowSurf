import { FunctionComponent, useState } from 'react';
import { Input, Select, Stack, Text } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { trpc } from '@/renderer/trpc';
import type { ToolInput } from '@/shared/enrichments/shared';
import type { Treg } from '@/shared/enrichments/treg/schema';
import type { EditorProps } from '@/renderer/components/fields/controls';

import { AccountSelect } from './account';
import { ToolInputs } from './inputs';

type Search = { id: string; name: string }[];

type Tool = {
  id: string;
  name: string;
  description: string;
  params: ToolInput[];
  body: ToolInput[];
};

export const TregEditor: FunctionComponent<EditorProps<Treg>> = ({
  columns,
  metadata,
  errors = {},
  onChange
}) => {
  const [search, setSearch] = useState('');
  const [query] = useDebouncedValue(search, 300);

  const tools = useQuery(
    trpc.catalog.search.queryOptions(
      { integration: metadata.integration ?? '', query },
      { enabled: !!query, placeholderData: keepPreviousData }
    )
  );
  const tool = useQuery(
    trpc.catalog.get.queryOptions(
      { integration: metadata.integration ?? '', id: metadata.tool ?? '' },
      { enabled: !!metadata.tool }
    )
  );

  const entry = tool.data as Tool | undefined;
  const results = (tools.data as Search | undefined) ?? [];
  // The tool selected stays in the list, whatever a search finds.
  const toolList =
    entry && !results.some(({ id }) => id === entry.id)
      ? results.concat(entry)
      : results;
  const errorTool = (tool.error ?? tools.error)?.message;

  return (
    <Stack gap='md'>
      <Stack gap='xs'>
        <AccountSelect
          provider='Treg'
          button='Connect a Treg account'
          value={metadata.integration}
          error={errors.integration}
          onChange={(id) => onChange({ integration: id })}
        />
        <Select
          label='Tool'
          searchable
          placeholder={
            !metadata.integration
              ? 'Select an account first'
              : tool.isLoading
              ? 'Loading tool…'
              : 'Search for a tool, such as find work email'
          }
          nothingFoundMessage={
            query && (tools.isFetching ? 'Searching…' : 'No tools found')
          }
          disabled={!metadata.integration}
          error={errors.tool ?? errorTool}
          data={toolList.map(({ id, name }) => ({ value: id, label: name }))}
          // Treg has matched and ranked them.
          filter={({ options }) => options}
          searchValue={search}
          onSearchChange={setSearch}
          value={metadata.tool ?? null}
          onChange={(tool) => tool && onChange({ tool, content: [] })}
        />
      </Stack>
      {entry && (
        <Input.Wrapper label='Inputs'>
          {entry.description && (
            <Text size='xs' c='dimmed' mb='xs'>
              {entry.description}
            </Text>
          )}
          <ToolInputs
            columns={columns}
            inputs={entry.params.concat(entry.body)}
            content={metadata.content}
            onChange={(content) => onChange({ content })}
          />
        </Input.Wrapper>
      )}
    </Stack>
  );
};
