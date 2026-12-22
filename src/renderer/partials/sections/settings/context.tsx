import { FunctionComponent, useContext, useState } from 'react';
import { Anchor, Menu } from '@mantine/core';
import {
  IconFileText,
  IconPencil,
  IconPlus,
  IconTrash
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';

import IconTile from '@/renderer/components/icon-tile';
import List from '@/renderer/components/list';
import RowMenu from '@/renderer/components/row-menu';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { trpc } from '@/renderer/trpc';
import Entry from './entry';
import Pane from './pane';

const ContextSection: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);

  const context = useQuery(
    trpc.context.get.queryOptions({ workspace: workspaces.id })
  );
  const removeEntry = useMutation(trpc.context.remove.mutationOptions());

  // The key of the entry that's open, empty for a new one
  const [open, setOpen] = useState<string>();

  const create = () => setOpen('');

  if (open !== undefined)
    return (
      <Entry id={open} onCreate={setOpen} onClose={() => setOpen(undefined)} />
    );

  return (
    <Pane
      title='AI context'
      action={
        <ToolbarButton leftSection={<IconPlus size={14} />} onClick={create}>
          New entry
        </ToolbarButton>
      }
    >
      <List
        loading={context.isPending}
        empty={
          <>
            Tell the AI about this workspace, such as what the business does.{' '}
            <Anchor component='button' inherit onClick={create}>
              New entry
            </Anchor>
          </>
        }
        items={Object.entries(context.data ?? {}).map(
          ([key, { name, value }]) => ({
            key,
            leading: (
              <IconTile>
                <IconFileText size={14} />
              </IconTile>
            ),
            label: name,
            description: value || 'No text yet',
            onClick: () => setOpen(key),
            action: (
              <RowMenu>
                <Menu.Item
                  leftSection={<IconPencil size={14} />}
                  onClick={() => setOpen(key)}
                >
                  Edit
                </Menu.Item>
                <Menu.Item
                  color='red'
                  leftSection={<IconTrash size={14} />}
                  onClick={() =>
                    removeEntry.mutate({ workspace: workspaces.id, key })
                  }
                >
                  Delete
                </Menu.Item>
              </RowMenu>
            )
          })
        )}
      />
    </Pane>
  );
};

export default ContextSection;
