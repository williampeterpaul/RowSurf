import { FunctionComponent, useContext } from 'react';
import { CloseButton, Divider, Group, Menu, Paper, Text } from '@mantine/core';
import { useHotkeys } from '@mantine/hooks';
import { IconDownload, IconSparkles, IconTrash } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';

import ToolbarButton from '@/renderer/components/toolbar-button';
import { FieldsContext } from '@/renderer/context/fields';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { trpc } from '@/renderer/trpc';

import { AddToTable } from './add-to-table';
import { FillColumn } from './fill';

/** The table's columns that run, each to run on just the rows picked. */
const RunColumn: FunctionComponent<{ items: string[] }> = ({ items }) => {
  const fields = useContext(FieldsContext);

  const results = fields.list.filter(({ runnable }) => runnable);

  if (!results.length) return null;

  return (
    <Menu position='top' width={220}>
      <Menu.Target>
        <ToolbarButton leftSection={<IconSparkles size={14} />}>
          Run column
        </ToolbarButton>
      </Menu.Target>
      <Menu.Dropdown>
        {results.map((field) => (
          <Menu.Item
            key={field.id}
            onClick={() => fields.run(field, { items, force: true })}
          >
            {field.name}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
};

/** What can be done to the rows picked, shown while there are any. */
const Selection: FunctionComponent<{
  table: string;
  items: string[];
  onClear: () => void;
  onExport: () => void;
}> = ({ table, items, onClear, onExport }) => {
  const workspaces = useContext(WorkspacesContext);

  const removeRows = useMutation(trpc.row.remove.mutationOptions());

  const remove = () => {
    onClear();
    removeRows.mutate({ workspace: workspaces.id, id: table, items });
  };

  const handleDeleteKey = (event: KeyboardEvent) => {
    if (
      !items.length ||
      (event.target as HTMLElement).closest('[role="dialog"]')
    )
      return;

    remove();
  };

  useHotkeys([
    ['Backspace', handleDeleteKey],
    ['Delete', handleDeleteKey]
  ]);

  if (!items.length) return null;

  return (
    <Paper
      withBorder
      shadow='md'
      p={6}
      pos='absolute'
      bottom={24}
      className='inset-x-0 z-10 mx-auto w-fit'
    >
      <Group gap={4} wrap='nowrap'>
        <Text fw={500} pl={8}>
          {items.length.toLocaleString()} selected
        </Text>
        <CloseButton size='sm' aria-label='Clear selection' onClick={onClear} />
        <Divider orientation='vertical' />
        <AddToTable items={items} table={table} />
        <RunColumn items={items} />
        <FillColumn items={items} />
        <ToolbarButton
          leftSection={<IconDownload size={14} />}
          onClick={onExport}
        >
          Export CSV
        </ToolbarButton>
        <Divider orientation='vertical' />
        <ToolbarButton
          c='red'
          leftSection={<IconTrash size={14} />}
          onClick={remove}
        >
          Delete
        </ToolbarButton>
      </Group>
    </Paper>
  );
};

export default Selection;
