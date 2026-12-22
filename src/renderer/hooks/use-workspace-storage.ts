import { useCallback, useContext } from 'react';
import { useLocalStorage } from '@mantine/hooks';

import { WorkspacesContext } from '@/renderer/context/workspaces';

/** Mantine's `useLocalStorage` for a value each workspace keeps apart, stored under `workspace:` and the key by workspace. Every workspace shares the one key: a changed key is read only after a render, which would give that render the last workspace's value. */
export const useWorkspaceStorage = <T>({
  key,
  defaultValue
}: {
  key: string;
  defaultValue: T;
}) => {
  const workspaces = useContext(WorkspacesContext);

  const [entries, setEntries] = useLocalStorage<Record<string, T>>({
    key: `workspace:${key}`,
    defaultValue: {},
    getInitialValueInEffect: false
  });

  const value = entries[workspaces.id] ?? defaultValue;
  const setValue = useCallback(
    (update: (state: T) => T) =>
      setEntries((state) => ({
        ...state,
        [workspaces.id]: update(state[workspaces.id] ?? defaultValue)
      })),
    [setEntries, workspaces.id, defaultValue]
  );

  return [value, setValue] as const;
};
