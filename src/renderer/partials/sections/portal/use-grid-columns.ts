import { useContext, useMemo } from 'react';
import { useMutation } from '@tanstack/react-query';

import type { FieldListed } from '@/core/services/fields';
import type { Row } from '@/shared/entities/row';
import { notify } from '@/renderer/components/notify';
import { RowsContext } from '@/renderer/context/rows';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { systemColumns } from '@/renderer/partials/sections/portal/columns';
import { cell } from '@/renderer/partials/sections/table/fields/cell';
import { queryClient, trpc } from '@/renderer/trpc';
import { definition } from '@/shared/fields/definition';

type Options = {
  table: string;
  fields: FieldListed[];
  hidden: string[];
  widths: Record<string, number>;
};

export const useGridColumns = ({ table, fields, hidden, widths }: Options) => {
  const workspaces = useContext(WorkspacesContext);
  const rows = useContext(RowsContext);

  const fieldsKey = trpc.field.list.queryKey({
    workspace: workspaces.id,
    table
  });
  const moveField = useMutation(
    trpc.field.update.mutationOptions({
      onMutate: async (variables) => {
        await queryClient.cancelQueries({ queryKey: fieldsKey });

        const snapshot = queryClient.getQueryData(fieldsKey);

        if (snapshot)
          queryClient.setQueryData(
            fieldsKey,
            definition.shift(snapshot, variables.id, variables.move!) ??
              snapshot
          );

        return snapshot;
      },
      onError: (_error, _variables, snapshot) => {
        if (snapshot) queryClient.setQueryData(fieldsKey, snapshot);
      }
    })
  );

  const columns = useMemo(
    () =>
      [
        ...fields.map((field) => ({
          id: `field-${field.id}`,
          title: field.name,
          icon: field.type,
          indicatorIcon: field.auto ? 'auto' : undefined,
          width: 200,
          field,
          value: (row: Row) =>
            cell.content(field, row, rows.updatedAt(row.item.id, field.id))
        })),
        ...systemColumns.list
          .filter(({ exportOnly }) => !exportOnly)
          .map(({ id, title, width, value }) => ({
            id,
            title,
            width,
            field: undefined,
            value: (row: Row) => cell.text(value(row))
          }))
      ]
        .filter(({ id }) => !hidden.includes(id))
        .map((column) => ({
          ...column,
          width: widths[column.id] ?? column.width
        })),
    [fields, hidden, widths]
  );

  // Only the fields' columns move, among themselves.
  const proposeMove = (start: number, end: number) =>
    !!columns[start]?.field && !!columns[end]?.field;

  // A column dropped where it would sit left of one it reads, or right of one reading it, goes back. Its place
  // among the table's columns, the hidden ones too, is before the column shown after it, or after the one before.
  const moveColumn = (start: number, end: number) => {
    const { field } = columns[start];

    if (!field) return;

    const order = [...columns];
    order.splice(end, 0, ...order.splice(start, 1));

    const entries = fields.filter((entry) => entry !== field);
    const fieldNext = order[end + 1]?.field;
    const fieldBefore = order[end - 1]?.field;
    const index = fieldNext
      ? entries.indexOf(fieldNext)
      : fieldBefore
      ? entries.indexOf(fieldBefore) + 1
      : 0;

    if (!definition.shift(fields, field.id, index)) {
      notify.error(
        'A column stays right of the columns it reads, and left of those reading it'
      );
      return;
    }

    moveField.mutate({
      workspace: workspaces.id,
      id: field.id,
      move: index
    });
  };

  return { columns, proposeMove, moveColumn };
};
