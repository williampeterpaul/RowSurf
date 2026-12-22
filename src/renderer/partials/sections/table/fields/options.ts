import { useContext } from 'react';
import { useQuery } from '@tanstack/react-query';

import type { EditorProps } from '@/renderer/components/fields/controls';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { trpc } from '@/renderer/trpc';
import { token } from '@/shared/fields/prompt';

export type OptionGroup = {
  group: string;
  items: { value: string; label: string }[];
};

/** What a column can read: the columns to its left, then the workspace's AI context. */
export const useColumnOptions = (
  columns: EditorProps['columns']
): OptionGroup[] => {
  const workspaces = useContext(WorkspacesContext);

  const context = useQuery(
    trpc.context.get.queryOptions({ workspace: workspaces.id })
  );

  return [
    {
      group: 'Columns',
      items: columns.map(({ id, name }) => ({
        value: token.field(id),
        label: name
      }))
    },
    {
      group: 'AI context',
      items: Object.entries(context.data ?? {}).map(([key, { name }]) => ({
        value: token.context(key),
        label: name
      }))
    }
  ].filter(({ items }) => items.length);
};

export const filterOptions = (groups: OptionGroup[], search: string) => {
  const query = search.trim().toLowerCase();

  return groups
    .map(({ group, items }) => ({
      group,
      items: items.filter(({ label }) => label.toLowerCase().includes(query))
    }))
    .filter(({ items }) => items.length);
};
