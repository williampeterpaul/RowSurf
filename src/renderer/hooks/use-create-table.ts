import { useContext } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useLocation } from 'wouter';

import { WorkspacesContext } from '@/renderer/context/workspaces';
import { queryClient, trpc } from '@/renderer/trpc';

export const useCreateTable = ({
  navigate = false
}: { navigate?: boolean } = {}) => {
  const workspaces = useContext(WorkspacesContext);
  const [, setLocation] = useLocation();
  const mutation = useMutation(
    trpc.table.create.mutationOptions({
      onSuccess: (entity) => {
        queryClient.setQueryData(
          trpc.table.list.queryKey({ workspace: workspaces.id }),
          (list) =>
            list && !list.some(({ id }) => id === entity.id)
              ? [...list, entity]
              : list
        );
        if (navigate) setLocation(`/tables/${entity.id}`);
      }
    })
  );

  return { mutate: () => mutation.mutate({ workspace: workspaces.id }) };
};
