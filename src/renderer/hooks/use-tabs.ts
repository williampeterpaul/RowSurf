import { useContext } from 'react';
import { useQuery } from '@tanstack/react-query';

import type Table from '@/shared/entities/table';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { useWorkspaceStorage } from '@/renderer/hooks/use-workspace-storage';
import { trpc } from '@/renderer/trpc';

type Entry = { ids: string[]; active?: string };

const entryDefault: Entry = { ids: [] };

type Tabs = {
  tables: Table[];
  active?: Table;
  open: (id: string) => void;
  close: (id: string) => void;
  move: (id: string, index: number) => void;
};

export const useTabs = (): Tabs => {
  const workspaces = useContext(WorkspacesContext);

  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );
  const [entry, setEntry] = useWorkspaceStorage({
    key: 'tabs:open',
    defaultValue: entryDefault
  });

  const list = tables.data ?? [];
  const find = (id?: string) => list.find((table) => table.id === id);

  return {
    tables: entry.ids
      .map((id) => find(id))
      .filter((table) => table !== undefined),
    active: find(entry.active),
    open: (id: string) =>
      setEntry((state) => ({
        ids: state.ids.includes(id) ? state.ids : [...state.ids, id],
        active: id
      })),
    close: (id: string) =>
      setEntry((state) => ({
        ids: state.ids.filter((item) => item !== id),
        active: state.active === id ? undefined : state.active
      })),
    move: (id: string, index: number) =>
      setEntry((state) => {
        const order = state.ids.filter((item) => item !== id);
        // The index counts the tabs shown, which leave out ids with no table.
        const entries = order.filter((item) => find(item));
        const position = entries[index]
          ? order.indexOf(entries[index])
          : order.length;

        return { ids: order.toSpliced(position, 0, id), active: state.active };
      })
  };
};
