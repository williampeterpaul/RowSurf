import { FunctionComponent, useContext } from 'react';
import { Button, Center, Stack, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'wouter';

import { WorkspacesContext } from '@/renderer/context/workspaces';
import { useCreateTable } from '@/renderer/hooks/use-create-table';
import { useTabs } from '@/renderer/hooks/use-tabs';
import { trpc } from '@/renderer/trpc';

/** The table open last, else the workspace's first, or a button to make one. */
const Workspace: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);

  const tabs = useTabs();
  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );
  const createTable = useCreateTable({ navigate: true });

  const [tableDefault] = [...(tables.data ?? [])].sort(
    (a, b) => a.position - b.position
  );
  const table = tabs.active ?? tabs.tables[0] ?? tableDefault;

  if (table) return <Redirect to={`/tables/${table.id}`} replace />;
  if (tables.isPending) return null;

  return (
    <Center h='100%'>
      <Stack align='center' gap='xs'>
        <Text size='sm' c='dimmed'>
          No tables yet
        </Text>
        <Button
          leftSection={<IconPlus size={14} />}
          onClick={() => createTable.mutate()}
        >
          New table
        </Button>
      </Stack>
    </Center>
  );
};

export default Workspace;
