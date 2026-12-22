import { useCallback } from 'react';
import { useSearchParams } from 'wouter';

export const useSettings = () => {
  const [params, setParams] = useSearchParams();

  const tab = params.get('settings') ?? undefined;
  const open = useCallback(
    (value = 'workspace') =>
      setParams((state) => {
        const entries = new URLSearchParams(state);

        entries.set('settings', value);
        return entries;
      }),
    [setParams]
  );
  const close = useCallback(
    () =>
      setParams((state) => {
        const entries = new URLSearchParams(state);

        entries.delete('settings');
        return entries;
      }),
    [setParams]
  );

  return { tab, opened: !!tab, open, close };
};
