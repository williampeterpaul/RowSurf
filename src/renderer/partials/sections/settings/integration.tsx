import { FunctionComponent, useContext } from 'react';
import { Anchor, Menu } from '@mantine/core';
import { IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';

import { ProviderLogo } from '@/renderer/components/brand/provider';
import IconTile from '@/renderer/components/icon-tile';
import List from '@/renderer/components/list';
import RowMenu from '@/renderer/components/row-menu';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { IntegrationsContext } from '@/renderer/context/integrations';
import { queryClient, trpc } from '@/renderer/trpc';
import dayjs from '@/shared/time/dayjs';
import Pane from './pane';

const IntegrationSection: FunctionComponent = () => {
  const integrations = useContext(IntegrationsContext);

  const list = useQuery(trpc.integration.list.queryOptions());
  const removeIntegration = useMutation(
    trpc.integration.remove.mutationOptions({
      onSuccess: (_entity, variables) =>
        queryClient.setQueryData(trpc.integration.list.queryKey(), (cache) =>
          cache?.filter(({ id }) => id !== variables.id)
        )
    })
  );

  return (
    <Pane
      title='Integrations'
      action={
        <ToolbarButton
          leftSection={<IconPlus size={14} />}
          onClick={integrations.pick}
        >
          Connect
        </ToolbarButton>
      }
    >
      <List
        loading={list.isPending}
        empty={
          <>
            No integrations yet.{' '}
            <Anchor component='button' inherit onClick={integrations.pick}>
              Connect
            </Anchor>
          </>
        }
        items={(list.data ?? []).map((record) => ({
          key: record.id,
          leading: (
            <IconTile>
              <ProviderLogo provider={record.provider} size={14} />
            </IconTile>
          ),
          label: record.name,
          description: `${record.provider} · ${
            record.accessedAt
              ? `Last used ${dayjs(record.accessedAt).fromNow()}`
              : 'Not used yet'
          }`,
          error: record.errorMessage,
          onClick: () => integrations.edit(record),
          action: (
            <RowMenu>
              <Menu.Item
                leftSection={<IconPencil size={14} />}
                onClick={() => integrations.edit(record)}
              >
                Edit
              </Menu.Item>
              <Menu.Item
                color='red'
                leftSection={<IconTrash size={14} />}
                onClick={() => removeIntegration.mutate({ id: record.id })}
              >
                Delete
              </Menu.Item>
            </RowMenu>
          )
        }))}
      />
    </Pane>
  );
};

export default IntegrationSection;
