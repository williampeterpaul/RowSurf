import { FunctionComponent, useContext, useEffect, useState } from 'react';
import { Text } from '@mantine/core';
import { IconPlus, IconTable } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';

import type Table from '@/shared/entities/table';
import IconButton from '@/renderer/components/icon-button';
import NameInput from '@/renderer/components/name-input';
import { TabBar } from '@/renderer/components/tab-bar';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { useCreateTable } from '@/renderer/hooks/use-create-table';
import { useTabs } from '@/renderer/hooks/use-tabs';
import { trpc } from '@/renderer/trpc';

type TabProps = {
  table: Table;
  active: boolean;
};

const Tab: FunctionComponent<TabProps> = ({ table, active }) => {
  const workspaces = useContext(WorkspacesContext);

  const updateTable = useMutation(trpc.table.update.mutationOptions());
  const [isEditing, setIsEditing] = useState(false);

  return (
    <>
      <span className='flex w-5.5 shrink-0 justify-center'>
        <IconTable size={14} />
      </span>
      {isEditing ? (
        <NameInput
          variant='unstyled'
          autoFocus
          maxLength={200}
          value={table.name}
          className='min-w-0 flex-1'
          onSave={(name) =>
            updateTable.mutate({ workspace: workspaces.id, id: table.id, name })
          }
          onBlur={() => setIsEditing(false)}
        />
      ) : (
        <Text
          size='sm'
          truncate
          className='flex-1'
          onDoubleClick={() => active && setIsEditing(true)}
        >
          {table.name}
        </Text>
      )}
    </>
  );
};

type Props = {
  hotkeys: boolean;
};

const Tabs: FunctionComponent<Props> = ({ hotkeys }) => {
  const [, navigate] = useLocation();
  const [, params] = useRoute<{ table: string }>('/tables/:table');
  const tabs = useTabs();
  const createTable = useCreateTable({ navigate: true });

  const tableId = params?.table;

  useEffect(() => {
    if (tableId) tabs.open(tableId);
  }, [tableId]);

  return (
    <TabBar
      items={tabs.tables}
      active={tableId}
      hotkeys={hotkeys}
      action={
        <IconButton
          label='New table'
          shortcut='N'
          onClick={() => createTable.mutate()}
        >
          <IconPlus size={16} />
        </IconButton>
      }
      onSelect={(id) => id !== tableId && navigate(`/tables/${id}`)}
      onClose={tabs.close}
      onMove={tabs.move}
    >
      {(table, active) => <Tab table={table} active={active} />}
    </TabBar>
  );
};

export default Tabs;
