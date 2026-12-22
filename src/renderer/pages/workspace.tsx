import { FunctionComponent, useContext } from 'react';
import { Button, Center, Group, Stack, Text } from '@mantine/core';
import { IconPlug, IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'wouter';

import { IntegrationsContext } from '@/renderer/context/integrations';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { useCreateTable } from '@/renderer/hooks/use-create-table';
import { useTabs } from '@/renderer/hooks/use-tabs';
import { trpc } from '@/renderer/trpc';

/** The table open last, else the workspace's first, or buttons to make one and, before there are any, connect an integration. */
const Workspace: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);
  const integrations = useContext(IntegrationsContext);

  const tabs = useTabs();
  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );
  const list = useQuery(trpc.integration.list.queryOptions());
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
        <Group gap='xs'>
          <Button
            leftSection={<IconPlus size={14} />}
            onClick={() => createTable.mutate()}
          >
            New table
          </Button>
          {list.data?.length === 0 && (
            <Button
              variant='default'
              leftSection={<IconPlug size={14} />}
              onClick={integrations.pick}
            >
              Connect integration
            </Button>
          )}
        </Group>
      </Stack>
    </Center>
  );
};

export default Workspace;
