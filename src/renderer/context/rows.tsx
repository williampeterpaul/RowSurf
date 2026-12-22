import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore
} from 'react';

import type { Metadata } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import type Item from '@/shared/entities/item';
import type { Row } from '@/shared/entities/row';
import type { CellPatch } from '@/core/realtime';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { client } from '@/renderer/trpc';

import {
  rowsStore,
  type Change,
  type Filters,
  type Result
} from './rows-store';

interface RowsContextValue {
  parameters: { value?: Filters; set: (value: Filters) => void };
  /** The ids shown, kept until the next replace them, once their rows in view are read. */
  result: Result;
  /** How many rows the filters pick out, once the query ends; none before the first. */
  count?: number;
  /** The row at `index` of the ids shown, if the store holds it. */
  at: (index: number) => Row | undefined;
  /** Reads the rows from `start` to `end` of the ids shown and those either side, and again as the ids change. */
  load: (start: number, end: number) => void;
  /** When a cell was last filled by a run, on `performance.now()`'s clock. */
  updatedAt: (item: Item['id'], field: Field['id']) => number | undefined;
  /** The rows the store holds. */
  list: () => Row[];
  /** Lays cells over the rows held, as an edit shows before it's saved. */
  patch: (cells: CellPatch[]) => void;
  /** Runs the query again and reads the rows shown again, showing them as they were until they return. */
  refresh: () => void;
  /** Stops the query and drops the items the store holds. */
  reset: () => void;
  subscribe: (listener: (change: Change) => void) => () => void;
  /** The ids shown, once `test` holds of them. */
  wait: (test: (result: Result) => boolean) => Promise<Result>;
  /** The rows from `start` to `end` of the ids shown, those the store doesn't hold read first. */
  slice: (start: number, end: number) => Promise<(Row | undefined)[]>;
  /** The items of the first `take` rows. */
  items: (take: number) => Promise<Item['id'][]>;
  /** A cell's metadata, which rows leave out. */
  metadata: (item: Item['id'], field: Field['id']) => Promise<Metadata | null>;
}

const methods = {
  at: rowsStore.at,
  load: rowsStore.load,
  updatedAt: rowsStore.updatedAt,
  list: rowsStore.list,
  patch: rowsStore.patch,
  refresh: rowsStore.refresh,
  reset: rowsStore.reset,
  subscribe: rowsStore.subscribe,
  wait: rowsStore.wait,
  slice: rowsStore.slice,
  items: rowsStore.items,
  metadata: rowsStore.metadata
};

export const RowsContext = createContext<RowsContextValue>({
  ...methods,
  result: rowsStore.snapshot(),
  parameters: { set: () => undefined }
});

export function RowsProvider({ children }: { children: ReactNode }) {
  const workspaces = useContext(WorkspacesContext);

  const snapshot = useSyncExternalStore(
    rowsStore.subscribe,
    rowsStore.snapshot
  );

  const [parameters, setParameters] = useState<Filters>();

  const set = useCallback(
    (value: Filters) => {
      rowsStore.filters(workspaces.id, value);
      setParameters(value);
    },
    [workspaces.id]
  );
  const reset = useCallback(() => {
    rowsStore.reset();
    setParameters(undefined);
  }, []);
  const value = useMemo<RowsContextValue>(
    () => ({
      ...methods,
      reset,
      parameters: { value: parameters, set },
      result: snapshot,
      count: snapshot.count
    }),
    [reset, parameters, set, snapshot]
  );

  useEffect(() => {
    rowsStore.workspace(workspaces.id);
    const patches = client.cell.patches.subscribe(
      { workspace: workspaces.id },
      { onData: rowsStore.patch }
    );

    return () => {
      patches.unsubscribe();
      rowsStore.reset();
      setParameters(undefined);
    };
  }, [workspaces.id]);

  return <RowsContext.Provider value={value}>{children}</RowsContext.Provider>;
}
