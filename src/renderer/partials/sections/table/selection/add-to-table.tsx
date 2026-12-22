import { FunctionComponent, useContext } from 'react';
import { Menu } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconPlaylistAdd, IconTable } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';

import type Table from '@/shared/entities/table';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { RowsContext } from '@/renderer/context/rows';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { trpc } from '@/renderer/trpc';

/** The tables the rows picked can be put in, other than the one they came from. */
export const AddToTable: FunctionComponent<{
  items: string[];
  table: string;
}> = ({ items, table }) => {
  const workspaces = useContext(WorkspacesContext);
  const rows = useContext(RowsContext);

  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );
  const linkRows = useMutation(trpc.row.link.mutationOptions());

  const tablesOther = (tables.data ?? []).filter(({ id }) => id !== table);

  if (!tablesOther.length) return null;

  const add = (target: Pick<Table, 'id' | 'name'>) =>
    linkRows.mutate(
      { workspace: workspaces.id, id: target.id, origin: table, items },
      {
        onSuccess: () => {
          rows.refresh();
          notifications.show({
            message: `Added ${items.length.toLocaleString()} to ${target.name}`
          });
        }
      }
    );

  return (
    <Menu position='top' width={220}>
      <Menu.Target>
        <ToolbarButton leftSection={<IconPlaylistAdd size={14} />}>
          Add to table
        </ToolbarButton>
      </Menu.Target>
      <Menu.Dropdown>
        {tablesOther.map((entry) => (
          <Menu.Item
            key={entry.id}
            leftSection={<IconTable size={14} />}
            onClick={() => add(entry)}
          >
            {entry.name}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
};
