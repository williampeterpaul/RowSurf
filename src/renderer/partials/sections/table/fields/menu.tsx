import { FunctionComponent, useContext } from 'react';
import { Menu } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconCopy, IconTable, IconTrash } from '@tabler/icons-react';
import type { Rectangle } from '@glideapps/glide-data-grid';
import { useMutation, useQuery } from '@tanstack/react-query';

import type Table from '@/shared/entities/table';
import type { FieldListed } from '@/core/services/fields';
import Area from '@/renderer/components/area';
import { FieldsContext } from '@/renderer/context/fields';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { trpc } from '@/renderer/trpc';
import { types } from '@/shared/fields/types';

import { RunItems } from '../run';

type Props = {
  field: FieldListed;
  /** Where its header is, in the window. */
  bounds: Rectangle;
  onClose: () => void;
};

/** A column's menu, opened from its header's chevron: run it, copy it to another table, or delete it. */
export const FieldMenu: FunctionComponent<Props> = ({
  field,
  bounds,
  onClose
}) => {
  const workspaces = useContext(WorkspacesContext);
  const fields = useContext(FieldsContext);

  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );
  const removeField = useMutation(trpc.field.remove.mutationOptions());
  const updateAuto = useMutation(trpc.table.update.mutationOptions());
  const copyField = useMutation(
    trpc.field.create.mutationOptions({
      onSuccess: (entity, variables) => {
        const target = tables.data?.find(({ id }) => id === variables.table);

        if (target)
          notifications.show({
            message: `Copied ${entity.name} to ${target.name}`
          });
      }
    })
  );

  const table = fields.table;
  const { compute } = types[field.type];
  const tablesOther = (tables.data ?? []).filter(({ id }) => id !== table.id);

  const toggleAuto = () =>
    updateAuto.mutate({
      workspace: workspaces.id,
      id: table.id,
      auto: fields.list
        .filter((column) =>
          column.id === field.id ? !field.auto : column.auto
        )
        .map(({ id }) => id)
    });

  const copy = (target: Pick<Table, 'id' | 'name'>) =>
    copyField.mutate({
      workspace: workspaces.id,
      table: target.id,
      name: field.name,
      type: field.type,
      control: field.control,
      metadata: field.metadata,
      condition: field.condition
    });

  const remove = () =>
    removeField.mutate({ workspace: workspaces.id, id: field.id });

  return (
    <Menu
      position='bottom-end'
      width={240}
      opened
      onChange={(open) => !open && onClose()}
    >
      <Menu.Target>
        <Area bounds={bounds} />
      </Menu.Target>
      <Menu.Dropdown>
        {field.runnable && (
          <>
            <RunItems
              field={field}
              auto={field.auto}
              onRun={(rows) => fields.run(field, rows)}
              onAuto={toggleAuto}
            />
            <Menu.Divider />
          </>
        )}
        {!compute && (
          <Menu.Sub>
            <Menu.Sub.Target>
              <Menu.Sub.Item leftSection={<IconCopy size={14} />}>
                Copy to table
              </Menu.Sub.Item>
            </Menu.Sub.Target>
            <Menu.Sub.Dropdown>
              <Menu.Item
                leftSection={<IconTable size={14} />}
                onClick={() => copy(table)}
              >
                {table.name}
              </Menu.Item>
              {tablesOther.length > 0 && <Menu.Divider />}
              {tablesOther.map((entry) => (
                <Menu.Item
                  key={entry.id}
                  leftSection={<IconTable size={14} />}
                  onClick={() => copy(entry)}
                >
                  {entry.name}
                </Menu.Item>
              ))}
            </Menu.Sub.Dropdown>
          </Menu.Sub>
        )}
        <Menu.Item
          color='red'
          leftSection={<IconTrash size={14} />}
          onClick={remove}
        >
          Delete column
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
};
