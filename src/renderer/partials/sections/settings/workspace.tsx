import { FunctionComponent, useContext } from 'react';
import { Button } from '@mantine/core';
import { useMutation, useQuery } from '@tanstack/react-query';

import { confirm } from '@/renderer/components/confirm';
import List from '@/renderer/components/list';
import NameInput from '@/renderer/components/name-input';
import { nameDefault, WorkspacesContext } from '@/renderer/context/workspaces';
import { queryClient, trpc } from '@/renderer/trpc';
import Pane from './pane';

const WorkspaceSection: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);

  const list = useQuery(trpc.workspace.list.queryOptions());
  const updateWorkspace = useMutation(
    trpc.workspace.update.mutationOptions({
      onSuccess: (entity) =>
        queryClient.setQueryData(trpc.workspace.list.queryKey(), (cache) =>
          cache?.map((item) => (item.id === entity.id ? entity : item))
        )
    })
  );
  const removeWorkspace = useMutation(trpc.workspace.remove.mutationOptions());

  const name = workspaces.workspace?.name ?? '';
  const target = list.data?.find((item) => item.id !== workspaces.id);

  // Navigate away before dropping the active workspace from the list so the not-found screen never flashes.
  const remove = () => {
    if (!target) return;

    removeWorkspace.mutate(
      { id: workspaces.id },
      {
        onSuccess: (_, { id }) => {
          workspaces.change(target.id);
          queryClient.setQueryData(trpc.workspace.list.queryKey(), (cache) =>
            cache?.filter((item) => item.id !== id)
          );
        }
      }
    );
  };

  return (
    <Pane title='Workspace'>
      <List
        items={[
          {
            label: 'Name',
            description: 'Shown in the sidebar',
            action: (
              <NameInput
                w={240}
                maxLength={128}
                value={name}
                data-autofocus={name === nameDefault || undefined}
                onSave={(name) =>
                  updateWorkspace.mutate({ id: workspaces.id, name })
                }
              />
            )
          },
          {
            label: 'Delete workspace',
            description: target
              ? 'Permanently delete this workspace and its data'
              : "You can't delete your only workspace",
            action: (
              <Button
                variant='default'
                c={target && 'red'}
                disabled={!target}
                loading={removeWorkspace.isPending}
                onClick={() =>
                  confirm.open({
                    title: 'Delete this workspace?',
                    description: 'This action cannot be reversed.',
                    label: 'Delete',
                    color: 'red',
                    onConfirm: remove
                  })
                }
              >
                Delete
              </Button>
            )
          }
        ]}
      />
    </Pane>
  );
};

export default WorkspaceSection;
