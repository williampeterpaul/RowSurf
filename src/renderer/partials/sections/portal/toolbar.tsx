import { FunctionComponent, useContext } from 'react';
import { Group, TextInput } from '@mantine/core';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';

import type Table from '@/shared/entities/table';
import Filters from '@/renderer/components/filters';
import Columns from '@/renderer/components/filters/columns';
import Sort from '@/renderer/components/filters/sort';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import Export from '@/renderer/partials/sections/table/export';
import { AddField } from '@/renderer/partials/sections/table/fields/header';
import Import from '@/renderer/partials/sections/table/import';
import { trpc } from '@/renderer/trpc';
import { rulesQuery } from '@/shared/query/rules';
import { sort as sortConfig } from '@/shared/query/sort';
import {
  members as filterMembers,
  type Member,
  type Option
} from '@/shared/registries/filters/members';

type QueryFilters = {
  query: string;
  sort: string;
  rules: string;
};

type Props = {
  table: Table;
  columns: Member[];
  options: Option[];
  hidden: string[];
  filters: QueryFilters;
  /** The search as it's typed, ahead of `filters`. */
  search: string;
  onSearch: (search: string) => void;
  update: (patch: Partial<QueryFilters>) => void;
  hide: (hidden: string[]) => void;
};

const Toolbar: FunctionComponent<Props> = ({
  table,
  columns,
  options,
  hidden,
  filters,
  search,
  onSearch,
  update,
  hide
}) => {
  const workspaces = useContext(WorkspacesContext);

  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );

  const list = tables.data ?? [];
  const { query, sort } = filters;
  const members = [
    ...columns,
    filterMembers.membership(
      list
        .filter(({ id }) => id !== table.id)
        .map(({ id, name }) => ({ value: id, label: name }))
    )
  ];
  const rules = rulesQuery.parse(filters.rules);
  const hasFilters = !!(query || filters.rules || sort !== sortConfig.default);

  return (
    <Group flex={1} gap={4}>
      <TextInput
        variant='unstyled'
        w={180}
        placeholder='Boolean search'
        leftSection={<IconSearch size={14} />}
        value={search}
        onChange={(e) => onSearch(e.currentTarget.value)}
        aria-label='Search rows'
      />

      <Filters
        members={members}
        rules={rules}
        onRules={(input) => {
          const value = rulesQuery.write(input);
          if (value !== filters.rules) update({ rules: value });
        }}
      />

      <Sort
        members={columns}
        value={sort}
        onChange={(value) => update({ sort: value })}
      />

      {hasFilters && (
        <ToolbarButton
          onClick={() => {
            onSearch('');
            update({ query: '', rules: '', sort: sortConfig.default });
          }}
        >
          Clear all
        </ToolbarButton>
      )}

      <div className='ml-auto'>
        <Group gap={4}>
          <Columns columns={options} value={hidden} onChange={hide} />
          <Import />
          <Export />
          <AddField>
            <ToolbarButton leftSection={<IconPlus size={14} />}>
              Add column
            </ToolbarButton>
          </AddField>
        </Group>
      </div>
    </Group>
  );
};

export default Toolbar;
