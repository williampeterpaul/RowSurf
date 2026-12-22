import { ReactNode, createContext, useCallback, useMemo } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocation, useParams } from 'wouter';

import type Workspace from '@/shared/entities/workspace';
import NotFound from '@/renderer/components/not-found';
import { queryClient, trpc } from '@/renderer/trpc';

/** What a new workspace is called until it's named. */
export const nameDefault = 'Untitled workspace';

interface WorkspacesContextValue {
  id: string;
  workspace: Workspace | undefined;
  change: (id: Workspace['id']) => void;
  /** Makes a workspace and opens its settings, ready to be named. */
  create: () => void;
}

export const WorkspacesContext = createContext<WorkspacesContextValue>({
  id: '',
  workspace: undefined,
  change: () => undefined,
  create: () => undefined
});

export function WorkspacesProvider({ children }: { children: ReactNode }) {
  const { workspace: id } = useParams<{ workspace: string }>();
  const [, navigate] = useLocation();
  const workspaces = useQuery(trpc.workspace.list.queryOptions());
  const createWorkspace = useMutation(
    trpc.workspace.create.mutationOptions({
      onSuccess: (entity) => {
        queryClient.setQueryData(trpc.workspace.list.queryKey(), (list) =>
          list ? [...list, entity] : [entity]
        );
        navigate(`~/app/${entity.id}?settings=workspace`);
      }
    })
  );

  const list = workspaces.data ?? [];
  const workspace = useMemo(
    () => list.find((item) => item.id === id),
    [list, id]
  );
  // At the workspace's root, which opens the table it had open last: a path kept from another workspace would name none of its tables.
  const change = useCallback(
    (target: Workspace['id']) => navigate(`~/app/${target}`),
    [navigate]
  );
  const value = useMemo<WorkspacesContextValue>(
    () => ({
      id,
      workspace,
      change,
      create: () => createWorkspace.mutate({ name: nameDefault })
    }),
    [id, workspace, change, createWorkspace.mutate]
  );

  return (
    <WorkspacesContext.Provider value={value}>
      {!workspaces.isPending && !workspace ? <NotFound /> : children}
    </WorkspacesContext.Provider>
  );
}
