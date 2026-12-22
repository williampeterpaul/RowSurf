import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef
} from 'react';
import { usePrevious } from '@mantine/hooks';
import { useMutation, useQuery } from '@tanstack/react-query';

import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type Table from '@/shared/entities/table';
import type { FieldListed } from '@/core/services/fields';
import type { Rows } from '@/core/services/runs';
import { analytics } from '@/renderer/analytics';
import { RowsContext } from '@/renderer/context/rows';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { client, trpc } from '@/renderer/trpc';
import { states } from '@/shared/cells';
import type { Scalar, Value } from '@/shared/entities/cell';
import type { Row } from '@/shared/entities/row';
import { group, statuses } from '@/shared/jobs';
import { selection } from '@/shared/selection';
import { omit } from '@/shared/util';

/** A value typed or pasted into a row's cell. */
type CellEdit = { field: Field['id']; row: Row; value: Value };

/** A value written into a row's cell. */
type CellValue = { field: Field['id']; item: Item['id']; value: Value };

/** The cells a step typed or pasted in wrote, as they were before it and after. */
type Edit = { table: Table['id']; before: CellValue[]; after: CellValue[] };

interface FieldsContextValue {
  table: Table;
  /** The table's columns in order, none while `pending`. */
  list: FieldListed[];
  pending: boolean;
  run: (field: Field, rows?: Rows) => void;
  /** Writes values typed or pasted into rows' cells, as one step to undo. */
  insert: (cells: CellEdit[]) => void;
  set: (field: Field['id'], items: Item['id'][], value: Value) => void;
  /** Writes back what the latest step typed or pasted in replaced, or writes again the latest undone. */
  undo: () => void;
  redo: () => void;
}

export const FieldsContext = createContext<FieldsContextValue>({
  table: {} as Table,
  list: [],
  pending: true,
  run: () => undefined,
  insert: () => undefined,
  set: () => undefined,
  undo: () => undefined,
  redo: () => undefined
});

export function FieldsProvider({
  table,
  children
}: {
  table: Table;
  children: ReactNode;
}) {
  const workspaces = useContext(WorkspacesContext);
  const rows = useContext(RowsContext);

  const fields = useQuery(
    trpc.field.list.queryOptions({ workspace: workspaces.id, table: table.id })
  );
  const jobs = useQuery(
    trpc.job.list.queryOptions({
      workspace: workspaces.id,
      status: statuses.open
    })
  );
  const createRun = useMutation(
    trpc.run.create.mutationOptions({ onError: () => rows.refresh() })
  );
  const updateCells = useMutation({
    mutationFn: async ({
      target,
      cells
    }: {
      target: Table['id'];
      cells: CellValue[];
    }) => {
      const requests = [...Map.groupBy(cells, ({ field }) => field)].flatMap(
        ([field, entries]) =>
          Array.from(
            { length: Math.ceil(entries.length / selection.max) },
            (_, i) =>
              client.cell.update
                .mutate({
                  workspace: workspaces.id,
                  id: field,
                  table: target,
                  cells: entries
                    .slice(i * selection.max, (i + 1) * selection.max)
                    .map(({ item, value }) => ({
                      item,
                      value: value as Scalar
                    }))
                })
                .then(({ failures }) => {
                  if (failures.length) throw new Error(failures[0].error);
                })
          )
      );

      await Promise.all(requests);
    },
    onMutate: ({ cells }) =>
      rows.patch(
        cells.map((cell) => ({ ...cell, state: 'done' as const, error: null }))
      ),
    onError: () => rows.refresh()
  });
  const job = jobs.data?.find(
    (entry) => entry.group === group.fields(table.id)
  );
  const jobBefore = usePrevious(job);

  const history = useRef<{ edits: Edit[]; index: number }>({
    edits: [],
    index: 0
  });

  const run = useCallback(
    ({ id, type }: Field, options: Rows = {}) => {
      const lookup = new Set(options.items);

      rows.patch(
        rows.list().flatMap((row) => {
          const state = row.cells.find((cell) => cell.field === id)?.state;

          return (options.items && !lookup.has(row.item.id)) ||
            (state && states.run.includes(state)) ||
            (state && states.end.includes(state) && !options.force)
            ? []
            : [{ item: row.item.id, field: id, state: 'queued' as const }];
        })
      );

      createRun.mutate({
        workspace: workspaces.id,
        fields: [id],
        ...options,
        id: table.id,
        where: {
          ...omit(rows.parameters.value ?? {}, 'sort'),
          table: table.id
        }
      });
      analytics.capture('run_created', { type });
    },
    [
      rows.list,
      rows.parameters.value,
      rows.patch,
      createRun.mutate,
      table.id,
      workspaces.id
    ]
  );
  const set = useCallback(
    (field: string, items: string[], value: Value) =>
      updateCells.mutate({
        target: table.id,
        cells: items.map((item) => ({ field, item, value }))
      }),
    [table.id, updateCells.mutate]
  );
  const insert = useCallback(
    (edits: CellEdit[]) => {
      const after = edits.map(({ field, row, value }) => ({
        field,
        item: row.item.id,
        value
      }));
      const before = edits.map(({ field, row }) => ({
        field,
        item: row.item.id,
        value: row.cells.find((cell) => cell.field === field)?.value ?? null
      }));

      if (before.some(({ value }, i) => value !== after[i].value)) {
        const { edits: list, index } = history.current;
        const entries = [
          ...list.slice(0, index),
          { table: table.id, before, after }
        ].slice(-100);

        history.current = { edits: entries, index: entries.length };
      }

      updateCells.mutate({ target: table.id, cells: after });
    },
    [table.id, updateCells.mutate]
  );
  const undo = useCallback(() => {
    const { edits, index } = history.current;
    const edit = edits[index - 1];
    if (!edit) return;

    history.current.index = index - 1;
    updateCells.mutate({ target: edit.table, cells: edit.before });
  }, [updateCells.mutate]);
  const redo = useCallback(() => {
    const { edits, index } = history.current;
    const edit = edits[index];
    if (!edit) return;

    history.current.index = index + 1;
    updateCells.mutate({ target: edit.table, cells: edit.after });
  }, [updateCells.mutate]);
  const value = useMemo<FieldsContextValue>(
    () => ({
      table,
      list: fields.data ?? [],
      pending: fields.isPending,
      run,
      insert,
      set,
      undo,
      redo
    }),
    [table, fields.data, fields.isPending, run, insert, set, undo, redo]
  );

  useEffect(() => {
    if (jobBefore?.group === group.fields(table.id) && jobBefore.id !== job?.id)
      rows.refresh();
  }, [job?.id, jobBefore, rows.refresh, table.id]);

  return (
    <FieldsContext.Provider value={value}>{children}</FieldsContext.Provider>
  );
}
